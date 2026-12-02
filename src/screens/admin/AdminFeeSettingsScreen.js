import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, Alert, SafeAreaView, Modal, KeyboardAvoidingView, Platform,
} from 'react-native';
import { ref, onValue, update, query, orderByChild, equalTo } from 'firebase/database';
import { database } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';

const COLORS = {
  primary: '#6C3DEB', primarySoft: '#EFE8FF', green: '#20B45B',
  text: '#191A23', muted: '#707386', bg: '#F8F6FF', card: '#FFFFFF',
  border: '#EEEAF8', orange: '#FF9F1C', red: '#FF4D6D',
};

function object(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function number(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value ?? '0').replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}
function money(value) {
  return `${number(value).toLocaleString('tr-TR')} ₺`;
}
function studentName(child = {}) {
  return `${child.ad || ''} ${child.soyad || ''}`.trim() || child.adSoyad || child.isim || 'İsimsiz öğrenci';
}

export default function AdminFeeSettingsScreen() {
  const { kullanici } = useAuth();
  const kresId = kullanici?.kresId || kullanici?.kurumId || null;
  const [generalFee, setGeneralFee] = useState('');
  const [overrides, setOverrides] = useState({});
  const [children, setChildren] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [customFee, setCustomFee] = useState('');
  const [discount, setDiscount] = useState('0');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!kresId) {
      setLoading(false);
      return undefined;
    }
    let feeLoaded = false;
    let childrenLoaded = false;
    const finish = () => { if (feeLoaded && childrenLoaded) setLoading(false); };
    const feeUnsub = onValue(ref(database, `kresler/${kresId}/ucretTarifesi`), (snap) => {
      const data = object(snap.val());
      setGeneralFee(data.genelAylikUcret == null ? '' : String(data.genelAylikUcret));
      setOverrides(object(data.ogrenciUcretleri));
      feeLoaded = true;
      finish();
    }, () => {
      feeLoaded = true;
      finish();
      Alert.alert('Hata', 'Ücret tarifesi yüklenemedi.');
    });
    const childrenUnsub = onValue(
      query(ref(database, 'cocuklar'), orderByChild('kresId'), equalTo(kresId)),
      (snap) => {
        const rows = Object.entries(object(snap.val()))
          .map(([id, child]) => ({ id, ...object(child), adSoyad: studentName(child) }))
          .filter((child) => child.durum !== 'ayrildi')
          .sort((a, b) => a.adSoyad.localeCompare(b.adSoyad, 'tr'));
        setChildren(rows);
        childrenLoaded = true;
        finish();
      },
      () => {
        childrenLoaded = true;
        finish();
        Alert.alert('Hata', 'Öğrenci listesi yüklenemedi.');
      }
    );
    return () => { feeUnsub(); childrenUnsub(); };
  }, [kresId]);

  const rows = useMemo(() => children.map((child) => {
    const item = object(overrides[child.id]);
    const hasCustom = item.ozelUcret !== null && item.ozelUcret !== undefined && item.ozelUcret !== '';
    const base = hasCustom ? number(item.ozelUcret) : number(generalFee);
    const discountValue = number(item.indirim);
    return {
      ...child,
      custom: hasCustom,
      base,
      discount: discountValue,
      final: Math.max(0, base - discountValue),
      note: item.not || '',
    };
  }), [children, overrides, generalFee]);

  async function saveGeneral() {
    const amount = number(generalFee);
    if (!(amount > 0)) {
      Alert.alert('Kontrol', 'Genel aylık ücret sıfırdan büyük olmalı.');
      return;
    }
    if (!kresId || saving) return;
    setSaving(true);
    try {
      await update(ref(database, `kresler/${kresId}/ucretTarifesi`), {
        genelAylikUcret: amount,
        updatedAt: Date.now(),
        updatedBy: kullanici?.uid || kullanici?.id || '',
      });
      Alert.alert('Kaydedildi', 'Genel aylık kreş ücreti güncellendi.');
    } catch (error) {
      Alert.alert('Hata', 'Genel ücret kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  function openEdit(child) {
    const current = object(overrides[child.id]);
    setEditing(child);
    setCustomFee(current.ozelUcret == null ? '' : String(current.ozelUcret));
    setDiscount(String(current.indirim ?? 0));
    setNote(current.not || '');
  }

  async function saveStudentFee() {
    if (!editing || !kresId || saving) return;
    const custom = customFee.trim() === '' ? null : number(customFee);
    const discountValue = number(discount);
    const referenceFee = custom == null ? number(generalFee) : custom;
    if (custom !== null && custom < 0) {
      Alert.alert('Kontrol', 'Özel ücret negatif olamaz.');
      return;
    }
    if (discountValue < 0 || discountValue > referenceFee) {
      Alert.alert('Kontrol', 'İndirim, uygulanacak ücretten büyük olamaz.');
      return;
    }
    setSaving(true);
    try {
      const parentPath = `kresler/${kresId}/ucretTarifesi/ogrenciUcretleri`;
      const hasAnyOverride = custom !== null || discountValue > 0 || note.trim();
      if (!hasAnyOverride) {
        await update(ref(database, parentPath), { [editing.id]: null });
      } else {
        await update(ref(database, `${parentPath}/${editing.id}`), {
          ozelUcret: custom,
          indirim: discountValue,
          not: note.trim(),
          updatedAt: Date.now(),
        });
      }
      setEditing(null);
    } catch (error) {
      Alert.alert('Hata', 'Öğrenci ücreti kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /><Text style={styles.muted}>Ücret tarifesi yükleniyor...</Text></View>;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>Ücret Tarifesi</Text>
          <Text style={styles.heroSub}>Genel aylık ücreti belirleyin; öğrenciye özel ücret veya indirim tanımlayın.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Genel aylık kreş ücreti</Text>
          <Text style={styles.label}>Aylık ücret (₺)</Text>
          <TextInput
            style={styles.input}
            value={generalFee}
            onChangeText={setGeneralFee}
            keyboardType="decimal-pad"
            placeholder="Örn. 7500"
          />
          <TouchableOpacity style={[styles.primaryButton, saving && styles.disabled]} onPress={saveGeneral} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Genel ücreti kaydet</Text>}
          </TouchableOpacity>
          <Text style={styles.hint}>Bu tarife yeni ödeme oluştururken önerilecek. Ücret değişikliği daha önce oluşturulmuş borçları geriye dönük değiştirmez.</Text>
        </View>

        <View style={styles.sectionHeading}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Öğrenci bazında ücretler</Text>
            <Text style={styles.muted}>Özel ücret veya indirim tanımlanmayan öğrenciler genel tarifeyi kullanır.</Text>
          </View>
          <View style={styles.countBadge}><Text style={styles.countText}>{rows.length}</Text></View>
        </View>

        {rows.length === 0 ? (
          <View style={styles.empty}><Text style={styles.muted}>Henüz öğrenci kaydı bulunamadı.</Text></View>
        ) : rows.map((child) => (
          <View key={child.id} style={styles.studentCard}>
            <View style={styles.studentTop}>
              <View style={styles.avatar}><Text style={styles.avatarText}>👧</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.studentName} numberOfLines={1}>{child.adSoyad}</Text>
                <Text style={styles.studentMeta}>{child.custom ? 'Özel tarife' : 'Genel tarife'}</Text>
              </View>
              <TouchableOpacity style={styles.editButton} onPress={() => openEdit(child)}>
                <Text style={styles.editButtonText}>Düzenle</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.amountRow}>
              <View style={styles.amountCell}><Text style={styles.amountLabel}>Ücret</Text><Text style={styles.amountValue}>{money(child.base)}</Text></View>
              <View style={styles.amountCell}><Text style={styles.amountLabel}>İndirim</Text><Text style={[styles.amountValue, child.discount > 0 && { color: COLORS.green }]}>{child.discount ? `− ${money(child.discount)}` : '—'}</Text></View>
              <View style={styles.amountCell}><Text style={styles.amountLabel}>Aylık net</Text><Text style={[styles.amountValue, { color: COLORS.primary }]}>{money(child.final)}</Text></View>
            </View>
            {child.note ? <Text style={styles.note}>{child.note}</Text> : null}
          </View>
        ))}
      </ScrollView>

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>{editing ? `${editing.adSoyad} · Ücret tanımı` : ''}</Text>
            <Text style={styles.hint}>Genel aylık ücret: {money(generalFee)}. Özel ücret alanını boş bırakırsanız genel tarife uygulanır.</Text>
            <Text style={styles.label}>Öğrenciye özel aylık ücret (₺)</Text>
            <TextInput style={styles.input} value={customFee} onChangeText={setCustomFee} keyboardType="decimal-pad" placeholder="Boş bırakılırsa genel ücret" />
            <Text style={styles.label}>Aylık indirim (₺)</Text>
            <TextInput style={styles.input} value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" placeholder="0" />
            <Text style={styles.label}>Açıklama</Text>
            <TextInput style={[styles.input, styles.noteInput]} value={note} onChangeText={setNote} multiline placeholder="Örn. kardeş indirimi, erken kayıt..." />
            <TouchableOpacity style={[styles.primaryButton, saving && styles.disabled]} onPress={saveStudentFee} disabled={saving}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Kaydet</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setEditing(null)} disabled={saving}>
              <Text style={styles.cancelText}>Vazgeç</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 36 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  muted: { color: COLORS.muted, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  hero: { backgroundColor: COLORS.primary, borderRadius: 22, padding: 18, marginBottom: 14 },
  heroTitle: { color: '#fff', fontSize: 23, fontWeight: '900' },
  heroSub: { color: 'rgba(255,255,255,0.84)', fontSize: 12, fontWeight: '700', lineHeight: 18, marginTop: 5 },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: COLORS.border, marginBottom: 20 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 12 },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '900', marginBottom: 5 },
  label: { color: COLORS.text, fontSize: 12, fontWeight: '900', marginTop: 12, marginBottom: 7 },
  input: { backgroundColor: '#FAFAFF', borderRadius: 13, paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text, fontSize: 15, fontWeight: '700', borderWidth: 1, borderColor: COLORS.border },
  primaryButton: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginTop: 13, minHeight: 48 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '900' },
  disabled: { opacity: 0.6 },
  hint: { color: COLORS.muted, fontSize: 11, lineHeight: 17, marginTop: 10, fontWeight: '600' },
  countBadge: { backgroundColor: COLORS.primarySoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 },
  countText: { color: COLORS.primary, fontWeight: '900' },
  studentCard: { backgroundColor: COLORS.card, borderRadius: 18, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  studentTop: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#FFF6E8', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  avatarText: { fontSize: 21 },
  studentName: { color: COLORS.text, fontSize: 14, fontWeight: '900' },
  studentMeta: { color: COLORS.muted, fontSize: 11, fontWeight: '700', marginTop: 3 },
  editButton: { backgroundColor: COLORS.primarySoft, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9 },
  editButtonText: { color: COLORS.primary, fontSize: 12, fontWeight: '900' },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 13, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  amountCell: { flex: 1 },
  amountLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '800' },
  amountValue: { color: COLORS.text, fontSize: 12, fontWeight: '900', marginTop: 4 },
  note: { color: COLORS.muted, fontSize: 11, marginTop: 9 },
  empty: { backgroundColor: COLORS.card, borderRadius: 16, padding: 22, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'center', padding: 18 },
  modal: { backgroundColor: COLORS.card, borderRadius: 22, padding: 18 },
  modalTitle: { color: COLORS.text, fontSize: 17, fontWeight: '900', marginBottom: 4 },
  noteInput: { minHeight: 64, textAlignVertical: 'top' },
  cancelButton: { alignItems: 'center', paddingVertical: 12, marginTop: 3 },
  cancelText: { color: COLORS.muted, fontSize: 13, fontWeight: '900' },
});
