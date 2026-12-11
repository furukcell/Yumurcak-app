// ============================================================
// YUMURCAK — TeacherFormScreen.js
// Öğretmen ekleme/düzenleme formu
// ============================================================
import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Platform } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useHeaderHeight } from '@react-navigation/elements';
import { ref, get, update, query, orderByChild, equalTo } from 'firebase/database';
import { getAuth } from 'firebase/auth';
import { database, firebaseConfig } from '../../config/firebase';
import { generateId } from '../../utils/id';
import { usernameToEmail, normalizeUsername } from '../../utils/authHelpers';
import { deleteKullaniciHesabi } from '../../utils/userDelete';
import { useRoute, useNavigation } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import AppSuccessToast from '../../components/AppSuccessToast';
import { useTranslation } from 'react-i18next';

// Firebase Auth hesabını REST API ile oluşturur. SDK'nın ikincil app/oturum
// mekanizmasını kullanmadığı için giriş yapmış yöneticinin oturumuna dokunmaz.
async function createAuthUserRest(email, password) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebaseConfig.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: false }),
    }
  );
  const json = await res.json();
  if (!res.ok) {
    const msg = json?.error?.message || 'UNKNOWN';
    const err = new Error(msg);
    if (msg.startsWith('EMAIL_EXISTS')) err.code = 'auth/email-already-in-use';
    else if (msg.startsWith('WEAK_PASSWORD')) err.code = 'auth/weak-password';
    else err.code = `auth/${msg.toLowerCase()}`;
    throw err;
  }
  return json.localId;
}

