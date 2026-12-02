// ============================================================
// YUMURCAK — PaymentFormScreen.js
// Ödeme ekleme / düzenleme formu
// ============================================================
import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  TouchableOpacity, ActivityIndicator, Alert, SafeAreaView, Platform,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useHeaderHeight } from '@react-navigation/elements';
import { ref, onValue, set, push, update, query, orderByChild, equalTo } from 'firebase/database';
import { database } from '../../config/firebase';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { createUserNotification } from '../../services/notificationCenter';
import AppSuccessToast from '../../components/AppSuccessToast';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';

const DURUMLAR = ['bekliyor', 'odendi', 'gecikti'];
const DURUM_ETIKET = { bekliyor: 'admin.paymentForm.statusPending', odendi: 'admin.paymentForm.statusPaid', gecikti: 'admin.paymentForm.statusLate' };
const AY_KEYS = ['', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  if (typeof value === 'object') return Object.values(value);
  return [value];
}

function toList(data) {
  return Object.entries(safeObject(data)).map(([id, item]) => ({ id, ...safeObject(item) }));
}

function pad2(value) { return String(value).padStart(2, '0'); }
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function monthLabel(ay, yil, t) { return `${t ? t(`common.months.${AY_KEYS[Number(ay)] || 'jan'}`) : AY_KEYS[Number(ay)] || ay} ${yil || ''}`.trim(); }
function clampMonth(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return new Date().getMonth() + 1;
  return Math.min(12, Math.max(1, n));
}
function normalizeDurum(value) {
  const v = String(value || '').toLowerCase().trim();
  if (['odendi', 'ödendi', 'paid', 'tamamlandi', 'tamamlandı'].includes(v)) return 'odendi';
  if (['gecikti', 'geçti', 'late', 'overdue'].includes(v)) return 'gecikti';
  return 'bekliyor';
}
function onlyNumberText(value) {
  return String(value || '').replace(',', '.').replace(/[^0-9.]/g, '');
}
function childName(c) {
  return `${c.ad || ''} ${c.soyad || ''}`.trim() || c.adSoyad || c.isim || c.id || i18n.t('admin.paymentForm.childFallback')
}
function formatMoney(value) {
  const number = Number(onlyNumberText(value));
  return Number.isFinite(number) && number > 0 ? `${number.toLocaleString('tr-TR')} ₺` : '-';
}
function addMonths(ay, yil, plus) {
  const index = (Number(yil) * 12) + (clampMonth(ay) - 1) + plus;
  return { ay: (index % 12) + 1, yil: Math.floor(index / 12) };
}
function dueDateWithDay(yil, ay, gun) {
  const day = Math.min(28, Math.max(1, Math.floor(Number(gun)) || 10));
  return `${yil}-${pad2(clampMonth(ay))}-${pad2(day)}`;
}
function dueDateForMonth(yil, ay) {
  return `${Number(yil) || new Date().getFullYear()}-${pad2(clampMonth(ay))}-10`;
}

