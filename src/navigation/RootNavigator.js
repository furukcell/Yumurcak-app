import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Image, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import { onValue, ref, query, orderByChild, equalTo, get, set } from 'firebase/database';

import { database } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { ROLLER } from '../constants';
import { getSubscriptionStatus } from '../utils/subscriptionStatus';
import { ThemeProvider } from '../theme/ThemeProvider';

import AuthStack from './AuthStack';
import AdminStack from './AdminStack';
import TeacherStack from './TeacherStack';
import ParentStack from './ParentStack';
import SuperAdminStack from './SuperAdminStack';
import ServisciStack from './ServisciStack';

import AdminSubscriptionScreen from '../screens/admin/AdminSubscriptionScreen';
import SubscriptionBlockedScreen from '../screens/shared/SubscriptionBlockedScreen';

export default function RootNavigator() {
  const { kullanici, kres, yukleniyor } = useAuth();

  const [subLoading, setSubLoading] = useState(false);
  const [subscription, setSubscription] = useState(null);
  const [subscriptionKresId, setSubscriptionKresId] = useState(undefined);
  const [resolvedSinifId, setResolvedSinifId] = useState(null);
  const [teacherSelectedSinifId, setTeacherSelectedSinifId] = useState(null);
  const [selectedPanelRole, setSelectedPanelRole] = useState(null);
  const [panelPreferenceLoaded, setPanelPreferenceLoaded] = useState(false);

  // Kurum splash görselini ekrana basmadan önce indirme önbelleğine al.
  // İndirme sürerken siyah ekran yerine standart yükleme ekranı gösterilir.
  const [splashImageStatus, setSplashImageStatus] = useState({ url: null, status: 'idle' });

  // Kreşe özel splash ekranı, veri hızlı yüklendiğinde göz açıp kapayana kadar
  // (birkaç yüz milisaniye) kaybolup fark edilmiyordu. Veri ne kadar hızlı
  // gelirse gelsin splash'i en az 3 saniye ekranda tutmak için bu sayaç kullanılıyor.
    const [minSplashSuresiDoldu, setMinSplashSuresiDoldu] = useState(false);
  useEffect(() => {
    // Otomatik girişte RootNavigator uygulama açılışında mount olur, 3 saniye
    // burada başlar ve tema/veli-çocuk verisi bu süre içinde sessizce yüklenir.
    // Şifreyle girişte ise kullanıcı login ekranında zaman geçirdiği için bu
    // süre çoktan dolmuş olur; kullanici state'i az önce set edildiğinde ekran
    // context verileri hazır olmadan hemen açılır. Bu yüzden sayaç, kullanici
    // her (yeniden) set edildiğinde sıfırdan başlatılır.
    setMinSplashSuresiDoldu(false);
    const zamanlayici = setTimeout(() => setMinSplashSuresiDoldu(true), 3000);
    return () => clearTimeout(zamanlayici);
  }, [kullanici?.uid]);

  const role = kullanici?.rol;

  const splashUrl = role !== ROLLER.SUPERADMIN ? kres?.splashUrl : null;

  useEffect(() => {
    if (!splashUrl) {
      setSplashImageStatus({ url: null, status: 'idle' });
      return undefined;
    }

    let cancelled = false;
    setSplashImageStatus({ url: splashUrl, status: 'loading' });

    Image.prefetch(splashUrl)
      .then((success) => {
        if (!cancelled) {
          setSplashImageStatus({
            url: splashUrl,
            status: success ? 'ready' : 'error',
          });
        }
      })
      .catch(() => {
        if (!cancelled) setSplashImageStatus({ url: splashUrl, status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [splashUrl]);
  const roles = Array.isArray(kullanici?.roller) ? kullanici.roller : [role];
  const hasDualPanel = roles.includes(ROLLER.OGRETMEN) && roles.includes(ROLLER.YONETICI);
  const activeRole = hasDualPanel ? (selectedPanelRole || null) : role;
  const kresId = kullanici?.kresId;
  const userId = kullanici?.uid || kullanici?.id;

  useEffect(() => {
    setSelectedPanelRole(null);
    setPanelPreferenceLoaded(false);
    if (!userId || !hasDualPanel) { setPanelPreferenceLoaded(true); return undefined; }
    let cancelled = false;
    get(ref(database, `kullanicilar/${userId}/sonAktifPanel`)).then((snap) => {
      if (!cancelled) {
        const saved = snap.val();
        if (saved === ROLLER.OGRETMEN || saved === ROLLER.YONETICI) setSelectedPanelRole(saved);
        setPanelPreferenceLoaded(true);
      }
    }).catch(() => { if (!cancelled) setPanelPreferenceLoaded(true); });
    return () => { cancelled = true; };
  }, [userId, hasDualPanel]);

  const selectPanelRole = (panelRole) => {
    setSelectedPanelRole(panelRole);
    if (userId) set(ref(database, `kullanicilar/${userId}/sonAktifPanel`), panelRole).catch(() => {});
  };
  const userSinifId = kullanici?.sinifId || null;

  // Öğretmen panelinde tema, öğretmenin gerçekten seçtiği sınıfa uygulanmalı.
  // useTeacherData bu tercihi sonAktifSinifId alanında saklıyor.
  useEffect(() => {
    if (!userId || activeRole !== ROLLER.OGRETMEN) {
      setTeacherSelectedSinifId(null);
      return undefined;
    }

    return onValue(
      ref(database, `kullanicilar/${userId}/sonAktifSinifId`),
      (snap) => setTeacherSelectedSinifId(snap.val() ? String(snap.val()) : null),
      () => setTeacherSelectedSinifId(null)
    );
  }, [userId, activeRole]);

  const classThemeSinifId = activeRole === ROLLER.OGRETMEN
    ? (teacherSelectedSinifId || userSinifId || resolvedSinifId || null)
    : activeRole === ROLLER.VELI
      ? (resolvedSinifId || userSinifId || null)
      : (userSinifId || resolvedSinifId || null);

  useEffect(() => {
    if (!kullanici || role === ROLLER.SUPERADMIN || !kresId) {
      setSubscription(null);
      setSubscriptionKresId(kresId ?? null);
      setSubLoading(false);
      return undefined;
    }

    setSubLoading(true);

    const unsubscribe = onValue(
      ref(database, 'abonelikler/' + kresId),
      (snap) => {
        setSubscription(snap.val() || null);
        setSubscriptionKresId(kresId);
        setSubLoading(false);
      },
      () => {
        setSubscription(null);
        setSubscriptionKresId(kresId);
        setSubLoading(false);
      }
    );

    return () => unsubscribe();
  }, [kullanici, role, kresId]);

  // Giriş yapılır yapılmaz kullanici state'i güncelleniyor ama bu effect
  // henüz çalışmadan önceki tek bir render karesinde subscription hâlâ
  // eski/null değerinde kalıyordu — bu da "blocked" sanılıp YONETICI için
  // AdminSubscriptionScreen'in veri gelmeden bir anlığına mount olmasına
  // (ve nadiren hata ekranına) yol açıyordu. subscriptionKresId, elimizdeki
  // subscription verisinin hangi kreşe ait olduğunu tutar; kresId ile
  // eşleşmiyorsa (henüz bu kullanıcı için hiç veri gelmediyse) durum
  // hesaplanmadan yükleme ekranında bekleniyor.
  const subscriptionReady =
    !kullanici || role === ROLLER.SUPERADMIN || !kresId || subscriptionKresId === kresId;

  useEffect(() => {
    setResolvedSinifId(null);

    if (
      !kullanici ||
      !userId ||
      !kresId ||
      (userSinifId && activeRole !== ROLLER.VELI)
    ) {
      return undefined;
    }

    if (activeRole === ROLLER.OGRETMEN) {
      const unsubscribe = onValue(
        query(ref(database, 'siniflar'), orderByChild('kresId'), equalTo(kresId)),
        (snap) => {
          const data = snap.val() || {};
          let nextSinifId = null;

          Object.entries(data).some(([id, item]) => {
            const sinif = item || {};
            const ogretmenIds = Array.isArray(sinif.ogretmenIds) ? sinif.ogretmenIds.map(String) : [];
            const matches =
              ogretmenIds.includes(String(userId)) ||
              String(sinif.ogretmenId || '') === String(userId);

            if (matches) {
              nextSinifId = id;
              return true;
            }

            return false;
          });

          setResolvedSinifId(nextSinifId);
        },
        () => setResolvedSinifId(null)
      );

      return () => unsubscribe();
    }

    if (activeRole === ROLLER.VELI) {
      const unsubscribe = onValue(
        query(ref(database, 'cocuklar'), orderByChild('kresId'), equalTo(kresId)),
        (snap) => {
          const data = snap.val() || {};
          let nextSinifId = null;

          Object.values(data).some((item) => {
            const child = item || {};
            const veliIds = Array.isArray(child.veliIds)
              ? child.veliIds
              : (child.veliIds && typeof child.veliIds === 'object' ? Object.values(child.veliIds) : []);
            const matches =
              veliIds.map(String).includes(String(userId)) ||
              String(child.veliId || '') === String(userId) ||
              String(child.parentId || '') === String(userId);

            // Veli panelinin sınıf çözümlemesi parentShared ile aynı alanları
            // desteklemeli; bazı çocuk kayıtlarında classId kullanılıyor.
            const childSinifId = child.sinifId || child.classId;
            if (matches && childSinifId) {
              nextSinifId = String(childSinifId);
              return true;
            }

            return false;
          });

          setResolvedSinifId(nextSinifId);
        },
        () => setResolvedSinifId(null)
      );

      return () => unsubscribe();
    }

    return undefined;
  }, [kullanici, role, activeRole, userId, userSinifId, kresId]);

  const subscriptionStatus = useMemo(() => getSubscriptionStatus(subscription), [subscription]);

  const splashImagePending = Boolean(splashUrl) &&
    (splashImageStatus.url !== splashUrl || splashImageStatus.status === 'loading');
  const splashImageReady = Boolean(splashUrl) &&
    splashImageStatus.url === splashUrl && splashImageStatus.status === 'ready';

  const withTheme = (screen) => (
    <ThemeProvider
      kresId={kresId}
      classThemeSinifId={classThemeSinifId}
      userId={userId}
    >
      {screen}
    </ThemeProvider>
  );

    if (yukleniyor || subLoading || !subscriptionReady || !minSplashSuresiDoldu || (hasDualPanel && !panelPreferenceLoaded) || splashImagePending) {
    if (role !== ROLLER.SUPERADMIN && splashImageReady) {
      return (
        <View style={s.customSplash}>
          <Image source={{ uri: kres.splashUrl }} style={s.customSplashImage} resizeMode="cover" />
          <ActivityIndicator color="#FFFFFF" size="large" style={s.customSplashSpinner} />
        </View>
      );
    }

    return (
      <View style={s.yuklemeEkrani}>
        <View style={s.cloudLeft} />
        <View style={s.cloudRight} />

        <Text style={s.sun}>☀️</Text>
        <Text style={s.starLeft}>⭐</Text>
        <Text style={s.starRight}>✨</Text>

        <View style={s.logoCard}>
          {role !== ROLLER.SUPERADMIN && kres?.logoUrl ? (
            <>
              <Image source={{ uri: kres.logoUrl }} style={s.kresLogoImage} resizeMode="cover" />
              <Text style={[s.logoYazi, s.kresLogoYazi]}>{kres?.ad || 'YUMURCAK'}</Text>
            </>
          ) : (
            <>
              <Text style={s.logo}>🌈</Text>
              <Text style={s.logoYazi}>YUMURCAK</Text>
            </>
          )}
          <Text style={s.logoAltYazi}>Kreşin hazırlanıyor</Text>
        </View>

        <View style={s.loadingRow}>
          <View style={[s.dot, s.dotBlue]} />
          <View style={[s.dot, s.dotOrange]} />
          <View style={[s.dot, s.dotGreen]} />
        </View>

        <ActivityIndicator color="#0B5EAD" size="large" style={s.spinner} />
        <Text style={s.loadingText}>Yükleniyor...</Text>
      </View>
    );
  }

  if (!kullanici) return <AuthStack />;

  if (role === ROLLER.SUPERADMIN) {
    return <SuperAdminStack />;
  }

  if (hasDualPanel && !selectedPanelRole) {
    return withTheme(
      <View style={s.panelChooser}>
        <Text style={s.panelChooserTitle}>Hangi paneli açmak istiyorsun?</Text>
        <TouchableOpacity style={s.panelChoice} onPress={() => setSelectedPanelRole(ROLLER.OGRETMEN)}><Text style={s.panelChoiceText}>👩‍🏫 Öğretmen Paneli</Text></TouchableOpacity>
        <TouchableOpacity style={s.panelChoice} onPress={() => setSelectedPanelRole(ROLLER.YONETICI)}><Text style={s.panelChoiceText}>🏫 Yönetici Paneli</Text></TouchableOpacity>
      </View>
    );
  }

  if (subscriptionStatus.blocked) {
    if (activeRole === ROLLER.YONETICI) {
      return withTheme(<AdminSubscriptionScreen />);
    }

    if (activeRole === ROLLER.OGRETMEN || activeRole === ROLLER.VELI || activeRole === ROLLER.SERVISCI) {
      return withTheme(<SubscriptionBlockedScreen subscription={subscription} />);
    }
  }

  const activeStack = (() => {
    switch (activeRole) {
      case ROLLER.YONETICI: return <AdminStack />;
      case ROLLER.OGRETMEN: return <TeacherStack />;
      case ROLLER.VELI: return <ParentStack />;
      case ROLLER.SERVISCI: return <ServisciStack />;
      default: return <AuthStack />;
    }
  })();

  return withTheme(
    <View style={{ flex: 1 }}>
      {activeStack}
      {hasDualPanel ? (
        <TouchableOpacity style={s.panelSwitchButton} onPress={() => setSelectedPanelRole(activeRole === ROLLER.YONETICI ? ROLLER.OGRETMEN : ROLLER.YONETICI)}>
          <Text style={s.panelSwitchText}>↔ {activeRole === ROLLER.YONETICI ? 'Öğretmen Paneline' : 'Yönetici Paneline'} geç</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  panelChooser: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F8F6FF' },
  panelChooserTitle: { fontSize: 22, fontWeight: '900', color: '#191A23', textAlign: 'center', marginBottom: 24 },
  panelChoice: { width: '100%', padding: 20, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEEAF8', marginBottom: 14 },
  panelChoiceText: { fontSize: 18, fontWeight: '900', textAlign: 'center', color: '#6C3DEB' },
  panelSwitchButton: { position: 'absolute', top: 48, right: 12, zIndex: 999, elevation: 10, backgroundColor: '#6C3DEB', borderRadius: 22, paddingVertical: 10, paddingHorizontal: 14 },
  panelSwitchText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12 },
  yuklemeEkrani: {
    flex: 1,
    backgroundColor: '#FFF7E8',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    paddingHorizontal: 28,
  },

  cloudLeft: {
    position: 'absolute',
    left: -70,
    top: 90,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(177, 222, 255, 0.42)',
  },

  cloudRight: {
    position: 'absolute',
    right: -80,
    bottom: 120,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(255, 203, 164, 0.38)',
  },

  sun: {
    position: 'absolute',
    right: 42,
    top: 92,
    fontSize: 46,
    opacity: 0.9,
  },

  starLeft: {
    position: 'absolute',
    left: 34,
    top: 170,
    fontSize: 25,
    opacity: 0.78,
  },

  starRight: {
    position: 'absolute',
    right: 48,
    bottom: 190,
    fontSize: 26,
    opacity: 0.75,
  },

  logoCard: {
    width: 230,
    minHeight: 230,
    borderRadius: 115,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 2,
    borderColor: 'rgba(11,94,173,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B5EAD',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 6,
  },

  logo: {
    fontSize: 72,
    marginBottom: 6,
  },

  customSplash: {
    flex: 1,
    backgroundColor: '#FFF7E8',
  },

  customSplashImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },

  customSplashSpinner: {
    position: 'absolute',
    bottom: 70,
    alignSelf: 'center',
  },

  kresLogoImage: {
    width: 96,
    height: 96,
    borderRadius: 48,
    marginBottom: 6,
  },

  kresLogoYazi: {
    fontSize: 16,
    textAlign: 'center',
    paddingHorizontal: 12,
  },

  logoYazi: {
    fontSize: 30,
    fontWeight: '900',
    color: '#0B5EAD',
    letterSpacing: 2,
  },

  logoAltYazi: {
    marginTop: 8,
    color: '#728197',
    fontSize: 13,
    fontWeight: '800',
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 34,
  },

  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },

  dotBlue: { backgroundColor: '#32A8F2' },
  dotOrange: { backgroundColor: '#FF9F1C' },
  dotGreen: { backgroundColor: '#71C94D' },

  spinner: {
    marginTop: 18,
  },

  loadingText: {
    marginTop: 12,
    color: '#0B5EAD',
    fontSize: 18,
    fontWeight: '900',
  },
});