export default function TeacherFormScreen() {
  const headerHeight = useHeaderHeight();
  const { t } = useTranslation();
  const route = useRoute();
  const { kullanici } = useAuth();
  const navigation = useNavigation();
  const { teacherId } = route.params || {};

  const [kullaniciAdi, setKullaniciAdi] = useState('');
  const [sifre, setSifre] = useState('');
  const [sifreGoster, setSifreGoster] = useState(false);
  const [ad, setAd] = useState('');
  const [sinifIds, setSinifIds] = useState([]);
  const [siniflar, setSiniflar] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [successToast, setSuccessToast] = useState(false);
  const [oldKullaniciAdi, setOldKullaniciAdi] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const yukle = async () => {
      const kresId = kullanici?.kresId;

      // Artık tüm 'siniflar' node'u çekilmiyor, sadece bu kreşe ait sınıflar sorgulanıyor.
      if (kresId) {
        const sinifQ = query(ref(database, 'siniflar'), orderByChild('kresId'), equalTo(kresId));
        const sinifSnap = await get(sinifQ);
        if (sinifSnap.exists()) {
          const data = sinifSnap.val();
          const liste = Object.entries(data).map(([id, v]) => ({ id, ...v }));
          setSiniflar(liste);
        }
      }

      if (teacherId) {
        const snap = await get(ref(database, `kullanicilar/${teacherId}`));
        if (snap.exists()) {
          const data = snap.val();
          setKullaniciAdi(data.kullaniciAdi || '');
          setOldKullaniciAdi(data.kullaniciAdi || '');
          setAd(data.ad || '');
          setSinifIds(Array.isArray(data.sinifIds) ? data.sinifIds.map(String) : (data.sinifId ? [String(data.sinifId)] : []));
        }
      }
      setFetching(false);
    };
    yukle();
  }, [teacherId, kullanici?.kresId]);

  const handleSave = async () => {
    if (!kullaniciAdi.trim() || !ad.trim()) {
      Alert.alert(t('admin.teacherForm.error'), t('admin.teacherForm.required'));
      return;
    }

    setLoading(true);
    try {
      const id = teacherId || generateId();
      const now = Date.now();
      const nextSinifIds = Array.from(new Set(sinifIds.map(String).filter(Boolean)));
      // Legacy ekranlar tek sınıf alanını kullanmaya devam eder; çoklu atama için sinifIds dizisi saklanır.
      const nextSinifId = nextSinifIds[0] || '';
      // Yeni öğretmen kaydında henüz veritabanında olmayan ID'yi okumaya çalışma;
      // Firebase kuralları mevcut kreş kaydı bulunmadığı için bu okumayı reddedebilir.
      const teacherSnap = teacherId ? await get(ref(database, `kullanicilar/${id}`)) : null;
      const oldTeacher = teacherSnap?.exists() ? (teacherSnap.val() || {}) : {};
      const kaydedilenSifre = sifre.trim() || oldTeacher.sifre || '123456';

      if (kaydedilenSifre.length < 6) {
        Alert.alert(t('admin.teacherForm.error'), t('admin.teacherForm.passwordMin'));
        setLoading(false);
        return;
      }

      const email = oldTeacher.email || usernameToEmail(kullaniciAdi.trim());
      let authUid = oldTeacher.authUid || null;

      if (!authUid) {
        // SDK yerine REST: yöneticinin oturumu hiçbir şekilde etkilenmez.
        authUid = await createAuthUserRest(email, kaydedilenSifre);
      }

      const nextKresId = oldTeacher.kresId || kullanici?.kresId || 'default-kres';

      // Artık tüm 'siniflar' node'u çekilmiyor, sadece bu kreşe ait sınıflar sorgulanıyor.
      const siniflarQ = query(ref(database, 'siniflar'), orderByChild('kresId'), equalTo(nextKresId));
      const siniflarSnap = await get(siniflarQ);
      const siniflarData = siniflarSnap.exists() ? (siniflarSnap.val() || {}) : {};

      const nextUsername = kullaniciAdi.trim();
      const cleanNewUsername = normalizeUsername(nextUsername);
      const cleanOldUsername = oldTeacher.kullaniciAdi ? normalizeUsername(oldTeacher.kullaniciAdi) : null;

      const updates = {};

      updates[`kullanicilar/${id}`] = {
        ...oldTeacher,
        kullaniciAdi: nextUsername,
        sifre: kaydedilenSifre,
        ad: ad.trim(),
        rol: 'ogretmen',
        sinifId: nextSinifId,
        sinifIds: nextSinifIds,
        kresId: nextKresId,
        authUid,
        email,
        authProvider: 'firebase',
        authCreatedAt: oldTeacher.authCreatedAt || now,
        authUpdatedAt: now,
        createdAt: oldTeacher.createdAt || now,
        updatedAt: now,
      };

      updates[`authKullaniciIndex/${authUid}`] = id;
      updates[`kresKullanicilari/${nextKresId}/ogretmenler/${id}`] = true;
      updates[`kullaniciKresleri/${id}/${nextKresId}`] = true;
      if (oldTeacher.kresId && oldTeacher.kresId !== nextKresId) updates[`kresKullanicilari/${oldTeacher.kresId}/ogretmenler/${id}`] = null;

      // Login'de tüm kullanicilar node'u çekilmeden username -> uid bulunabilsin diye
      if (cleanNewUsername) {
        updates[`kullaniciAdiIndex/${cleanNewUsername}`] = id;
      }
      if (cleanOldUsername && cleanOldUsername !== cleanNewUsername) {
        updates[`kullaniciAdiIndex/${cleanOldUsername}`] = null;
      }

      Object.entries(siniflarData).forEach(([classId, classData]) => {
        const mevcutIds = Array.isArray(classData?.ogretmenIds) ? classData.ogretmenIds.map(String) : [];
        if (mevcutIds.includes(String(id)) && !nextSinifIds.includes(String(classId))) {
          updates[`siniflar/${classId}/ogretmenIds`] = mevcutIds.filter((teacherItemId) => teacherItemId !== String(id));
          updates[`siniflar/${classId}/updatedAt`] = now;
          updates[`ogretmenSiniflari/${id}/${classId}`] = null;
        }
      });

      nextSinifIds.forEach((classId) => {
        const targetClass = siniflarData[classId] || {};
        const targetIds = Array.isArray(targetClass.ogretmenIds) ? targetClass.ogretmenIds.map(String) : [];
        const classKresId = targetClass.kresId || nextKresId;
        updates[`siniflar/${classId}/ogretmenIds`] = Array.from(new Set([...targetIds, String(id)]));
        updates[`siniflar/${classId}/kresId`] = classKresId;
        updates[`siniflar/${classId}/updatedAt`] = now;
        updates[`ogretmenSiniflari/${id}/${classId}`] = true;
        updates[`kresSiniflari/${classKresId}/${classId}`] = true;
      });

      try {
        await update(ref(database), updates);
      } catch (e) {
        // TEŞHİS: izin hatasında hangi yolun reddedildiğini bul ve göster.
        if (/permission/i.test(e?.message || '')) {
          const denied = [];
          for (const [p, v] of Object.entries(updates)) {
            try {
              await update(ref(database), { [p]: v });
            } catch {
              denied.push(p);
            }
          }
          const uid = getAuth().currentUser?.uid;
          throw new Error(
            `Reddedilen: ${denied.length ? denied.join(' | ') : '(tek tek yazınca hepsi geçti)'}\n` +
            `uid=${uid} rol=${kullanici?.rol} kres=${kullanici?.kresId} yeniKres=${nextKresId}`
          );
        }
        throw e;
      }

      setSuccessToast(true);
      setTimeout(() => navigation.goBack(), 900);
    } catch (error) {
      console.error(error);
      if (error?.code === 'auth/email-already-in-use') {
        Alert.alert(t('admin.teacherForm.authError'), t('admin.teacherForm.authExists'));
        return;
      }
      Alert.alert(t('admin.teacherForm.error'), t('admin.teacherForm.saveFailed', { detail: error?.code || error?.message || '' }));
    } finally {
      setLoading(false);
    }
  };

  // Web paneldeki AdministratorsPage.jsx / TeachersPage.jsx ile aynı desen:
  // functions/index.js -> deleteKullanici callable'ını çağırır, hem DB
  // kaydını/index'lerini hem de gerçek Firebase Auth hesabını siler.
  const handleDelete = () => {
    if (!teacherId) return;
    Alert.alert(
      t('admin.teacherForm.deleteTitle'),
      t('admin.teacherForm.deleteMessage', { name: ad || t('admin.teacherForm.thisTeacher') }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteKullaniciHesabi(teacherId);
              navigation.goBack();
            } catch (error) {
              console.error(error);
              Alert.alert(t('admin.teacherForm.error'), t('admin.teacherForm.deleteFailed', { detail: error?.message || '' }));
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (fetching) return <View style={styles.center}><ActivityIndicator size="large" color="#633806" /></View>;

  return (
    <View style={styles.screen}>
      <AppSuccessToast visible={successToast} message={teacherId ? t('admin.teacherForm.updated') : t('admin.teacherForm.saved')} onHide={() => setSuccessToast(false)} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
      >
      <ScrollView style={styles.container}>
        <View style={styles.form}>
          <View style={styles.field}>
            <Text style={styles.label}>{t('admin.teacherForm.username')} *</Text>
            <TextInput style={styles.input} value={kullaniciAdi} onChangeText={setKullaniciAdi} placeholder={t('admin.teacherForm.usernamePlaceholder')} placeholderTextColor="#999" autoCapitalize="none" />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>{t('admin.teacherForm.fullName')} *</Text>
            <TextInput style={styles.input} value={ad} onChangeText={setAd} placeholder={t('admin.teacherForm.namePlaceholder')} placeholderTextColor="#999" />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>{t('admin.teacherForm.password')} {!teacherId && '*'}</Text>
            <View style={styles.passwordRow}>
              <TextInput style={styles.passwordInput} value={sifre} onChangeText={setSifre} placeholder={teacherId ? t('admin.teacherForm.passwordEditPlaceholder') : t('admin.teacherForm.passwordCreatePlaceholder')} secureTextEntry={!sifreGoster} placeholderTextColor="#999" autoCapitalize="none" autoCorrect={false} />
              <TouchableOpacity style={styles.passwordToggle} onPress={() => setSifreGoster(!sifreGoster)} activeOpacity={0.75}><Text style={styles.passwordToggleText}>{sifreGoster ? t('common.hide') : t('common.show')}</Text></TouchableOpacity>
            </View>
            <Text style={styles.sifreNotu}>{teacherId ? t('admin.teacherForm.passwordKeep') : t('admin.teacherForm.passwordDefault')}</Text>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>{t('admin.teacherForm.assignClass')}</Text>
            {siniflar.length === 0 ? <Text style={styles.bilgi}>{t('admin.teacherForm.createClassFirst')}</Text> : siniflar.map((s) => {
              const selected = sinifIds.includes(String(s.id));
              return (
                <TouchableOpacity key={s.id} style={[styles.sinifBtn, selected && styles.sinifBtnAktif]} onPress={() => setSinifIds((prev) => selected ? prev.filter((id) => id !== String(s.id)) : [...prev, String(s.id)])}>
                  <Text style={[styles.sinifBtnYazi, selected && styles.sinifBtnYaziAktif]}>{selected ? '✓ ' : ''}{s.ad} — {s.yasGrubu}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity style={[styles.saveButton, loading && styles.saveButtonDisabled]} onPress={handleSave} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>{teacherId ? t('common.update') : t('common.create')}</Text>}
          </TouchableOpacity>
          {teacherId && (
            <TouchableOpacity style={[styles.deleteButton, deleting && styles.saveButtonDisabled]} onPress={handleDelete} disabled={deleting}>
              {deleting ? <ActivityIndicator color="#D6394F" /> : <Text style={styles.deleteButtonText}>{t('admin.teacherForm.deleteTeacher')}</Text>}
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
     </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f5f5' },
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  form: { padding: 20 },
  field: { marginBottom: 20 },
  label: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 8 },
  input: { backgroundColor: '#fff', borderRadius: 8, padding: 12, fontSize: 16, borderWidth: 1, borderColor: '#ddd' },
  passwordRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: '#ddd', overflow: 'hidden' },
  passwordInput: { flex: 1, minWidth: 0, padding: 12, fontSize: 16, color: '#333' },
  passwordToggle: { paddingHorizontal: 14, alignSelf: 'stretch', justifyContent: 'center', backgroundColor: '#fff3e0', borderLeftWidth: 1, borderLeftColor: '#ddd' },
  passwordToggleText: { color: '#633806', fontWeight: '700' },
  sifreNotu: { marginTop: 6, color: '#777', fontSize: 13 },
  bilgi: { color: '#999', fontStyle: 'italic' },
  sinifBtn: { padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#ddd', marginBottom: 8, backgroundColor: '#fff' },
  sinifBtnAktif: { borderColor: '#633806', backgroundColor: '#fff3e0' },
  sinifBtnYazi: { fontSize: 15, color: '#333' },
  sinifBtnYaziAktif: { fontWeight: '700', color: '#633806' },
  saveButton: { backgroundColor: '#633806', borderRadius: 8, padding: 16, alignItems: 'center', marginTop: 10 },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  deleteButton: { backgroundColor: '#FFE8EC', borderRadius: 8, padding: 16, alignItems: 'center', marginTop: 12, borderWidth: 1, borderColor: '#FFC7D1' },
  deleteButtonText: { color: '#D6394F', fontSize: 16, fontWeight: '700' },
});