export default function PaymentFormScreen() {
  const headerHeight = useHeaderHeight();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();
  const { kullanici } = useAuth();
  const paymentId = route.params?.paymentId || null;
  const duzenleme = !!paymentId;
  const kresId = kullanici?.kresId || kullanici?.kurumId || null;

  const [cocuklar, setCocuklar] = useState([]);
  const [seciliCocukId, setSeciliCocukId] = useState('');
  const [ay, setAy] = useState(new Date().getMonth() + 1);
  const [yil, setYil] = useState(new Date().getFullYear());
  const [baslik, setBaslik] = useState(t('admin.paymentForm.defaultTitle'));
  const [tutar, setTutar] = useState('');
  const [durum, setDurum] = useState('bekliyor');
  const [sonOdemeTarihi, setSonOdemeTarihi] = useState('');
  const [eskiSonOdeme, setEskiSonOdeme] = useState('');
  const [odemeTarihi, setOdemeTarihi] = useState('');
  const [aciklama, setAciklama] = useState('');
  const [createdAt, setCreatedAt] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [successToast, setSuccessToast] = useState(false);
  const [kaydediyor, setKaydediyor] = useState(false);
  const [planModu, setPlanModu] = useState(false);
  const [taksitSayisi, setTaksitSayisi] = useState('12');
  const [planTanimTuru, setPlanTanimTuru] = useState('sure');
  const [planBitisTarihi, setPlanBitisTarihi] = useState('');
  const [sonGun, setSonGun] = useState('10');
  const [planToastAdet, setPlanToastAdet] = useState(0);

  useEffect(() => {
    let cocuklarLoaded = false;
    let odemeLoaded = !duzenleme;
    let alive = true;

    function finish() {
      if (alive && cocuklarLoaded && odemeLoaded) setLoading(false);
    }

    const cocuklarTarget = kresId
      ? query(ref(database, 'cocuklar'), orderByChild('kresId'), equalTo(kresId))
      : ref(database, 'cocuklar');

    const cocuklarUnsub = onValue(
      cocuklarTarget,
      (snap) => {
        const liste = toList(snap.val())
          .map((c) => ({ ...c, adSoyad: childName(c) }))
          .sort((a, b) => String(a.adSoyad || '').localeCompare(String(b.adSoyad || ''), 'tr'));
        setCocuklar(liste);
        setSeciliCocukId((prev) => prev || liste[0]?.id || '');
        cocuklarLoaded = true;
        finish();
      },
      () => {
        setCocuklar([]);
        cocuklarLoaded = true;
        finish();
      }
    );

    let odemeUnsub = null;
    if (duzenleme) {
      odemeUnsub = onValue(
        ref(database, `odemeler/${paymentId}`),
        (snap) => {
          const o = safeObject(snap.val());
          if (Object.keys(o).length > 0) {
            setSeciliCocukId(o.cocukId || o.childId || '');
            setAy(clampMonth(o.ay || String(o.tarih || '').split('-')[1]));
            setYil(Number(o.yil || String(o.tarih || '').split('-')[0]) || new Date().getFullYear());
            setBaslik(o.baslik || o.title || o.aciklama || t('admin.paymentForm.defaultTitle'));
            setTutar(o.tutar || o.amount ? String(o.tutar || o.amount) : '');
            setDurum(normalizeDurum(o.durum || o.status));
            setSonOdemeTarihi(o.sonOdemeTarihi || o.dueDate || '');
            setEskiSonOdeme(o.sonOdemeTarihi || o.dueDate || '');
            setOdemeTarihi(o.odemeTarihi || o.paymentDate || '');
            setAciklama(o.aciklama || o.description || '');
            setCreatedAt(o.createdAt || Date.now());
          }
          odemeLoaded = true;
          finish();
        },
        () => {
          odemeLoaded = true;
          finish();
        }
      );
    }

    return () => {
      alive = false;
      cocuklarUnsub();
      if (odemeUnsub) odemeUnsub();
    };
  }, [duzenleme, paymentId, kresId]);

  async function kaydet() {
    if (!seciliCocukId) return Alert.alert(t('admin.paymentForm.error'), t('admin.paymentForm.selectChild'));
    const finalTutar = Number(onlyNumberText(tutar));
    if (!finalTutar || !Number.isFinite(finalTutar)) return Alert.alert(t('admin.paymentForm.error'), t('admin.paymentForm.invalidAmount'));

    const finalAy = clampMonth(ay);
    const finalYil = Number(yil) || new Date().getFullYear();
    const cocuk = cocuklar.find((c) => c.id === seciliCocukId) || {};
    const veliIds = asArray(cocuk.veliIds || cocuk.parentIds || cocuk.veliler).filter(Boolean);
    const veliId = cocuk.veliId || cocuk.parentId || veliIds[0] || null;
    const finalVeliIds = veliIds.length ? veliIds : (veliId ? [veliId] : []);
    // ---- Ödeme planı (taksit): tek seferde N aylık kayıt oluşturur ----
    if (!duzenleme && planModu) {
      const adet = planTanimTuru === 'sure'
        ? Math.floor(Number(onlyNumberText(taksitSayisi)))
        : (() => {
            const match = /^(\\d{4})-(\\d{2})$/.exec(String(planBitisTarihi || '').trim());
            if (!match) return NaN;
            const endYear = Number(match[1]);
            const endMonth = Number(match[2]);
            return ((endYear - finalYil) * 12) + (endMonth - finalAy) + 1;
          })();
      if (!Number.isInteger(adet) || adet < 1 || adet > 60) {
        return Alert.alert(t('admin.paymentForm.error'), 'Ödeme planı 1 ile 60 ay arasında olmalı.');
      }
      if (planTanimTuru === 'bitis' && !/^(\\d{4})-(0[1-9]|1[0-2])$/.test(String(planBitisTarihi || '').trim())) {
        return Alert.alert(t('admin.paymentForm.error'), 'Bitiş ayını YYYY-AA biçiminde girin.');
      }
      const gun = Math.floor(Number(onlyNumberText(sonGun)));
      if (!Number.isFinite(gun) || gun < 1 || gun > 28) return Alert.alert(t('admin.paymentForm.error'), t('admin.paymentForm.planInvalidDay'));

      setKaydediyor(true);
      try {
        const planId = push(ref(database, 'odemeler')).key;
        const baseTitle = baslik.trim() || t('admin.paymentForm.defaultTitle');
        const now = Date.now();
        const updates = {};
        for (let i = 0; i < adet; i += 1) {
          const m = addMonths(finalAy, finalYil, i);
          const key = push(ref(database, 'odemeler')).key;
          const taksitBaslik = adet > 1 ? `${baseTitle} (${i + 1}/${adet})` : baseTitle;
          updates[key] = {
            kresId,
            cocukId: seciliCocukId,
            childId: seciliCocukId,
            veliId,
            parentId: veliId,
            veliIds: finalVeliIds,
            parentIds: finalVeliIds,
            baslik: taksitBaslik,
            title: taksitBaslik,
            aciklama: aciklama.trim() || taksitBaslik,
            ay: m.ay,
            yil: m.yil,
            donem: monthLabel(m.ay, m.yil, t),
            tarih: `${m.yil}-${pad2(m.ay)}`,
            tutar: finalTutar,
            amount: finalTutar,
            durum: 'bekliyor',
            status: 'bekliyor',
            sonOdemeTarihi: dueDateWithDay(m.yil, m.ay, gun),
            odemeTarihi: null,
            planId,
            taksitNo: i + 1,
            taksitSayisi: adet,
            planSuresiAy: adet,
            planBaslangic: `${finalYil}-${pad2(finalAy)}`,
            planBitisTarihi: planTanimTuru === 'bitis'
              ? `${String(planBitisTarihi).trim()}-01`
              : `${addMonths(finalAy, finalYil, adet - 1).yil}-${pad2(addMonths(finalAy, finalYil, adet - 1).ay)}`,
            createdAt: now,
            updatedAt: now,
          };
        }
        // Tek toplu yazma: ya hepsi oluşur ya hiçbiri
        await update(ref(database, 'odemeler'), updates);

        // 12 ayrı bildirim yerine tek bildirim
        await createUserNotification({
          kresId,
          userIds: finalVeliIds,
          baslik: '💳 Ödeme planı oluşturuldu',
          mesaj: `${childName(cocuk)} için ${adet} aylık (${monthLabel(finalAy, finalYil, t)} – ${monthLabel(addMonths(finalAy, finalYil, adet - 1).ay, addMonths(finalAy, finalYil, adet - 1).yil, t)}), aylık ${formatMoney(finalTutar)} tutarında ödeme planı oluşturuldu.`,
          i18nKey: 'notification.payment.plan',
          i18nParams: { childName: childName(cocuk), count: adet, amount: formatMoney(finalTutar) },
          tip: 'odeme',
          routeName: 'ParentPayments',
          createdBy: kullanici?.uid || kullanici?.id || '',
        });

        setPlanToastAdet(adet);
        setSuccessToast(true);
        setTimeout(() => { navigation.goBack(); }, 900);
      } catch (e) {
        Alert.alert(t('admin.paymentForm.error'), t('admin.paymentForm.saveFailed'));
      } finally {
        setKaydediyor(false);
      }
      return;
    }

    const finalOdemeTarihi = durum === 'odendi' ? (odemeTarihi || todayKey()) : (odemeTarihi || null);

    setKaydediyor(true);
    try {
      const veri = {
        kresId,
        cocukId: seciliCocukId,
        childId: seciliCocukId,
        veliId,
        parentId: veliId,
        veliIds: finalVeliIds,
        parentIds: finalVeliIds,
        baslik: baslik.trim() || t('admin.paymentForm.defaultTitle'),
        title: baslik.trim() || t('admin.paymentForm.defaultTitle'),
        aciklama: aciklama.trim() || baslik.trim() || t('admin.paymentForm.defaultTitle'),
        ay: finalAy,
        yil: finalYil,
        donem: monthLabel(finalAy, finalYil, t),
        tarih: `${finalYil}-${pad2(finalAy)}`,
        tutar: finalTutar,
        amount: finalTutar,
        durum,
        status: durum,
        sonOdemeTarihi: sonOdemeTarihi || null,
        odemeTarihi: finalOdemeTarihi,
        createdAt,
        updatedAt: Date.now(),
      };

      if (duzenleme) {
  // set() kaydı tamamen değiştirir ve planId/taksitNo/hatirlatmalar gibi alanları siler;
        // update() sadece formdaki alanları günceller. Son ödeme tarihi değiştiyse
        // hatırlatma geçmişi sıfırlanır ki yeni tarih için hatırlatma tekrar gitsin.
        const tarihDegisti = (sonOdemeTarihi || '') !== (eskiSonOdeme || '');
        await update(ref(database, `odemeler/${paymentId}`), tarihDegisti ? { ...veri, hatirlatmalar: null } : veri);
} else {
  await push(ref(database, 'odemeler'), veri);

  await createUserNotification({
    kresId,
    userIds: finalVeliIds,
    baslik: '💳 Yeni ödeme kaydı',
    mesaj: `${childName(cocuk)} için ${monthLabel(finalAy, finalYil, t)} dönemine ait ${formatMoney(finalTutar)} ödeme kaydı oluşturuldu.`,
    i18nKey: 'notification.payment.new',
    i18nParams: { childName: childName(cocuk), monthIndex: finalAy, year: finalYil, amount: formatMoney(finalTutar) },
    tip: 'odeme',
    routeName: 'ParentPayments',
    createdBy: kullanici?.uid || kullanici?.id || '',
  });
}

  setSuccessToast(true);
  setTimeout(() => {
  navigation.goBack();
  }, 900);
    } catch (e) {
      Alert.alert(t('admin.paymentForm.error'), t('admin.paymentForm.saveFailed'));
    } finally {
      setKaydediyor(false);
    }
  }

  function buAyiSec() {
    const d = new Date();
    setAy(d.getMonth() + 1);
    setYil(d.getFullYear());
    setSonOdemeTarihi(dueDateForMonth(d.getFullYear(), d.getMonth() + 1));
  }

  function gelecekAyiSec() {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    setAy(d.getMonth() + 1);
    setYil(d.getFullYear());
    setSonOdemeTarihi(dueDateForMonth(d.getFullYear(), d.getMonth() + 1));
  }

  const seciliCocuk = cocuklar.find((c) => c.id === seciliCocukId) || {};
  const planAktif = planModu && !duzenleme;
  const planTutar = Number(onlyNumberText(tutar));
  const planEndMatch = /^(\\d{4})-(0[1-9]|1[0-2])$/.exec(String(planBitisTarihi || '').trim());
  const planAdet = planTanimTuru === 'sure'
    ? Math.floor(Number(onlyNumberText(taksitSayisi)))
    : planEndMatch
      ? ((Number(planEndMatch[1]) - Number(yil)) * 12) + (Number(planEndMatch[2]) - clampMonth(ay)) + 1
      : 0;
  const planSonAy = planAdet >= 1 && planAdet <= 60 ? addMonths(ay, yil, planAdet - 1) : null;
  const planOzet = planAktif && planAdet >= 1 && planAdet <= 60 && planTutar > 0
    ? `${planAdet} aylık plan · ${monthLabel(ay, yil, t)} – ${monthLabel(planSonAy.ay, planSonAy.yil, t)} · Aylık ${formatMoney(planTutar)} · Toplam ${formatMoney(planTutar * planAdet)}`
    : '';

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color="#6C3DEB" /><Text style={s.loadingText}>{t('admin.paymentForm.loading')}</Text></View>;

  return (
     <SafeAreaView style={s.safe}>
        <AppSuccessToast
         visible={successToast}
         message={duzenleme ? t('admin.paymentForm.updated') : (planToastAdet ? t('admin.paymentForm.planCreated', { count: planToastAdet }) : t('admin.paymentForm.created'))}
         onHide={() => setSuccessToast(false)}
       />
         <KeyboardAvoidingView
           style={{ flex: 1 }}
           behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
           keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
         >
         <ScrollView
           style={s.screen}
           contentContainerStyle={s.content}
           keyboardShouldPersistTaps="handled"
           showsVerticalScrollIndicator={false}
        >
           <View style={s.heroCard}>
             <Text style={s.heroTitle}>{duzenleme ? t('admin.paymentForm.editTitle') : t('admin.paymentForm.newTitle')}</Text>
             <Text style={s.heroSub} numberOfLines={1}>{seciliCocuk.adSoyad || t('admin.paymentForm.selectChild')} • {monthLabel(ay, yil, t)}</Text>
            <View style={s.previewRow}>
              <View style={s.previewBox}><Text style={s.previewLabel}>{t('admin.paymentForm.amount')}</Text><Text style={s.previewValue}>{formatMoney(tutar)}</Text></View>
              <View style={s.previewBox}><Text style={s.previewLabel}>{t('admin.paymentForm.status')}</Text><Text style={s.previewValue}>{t(DURUM_ETIKET[durum])}</Text></View>
            </View>
          </View>

        <View style={s.card}>
          <Text style={s.sectionTitle}>{t('admin.paymentForm.childSelection')}</Text>
          {cocuklar.length === 0 ? (
            <View style={s.emptyChildBox}><Text style={s.emptyChildText}>{t('admin.paymentForm.noChildren')}</Text></View>
          ) : (
            <View style={s.secimGrubu}>
              {cocuklar.map((c) => (
                <TouchableOpacity key={c.id} style={[s.childBtn, seciliCocukId === c.id && s.childBtnAktif]} onPress={() => setSeciliCocukId(c.id)} activeOpacity={0.8}>
                  <Text style={[s.childName, seciliCocukId === c.id && s.childNameAktif]} numberOfLines={1}>{c.adSoyad}</Text>
                  <Text style={[s.childSub, seciliCocukId === c.id && s.childSubAktif]} numberOfLines={1}>{c.sinifAdi || c.sinifAd || c.sinifId || t('admin.paymentForm.noClass')}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <View style={s.card}>
          <Text style={s.sectionTitle}>{t('admin.paymentForm.periodAmount')}</Text>
          {!duzenleme && (
            <View style={[s.secimGrubu, { marginBottom: 12 }]}>
              <TouchableOpacity style={[s.secimBtn, !planModu && s.secimBtnAktif]} onPress={() => setPlanModu(false)} activeOpacity={0.8}>
                <Text style={[s.secimBtnYazi, !planModu && s.secimBtnYaziAktif]}>{t('admin.paymentForm.planSingle')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.secimBtn, planModu && s.secimBtnAktif]} onPress={() => setPlanModu(true)} activeOpacity={0.8}>
                <Text style={[s.secimBtnYazi, planModu && s.secimBtnYaziAktif]}>{t('admin.paymentForm.planMode')}</Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={s.quickRow}>
            <TouchableOpacity style={s.quickBtn} onPress={buAyiSec}><Text style={s.quickText}>{t('admin.paymentForm.thisMonth')}</Text></TouchableOpacity>
            <TouchableOpacity style={s.quickBtn} onPress={gelecekAyiSec}><Text style={s.quickText}>{t('admin.paymentForm.nextMonth')}</Text></TouchableOpacity>
          </View>

          <Text style={s.etiket}>{t('admin.paymentForm.title')} *</Text>
          <TextInput style={s.input} value={baslik} onChangeText={setBaslik} placeholder={t('admin.paymentForm.titlePlaceholder')} />

          <Text style={s.etiket}>{t('admin.paymentForm.month')} *</Text>
          <View style={s.monthGrid}>
            {AY_KEYS.slice(1).map((key, i) => {
              const ayNo = i + 1;
              return (
                <TouchableOpacity key={ayNo} style={[s.monthBtn, Number(ay) === ayNo && s.monthBtnAktif]} onPress={() => setAy(ayNo)} activeOpacity={0.8}>
                  <Text style={[s.monthYazi, Number(ay) === ayNo && s.monthYaziAktif]}>{t(`common.months.${key}`).slice(0, 3)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={s.etiket}>{t('admin.paymentForm.year')} *</Text>
          <TextInput style={s.input} value={String(yil)} onChangeText={(t) => setYil(Number(t) || new Date().getFullYear())} keyboardType="numeric" maxLength={4} placeholder="2026" />

          <Text style={s.etiket}>{t('admin.paymentForm.amountTry')} *</Text>
          <TextInput style={s.input} value={tutar} onChangeText={setTutar} keyboardType="numeric" placeholder="7500" />

          {planAktif && (
            <>
              <Text style={s.etiket}>Plan süresini nasıl belirleyelim?</Text>
              <View style={s.secimGrubu}>
                <TouchableOpacity style={[s.secimBtn, planTanimTuru === 'sure' && s.secimBtnAktif]} onPress={() => setPlanTanimTuru('sure')} activeOpacity={0.8}>
                  <Text style={[s.secimBtnYazi, planTanimTuru === 'sure' && s.secimBtnYaziAktif]}>Ay sayısı</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.secimBtn, planTanimTuru === 'bitis' && s.secimBtnAktif]} onPress={() => setPlanTanimTuru('bitis')} activeOpacity={0.8}>
                  <Text style={[s.secimBtnYazi, planTanimTuru === 'bitis' && s.secimBtnYaziAktif]}>Bitiş ayı</Text>
                </TouchableOpacity>
              </View>
              {planTanimTuru === 'sure' ? (
                <>
                  <Text style={s.etiket}>Taksit / ay sayısı (1–60) *</Text>
                  <View style={s.secimGrubu}>
                    {['3', '6', '9', '12', '18', '24'].map((count) => (
                      <TouchableOpacity key={count} style={[s.secimBtn, taksitSayisi === count && s.secimBtnAktif]} onPress={() => setTaksitSayisi(count)} activeOpacity={0.8}>
                        <Text style={[s.secimBtnYazi, taksitSayisi === count && s.secimBtnYaziAktif]}>{count} ay</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={s.etiket}>Özel ay sayısı</Text>
                  <TextInput style={s.input} value={taksitSayisi} onChangeText={(v) => setTaksitSayisi(v.replace(/[^0-9]/g, '').slice(0, 2))} keyboardType="numeric" maxLength={2} placeholder="Örn. 15" />
                </>
              ) : (
                <>
                  <Text style={s.etiket}>Planın biteceği ay (YYYY-AA) *</Text>
                  <TextInput style={s.input} value={planBitisTarihi} onChangeText={setPlanBitisTarihi} keyboardType="numeric" maxLength={7} placeholder="2027-06" />
                  <Text style={s.helper}>Başlangıç ayı da plana dahil edilir.</Text>
                </>
              )}

              <Text style={s.etiket}>{t('admin.paymentForm.planDay')} *</Text>
              <TextInput style={s.input} value={sonGun} onChangeText={(v) => setSonGun(v.replace(/[^0-9]/g, ''))} keyboardType="numeric" maxLength={2} placeholder="10" />
              {planOzet ? <Text style={s.helper}>{planOzet}</Text> : null}
            </>
          )}
        </View>

        {!planAktif && (
        <View style={s.card}>
          <Text style={s.sectionTitle}>{t('admin.paymentForm.statusDates')}</Text>
          <View style={s.secimGrubu}>
            {DURUMLAR.map((d) => (
              <TouchableOpacity key={d} style={[s.secimBtn, durum === d && s.secimBtnAktif]} onPress={() => setDurum(d)} activeOpacity={0.8}>
                <Text style={[s.secimBtnYazi, durum === d && s.secimBtnYaziAktif]}>{t(DURUM_ETIKET[d])}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={s.etiket}>{t('admin.paymentForm.dueDate')}</Text>
          <TextInput style={s.input} value={sonOdemeTarihi} onChangeText={setSonOdemeTarihi} placeholder="YYYY-AA-GG" maxLength={10} />
          <Text style={s.helper}>{t('admin.paymentForm.example')}: {dueDateForMonth(yil, ay)}</Text>

          <Text style={s.etiket}>{t('admin.paymentForm.paymentDate')}</Text>
          <TextInput style={s.input} value={odemeTarihi} onChangeText={setOdemeTarihi} placeholder="YYYY-AA-GG" maxLength={10} />
        </View>
        )}

        <View style={s.card}>
          <Text style={s.sectionTitle}>{t('admin.paymentForm.description')}</Text>
          <TextInput style={[s.input, s.textArea]} value={aciklama} onChangeText={setAciklama} placeholder={t('admin.paymentForm.descriptionPlaceholder')} multiline />
        </View>

        <TouchableOpacity style={[s.kaydetBtn, (kaydediyor || cocuklar.length === 0) && { opacity: 0.6 }]} onPress={kaydet} disabled={kaydediyor || cocuklar.length === 0} activeOpacity={0.85}>
          {kaydediyor ? <ActivityIndicator color="#fff" /> : <Text style={s.kaydetYazi}>{duzenleme ? `💾 ${t('common.update')}` : `💾 ${t('admin.paymentForm.createPayment')}`}</Text>}
        </TouchableOpacity>
      </ScrollView>
     </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8F6FF' },
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 100 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8F6FF' },
  loadingText: { marginTop: 10, color: '#888', fontWeight: '800' },
  heroCard: { backgroundColor: '#6C3DEB', borderRadius: 24, padding: 18, marginBottom: 14, elevation: 5 },
  heroTitle: { color: '#fff', fontSize: 21, fontWeight: '900' },
  heroSub: { color: 'rgba(255,255,255,0.82)', fontSize: 13, fontWeight: '700', marginTop: 4 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  previewBox: { width: '48%', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 16, padding: 12 },
  previewLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '800' },
  previewValue: { color: '#fff', fontSize: 15, fontWeight: '900', marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 15, marginBottom: 14, borderWidth: 1, borderColor: '#EEEAF8' },
  sectionTitle: { color: '#191A23', fontSize: 16, fontWeight: '900', marginBottom: 12 },
  etiket: { fontSize: 13, fontWeight: '900', color: '#191A23', marginBottom: 8, marginTop: 14 },
  input: { backgroundColor: '#FAFAFF', borderRadius: 14, padding: 14, fontSize: 15, color: '#191A23', borderWidth: 1, borderColor: '#EEEAF8', fontWeight: '700' },
  textArea: { minHeight: 86, textAlignVertical: 'top' },
  secimGrubu: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  secimBtn: { borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9, backgroundColor: '#FAFAFF', borderWidth: 1, borderColor: '#EEEAF8' },
  secimBtnAktif: { backgroundColor: '#6C3DEB', borderColor: '#6C3DEB' },
  secimBtnYazi: { fontSize: 13, color: '#555', fontWeight: '800' },
  secimBtnYaziAktif: { color: '#fff' },
  childBtn: { width: '100%', borderRadius: 18, padding: 13, backgroundColor: '#FAFAFF', borderWidth: 1, borderColor: '#EEEAF8' },
  childBtnAktif: { backgroundColor: '#6C3DEB', borderColor: '#6C3DEB' },
  childName: { fontSize: 14, color: '#191A23', fontWeight: '900' },
  childNameAktif: { color: '#fff' },
  childSub: { fontSize: 11, color: '#707386', fontWeight: '700', marginTop: 2 },
  childSubAktif: { color: 'rgba(255,255,255,0.78)' },
  emptyChildBox: { backgroundColor: '#FFF7E8', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#FFE0A8' },
  emptyChildText: { color: '#FF9F1C', fontWeight: '900', textAlign: 'center' },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  quickBtn: { flex: 1, backgroundColor: '#EFE8FF', borderRadius: 15, paddingVertical: 12, alignItems: 'center' },
  quickText: { color: '#6C3DEB', fontSize: 13, fontWeight: '900' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  monthBtn: { width: '22.8%', backgroundColor: '#FAFAFF', borderWidth: 1, borderColor: '#EEEAF8', borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  monthBtnAktif: { backgroundColor: '#6C3DEB', borderColor: '#6C3DEB' },
  monthYazi: { color: '#191A23', fontSize: 12, fontWeight: '900' },
  monthYaziAktif: { color: '#fff' },
  helper: { color: '#707386', fontSize: 11, fontWeight: '700', marginTop: 6 },
  kaydetBtn: { backgroundColor: '#6C3DEB', borderRadius: 18, padding: 16, alignItems: 'center', marginTop: 4, elevation: 4 },
  kaydetYazi: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
