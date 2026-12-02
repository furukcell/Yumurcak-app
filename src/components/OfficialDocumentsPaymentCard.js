import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import * as Print from 'expo-print';
import { onValue, ref, set } from 'firebase/database';
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { database, storage } from '../config/firebase';

const DB_PATH = 'platformAyarlar/resmiBelgelerOdeme';
const STORAGE_PATH = 'resmiBelgelerOdeme/current.pdf';
const MAX_BYTES = 10 * 1024 * 1024;
const COLORS = { primary: '#6C3DEB', soft: '#EFE8FF', text: '#191A23', muted: '#707386', border: '#EEEAF8', green: '#20B45B', red: '#FF4D6D' };

const normalizeIban = (value) => String(value || '').replace(/\\s+/g, '').toUpperCase();
const isValidTurkishIban = (value) => {
  const iban = normalizeIban(value);
  if (!/^TR\\d{24}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = [...rearranged].map((char) => /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char).join('');
  let remainder = 0;
  for (const digit of numeric) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
};

const DOCUMENT_TYPES = [
  { value: 'vergi_muafiyet', label: 'Vergi Muafiyet Belgesi' },
  { value: 'vergi_levhasi', label: 'Vergi Levhası' },
  { value: 'diger', label: 'Diğer Resmî Belge' },
];

export default function OfficialDocumentsPaymentCard({ editable = false }) {
  const [data, setData] = useState({});
  const [belgeTuru, setBelgeTuru] = useState('vergi_muafiyet');
  const [belgeAdi, setBelgeAdi] = useState('');
  const [hesapSahibi, setHesapSahibi] = useState('');
  const [iban, setIban] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onValue(ref(database, DB_PATH), (snapshot) => {
      const value = snapshot.val() || {};
      setData(value);
      setBelgeTuru(value.belgeTuru || value.belge?.belgeTuru || 'vergi_muafiyet');
      setBelgeAdi(value.belgeAdi || value.belge?.belgeAdi || '');
      setHesapSahibi(value.hesapSahibi || '');
      setIban(value.iban || '');
      setLoading(false);
    }, (error) => {
      setLoading(false);
      Alert.alert('Bilgi alınamadı', error?.message || 'Resmî belge ve ödeme bilgileri yüklenemedi.');
    });
    return unsubscribe;
  }, []);

  const saveBank = async () => {
    const owner = hesapSahibi.trim();
    const cleanIban = normalizeIban(iban);
    if (!owner) return Alert.alert('Eksik bilgi', 'Hesap sahibi adını gir.');
    if (!isValidTurkishIban(cleanIban)) return Alert.alert('IBAN hatalı', 'Geçerli bir TR IBAN gir.');
    setBusy(true);
    try {
      await set(ref(database, DB_PATH), { ...data, hesapSahibi: owner, iban: cleanIban, updatedAt: Date.now() });
      Alert.alert('Kaydedildi', 'Banka hesap bilgileri güncellendi.');
    } catch (error) {
      Alert.alert('Hata', error?.message || 'Banka bilgileri kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const uploadDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.[0]) return;
      const file = result.assets[0];
      if (file.size && file.size > MAX_BYTES) return Alert.alert('Dosya çok büyük', 'PDF en fazla 10 MB olabilir.');
      if (file.mimeType && file.mimeType !== 'application/pdf' && !file.name?.toLowerCase().endsWith('.pdf')) {
        return Alert.alert('Geçersiz dosya', 'Yalnızca PDF dosyası yükleyebilirsin.');
      }
      setBusy(true);
      const response = await fetch(file.uri);
      const blob = await response.blob();
      if (blob.size > MAX_BYTES) throw new Error('PDF en fazla 10 MB olabilir.');
      const target = storageRef(storage, STORAGE_PATH);
      await uploadBytes(target, blob, { contentType: 'application/pdf', cacheControl: 'private, max-age=0, no-cache' });
      const url = await getDownloadURL(target);
      const selectedType = belgeTuru;
      const selectedName = belgeAdi.trim();
      await set(ref(database, DB_PATH), {
        ...data,
        belgeTuru: selectedType,
        belgeAdi: selectedName,
        belge: { url, path: STORAGE_PATH, dosyaAdi: file.name || 'resmi-belge.pdf', boyut: blob.size, belgeTuru: selectedType, belgeAdi: selectedName, yuklenmeTarihi: Date.now() },
        updatedAt: Date.now(),
      });
      Alert.alert('Yüklendi', 'Resmî belge başarıyla yüklendi.');
    } catch (error) {
      Alert.alert('Yükleme başarısız', error?.message || 'PDF yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const removeDocument = () => {
    Alert.alert('Belgeyi kaldır', 'Mevcut PDF belgesini kaldırmak istiyor musun?', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Kaldır', style: 'destructive', onPress: async () => {
        setBusy(true);
        try {
          if (data.belge?.path) await deleteObject(storageRef(storage, data.belge.path));
          const next = { ...data };
          delete next.belge;
          await set(ref(database, DB_PATH), { ...next, updatedAt: Date.now() });
        } catch (error) {
          Alert.alert('Hata', error?.message || 'Belge kaldırılamadı.');
        } finally {
          setBusy(false);
        }
      } },
    ]);
  };

  const copyIban = async () => {
    try {
      await Clipboard.setStringAsync(data.iban || '');
      Alert.alert('Kopyalandı', 'IBAN panoya kopyalandı.');
    } catch {
      Alert.alert('Hata', 'IBAN kopyalanamadı.');
    }
  };

  const documentTypeLabel = DOCUMENT_TYPES.find((item) => item.value === (data.belge?.belgeTuru || data.belgeTuru))?.label || 'Resmî Belge';

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Resmî Belgeler ve Ödeme Bilgileri</Text>
      {loading ? <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 20 }} /> : (
        <>
          <Text style={styles.sectionTitle}>Vergi ve Resmî Belgeler</Text>
          {editable ? (
            <>
              <Text style={styles.label}>Belge türü</Text>
              <View style={styles.typeList}>
                {DOCUMENT_TYPES.map((item) => (
                  <TouchableOpacity key={item.value} onPress={() => setBelgeTuru(item.value)} style={[styles.typeChip, belgeTuru === item.value && styles.typeChipActive]}>
                    <Text style={[styles.typeText, belgeTuru === item.value && styles.typeTextActive]}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Belge adı (isteğe bağlı)</Text>
              <TextInput style={styles.input} value={belgeAdi} onChangeText={setBelgeAdi} placeholder="Örn. Vergi Levhası 2026" placeholderTextColor="#999" maxLength={100} />
              {data.belge ? (
                <View style={styles.documentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.documentName}>{data.belge.belgeAdi || data.belge.dosyaAdi || 'Mevcut belge'}</Text>
                    <Text style={styles.muted}>{documentTypeLabel}</Text>
                  </View>
                  <TouchableOpacity onPress={() => Linking.openURL(data.belge.url)} style={styles.smallButton}><Text style={styles.smallButtonText}>Görüntüle</Text></TouchableOpacity>
                  <TouchableOpacity onPress={removeDocument} disabled={busy} style={[styles.smallButton, styles.dangerButton]}><Text style={[styles.smallButtonText, { color: COLORS.red }]}>Kaldır</Text></TouchableOpacity>
                </View>
              ) : <Text style={styles.muted}>Henüz belge yüklenmedi.</Text>}
              <TouchableOpacity style={styles.primaryButton} onPress={uploadDocument} disabled={busy}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{data.belge ? 'PDF Belgesini Değiştir' : 'PDF Belgesi Yükle'}</Text>}
              </TouchableOpacity>
              <Text style={styles.hint}>Yalnızca PDF, en fazla 10 MB.</Text>
            </>
          ) : data.belge ? (
            <View style={styles.documentRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.documentName}>{data.belge.belgeAdi || data.belge.dosyaAdi || 'Resmî Belge'}</Text>
                <Text style={styles.muted}>{documentTypeLabel}</Text>
              </View>
              <TouchableOpacity style={styles.primaryButtonCompact} onPress={() => Linking.openURL(data.belge.url)}><Text style={styles.primaryButtonText}>Belgeyi Aç</Text></TouchableOpacity>
              <TouchableOpacity style={styles.smallButton} onPress={() => Print.printAsync({ uri: data.belge.url }).catch((error) => Alert.alert('Yazdırılamadı', error?.message || 'PDF yazdırılamadı.'))}><Text style={styles.smallButtonText}>Yazdır</Text></TouchableOpacity>
            </View>
          ) : <Text style={styles.muted}>Henüz resmî belge paylaşılmadı.</Text>}

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Banka Hesap Bilgileri</Text>
          {editable ? (
            <>
              <Text style={styles.label}>Hesap sahibi adı soyadı</Text>
              <TextInput style={styles.input} value={hesapSahibi} onChangeText={setHesapSahibi} placeholder="Ad Soyad / Şirket Ünvanı" placeholderTextColor="#999" maxLength={120} />
              <Text style={styles.label}>IBAN</Text>
              <TextInput style={styles.input} value={iban} onChangeText={setIban} placeholder="TR00 0000 0000 0000 0000 0000 00" placeholderTextColor="#999" autoCapitalize="characters" maxLength={34} />
              <TouchableOpacity style={styles.primaryButton} onPress={saveBank} disabled={busy}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Banka Bilgilerini Kaydet</Text>}
              </TouchableOpacity>
            </>
          ) : data.iban ? (
            <>
              <Text style={styles.label}>Hesap sahibi</Text>
              <Text style={styles.value}>{data.hesapSahibi || '—'}</Text>
              <Text style={styles.label}>IBAN</Text>
              <Text style={styles.value}>{data.iban}</Text>
              <TouchableOpacity style={styles.primaryButton} onPress={copyIban}><Text style={styles.primaryButtonText}>IBAN'ı Kopyala</Text></TouchableOpacity>
            </>
          ) : <Text style={styles.muted}>Banka hesap bilgileri henüz eklenmedi.</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginTop: 14, marginBottom: 14 },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '900', marginBottom: 18 },
  sectionTitle: { color: COLORS.text, fontSize: 15, fontWeight: '900', marginBottom: 12 },
  label: { color: COLORS.muted, fontSize: 12, fontWeight: '800', marginBottom: 6, marginTop: 10 },
  input: { backgroundColor: '#FAF9FD', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, color: COLORS.text, fontWeight: '700' },
  typeList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 8 },
  typeChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.soft },
  typeText: { color: COLORS.muted, fontWeight: '700', fontSize: 11 },
  typeTextActive: { color: COLORS.primary },
  documentRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, backgroundColor: '#F8F6FF', borderRadius: 14, padding: 12, marginVertical: 10 },
  documentName: { color: COLORS.text, fontWeight: '900', fontSize: 13 },
  muted: { color: COLORS.muted, fontWeight: '600', fontSize: 12, marginTop: 4 },
  value: { color: COLORS.text, fontWeight: '900', fontSize: 15, marginBottom: 6 },
  smallButton: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: COLORS.soft },
  smallButtonText: { color: COLORS.primary, fontWeight: '800', fontSize: 11 },
  dangerButton: { backgroundColor: '#FFF0F2' },
  primaryButton: { backgroundColor: COLORS.primary, borderRadius: 13, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
  primaryButtonCompact: { backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10 },
  primaryButtonText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  hint: { color: COLORS.muted, fontSize: 11, marginTop: 7 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 18 },
});
