const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const { render: renderNotificationText } = require('./notificationTexts');
const { runPaymentReminders } = require('./paymentReminders');

admin.initializeApp();

function arr(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'object') return Object.keys(value).filter((key) => value[key]).map(String);
  return [String(value)];
}

function unique(values = []) {
  return Array.from(new Set(values.filter(Boolean).map(String)));
}

async function resolveUserByAuthUid(db, authUid) {
  if (!authUid) return null;

  const indexSnap = await db.ref(`authKullaniciIndex/${authUid}`).once('value');
  const indexedId = String(indexSnap.val() || '').trim();

  if (indexedId) {
    const indexedSnap = await db.ref(`kullanicilar/${indexedId}`).once('value');
    if (indexedSnap.exists()) {
      const indexedUser = indexedSnap.val() || {};
      if (!indexedUser.authUid || String(indexedUser.authUid) === String(authUid)) {
        return { id: indexedId, user: indexedUser };
      }
    }
  }

  // Index eksik veya eskiyse gerçek Auth UID'si üzerinden kullanıcı kaydını bul.
  const usersSnap = await db.ref('kullanicilar').once('value');
  const users = usersSnap.val() || {};
  const match = Object.entries(users).find(([, user]) =>
    user && String(user.authUid || '') === String(authUid)
  );

  if (!match) return null;

  const [userId, user] = match;
  // Sonraki çağrılarda tarama yapılmaması için eksik/yanlış index'i düzelt.
  await db.ref(`authKullaniciIndex/${authUid}`).set(userId);
  return { id: userId, user };
}

function normalizeRole(role) {
  const value = String(role || '').trim().toLowerCase();
  if (!value) return '';
  if (value === 'admin') return 'yonetici';
  if (value === 'yönetici') return 'yonetici';
  if (value === 'öğretmen') return 'ogretmen';
  if (value === 'teacher') return 'ogretmen';
  if (value === 'parent') return 'veli';
  return value;
}

function roleMatches(userRole, targetRoles = []) {
  const normalizedTargets = targetRoles.map(normalizeRole).filter(Boolean);
  if (!normalizedTargets.length) return false;
  if (normalizedTargets.includes('all') || normalizedTargets.includes('herkes')) return true;
  return normalizedTargets.includes(normalizeRole(userRole));
}

function cleanExpoData(value) {
  if (!value || typeof value !== 'object') return {};

  return Object.entries(value).reduce((acc, [key, item]) => {
    if (item === undefined || item === null) return acc;
    if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
      acc[key] = item;
      return acc;
    }
    acc[key] = JSON.stringify(item);
    return acc;
  }, {});
}

function chunkArray(items = [], size = 90) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function getChildName(child = {}) {
  return `${child.ad || child.adSoyad || child.isim || child.cocukAdi || 'Çocuk'} ${child.soyad || ''}`.trim();
}

function getParentIdsFromChild(child = {}) {
  return unique([
    ...arr(child.veliIds),
    ...arr(child.parentIds),
    ...arr(child.veliler),
    child.veliId,
    child.parentId,
  ]);
}

async function getChild(childId) {
  if (!childId) return {};
  const snap = await admin.database().ref(`cocuklar/${childId}`).once('value');
  return snap.val() || {};
}

async function getParentIdsForChildIds(childIds = []) {
  const ids = unique(childIds);
  if (!ids.length) return [];

  const parentIds = [];
  await Promise.all(ids.map(async (childId) => {
    const child = await getChild(childId);
    parentIds.push(...getParentIdsFromChild(child));
  }));

  return unique(parentIds);
}

async function createNotificationRecord(payload = {}) {
  const data = Object.entries({
    baslik: payload.baslik || payload.title || 'Yumurcak Bildirim',
    mesaj: payload.mesaj || payload.aciklama || '',
    tip: payload.tip || 'genel',
    kresId: payload.kresId || '',
    hedefRol: payload.hedefRol || '',
    hedefRoller: payload.hedefRoller || null,
    hedefUserIds: payload.hedefUserIds || null,
    hedefSinifIds: payload.hedefSinifIds || null,
    hedefCocukIds: payload.hedefCocukIds || null,
    routeName: payload.routeName || '',
    routeParams: payload.routeParams || {},
    createdBy: payload.createdBy || 'cloud-function',
    createdAt: Date.now(),
    serverCreatedAt: admin.database.ServerValue.TIMESTAMP,
    okunduBy: {},
    pushStatus: 'pending',
    source: payload.source || 'cloud-function',
    sourceId: payload.sourceId || '',
    i18nKey: payload.i18nKey || '',
    i18nParams: payload.i18nParams || null,
  }).reduce((acc, [key, value]) => {
    if (value !== undefined && value !== null && value !== '') acc[key] = value;
    return acc;
  }, {});

  const notificationRef = await admin.database().ref('bildirimler').push(data);
  return notificationRef.key;
}

async function notifyChildParents({ childId, fallbackChild = {}, payload = {} }) {
  const child = childId ? await getChild(childId) : fallbackChild;
  const finalChild = Object.keys(child || {}).length ? child : fallbackChild;
  const parentIds = getParentIdsFromChild(finalChild);
  if (!parentIds.length) return null;

  return createNotificationRecord({
    kresId: payload.kresId || finalChild.kresId || '',
    hedefUserIds: parentIds,
    ...payload,
  });
}

async function getTargetPushTokens(payload = {}) {
  const usersSnap = await admin.database().ref('kullanicilar').once('value');
  const users = usersSnap.val() || {};

  const targetUserIds = unique([...arr(payload.hedefUserIds), ...arr(payload.kullaniciIds)]);
  const targetRoles = unique([...arr(payload.hedefRol), ...arr(payload.hedefRoller)]);
  const targetSinifIds = unique([...arr(payload.hedefSinifIds), ...arr(payload.sinifIds)]);
  const creatorId = String(payload.createdBy || '');
  const kresId = String(payload.kresId || '');
  const tokens = [];

  Object.entries(users).forEach(([id, user = {}]) => {
    const userId = String(id);
    const authUid = String(user.authUid || '');
    const userRole = user.rol || '';
    const userKresId = String(user.kresId || '');
    const userSinifId = String(user.sinifId || user.sinif || '');

    if (kresId && userKresId && userKresId !== kresId) return;
    if (creatorId && (creatorId === userId || creatorId === authUid)) return;

    if (targetUserIds.length) {
      const isTargetUser = targetUserIds.includes(userId) || (authUid && targetUserIds.includes(authUid));
      if (!isTargetUser) return;
    } else if (targetRoles.length) {
      if (!roleMatches(userRole, targetRoles)) return;
    } else if (targetSinifIds.length) {
      if (!userSinifId || !targetSinifIds.includes(userSinifId)) return;
    } else {
      return;
    }

    if (targetSinifIds.length && userSinifId && !targetSinifIds.includes(userSinifId)) return;

    const token = user.pushToken || user.expoPushToken || user.notificationToken;
    if (token) tokens.push({ token: String(token), language: user.dil || user.language || '' });
  });

  const seen = new Set();
  return tokens.filter(({ token }) => {
    if (seen.has(token)) return false;
    seen.add(token);
    return token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[');
  });
}

async function sendExpoPushMessages(messages = []) {
  if (!messages.length) return [];

  const results = [];
  const chunks = chunkArray(messages, 90);

  for (const chunk of chunks) {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(chunk),
    });

    const json = await response.json();
    results.push(json);
  }

  return results;
}

exports.sendPushOnNotificationCreate = functions
  .region('europe-west1')
  .database
  .ref('/bildirimler/{notificationId}')
  .onCreate(async (snapshot, context) => {
    const notificationId = context.params.notificationId;
    const payload = snapshot.val() || {};

    if (payload.pushSentAt || payload.pushStatus === 'sent') {
      return null;
    }

    const fallbackTitle = payload.baslik || payload.title || 'Yumurcak Bildirim';
    const fallbackBody = payload.mesaj || payload.aciklama || '';

    if (!fallbackBody) {
      await snapshot.ref.update({
        pushStatus: 'skipped_empty_body',
        pushCheckedAt: admin.database.ServerValue.TIMESTAMP,
      });
      return null;
    }

    const tokens = await getTargetPushTokens(payload);

    if (!tokens.length) {
      await snapshot.ref.update({
        pushStatus: 'no_tokens',
        pushCheckedAt: admin.database.ServerValue.TIMESTAMP,
      });
      return null;
    }

    const data = cleanExpoData({
      notificationId,
      tip: payload.tip || 'genel',
      routeName: payload.routeName || '',
      routeParams: payload.routeParams || {},
    });

    const messages = tokens.map(({ token, language }) => {
      const rendered = payload.i18nKey
        ? renderNotificationText(payload.i18nKey, language, payload.i18nParams || {})
        : null;
      const title = rendered?.title || fallbackTitle;
      const body = rendered?.body || fallbackBody;
      return {
        to: token,
        sound: 'default',
        title,
        body,
        data,
        priority: 'high',
        channelId: 'default',
      };
    });

    try {
      const expoResponses = await sendExpoPushMessages(messages);
      await snapshot.ref.update({
        pushStatus: 'sent',
        pushTokenCount: tokens.length,
        pushSentAt: admin.database.ServerValue.TIMESTAMP,
        pushProvider: 'expo',
        pushResponsePreview: JSON.stringify(expoResponses).slice(0, 1200),
      });
    } catch (error) {
      console.error('Expo push send failed:', error);
      await snapshot.ref.update({
        pushStatus: 'error',
        pushError: String(error && error.message ? error.message : error).slice(0, 500),
        pushCheckedAt: admin.database.ServerValue.TIMESTAMP,
      });
    }

    return null;
  });

exports.createNotificationOnDailyReportCreate = functions
  .region('europe-west1')
  .database
  .ref('/gunlukRaporlar/{reportId}')
  .onCreate(async (snapshot, context) => {
    const reportId = context.params.reportId;
    const report = snapshot.val() || {};
    const childId = report.cocukId || report.childId;
    if (!childId) return null;

    const child = await getChild(childId);
    const parentIds = getParentIdsFromChild(child);
    if (!parentIds.length) return null;

    await createNotificationRecord({
      kresId: report.kresId || child.kresId || '',
      hedefUserIds: parentIds,
      baslik: '📋 Günlük rapor hazır',
      mesaj: `${getChildName(child)} için bugünkü günlük rapor girildi.`,
      i18nKey: 'notification.dailyReport',
      i18nParams: { childName: getChildName(child) },
      tip: 'rapor',
      routeName: 'ParentReports',
      routeParams: { reportId, childId },
      source: 'gunlukRaporlar',
      sourceId: reportId,
      createdBy: report.ogretmenId || report.teacherId || 'cloud-function',
    });

    return null;
  });

exports.createNotificationOnGalleryCreate = functions
  .region('europe-west1')
  .database
  .ref('/galeri/{galleryId}')
  .onCreate(async (snapshot, context) => {
    const galleryId = context.params.galleryId;
    const gallery = snapshot.val() || {};
    const mediaCount = Number(gallery.mediaCount || arr(gallery.mediaItems).length || 1);
    const mediaLabel = mediaCount > 1 ? `${mediaCount} yeni medya` : (gallery.type === 'video' ? 'Yeni video' : 'Yeni fotoğraf');
    const galleryI18nKey = mediaCount > 1 ? 'notification.gallery.multiple' : (gallery.type === 'video' ? 'notification.gallery.video' : 'notification.gallery.photo');
    const title = gallery.aciklama || gallery.hedefAdi || 'Galeri paylaşımı';

    const childIds = unique([
      ...arr(gallery.cocukIds),
      gallery.cocukId,
      gallery.studentId,
    ]);

    if (childIds.length) {
      const parentIds = await getParentIdsForChildIds(childIds);
      if (!parentIds.length) return null;
      await createNotificationRecord({
        kresId: gallery.kresId || '',
        hedefUserIds: parentIds,
        baslik: '🖼️ Galeriye yeni paylaşım',
        mesaj: `${title}: ${mediaLabel} yüklendi.`,
        i18nKey: galleryI18nKey,
        i18nParams: { title, mediaCount },
        tip: 'galeri',
        routeName: 'ParentGallery',
        routeParams: { galleryId },
        source: 'galeri',
        sourceId: galleryId,
        createdBy: gallery.yukleyenId || 'cloud-function',
      });
      return null;
    }

    await createNotificationRecord({
      kresId: gallery.kresId || '',
      hedefRol: 'veli',
      baslik: '🖼️ Galeriye yeni paylaşım',
      mesaj: `${title}: ${mediaLabel} yüklendi.`,
      i18nKey: galleryI18nKey,
      i18nParams: { title, mediaCount },
      tip: 'galeri',
      routeName: 'ParentGallery',
      routeParams: { galleryId },
      source: 'galeri',
      sourceId: galleryId,
      createdBy: gallery.yukleyenId || 'cloud-function',
    });

    return null;
  });

exports.createNotificationOnPollCreate = functions
  .region('europe-west1')
  .database
  .ref('/anketler/{pollId}')
  .onCreate(async (snapshot, context) => {
    const pollId = context.params.pollId;
    const poll = snapshot.val() || {};
    if (poll.aktif === false) return null;

    await createNotificationRecord({
      kresId: poll.kresId || poll.kurumId || '',
      hedefRol: 'veli',
      baslik: '🗳️ Yeni anket',
      mesaj: poll.baslik || poll.title || 'Veliler için yeni bir anket yayınlandı.',
      i18nKey: 'notification.poll',
      i18nParams: { title: poll.baslik || poll.title || 'Veliler için yeni bir anket yayınlandı.' },
      tip: 'anket',
      routeName: 'ParentPolls',
      routeParams: { pollId },
      source: 'anketler',
      sourceId: pollId,
      createdBy: poll.createdBy || 'cloud-function',
    });

    return null;
  });

exports.sendPollAnswerReminders = functions
  .region('europe-west1')
  .pubsub
  .schedule('every 60 minutes')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const REMINDER_DELAY_MS = 24 * 60 * 60 * 1000;

    const [pollsSnap, usersSnap] = await Promise.all([
      admin.database().ref('anketler').once('value'),
      admin.database().ref('kullanicilar').once('value'),
    ]);

    const polls = pollsSnap.val() || {};
    const users = usersSnap.val() || {};
    const now = Date.now();

    const tasks = Object.entries(polls).map(async ([pollId, poll = {}]) => {
      if (poll.aktif === false) return;
      if (poll.hatirlatmaGonderildi) return;

      const createdAt = Number(poll.createdAt || 0);
      if (!createdAt || now - createdAt < REMINDER_DELAY_MS) return;

      const pollKresId = String(poll.kresId || poll.kurumId || '');

      const unansweredIds = [];
      Object.entries(users).forEach(([userId, user = {}]) => {
        if (normalizeRole(user.rol) !== 'veli') return;
        const userKresId = String(user.kresId || '');
        if (pollKresId && userKresId && userKresId !== pollKresId) return;

        const authUid = String(user.authUid || '');
        const answered = !!(poll.cevaplar && (poll.cevaplar[userId] || (authUid && poll.cevaplar[authUid])));
        if (answered) return;

        unansweredIds.push(authUid || userId);
      });

      const targetIds = unique(unansweredIds);

      if (targetIds.length) {
        await createNotificationRecord({
          kresId: pollKresId,
          hedefUserIds: targetIds,
          baslik: '\ud83d\uddf3\ufe0f Anket hat\u0131rlatmas\u0131',
          mesaj: `"${poll.baslik || poll.title || 'Anket'}" anketine hen\u00fcz cevap vermediniz.`,
          i18nKey: 'notification.pollReminder',
          i18nParams: { title: poll.baslik || poll.title || 'Anket' },
          tip: 'anket_hatirlatma',
          routeName: 'ParentPolls',
          routeParams: { pollId },
          source: 'anketler_hatirlatma',
          sourceId: pollId,
          createdBy: 'cloud-function',
        });
      }

      await admin.database().ref(`anketler/${pollId}`).update({
        hatirlatmaGonderildi: true,
        hatirlatmaGonderildiAt: admin.database.ServerValue.TIMESTAMP,
      });
    });

    await Promise.all(tasks);
    return null;
  });

exports.createNotificationOnWeeklyBadgeWrite = functions
  .region('europe-west1')
  .database
  .ref('/haftaninRozetleri/{badgeRecordId}')
  .onWrite(async (change, context) => {
    const badgeRecordId = context.params.badgeRecordId;
    const before = change.before.val() || null;
    const after = change.after.val() || null;
    if (!after || after.aktif === false) return null;

    const beforeUpdatedAt = Number(before && before.updatedAt ? before.updatedAt : 0);
    const afterUpdatedAt = Number(after.updatedAt || 0);
    if (before && beforeUpdatedAt && afterUpdatedAt && beforeUpdatedAt === afterUpdatedAt) return null;

    const childId = after.cocukId;
    if (!childId) return null;

    const child = await getChild(childId);
    const parentIds = getParentIdsFromChild(child);
    if (!parentIds.length) return null;

    const badgeEmoji = after.badgeEmoji || after.rozetEmoji || '🏅';
    const badgeTitle = after.badgeTitle || after.rozetAdi || 'Haftanın Yıldızı';

    await createNotificationRecord({
      kresId: after.kresId || child.kresId || '',
      hedefUserIds: parentIds,
      baslik: `${badgeEmoji} Yeni rozet`,
      mesaj: `${getChildName(child)} bu hafta "${badgeTitle}" rozeti kazandı.`,
      i18nKey: 'notification.badge',
      i18nParams: { childName: getChildName(child), badgeTitle },
      tip: 'rozet',
      routeName: 'ParentBadges',
      routeParams: { badgeRecordId, childId },
      source: 'haftaninRozetleri',
      sourceId: badgeRecordId,
      createdBy: after.ogretmenId || 'cloud-function',
    });

    return null;
  });

exports.createNotificationOnAttendanceWrite = functions
  .region('europe-west1')
  .database
  .ref('/yoklamalar/{attendanceId}')
  .onWrite(async (change, context) => {
    const attendanceId = context.params.attendanceId;
    const before = change.before.val() || null;
    const after = change.after.val() || null;
    if (!after) return null;
    if (before && before.durum === after.durum) return null;

    const childId = after.cocukId || after.childId;
    if (!childId) return null;

    const child = await getChild(childId);
    const durum = String(after.durum || '').toLowerCase();
    const statusLabel = durum === 'gelmedi' ? 'bugün gelmedi olarak işaretlendi.' : durum === 'gec' ? 'bugün geç geldi olarak işaretlendi.' : 'bugün okula geldi olarak işaretlendi.';

    await notifyChildParents({
      childId,
      fallbackChild: child,
      payload: {
        kresId: after.kresId || child.kresId || '',
        baslik: '✅ Yoklama güncellendi',
        mesaj: `${getChildName(child)} ${statusLabel}`,
        i18nKey: durum === 'gelmedi' ? 'notification.attendance.absent' : (durum === 'gec' ? 'notification.attendance.late' : 'notification.attendance.present'),
        i18nParams: { childName: getChildName(child) },
        tip: 'yoklama',
        routeName: 'ParentAttendance',
        routeParams: { attendanceId, childId },
        source: 'yoklamalar',
        sourceId: attendanceId,
        createdBy: after.ogretmenId || 'cloud-function',
      },
    });

    return null;
  });

exports.createNotificationOnMealListCreate = functions
  .region('europe-west1')
  .database
  .ref('/yemekListeleri/{mealId}')
  .onCreate(async (snapshot, context) => {
    const mealId = context.params.mealId;
    const meal = snapshot.val() || {};
    if (meal.aktif === false) return null;

    // FAZ FIX — Aylık toplu yayın (admin veya öğretmen "Yayınla" dediğinde)
    // tek update() çağrısıyla o ayın dolu olan HER günü için ayrı bir kayıt
    // oluşturuyor. Bu da bu onCreate tetikleyicisinin gün sayısı kadar
    // (örn. 10 gün doluysa 10 kez) çalışıp aynı sayıda bildirim atmasına
    // sebep oluyordu. "admin_aylik" kaynaklı kayıtlar için bildirimi burada
    // atlıyoruz; o durumda tek bildirim zaten yayınlayan ekranın kendisi
    // (AdminMonthlyMealScreen / TeacherMealsScreen) tarafından bir kez
    // gönderiliyor. Tekil (örn. öğretmenin günlük girdiği) kayıtlar için
    // bu tetikleyici olduğu gibi çalışmaya devam eder.
    if (meal.kaynak === 'admin_aylik' || meal.kaynak === 'ogretmen_aylik') return null;

    const title = meal.baslik || (meal.ayKey ? `${meal.ayKey} yemek listesi` : 'Yemek listesi');
    await createNotificationRecord({
      kresId: meal.kresId || '',
      hedefRol: 'veli',
      baslik: '🍽️ Yemek listesi güncellendi',
      mesaj: `${title} yayınlandı.`,
      i18nKey: 'notification.meal',
      i18nParams: { title },
      tip: 'yemek',
      routeName: 'ParentMeals',
      routeParams: { mealId, ayKey: meal.ayKey || '' },
      source: 'yemekListeleri',
      sourceId: mealId,
      createdBy: meal.olusturanId || 'cloud-function',
    });

    return null;
  });

exports.createNotificationOnMedicalWrite = functions
  .region('europe-west1')
  .database
  .ref('/medikalBilgiler/{childId}')
  .onWrite(async (change, context) => {
    const childId = context.params.childId;
    const before = change.before.val() || null;
    const after = change.after.val() || null;
    if (!after) return null;
    if (before && JSON.stringify(before) === JSON.stringify(after)) return null;

    const child = await getChild(childId);
    const parentIds = getParentIdsFromChild(child);
    if (!parentIds.length) return null;

    const updater = after.guncelleyenVeliId || after.guncelleyenId || after.updatedBy || '';
    await createNotificationRecord({
      kresId: after.kresId || child.kresId || '',
      hedefRol: ['yonetici', 'ogretmen'],
      baslik: '🩺 Medikal bilgi güncellendi',
      mesaj: `${getChildName(child)} için medikal bilgiler güncellendi.`,
      i18nKey: 'notification.medical',
      i18nParams: { childName: getChildName(child) },
      tip: 'medikal',
      routeName: 'TeacherMedical',
      routeParams: { childId },
      source: 'medikalBilgiler',
      sourceId: childId,
      createdBy: updater || 'cloud-function',
    });

    return null;
  });

exports.createNotificationOnPhysicalDevelopmentCreate = functions
  .region('europe-west1')
  .database
  .ref('/fizikselGelisim/{recordId}')
  .onCreate(async (snapshot, context) => {
    const recordId = context.params.recordId;
    const record = snapshot.val() || {};
    const childId = record.cocukId || record.childId;
    if (!childId) return null;

    const child = await getChild(childId);
    await notifyChildParents({
      childId,
      fallbackChild: child,
      payload: {
        kresId: record.kresId || child.kresId || '',
        baslik: '📈 Gelişim kaydı eklendi',
        mesaj: `${getChildName(child)} için yeni fiziksel gelişim ölçümü kaydedildi.`,
        i18nKey: 'notification.development',
        i18nParams: { childName: getChildName(child) },
        tip: 'gelisim',
        routeName: 'ParentDevelopment',
        routeParams: { recordId, childId },
        source: 'fizikselGelisim',
        sourceId: recordId,
        createdBy: record.ogretmenId || 'cloud-function',
      },
    });

    return null;
  });

exports.createNotificationOnAdaptationWrite = functions
  .region('europe-west1')
  .database
  .ref('/uyumKayitlari/{adaptationId}')
  .onWrite(async (change, context) => {
    const adaptationId = context.params.adaptationId;
    const before = change.before.val() || null;
    const after = change.after.val() || null;
    if (!after) return null;

    const beforeUpdatedAt = Number(before && before.updatedAt ? before.updatedAt : 0);
    const afterUpdatedAt = Number(after.updatedAt || 0);
    if (before && beforeUpdatedAt && afterUpdatedAt && beforeUpdatedAt === afterUpdatedAt) return null;

    const childId = after.cocukId || after.childId;
    if (!childId) return null;

    const child = await getChild(childId);
    const hasScore = Number.isFinite(Number(after.skor));
    await notifyChildParents({
      childId,
      fallbackChild: child,
      payload: {
        kresId: after.kresId || child.kresId || '',
        baslik: '🌱 Uyum takibi güncellendi',
        mesaj: `${getChildName(child)} için bugünkü uyum kaydı girildi.${hasScore ? ` Skor: ${after.skor}/100.` : ''}`,
        i18nKey: hasScore ? 'notification.adaptation.score' : 'notification.adaptation',
        i18nParams: hasScore ? { childName: getChildName(child), score: after.skor } : { childName: getChildName(child) },
        tip: 'uyum',
        routeName: 'ParentUyum',
        routeParams: { adaptationId, childId },
        source: 'uyumKayitlari',
        sourceId: adaptationId,
        createdBy: after.kaydedenId || 'cloud-function',
      },
    });

    return null;
  });

// ============================================================
// FAZ 7 — Etkinlik Kütüphanesi: merkezi, anonim etkinlik havuzu
//
// `dersProgramlari` (Aylık Ders Programı / Etkinlik Kartı) her gün için
// bir `etkinlik` metni tutuyor. Bu metin değiştiğinde (yeni girildiğinde
// veya düzenlendiğinde) `etkinlikHavuzu` node'undaki ilgili anonim kaydı
// güncelliyoruz: toplam kullanım sayısı, farklı kreş sayısı, son kullanım.
//
// Anonimlik: `etkinlikHavuzu`'na okul adı/öğretmen adı/çocuk/sınıf bilgisi
// YAZILMIYOR. Hangi kreşlerin bu etkinliği kullandığını saymak için gereken
// kreşId listesi ayrı bir node'da (`_etkinlikHavuzuMeta`) tutuluyor; bu node
// database.rules.json'da hem client read hem write için kapalı — sadece bu
// fonksiyon (Admin SDK, kuralları by-pass eder) erişebiliyor.
//
// `etkinlikHavuzu`'na client YAZAMAZ (rules: ".write": false) — havuzdaki
// tüm güncellemeler sadece bu fonksiyon üzerinden, sunucu tarafında olur.
// ============================================================

function normalizeActivityName(name) {
  return String(name || '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyActivityName(name) {
  const normalized = normalizeActivityName(name);
  if (!normalized) return '';
  return normalized.replace(/\s+/g, '-').slice(0, 120);
}

// `ogunler.{key}` üç şekilde gelebilir: aylık liste artık bir DİZİ (çoklu
// yemek chip'i), öğretmenin günlük ekranı ise `{ text, fotoUrl, ... }`
// objesi — bkz. src/components/MealTodayCard.js içindeki `getMealText`.
// Bu fonksiyon hepsini tek bir düz metin dizisine indirger.
function extractMealList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  const trimmed = String(value.text || value.aciklama || '').trim();
  return trimmed ? [trimmed] : [];
}

exports.updateActivityPoolOnScheduleWrite = functions
  .region('europe-west1')
  .database
  .ref('/dersProgramlari/{recordId}')
  .onWrite(async (change, context) => {
    const before = change.before.exists() ? change.before.val() : null;
    const after = change.after.exists() ? change.after.val() : null;

    if (!after) return null; // silme — havuzdan düşürmüyoruz, MVP kapsamı dışı
    if (after.aktif === false) return null;

    // FAZ — Çoklu Etkinlik Girişi: bir gün artık TEK etkinlik değil,
    // `etkinlikler` dizisi (her biri kendi kategori/tema/kazanımlarıyla).
    const afterItems = Array.isArray(after.etkinlikler) ? after.etkinlikler : [];
    if (afterItems.length === 0) return null;

    const beforeItems = before && Array.isArray(before.etkinlikler) ? before.etkinlikler : [];
    // Aynı (isim+kategori) zaten kayıtlıysa (örn. sadece açıklama düzenlendiyse)
    // tekrar saymıyoruz — çift sayım riskini önlüyor.
    const beforeKeySet = new Set(
      beforeItems
        .filter((item) => item && String(item.etkinlik || '').trim())
        .map((item) => `${normalizeActivityName(item.etkinlik)}|${item.kategori || 'diger'}`)
    );

    const kresId = after.kresId || '';

    let yasGrubu = 'Genel';
    if (after.sinifId) {
      try {
        const sinifSnap = await admin.database().ref(`siniflar/${after.sinifId}/yasGrubu`).once('value');
        yasGrubu = sinifSnap.val() || 'Genel';
      } catch (err) {
        console.error('yasGrubu okunamadı', err);
      }
    }

    const now = Date.now();

    for (const item of afterItems) {
      const activityName = String(item?.etkinlik || '').trim();
      if (!activityName) continue;

      const afterKategori = item.kategori || 'diger';
      const key = `${normalizeActivityName(activityName)}|${afterKategori}`;
      if (before && beforeKeySet.has(key)) continue; // değişmemiş, tekrar sayma

      const slug = slugifyActivityName(activityName);
      if (!slug) continue;

      const tema = item.tema || null;
      const adNormalized = normalizeActivityName(activityName);
      const poolRef = admin.database().ref(`etkinlikHavuzu/${slug}`);
      const metaRef = admin.database().ref(`_etkinlikHavuzuMeta/${slug}`);

      // Toplam kullanım sayısını atomik artırıyoruz (transaction — eşzamanlı
      // yazmalarda kayıp sayım olmaması için).
      await poolRef.transaction((current) => {
        if (!current) {
          return {
            ad: activityName,
            adNormalized,
            yasGrubu,
            kategori: afterKategori,
            tema,
            toplamKullanim: 1,
            kresSayisi: 0, // aşağıda metaRef'ten hesaplanıp güncellenecek
            sonKullanim: now,
            createdAt: now,
            updatedAt: now,
          };
        }
        return {
          ...current,
          ad: activityName,
          adNormalized,
          yasGrubu,
          kategori: afterKategori,
          tema,
          toplamKullanim: (current.toplamKullanim || 0) + 1,
          sonKullanim: now,
          updatedAt: now,
        };
      });

      // Farklı kreş sayısı: kresId'yi gizli meta node'una işleyip, oradaki
      // anahtar sayısını herkese açık havuz kaydına yazıyoruz.
      if (kresId) {
        await metaRef.child('kresIdler').child(kresId).set(true);
        const metaSnap = await metaRef.child('kresIdler').once('value');
        const kresSayisi = metaSnap.exists() ? Object.keys(metaSnap.val()).length : 0;
        await poolRef.child('kresSayisi').set(kresSayisi);
      }
    }

    return null;
  });

// ============================================================
// FAZ 8 — Hazır Yemek Önerileri: merkezi, anonim yemek havuzu
//
// `yemekListeleri` kaydındaki `ogunler.{kahvalti|ogle|araOgun}` metinleri
// değiştiğinde ilgili öğün türü için `yemekHavuzu`'ndaki anonim kaydı
// güncelliyoruz. Aynı anonimlik/güvenlik deseni etkinlik havuzuyla BİREBİR
// AYNI: `yemekHavuzu`'na client yazamaz, kreş sayımı için gereken kresId
// listesi ayrı, tamamen gizli bir node'da (`_yemekHavuzuMeta`) tutuluyor.
//
// Aynı metin farklı öğün türlerinde ayrı kayıt olsun diye (örn. "Mercimek
// Çorbası" kahvaltıda değil öğlede önerilsin) node anahtarı `{ogun}__{slug}`
// şeklinde öğün türüyle namespace'leniyor. Arama da (bkz. mealLibrary.js)
// `searchKey = "{ogun}|{metinNormalized}"` alanı üzerinden tek bir index'le
// hem öğün türüne hem metne göre filtreleyebiliyor (RTDB tek seferde sadece
// bir alana orderByChild yapabildiği için bu birleşik anahtar hilesi gerekti).
// ============================================================

exports.updateMealPoolOnMealWrite = functions
  .region('europe-west1')
  .database
  .ref('/yemekListeleri/{recordId}')
  .onWrite(async (change, context) => {
    const before = change.before.exists() ? change.before.val() : null;
    const after = change.after.exists() ? change.after.val() : null;

    if (!after) return null;
    if (after.aktif === false) return null;

    const ogunlerAfter = after.ogunler || {};
    const ogunlerBefore = before ? (before.ogunler || {}) : {};
    const kresId = after.kresId || '';
    const now = Date.now();

    const oguns = ['kahvalti', 'ogle', 'araOgun', 'ikindi'];

    for (const ogun of oguns) {
      // FAZ — Çoklu Yemek Girişi: aylık liste artık öğün başına DİZİ
      // (öğretmenin günlük ekranı hâlâ tekil obje yazabiliyor — extractMealList
      // ikisini de tek bir metin dizisine indirger). Her yemek AYRI sayılır;
      // sadece bu yazımda YENİ eklenen yemekler havuzda artırılır — listede
      // zaten duran bir yemek her kayıtta tekrar sayılmasın diye.
      const afterList = extractMealList(ogunlerAfter[ogun]);
      if (afterList.length === 0) continue;

      const beforeList = extractMealList(ogunlerBefore[ogun]);
      const beforeSet = new Set(beforeList.map((item) => normalizeActivityName(item)));

      for (const metin of afterList) {
        const metinNormalized = normalizeActivityName(metin);
        if (before && beforeSet.has(metinNormalized)) continue; // zaten listedeydi, tekrar sayma

        const slug = slugifyActivityName(metin);
        if (!slug) continue;

        const poolKey = `${ogun}__${slug}`;
        const searchKey = `${ogun}|${metinNormalized}`;
        const poolRef = admin.database().ref(`yemekHavuzu/${poolKey}`);
        const metaRef = admin.database().ref(`_yemekHavuzuMeta/${poolKey}`);

        await poolRef.transaction((current) => {
          if (!current) {
            return {
              metin,
              metinNormalized,
              ogun,
              searchKey,
              toplamKullanim: 1,
              kresSayisi: 0,
              sonKullanim: now,
              createdAt: now,
              updatedAt: now,
            };
          }
          return {
            ...current,
            metin,
            metinNormalized,
            ogun,
            searchKey,
            toplamKullanim: (current.toplamKullanim || 0) + 1,
            sonKullanim: now,
            updatedAt: now,
          };
        });

        if (kresId) {
          await metaRef.child('kresIdler').child(kresId).set(true);
          const metaSnap = await metaRef.child('kresIdler').once('value');
          const kresSayisi = metaSnap.exists() ? Object.keys(metaSnap.val()).length : 0;
          await poolRef.child('kresSayisi').set(kresSayisi);
        }
      }
    }

    return null;
  });

// ============================================================
// FAZ 8 — Duyuru ve Etkinlik bildirimleri
// `duyurular` ve `etkinlikler` node'larını dinleyen trigger hiç
// yoktu, bu yüzden öğretmen/admin panelinden oluşturulan duyuru
// ve etkinlikler veliye bildirim olarak gitmiyordu.
//
// ÖNEMLİ: veli kaydında (`kullanicilar/{id}`) sinifId alanı YOK.
// Sınıf bilgisi sadece `cocuklar/{id}.sinifId` üzerinde tutuluyor,
// veli oraya `veliIds` üzerinden bağlı. Bu yüzden sınıf bazlı
// hedeflemede önce sınıftaki çocukları çekip oradan veli id'lerine
// iniyoruz (aşağıdaki `getParentIdsForSiniflar` bunu yapıyor).
// ============================================================

async function getParentIdsForSiniflar(sinifIds = [], kresId = '') {
  const ids = unique(sinifIds);
  if (!ids.length) return [];

  const childrenSnap = await admin.database().ref('cocuklar').once('value');
  const children = childrenSnap.val() || {};
  const parentIds = [];

  Object.values(children).forEach((child = {}) => {
    if (kresId && child.kresId && String(child.kresId) !== String(kresId)) return;
    const childSinifId = String(child.sinifId || '');
    if (!childSinifId || !ids.includes(childSinifId)) return;
    parentIds.push(...getParentIdsFromChild(child));
  });

  return unique(parentIds);
}

function getAnnouncementRecipients(announcementId, announcement, users, children, classes) {
  const kresId = String(announcement.kresId || '');
  const targetRole = String(announcement.targetRole || announcement.hedefRol || announcement.hedefTipi || 'all').toLowerCase();
  const classIds = unique([...arr(announcement.sinifIds), announcement.sinifId, announcement.classId].filter(Boolean).map(String));
  const classScoped = classIds.length > 0 || targetRole === 'sinif';
  const recipients = new Map();
  const addUser = (userId, user, role, className = '') => {
    if (!userId || !user || (user.kresId && String(user.kresId) !== kresId)) return;
    const name = [user.ad, user.soyad].filter(Boolean).join(' ').trim() || user.adSoyad || user.kullaniciAdi || user.email || 'Kullanıcı';
    recipients.set(String(userId), { userId: String(userId), adSoyad: String(name), rol: role, sinif: className || '' });
  };
  const classDataList = classIds.map((id) => classes[id] || {});
  const classNames = classDataList.map((item) => item.ad).filter(Boolean).join(', ');
  const classTeacherIds = unique(classDataList.flatMap((item) => [...arr(item.ogretmenIds), item.ogretmenId]));
  const includeParents = targetRole === 'all' || targetRole === 'veli' || targetRole === 'sinif';
  const includeTeachers = targetRole === 'all' || targetRole === 'ogretmen' || classScoped;
  if (includeParents) {
    Object.entries(children || {}).forEach(([childId, child = {}]) => {
      if (String(child.kresId || '') !== kresId) return;
      if (classScoped && !classIds.includes(String(child.sinifId || ''))) return;
      getParentIdsFromChild(child).forEach((parentId) => addUser(parentId, users[parentId], 'veli', classNames));
    });
  }
  if (includeTeachers) {
    Object.entries(users || {}).forEach(([userId, user = {}]) => {
      if (normalizeRole(user.rol) !== 'ogretmen') return;
      if (classScoped && !classTeacherIds.includes(String(userId))) return;
      addUser(userId, user, 'ogretmen', classNames);
    });
    classTeacherIds.forEach((teacherId) => addUser(teacherId, users[teacherId], 'ogretmen', classNames));
  }
  return Array.from(recipients.values());
}

async function getAnnouncementAudience(db, announcementId, announcement) {
  const kresId = String(announcement.kresId || '');
  const [usersSnap, childrenSnap, classesSnap] = await Promise.all([
    db.ref('kullanicilar').orderByChild('kresId').equalTo(kresId).once('value'),
    db.ref('cocuklar').orderByChild('kresId').equalTo(kresId).once('value'),
    db.ref('siniflar').orderByChild('kresId').equalTo(kresId).once('value'),
  ]);
  return getAnnouncementRecipients(announcementId, announcement, usersSnap.val() || {}, childrenSnap.val() || {}, classesSnap.val() || {});
}

async function getOrCreateAnnouncementAudience(db, announcementId, announcement) {
  const targetRef = db.ref(`duyuruHedefleri/${announcementId}`);
  const existingSnap = await targetRef.child('users').once('value');
  if (existingSnap.exists()) return Object.values(existingSnap.val() || {});

  const audience = await getAnnouncementAudience(db, announcementId, announcement);
  const updates = {
    [`duyuruHedefleri/${announcementId}/meta`]: {
      kresId: String(announcement.kresId || ''),
      hedeflenen: audience.length,
      createdAt: Number(announcement.createdAt || Date.now()),
    },
  };
  audience.forEach((person) => {
    updates[`duyuruHedefleri/${announcementId}/users/${person.userId}`] = person;
  });
  await db.ref().update(updates);
  return audience;
}

exports.markAnnouncementViewed = functions.region('europe-west1').https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Giriş yapmalısınız.');
  const announcementId = String(data && data.announcementId || '').trim();
  if (!announcementId) throw new functions.https.HttpsError('invalid-argument', 'Duyuru kimliği gerekli.');
  const db = admin.database();
  const resolvedUser = await resolveUserByAuthUid(db, context.auth.uid);
  const userId = resolvedUser && resolvedUser.id;
  if (!resolvedUser) throw new functions.https.HttpsError('permission-denied', 'Oturum hesabınız uygulama kullanıcı kaydıyla eşleştirilemedi.');
  const announcementSnap = await db.ref(`duyurular/${announcementId}`).once('value');
  if (!announcementSnap.exists()) throw new functions.https.HttpsError('not-found', 'Duyuru bulunamadı.');
  const user = resolvedUser.user || {};
  const announcement = announcementSnap.val() || {};
  if (announcement.aktif === false || String(user.kresId || '') !== String(announcement.kresId || '')) throw new functions.https.HttpsError('permission-denied', 'Bu duyuruya erişim yetkiniz yok.');
  const role = normalizeRole(user.rol);
  if (!['veli', 'ogretmen'].includes(role)) throw new functions.https.HttpsError('permission-denied', 'Bu işlem yalnızca veli ve öğretmen hesapları içindir.');
  const audience = await getOrCreateAnnouncementAudience(db, announcementId, announcement);
  const recipient = audience.find((item) => item.userId === userId);
  if (!recipient) throw new functions.https.HttpsError('permission-denied', 'Bu duyuru hedef kitlenizde değil.');
  const viewRef = db.ref(`duyuruGoruntulemeleri/${announcementId}/${userId}`);
  const result = await viewRef.transaction((current) => current || { announcementId, kresId: String(user.kresId || ''), userId, adSoyad: recipient.adSoyad, rol: role, sinif: recipient.sinif || '', gorulduAt: Date.now() });
  return { success: true, alreadyViewed: !result.committed, gorulduAt: result.snapshot.val() && result.snapshot.val().gorulduAt };
});

exports.getAnnouncementReadStats = functions.region('europe-west1').https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Giriş yapmalısınız.');
  const announcementId = String(data && data.announcementId || '').trim();
  if (!announcementId) throw new functions.https.HttpsError('invalid-argument', 'Duyuru kimliği gerekli.');
  const db = admin.database();
  const resolvedCaller = await resolveUserByAuthUid(db, context.auth.uid);
  const callerId = resolvedCaller && resolvedCaller.id;
  const caller = resolvedCaller && resolvedCaller.user;
  const callerRole = caller ? normalizeRole(caller.rol) : '';
  if (!caller) {
    console.error('[getAnnouncementReadStats] Kullanıcı eşleşmedi', {
      authUid: context.auth.uid,
      resolvedCallerId: callerId || null,
    });
    throw new functions.https.HttpsError('permission-denied', 'Oturum hesabınız kullanıcı kaydıyla eşleşmedi. Lütfen tekrar giriş yapın.');
  }
  if (!['yonetici', 'superadmin', 'ogretmen'].includes(callerRole)) {
    console.error('[getAnnouncementReadStats] Rol yetkisiz', {
      authUid: context.auth.uid,
      resolvedCallerId: callerId || null,
      role: caller.rol || null,
      normalizedRole: callerRole,
    });
    throw new functions.https.HttpsError('permission-denied', 'Hesap rolünüz duyuru istatistiklerini görüntüleme yetkisine sahip değil.');
  }
  const announcementSnap = await db.ref(`duyurular/${announcementId}`).once('value');
  if (!announcementSnap.exists()) throw new functions.https.HttpsError('not-found', 'Duyuru bulunamadı.');
  const announcement = announcementSnap.val() || {};
  const kresId = String(announcement.kresId || '');
  if (callerRole !== 'superadmin' && String(caller.kresId || '') !== kresId) throw new functions.https.HttpsError('permission-denied', 'Bu kurumun duyurusuna erişim yetkiniz yok.');
  if (callerRole === 'ogretmen') {
    const classIds = unique([...arr(announcement.sinifIds), announcement.sinifId, announcement.classId].filter(Boolean).map(String));
    if (!classIds.length) throw new functions.https.HttpsError('permission-denied', 'Öğretmenler yalnızca kendi sınıflarına ait duyuruların görüntülenme bilgisini görebilir.');
    const classesSnap = await db.ref('siniflar').orderByChild('kresId').equalTo(kresId).once('value');
    const assignedClassIds = [];
    classesSnap.forEach((child) => {
      const cls = child.val() || {};
      const teacherIds = unique([...arr(cls.ogretmenIds), cls.ogretmenId].map(String));
      if (teacherIds.includes(callerId)) assignedClassIds.push(String(child.key));
    });
    if (!classIds.some((id) => assignedClassIds.includes(id))) throw new functions.https.HttpsError('permission-denied', 'Bu duyuru kendi sınıfınıza ait değil.');
  }
  const [audience, viewsSnap] = await Promise.all([getOrCreateAnnouncementAudience(db, announcementId, announcement), db.ref(`duyuruGoruntulemeleri/${announcementId}`).once('value')]);
  const views = viewsSnap.val() || {};
  const recipients = audience.map((person) => ({ ...person, gorulduAt: views[person.userId] && views[person.userId].gorulduAt ? Number(views[person.userId].gorulduAt) : null, goruldu: !!(views[person.userId] && views[person.userId].gorulduAt) }))
    .sort((a, b) => Number(!!b.goruldu) - Number(!!a.goruldu) || a.adSoyad.localeCompare(b.adSoyad, 'tr'));
  const visibleRecipients = callerRole === 'ogretmen' ? recipients.filter((item) => item.rol === 'veli') : recipients;
  return { announcementId, hedeflenen: visibleRecipients.length, goruntulenen: visibleRecipients.filter((item) => item.goruldu).length, goruntulenmeyen: visibleRecipients.filter((item) => !item.goruldu).length, recipients: visibleRecipients };
});

// Kurum bazlı uygulama açılışı ve aktif kullanım özeti.
// Ham kullanım loglarını istemciye açmadan Admin SDK ile kurum kapsamında toplar.
exports.getInstitutionAppUsageStats = functions.region('europe-west1').https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Giriş yapmalısınız.');

  const db = admin.database();
  const resolved = await resolveUserByAuthUid(db, context.auth.uid);
  if (!resolved || !resolved.user) {
    throw new functions.https.HttpsError('permission-denied', 'Kullanıcı hesabınız doğrulanamadı.');
  }

  const caller = resolved.user;
  const role = normalizeRole(caller.rol);
  if (!['yonetici', 'superadmin'].includes(role)) {
    throw new functions.https.HttpsError('permission-denied', 'Bu raporu görüntüleme yetkiniz yok.');
  }

  const requestedKresId = String(data && data.kresId || '').trim();
  const kresId = role === 'superadmin' ? (requestedKresId || String(caller.kresId || '')) : String(caller.kresId || '');
  if (!kresId) throw new functions.https.HttpsError('invalid-argument', 'Kurum bilgisi bulunamadı.');
  if (role !== 'superadmin' && requestedKresId && requestedKresId !== kresId) {
    throw new functions.https.HttpsError('permission-denied', 'Başka bir kurumun kullanım verilerine erişemezsiniz.');
  }

  const now = Date.now();
  // Türkiye yerel gün başlangıcı (UTC+3).
  const turkeyNow = new Date(now + 3 * 60 * 60 * 1000);
  turkeyNow.setUTCHours(0, 0, 0, 0);
  const todayStart = turkeyNow.getTime() - 3 * 60 * 60 * 1000;
  const sevenDaysStart = now - 7 * 24 * 60 * 60 * 1000;
  const thirtyDaysStart = now - 30 * 24 * 60 * 60 * 1000;

  const [logsSnap, usersSnap] = await Promise.all([
    db.ref('hataLoglari/kullanimLoglari').orderByChild('kresId').equalTo(kresId).once('value'),
    db.ref('kullanicilar').orderByChild('kresId').equalTo(kresId).once('value'),
  ]);

  let totalActiveUsers = 0;
  usersSnap.forEach((child) => {
    const user = child.val() || {};
    if (user.aktif !== false && ['veli', 'ogretmen'].includes(normalizeRole(user.rol))) totalActiveUsers += 1;
  });

  const periods = {
    daily: { start: todayStart, opens: 0, userIds: new Set() },
    sevenDays: { start: sevenDaysStart, opens: 0, userIds: new Set() },
    thirtyDays: { start: thirtyDaysStart, opens: 0, userIds: new Set() },
  };

  logsSnap.forEach((child) => {
    const log = child.val() || {};
    if (log.action !== 'app_open') return;
    const time = Number(log.timestamp || 0);
    const userId = String(log.kullaniciId || '');
    if (!time || !userId || time > now || !['veli', 'ogretmen'].includes(normalizeRole(log.rol))) return;
    Object.values(periods).forEach((period) => {
      if (time >= period.start) {
        period.opens += 1;
        period.userIds.add(userId);
      }
    });
  });

  const summarize = (period) => {
    const uniqueUsers = period.userIds.size;
    return {
      opens: period.opens,
      uniqueUsers,
      totalUsers: totalActiveUsers,
      rate: totalActiveUsers ? Math.round((uniqueUsers / totalActiveUsers) * 100) : 0,
    };
  };

  return {
    kresId,
    generatedAt: now,
    daily: summarize(periods.daily),
    sevenDays: summarize(periods.sevenDays),
    thirtyDays: summarize(periods.thirtyDays),
  };
});

exports.createNotificationOnAnnouncementCreate = functions
  .region('europe-west1')
  .database
  .ref('/duyurular/{announcementId}')
  .onCreate(async (snapshot, context) => {
    const announcementId = context.params.announcementId;
    const announcement = snapshot.val() || {};
    if (announcement.aktif === false) return null;

    const title = announcement.baslik || announcement.title || 'Yeni duyuru';
    const body = announcement.icerik || announcement.message || '';
    if (!body) return null;

    const audience = await getOrCreateAnnouncementAudience(admin.database(), announcementId, announcement);
    const parentIds = audience.filter((person) => person.rol === 'veli').map((person) => person.userId);
    if (parentIds.length) {
      await createNotificationRecord({
        kresId: announcement.kresId || '',
        hedefUserIds: parentIds,
        baslik: `📢 ${title}`,
        mesaj: body,
        tip: 'duyuru',
        routeName: 'ParentAnnouncements',
        routeParams: { announcementId },
        source: 'duyurular',
        sourceId: announcementId,
        createdBy: announcement.olusturanId || 'cloud-function',
      });
    }

    return null;
  });

exports.cleanupAnnouncementTrackingOnDelete = functions
  .region('europe-west1')
  .database
  .ref('/duyurular/{announcementId}')
  .onDelete(async (snapshot, context) => {
    const announcementId = context.params.announcementId;
    await admin.database().ref().update({
      [`duyuruHedefleri/${announcementId}`]: null,
      [`duyuruGoruntulemeleri/${announcementId}`]: null,
    });
    return null;
  });

exports.createNotificationOnEventCreate = functions
  .region('europe-west1')
  .database
  .ref('/etkinlikler/{eventId}')
  .onCreate(async (snapshot, context) => {
    const eventId = context.params.eventId;
    const event = snapshot.val() || {};
    if (event.aktif === false) return null;

    const title = event.baslik || event.title || 'Yeni etkinlik';
    const dateLabel = event.tarih ? ` (${event.tarih})` : '';

    const sinifIds = unique([...arr(event.sinifIds), event.sinifId]);
    let hedefUserIds;
    if (sinifIds.length) {
      hedefUserIds = await getParentIdsForSiniflar(sinifIds, event.kresId);
      if (!hedefUserIds.length) return null;
    }

    await createNotificationRecord({
      kresId: event.kresId || '',
      hedefUserIds,
      hedefRol: hedefUserIds ? undefined : 'veli',
      baslik: `🎉 ${title}`,
      mesaj: `Yeni bir etkinlik eklendi${dateLabel}.`,
      i18nKey: 'notification.event',
      i18nParams: { title, dateLabel },
      tip: 'etkinlik',
      routeName: 'ParentEvents',
      routeParams: { eventId },
      source: 'etkinlikler',
      sourceId: eventId,
      createdBy: event.olusturanId || 'cloud-function',
    });

    return null;
  });

// ============================================================
// FAZ 9 — Doğum günü bildirimi (madde 6)
// Sistemde doğum günü için hiç bildirim yoktu; TeacherBirthdaysScreen
// sadece pasif bir liste gösteriyordu, kimseye otomatik haber gitmiyordu.
// Her gün sabah 08:00'de (Türkiye saati) çalışıp bugün doğum günü olan
// çocukları bulur; hem velisine hem sınıfının öğretmenine bildirim atar.
// ============================================================

function parseBirthDateForCheck(value) {
  if (!value) return null;
  const raw = String(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const tr = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (tr) return new Date(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]));
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

exports.checkBirthdaysDaily = functions
  .region('europe-west1')
  .pubsub
  .schedule('every day 08:00')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const childrenSnap = await admin.database().ref('cocuklar').once('value');
    const children = childrenSnap.val() || {};

    const today = new Date();
    const todayMonth = today.getMonth();
    const todayDate = today.getDate();

    const tasks = Object.entries(children).map(async ([childId, child = {}]) => {
      const birthValue = child.dogumTarihi || child.dogumGunu || child.birthDate;
      const birth = parseBirthDateForCheck(birthValue);
      if (!birth) return;
      if (birth.getMonth() !== todayMonth || birth.getDate() !== todayDate) return;

      const childName = getChildName(child);
      const age = today.getFullYear() - birth.getFullYear();

      // Veliye bildirim
      const parentIds = getParentIdsFromChild(child);
      if (parentIds.length) {
        await createNotificationRecord({
          kresId: child.kresId || '',
          hedefUserIds: parentIds,
          baslik: '🎂 Doğum günü kutlu olsun!',
          mesaj: `${childName} bugün ${age} yaşına giriyor! 🎉`,
          i18nKey: 'notification.birthday.parent',
          i18nParams: { childName, age },
          tip: 'dogumgunu',
          routeName: 'ParentSummary',
          source: 'dogumgunu',
          sourceId: childId,
          createdBy: 'cloud-function',
        });
      }

      // Sınıf öğretmenine bildirim
      if (child.sinifId) {
        await createNotificationRecord({
          kresId: child.kresId || '',
          hedefRoller: ['ogretmen'],
          hedefSinifIds: [child.sinifId],
          baslik: '🎂 Sınıfınızda doğum günü var',
          mesaj: `${childName} bugün doğum günü kutluyor (${age} yaşında).`,
          i18nKey: 'notification.birthday.teacher',
          i18nParams: { childName },
          tip: 'dogumgunu',
          routeName: 'TeacherBirthdays',
          source: 'dogumgunu',
          sourceId: childId,
          createdBy: 'cloud-function',
        });
      }
    });

    await Promise.all(tasks);
    return null;
  });

// ============================================================
// Manuel/Grace-Period Abonelik — Gecikme Bildirimleri
// subscriptionStatus.js'deki mantıkla birebir uyumlu: süre bitince
// erişim hemen kesilmez (grace_period), sadece süperadminin elle
// bastığı erisimKisitli=true erişimi keser. Bu fonksiyon süresi geçmiş
// ama henüz kısıtlanmamış kurumlara kademeli hatırlatma gönderir:
// 0. gün, 3. gün, 7. gün ve sonrasında her 7 günde bir. 7. günde ayrıca
// süperadmine "incele" bildirimi düşer. Aynı gün için tekrar tekrar
// bildirim gitmesin diye abonelikler/{kresId}/sonBildirimGunu ile
// hangi eşiğin en son bildirildiği kaydedilir.
// ============================================================
function parseSubEndDateForCheck(value) {
  if (!value) return null;
  const raw = String(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 23, 59, 59, 999);
  const tr = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (tr) return new Date(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]), 23, 59, 59, 999);
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

exports.checkOverdueSubscriptionsDaily = functions
  .region('europe-west1')
  .pubsub
  .schedule('every day 09:00')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const [subsSnap, kreslerSnap] = await Promise.all([
      admin.database().ref('abonelikler').once('value'),
      admin.database().ref('kresler').once('value'),
    ]);
    const subs = subsSnap.val() || {};
    const kresler = kreslerSnap.val() || {};

    const tasks = Object.entries(subs).map(async ([kresId, sub = {}]) => {
      // Zaten süperadmin tarafından kısıtlanmış — tekrar bildirimle rahatsız etme.
      if (sub.erisimKisitli) return;

      const endDate = parseSubEndDateForCheck(sub.bitisTarihi || sub.demoBitisTarihi);
      if (!endDate) return;

      const daysOverdue = Math.floor((Date.now() - endDate.getTime()) / 86400000);
      if (daysOverdue < 0) return; // henüz süresi bitmemiş

      const isMilestone = daysOverdue === 0 || daysOverdue === 3 || (daysOverdue >= 7 && daysOverdue % 7 === 0);
      const lastNotified = Number(sub.sonBildirimGunu ?? -1);
      if (!isMilestone || daysOverdue === lastNotified) return;

      await createNotificationRecord({
        kresId,
        hedefRoller: ['yonetici'],
        baslik: '⚠️ Abonelik Ödemesi Bekleniyor',
        mesaj:
          daysOverdue === 0
            ? 'Aboneliğinizin süresi bugün doldu. Kullanıma devam edebilirsiniz, lütfen ödemeyi tamamlayın.'
            : `Aboneliğinizin süresi ${daysOverdue} gündür geçti. Erişiminizin kesilmemesi için lütfen ödemeyi tamamlayın.`,
        i18nKey: daysOverdue === 0 ? 'notification.paymentDue' : 'notification.paymentDue.overdue',
        i18nParams: { daysOverdue },
        tip: 'abonelik_gecikme',
        routeName: 'AdminSubscription',
        source: 'abonelik-gecikme',
        sourceId: kresId,
        createdBy: 'cloud-function',
      });

      if (daysOverdue === 7) {
        const kresAdi = kresler[kresId]?.ad || kresler[kresId]?.kresAdi || kresId;
        await createNotificationRecord({
          hedefRoller: ['superadmin'],
          baslik: '🔴 Kurum 7 Gündür Ödeme Yapmadı',
          mesaj: `${kresAdi} aboneliği 7 gündür geçmiş durumda. İncelemek ister misin?`,
          i18nKey: 'notification.paymentDue.superadmin',
          i18nParams: { kresAdi },
          tip: 'abonelik_gecikme_superadmin',
          routeName: 'SuperAdminSubscriptions',
          source: 'abonelik-gecikme-superadmin',
          sourceId: kresId,
          createdBy: 'cloud-function',
        });
      }

      await admin.database().ref(`abonelikler/${kresId}`).update({ sonBildirimGunu: daysOverdue });
    });

    await Promise.all(tasks);
    return null;
  });

// ============================================================
// Veli ödeme hatırlatmaları — her gün 09:00 (İstanbul)
// Son ödemeye 3 gün kala / son gün / gecikmenin 1., 7., 14. günü veliye bildirim;
// süresi geçen "bekliyor" kayıtları "gecikti" yapar. Mantık paymentReminders.js'te.
// Aynı bildirim iki kez gitmesin diye kayda hatirlatmalar/{anahtar} yazılır.
// ============================================================
exports.checkParentPaymentsDaily = functions
  .region('europe-west1')
  .pubsub
  .schedule('every day 09:00')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const stats = await runPaymentReminders({
      database: admin.database(),
      createNotification: createNotificationRecord,
      getChildName,
      getParentIdsFromChild,
      todayIso: getIstanbulNow().dateKey,
    });
    console.log('checkParentPaymentsDaily:', JSON.stringify(stats));
    return null;
  });

// ============================================================
// FAZ 8.1 — İlaç Takip Formu "Hatırlatma Saati"
// Formda opsiyonel bir saat girilebiliyor (ör: "14:30"). Bu zamanlanmış
// fonksiyon her dakika çalışır, o anki İstanbul saatine eşleşen aktif
// formları bulur, öğretmene + veliye bildirim gönderir. Aynı gün için
// tekrar tekrar bildirim gitmesin diye kayitlar/{gün}/hatirlaticiGonderildi
// bayrağı kullanılır.
// ============================================================
function getIstanbulNow() {
  const timeStr = new Date().toLocaleString('en-US', {
    timeZone: 'Europe/Istanbul',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
  let [hour, minute] = timeStr.split(':').map((n) => parseInt(n, 10));
  if (hour === 24) hour = 0;
  return {
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    dateKey: dateStr,
  };
}

exports.sendMedicationReminderEveryMinute = functions
  .region('europe-west1')
  .pubsub
  .schedule('every 1 minutes')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const { time: currentTime, dateKey: today } = getIstanbulNow();

    const formsSnap = await admin.database().ref('ilacTakipFormlari').once('value');
    const forms = formsSnap.val() || {};

    const tasks = Object.entries(forms).map(async ([formId, form = {}]) => {
      if (form.aktif === false) return;
      if (!form.hatirlaticiSaat || form.hatirlaticiSaat !== currentTime) return;
      if (!form.cocukId) return;

      const baslangic = form.baslangicTarihi || '';
      const bitis = form.bitisTarihi || '';
      if (baslangic && today < baslangic) return;
      if (bitis && today > bitis) return;

      const alreadySent = form.kayitlar?.[today]?.hatirlaticiGonderildi;
      if (alreadySent) return;

      // Aynı gün için tekrar tetiklenmesin diye önce bayrağı işaretle.
      await admin.database().ref(`ilacTakipFormlari/${formId}/kayitlar/${today}`).update({
        hatirlaticiGonderildi: true,
        hatirlaticiSaatGonderim: currentTime,
      });

      const child = await getChild(form.cocukId);
      const childName = form.cocukAdi || getChildName(child);
      const kresId = form.kresId || child.kresId || '';

      const parentIds = getParentIdsFromChild(child);
      if (parentIds.length) {
        await createNotificationRecord({
          kresId,
          hedefUserIds: parentIds,
          hedefCocukIds: [form.cocukId],
          baslik: '⏰ İlaç saati geldi',
          mesaj: `${childName} için "${form.ilacAdi || 'ilaç'}" verilme saati (${currentTime}) geldi.`,
          i18nKey: 'notification.medication.parent',
          i18nParams: { childName, medication: form.ilacAdi || 'ilaç', time: currentTime },
          tip: 'ilac_takip',
          routeName: 'ParentMedical',
          source: 'ilacTakipFormlari',
          sourceId: formId,
          createdBy: 'cloud-function',
        });
      }

      const sinifId = form.sinifId || child.sinifId;
      if (sinifId) {
        await createNotificationRecord({
          kresId,
          hedefRoller: ['ogretmen'],
          hedefSinifIds: [sinifId],
          baslik: '⏰ İlaç saati geldi',
          mesaj: `${childName} için "${form.ilacAdi || 'ilaç'}" verilme saati (${currentTime}) geldi.`,
          i18nKey: 'notification.medication.teacher',
          i18nParams: { childName, medication: form.ilacAdi || 'ilaç' },
          tip: 'ilac_takip',
          routeName: 'TeacherMedicationFormDetail',
          routeParams: { formId },
          source: 'ilacTakipFormlari',
          sourceId: formId,
          createdBy: 'cloud-function',
        });
      }
    });

    await Promise.all(tasks);
    return null;
  });

// ============================================================
// FAZ 18 — Galeri ve yemek fotoğrafları otomatik temizlik
// Galeri/yemek fotoğrafları uygulamada 24 saat sonra zaten gizleniyor
// (client tarafında filtreleniyor). Ama Storage + Realtime DB'de
// kalıcı olarak duruyorlardı. Bu iki zamanlanmış fonksiyon, yüklenmeden
// 48 saat (2 gün) sonra hem Storage dosyalarını hem de ilgili DB
// kayıtlarını temizler.
// ============================================================

const CLEANUP_AFTER_MS = 48 * 60 * 60 * 1000; // 2 gün

async function deleteStorageFileSafe(path) {
  if (!path) return;
  try {
    await admin.storage().bucket().file(path).delete();
  } catch (error) {
    // Dosya zaten silinmişse (404) sorun değil, sessizce geç.
    if (error?.code !== 404 && error?.code !== 'storage/object-not-found') {
      console.warn('Storage dosyası silinemedi:', path, error?.message || error);
    }
  }
}

exports.cleanupExpiredGalleryDaily = functions
  .region('europe-west1')
  .pubsub
  .schedule('every day 04:00')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const now = Date.now();
    const snapshot = await admin.database().ref('galeri').once('value');
    const gallery = snapshot.val() || {};

    const tasks = Object.entries(gallery).map(async ([galleryId, item = {}]) => {
      const createdAt = Number(item.createdAt || 0);
      if (!createdAt || now - createdAt < CLEANUP_AFTER_MS) return;

      const mediaItems = Array.isArray(item.mediaItems)
        ? item.mediaItems
        : Object.values(item.mediaItems || {});

      // Storage'daki tüm medya dosyalarını sil.
      await Promise.all([
        ...mediaItems.map((media) => deleteStorageFileSafe(media?.storagePath)),
        deleteStorageFileSafe(item.storagePath),
      ]);

      // Realtime DB kayıtlarını (ana kayıt + index node'ları) sil.
      const childIds = Array.isArray(item.cocukIds)
        ? item.cocukIds
        : arr(item.cocukIds || item.cocukId || item.studentId);

      await Promise.all([
        admin.database().ref(`galeri/${galleryId}`).remove(),
        item.kresId
          ? admin.database().ref(`kresGalerileri/${item.kresId}/${galleryId}`).remove().catch(() => null)
          : Promise.resolve(),
        (item.classId || item.sinifId)
          ? admin.database().ref(`sinifGalerileri/${item.classId || item.sinifId}/${galleryId}`).remove().catch(() => null)
          : Promise.resolve(),
        ...childIds.map((childId) =>
          admin.database().ref(`cocukGalerileri/${childId}/${galleryId}`).remove().catch(() => null)
        ),
      ]);

      console.log(`Süresi dolan galeri kaydı silindi: ${galleryId}`);
    });

    await Promise.all(tasks);
    return null;
  });

exports.cleanupExpiredMealPhotosDaily = functions
  .region('europe-west1')
  .pubsub
  .schedule('every day 04:15')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const now = Date.now();
    const snapshot = await admin.database().ref('yemekListeleri').once('value');
    const lists = snapshot.val() || {};

    const tasks = [];

    Object.entries(lists).forEach(([listId, item = {}]) => {
      const ogunler = item.ogunler || {};

      Object.entries(ogunler).forEach(([mealKey, meal = {}]) => {
        const fotoPath = meal?.fotoPath;
        if (!fotoPath) return;

        // Fotoğrafın ne zaman yüklendiğini bulmak için önce öğünün
        // kendi updatedAt'ine, o yoksa listenin createdAt'ine bak.
        const uploadedAt = Number(meal.updatedAt || item.createdAt || 0);
        if (!uploadedAt || now - uploadedAt < CLEANUP_AFTER_MS) return;

        tasks.push(
          deleteStorageFileSafe(fotoPath).then(() =>
            admin
              .database()
              .ref(`yemekListeleri/${listId}/ogunler/${mealKey}`)
              .update({ fotoUrl: '', fotoPath: '' })
          )
        );

        console.log(`Süresi dolan yemek fotoğrafı silindi: ${listId}/${mealKey}`);
      });
    });

    await Promise.all(tasks);
    return null;
  });

// ============================================================
// generateDailyAiComments — FAZ 21: AI destekli günlük özet
//
// Öğretmen gün içinde parça parça veri girer (rapor, yemek listesi,
// ders programı, etkinlik, rozet, boy/kilo ölçümü) — bu yüzden "rapor
// kaydedilince" değil, her gün TEK SEFER, Türkiye saatiyle 17:00'de
// çalışır. O ana kadar girilmiş TÜM verileri toplayıp Gemini'ye
// gönderir, veliye gösterilecek doğal bir günlük özet üretir.
//
// Sonuç gunlukRaporlar'a değil, ayrı bir node'a yazılır
// (gunlukYorumlar/{cocukId}/{tarih}) — çünkü rapor hiç girilmemiş
// olsa bile (sadece yemek listesi/program girilmiş olabilir) yine de
// bir özet üretilebilmeli.
//
// Bir çocuk için o gün HİÇBİR veri girilmemişse Gemini'ye hiç
// gidilmez (gereksiz çağrı yapılmaz, ücretsiz kotayı boşa harcamaz).
// Bir çocukta hata olursa diğerlerini etkilemez (try/catch + Promise.all).
// ============================================================

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

const GEMINI_SYSTEM_PROMPT = `Sen bir Türk anaokulu/kreş öğretmenisin. Görevin, sana verilen günlük verilere
dayanarak veliye gönderilecek kısa, sıcak, gerçek bir öğretmenin elle yazdığı gibi hissettiren bir günlük
özet yazmak.

Kurallar:
- 2 ila 4 cümle yaz, ne çok kısa ne çok uzun.
- Sade, günlük konuşma diliyle Türkçe yaz; resmi/robotik ifadelerden kaçın.
- Cümle yapısını, açılışı ve kelime seçimini HER SEFERİNDE farklılaştır — art arda gelen özetler
  birbirinin kalıbı gibi durmasın.
- En fazla 2-3 emoji kullan, abartma.
- Sana verilen alan adlarını (mood, durum, tarih vb.) veya ham veriyi olduğu gibi tekrar etme; hepsini
  doğal cümlelere çevir.
- Geçmiş günlerle ilgili bilgi verilmişse, uygun olduğunda kısa bir kıyas yapabilirsin (ör. bu hafta
  genel olarak nasıl geçtiği), ama zorunlu değil — veri azsa kıyas yapma.
- Madde işareti, başlık, markdown kullanma. Sadece düz metin döndür, başka hiçbir açıklama ekleme.`;

function istanbulDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

// Yemek listesi / ders programı gibi sınıf bazlı, gün başına tek kayıt
// beklenen belgeler için: kreşi tutan, sınıfa özel olanı sınıf-geneline
// tercih eden, birden fazlaysa en yeni (createdAt) olanı seçen ortak seçici.
function pickBestForChild(list, child) {
  const scoped = list.filter((item) => item.aktif !== false && (!item.kresId || item.kresId === child.kresId));
  const classMatch = scoped.filter((item) => item.sinifId && item.sinifId === child.sinifId);
  const pool = classMatch.length ? classMatch : scoped.filter((item) => !item.sinifId);
  if (!pool.length) return null;
  return pool.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
}

function pickEventsForChild(list, child) {
  return list
    .filter((item) => item.aktif !== false && (!item.kresId || item.kresId === child.kresId))
    .filter((item) => {
      if (Array.isArray(item.sinifIds)) return item.sinifIds.includes(child.sinifId);
      if (item.sinifId) return item.sinifId === child.sinifId;
      return true;
    });
}

const MEAL_DURUM_LABELS = { bitirdi: 'iyi yedi', az_yedi: 'az yedi', yemedi: 'yemedi' };
const MEAL_LABELS = { kahvalti: 'Kahvaltı', ogle: 'Öğle', araOgun: 'Ara öğün' };

// FAZ — Ürün Bazlı Yemek Takibi: genel durumun (bitirdi/az_yedi/yemedi)
// yanına, öğretmenin işaretlediği ürün bazlı yedi/yemedi bilgisini de
// ekliyoruz (varsa). İşaretlenmemiş ürünler prompt'a hiç girmiyor.
function formatMealItemsForPrompt(urunler) {
  if (!urunler || typeof urunler !== 'object') return null;
  const yedi = Object.entries(urunler).filter(([, val]) => val === true).map(([name]) => name);
  const yemedi = Object.entries(urunler).filter(([, val]) => val === false).map(([name]) => name);
  const parts = [];
  if (yedi.length) parts.push(`${yedi.join(', ')} yedi`);
  if (yemedi.length) parts.push(`${yemedi.join(', ')} yemedi`);
  return parts.length ? parts.join(', ') : null;
}

function formatMealsForPrompt(yemek = {}) {
  const parts = ['kahvalti', 'ogle', 'araOgun']
    .map((key) => {
      const meal = yemek?.[key];
      const durum = meal?.durum;
      const itemDetail = formatMealItemsForPrompt(meal?.urunler);
      if (!durum && !itemDetail) return null;
      const label = MEAL_LABELS[key];
      const durumText = durum ? (MEAL_DURUM_LABELS[durum] || durum) : null;
      const combined = [durumText, itemDetail].filter(Boolean).join(' — ');
      return `${label}: ${combined}`;
    })
    .filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

function buildPromptForChild({ child, todayReport, historyReports, todayMeal, todaySchedule, todayEvents, todayBadge, todayGrowth, todayAttendance, todayUyum, todayMedication }) {
  const childName = getChildName(child) || 'Çocuk';
  const lines = [`Çocuğun adı: ${childName}`];

  if (todayAttendance) {
    const durumLabel = { geldi: 'okula geldi', gelmedi: 'okula gelmedi (devamsız)', gec: 'okula geç geldi' }[todayAttendance.durum] || todayAttendance.durum;
    lines.push(`Bugünkü devam durumu: ${durumLabel}`);
    if (todayAttendance.durum === 'gelmedi') {
      lines.push('ÖNEMLİ: Çocuk bugün okula gelmedi. Aşağıdaki diğer bilgileri (varsa) yok say, sadece kısa (1 cümle) "bugün okulda yoktu, yarın görüşmek üzere" tarzı bir not yaz.');
      return lines.join('\n');
    }
  }

  if (todayReport) {
    if (todayReport.ruhHali || todayReport.mood) lines.push(`Bugünkü ruh hali: ${todayReport.ruhHali || todayReport.mood}`);
    const mealText = formatMealsForPrompt(todayReport.yemek);
    if (mealText) lines.push(`Öğün durumu: ${mealText}`);
    if (todayReport.uyku?.sure) lines.push(`Uyku süresi: ${todayReport.uyku.sure} saat`);
    if (todayReport.tuvalet?.sayi) lines.push(`Tuvalet sayısı: ${todayReport.tuvalet.sayi}`);
    if (todayReport.not) lines.push(`Öğretmenin serbest notu: "${todayReport.not}"`);
  } else {
    lines.push('Bugün için öğretmen henüz günlük rapor girmedi.');
  }

  if (todayMeal?.ogunler) {
    const menu = ['kahvalti', 'ogle', 'araOgun']
      .map((key) => todayMeal.ogunler[key])
      .filter(Boolean)
      .join(', ');
    if (menu) lines.push(`Bugünün kurum yemek menüsü: ${menu}`);
  }

  const scheduleTitle = todaySchedule?.etkinlik || todaySchedule?.baslik;
  if (scheduleTitle) lines.push(`Bugünkü ders programı: ${scheduleTitle}`);

  if (todayEvents.length) {
    lines.push(`Bugünkü etkinlik(ler): ${todayEvents.map((e) => e.baslik).filter(Boolean).join(', ')}`);
  }

  if (todayBadge) {
    lines.push(`Bugün "Haftanın Yıldızı" rozeti aldı: ${todayBadge.badgeTitle || todayBadge.rozetAdi || ''}`.trim());
  }

  if (todayGrowth) {
    const growthParts = [];
    if (todayGrowth.boy) growthParts.push(`boy: ${todayGrowth.boy} cm`);
    if (todayGrowth.kilo) growthParts.push(`kilo: ${todayGrowth.kilo} kg`);
    if (todayGrowth.basCevresi) growthParts.push(`baş çevresi: ${todayGrowth.basCevresi} cm`);
    if (growthParts.length) lines.push(`Bugün gelişim ölçümü yapıldı (${growthParts.join(', ')})`);
  }

  if (todayUyum) {
    const uyumParts = [];
    if (todayUyum.gunNo) uyumParts.push(`uyum sürecinin ${todayUyum.gunNo}. günü`);
    if (todayUyum.sabahDurumu) uyumParts.push(`sabah durumu: ${todayUyum.sabahDurumu}`);
    if (todayUyum.aglamaDakika) uyumParts.push(`ağlama: ${todayUyum.aglamaDakika} dk`);
    if (todayUyum.yemekDurumu) uyumParts.push(`yemek: ${todayUyum.yemekDurumu}`);
    if (todayUyum.oyunDurumu) uyumParts.push(`oyun: ${todayUyum.oyunDurumu}`);
    if (todayUyum.cikisDurumu) uyumParts.push(`çıkış: ${todayUyum.cikisDurumu}`);
    if (uyumParts.length) lines.push(`Uyum takibi (${uyumParts.join(', ')})`);
    if (todayUyum.ogretmenNotu) lines.push(`Uyum takibi öğretmen notu: "${todayUyum.ogretmenNotu}"`);
  }

  if (todayMedication) {
    lines.push(`Bugün ilacı verildi: ${todayMedication.ilacAdi}${todayMedication.saat ? ` (saat ${todayMedication.saat})` : ''}`);
  }

  const recentHistory = historyReports.slice(-7);
  if (recentHistory.length) {
    const historyLines = recentHistory.map((r) => {
      const mealText = formatMealsForPrompt(r.yemek);
      const bits = [r.ruhHali || r.mood, mealText].filter(Boolean).join(' / ');
      return `${r.tarih}: ${bits || 'veri az'}`;
    });
    lines.push(`Son günlerin özeti (kıyaslamak istersen kullanabilirsin):\n${historyLines.join('\n')}`);
  }

  return lines.join('\n');
}

async function callGemini(promptText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY tanımlı değil (Firebase secret eksik).');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: GEMINI_SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      generationConfig: { temperature: 0.9, maxOutputTokens: 220 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API hata ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('')
    .trim();

  if (!text) throw new Error('Gemini boş yanıt döndü.');
  return text;
}

exports.generateDailyAiComments = functions
  .region('europe-west1')
  .runWith({ secrets: ['GEMINI_API_KEY'], timeoutSeconds: 300 })
  .pubsub
  .schedule('every day 17:00')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    const todayKey = istanbulDateKey();
    const historyCutoff = istanbulDateKey(new Date(Date.now() - 8 * 24 * 60 * 60 * 1000));

    const [childrenSnap, reportsSnap, mealsSnap, schedulesSnap, eventsSnap, badgesSnap, growthSnap, attendanceSnap, uyumSnap, medicationSnap] = await Promise.all([
      admin.database().ref('cocuklar').once('value'),
      admin.database().ref('gunlukRaporlar').orderByChild('tarih').startAt(historyCutoff).endAt(todayKey).once('value'),
      admin.database().ref('yemekListeleri').orderByChild('tarih').equalTo(todayKey).once('value'),
      admin.database().ref('dersProgramlari').orderByChild('tarih').equalTo(todayKey).once('value'),
      admin.database().ref('etkinlikler').orderByChild('tarih').equalTo(todayKey).once('value'),
      admin.database().ref('haftaninRozetleri').once('value'),
      admin.database().ref('fizikselGelisim').orderByChild('tarih').equalTo(todayKey).once('value'),
      admin.database().ref('yoklamalar').orderByChild('tarih').equalTo(todayKey).once('value'),
      admin.database().ref('uyumKayitlari').orderByChild('tarih').equalTo(todayKey).once('value'),
      admin.database().ref('ilacTakipFormlari').once('value'),
    ]);

    const children = childrenSnap.val() || {};
    const allReports = Object.values(reportsSnap.val() || {});
    const todayMeals = Object.values(mealsSnap.val() || {});
    const todaySchedules = Object.values(schedulesSnap.val() || {});
    const todayEventsAll = Object.values(eventsSnap.val() || {});
    const allBadges = Object.values(badgesSnap.val() || {});
    const todayGrowths = Object.values(growthSnap.val() || {});
    const todayAttendanceAll = Object.values(attendanceSnap.val() || {});
    const todayUyumAll = Object.values(uyumSnap.val() || {});
    const allMedicationForms = Object.values(medicationSnap.val() || {});

    const tasks = Object.entries(children).map(async ([childId, child = {}]) => {
      try {
        const childReports = allReports.filter((r) => (r.cocukId || r.childId) === childId);
        const todayReport = childReports.find((r) => r.tarih === todayKey) || null;
        const historyReports = childReports
          .filter((r) => r.tarih && r.tarih !== todayKey)
          .sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)));

        const todayMeal = pickBestForChild(todayMeals, child);
        const todaySchedule = pickBestForChild(todaySchedules, child);
        const todayEvents = pickEventsForChild(todayEventsAll, child);
        const todayGrowth = todayGrowths.find((g) => g.cocukId === childId) || null;
        const todayBadge = allBadges.find((b) => b.cocukId === childId && istanbulDateKey(new Date(b.createdAt || 0)) === todayKey) || null;
        const todayAttendance = todayAttendanceAll.find((a) => a.cocukId === childId) || null;
        const todayUyum = todayUyumAll.find((u) => u.cocukId === childId) || null;
        const todayMedForm = allMedicationForms.find((m) => m.cocukId === childId && m.aktif !== false && m.kayitlar?.[todayKey]?.verildi);
        const todayMedication = todayMedForm
          ? { ilacAdi: todayMedForm.ilacAdi, saat: todayMedForm.kayitlar[todayKey].saat }
          : null;

        const hasAnyData = !!todayReport || !!todayMeal || !!todaySchedule || todayEvents.length > 0 || !!todayBadge
          || !!todayGrowth || !!todayAttendance || !!todayUyum || !!todayMedication;
        if (!hasAnyData) return;

        const promptText = buildPromptForChild({
          child,
          todayReport,
          historyReports,
          todayMeal,
          todaySchedule,
          todayEvents,
          todayBadge,
          todayGrowth,
          todayAttendance,
          todayUyum,
          todayMedication,
        });

        const yorum = await callGemini(promptText);

        await admin.database().ref(`gunlukYorumlar/${childId}/${todayKey}`).set({
          yorum,
          cocukId: childId,
          kresId: child.kresId || '',
          tarih: todayKey,
          model: GEMINI_MODEL,
          createdAt: admin.database.ServerValue.TIMESTAMP,
        });
      } catch (err) {
        console.error(`generateDailyAiComments — çocuk ${childId} için hata:`, err && err.message ? err.message : err);
      }
    });

    await Promise.all(tasks);
    return null;
  });

// ============================================================
// Kullanıcı Silme (Öğretmen/Veli/Yönetici) — Admin SDK gerektirdiği
// için callable Cloud Function olarak yazıldı.
// ============================================================

function normalizeUsernameSimple(value) {
  return String(value || '').trim().toLowerCase();
}

exports.deleteKullanici = functions
  .region('europe-west1')
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Giriş yapmalısınız.');
    }

    const targetId = data && data.id;
    if (!targetId) {
      throw new functions.https.HttpsError('invalid-argument', 'id parametresi gerekli.');
    }

    const db = admin.database();
    const callerAuthUid = context.auth.uid;
    const SUPERADMIN_UID = 'K966myrwH1arMN0Wfl5FXJhc4T03';

    const callerIdSnap = await db.ref(`authKullaniciIndex/${callerAuthUid}`).once('value');
    const callerId = callerIdSnap.val();
    const callerSnap = callerId ? await db.ref(`kullanicilar/${callerId}`).once('value') : null;
    const caller = callerSnap && callerSnap.exists() ? callerSnap.val() : null;

    const isSuperadmin = callerAuthUid === SUPERADMIN_UID || (caller && caller.rol === 'superadmin');
    const isYonetici = caller && caller.rol === 'yonetici';

    if (!isSuperadmin && !isYonetici) {
      throw new functions.https.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok.');
    }

    if (targetId === callerId) {
      throw new functions.https.HttpsError('failed-precondition', 'Kendi hesabınızı bu ekrandan silemezsiniz.');
    }

    const targetSnap = await db.ref(`kullanicilar/${targetId}`).once('value');
    if (!targetSnap.exists()) {
      throw new functions.https.HttpsError('not-found', 'Kullanıcı bulunamadı.');
    }
    const target = targetSnap.val();

    if (!isSuperadmin && caller.kresId !== target.kresId) {
      throw new functions.https.HttpsError('permission-denied', 'Farklı bir kreşin kullanıcısını silemezsiniz.');
    }

    const rol = target.rol;
    const kresId = target.kresId;
    const updates = {};

    updates[`kullanicilar/${targetId}`] = null;
    updates[`kullaniciKresleri/${targetId}`] = null;
    if (target.authUid) updates[`authKullaniciIndex/${target.authUid}`] = null;
    if (target.kullaniciAdi) updates[`kullaniciAdiIndex/${normalizeUsernameSimple(target.kullaniciAdi)}`] = null;

    if (rol === 'ogretmen') {
      updates[`kresKullanicilari/${kresId}/ogretmenler/${targetId}`] = null;
      updates[`ogretmenSiniflari/${targetId}`] = null;

      const siniflarSnap = await db.ref('siniflar').orderByChild('kresId').equalTo(kresId).once('value');
      siniflarSnap.forEach((child) => {
        const ids = arr(child.val() && child.val().ogretmenIds);
        if (ids.includes(String(targetId))) {
          updates[`siniflar/${child.key}/ogretmenIds`] = ids.filter((tid) => tid !== String(targetId));
        }
      });
    } else if (rol === 'veli') {
      updates[`kresKullanicilari/${kresId}/veliler/${targetId}`] = null;

      const cocukIdsSnap = await db.ref(`veliCocuklari/${targetId}`).once('value');
      const cocukIds = cocukIdsSnap.exists() ? Object.keys(cocukIdsSnap.val() || {}) : [];
      await Promise.all(
        cocukIds.map(async (cocukId) => {
          const veliIdsSnap = await db.ref(`cocuklar/${cocukId}/veliIds`).once('value');
          const kalanVeliIds = arr(veliIdsSnap.val()).filter((vid) => vid !== String(targetId));
          updates[`cocuklar/${cocukId}/veliIds`] = kalanVeliIds;
        })
      );
      updates[`veliCocuklari/${targetId}`] = null;
    } else if (rol === 'yonetici') {
      updates[`kresKullanicilari/${kresId}/yoneticiler/${targetId}`] = null;
    } else if (rol === 'servisci') {
      updates[`kresKullanicilari/${kresId}/servisciler/${targetId}`] = null;

      // Bu servisçi bir araca (servisler/{id}) atanmışsa, aracın
      // servisciId alanını da temizliyoruz — yoksa araç, silinmiş bir
      // kullanıcıya referans vermeye devam eder (AdminVehicleListScreen
      // ve ParentServiceScreen'de kopuk kayıt görünür).
      const servislerSnap = await db.ref('servisler').orderByChild('kresId').equalTo(kresId).once('value');
      servislerSnap.forEach((child) => {
        const vehicle = child.val() || {};
        if (String(vehicle.servisciId) === String(targetId)) {
          updates[`servisler/${child.key}/servisciId`] = null;
        }
      });
    }

    await db.ref().update(updates);

    if (target.authUid) {
      try {
        await admin.auth().deleteUser(target.authUid);
      } catch (err) {
        if (err.code !== 'auth/user-not-found') {
          console.warn('deleteKullanici — Auth hesabı silinemedi:', err.message);
        }
      }
    }

    return { success: true };
  });

// Web panelin "Ayrıldı" sekmesindeki çocuk silme butonu bu fonksiyonu çağırır.
// Client SDK, database.rules.json kuralları yüzünden kullanıcının kendi
// kreşi dışındaki veya iç içe bağlı (rapor/yoklama/gelişim vb.) düğümleri
// güvenli şekilde toplu silemiyor; bu yüzden iş Cloud Function'a devredildi.
// Güvenlik: sadece durum === 'ayrildi' olan (yani önce "Ayrıldı" olarak
// işaretlenmiş) çocuklar silinebilir — aktif bir öğrenci bu fonksiyonla
// yanlışlıkla silinemez.
exports.deleteCocuk = functions
  .region('europe-west1')
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Giriş yapmalısınız.');
    }

    const targetId = data && data.id;
    if (!targetId) {
      throw new functions.https.HttpsError('invalid-argument', 'id parametresi gerekli.');
    }

    const db = admin.database();
    const callerAuthUid = context.auth.uid;
    const SUPERADMIN_UID = 'K966myrwH1arMN0Wfl5FXJhc4T03';

    const callerIdSnap = await db.ref(`authKullaniciIndex/${callerAuthUid}`).once('value');
    const callerId = callerIdSnap.val();
    const callerSnap = callerId ? await db.ref(`kullanicilar/${callerId}`).once('value') : null;
    const caller = callerSnap && callerSnap.exists() ? callerSnap.val() : null;

    const isSuperadmin = callerAuthUid === SUPERADMIN_UID || (caller && caller.rol === 'superadmin');
    const isYonetici = caller && caller.rol === 'yonetici';

    if (!isSuperadmin && !isYonetici) {
      throw new functions.https.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok.');
    }

    const targetSnap = await db.ref(`cocuklar/${targetId}`).once('value');
    if (!targetSnap.exists()) {
      throw new functions.https.HttpsError('not-found', 'Çocuk kaydı bulunamadı.');
    }
    const target = targetSnap.val();

    if (!isSuperadmin && caller.kresId !== target.kresId) {
      throw new functions.https.HttpsError('permission-denied', 'Farklı bir kreşin öğrencisini silemezsiniz.');
    }

    if (target.durum !== 'ayrildi') {
      throw new functions.https.HttpsError(
        'failed-precondition',
        'Önce çocuğu "Ayrıldı" olarak işaretlemeden kalıcı silme yapılamaz.'
      );
    }

    const kresId = target.kresId;
    const sinifId = target.sinifId;
    const veliIds = arr(target.veliIds);
    const updates = {};

    // Ana kayıt ve index'ler
    updates[`cocuklar/${targetId}`] = null;
    if (kresId) updates[`kresCocuklari/${kresId}/${targetId}`] = null;
    if (sinifId) updates[`sinifCocuklari/${sinifId}/${targetId}`] = null;
    veliIds.forEach((veliId) => {
      if (veliId) updates[`veliCocuklari/${veliId}/${targetId}`] = null;
    });

    // cocukId anahtarıyla doğrudan tutulan düğüm (tarih bazlı AI yorumları)
    updates[`gunlukYorumlar/${targetId}`] = null;

    // cocukId/childId alanıyla filtrelenen düz koleksiyonlar — her birini
    // tarayıp sadece bu çocuğa ait kayıtları siliyoruz.
    const flatCollections = [
      'gunlukRaporlar',
      'fizikselGelisim',
      'yoklamalar',
      'uyumKayitlari',
      'haftaninRozetleri',
      'ilacTakipFormlari',
    ];
    await Promise.all(
      flatCollections.map(async (koleksiyon) => {
        const snap = await db.ref(koleksiyon).once('value');
        snap.forEach((child) => {
          const val = child.val() || {};
          if ((val.cocukId || val.childId) === targetId) {
            updates[`${koleksiyon}/${child.key}`] = null;
          }
        });
      })
    );

    // Galeri: bir paylaşım birden fazla çocuğu etiketleyebiliyor, o yüzden
    // paylaşımın kendisini silmiyoruz — sadece bu çocuğun etiketini
    // cocukIds listesinden çıkarıyoruz (tekil cocukId ile paylaşılanlar hariç).
    const gallerySnap = await db.ref('galeri').once('value');
    gallerySnap.forEach((child) => {
      const val = child.val() || {};
      const cocukIds = arr(val.cocukIds);
      if (cocukIds.includes(String(targetId))) {
        updates[`galeri/${child.key}/cocukIds`] = cocukIds.filter((cid) => cid !== String(targetId));
      }
    });

    await db.ref().update(updates);

    return { success: true };
  });

// ─────────────────────────────────────────────────────────────
// Öğrenci limiti — sunucu tarafı garanti.
// Yeni bir çocuk eklenince (veya "ayrıldı"dan tekrar aktif yapılınca)
// kurumun aktif öğrenci sayısı abonelikler/{kresId}/ogrenciLimiti'ni
// aşıyorsa işlem geri alınır. Mobil/web kontrolleri atlansa bile çalışır.
// Not: iki kayıt aynı anda limitin sınırında eklenirse ikisi de geri
// alınabilir (güvenli taraf) — kullanıcı tekrar dener.
// ─────────────────────────────────────────────────────────────
exports.enforceStudentLimit = functions
  .region('europe-west1')
  .database.ref('/cocuklar/{cocukId}')
  .onWrite(async (change, context) => {
    const after = change.after.val();
    if (!after) return null; // silme

    const before = change.before.val();
    const isActive = (c) => !!c && c.durum !== 'ayrildi';
    const becameActive = isActive(after) && (!before || !isActive(before));
    if (!becameActive) return null;

    const kresId = after.kresId;
    if (!kresId) return null;

    const db = admin.database();
    const subSnap = await db.ref(`abonelikler/${kresId}`).once('value');
    const limit = Number((subSnap.val() || {}).ogrenciLimiti);
    if (!Number.isFinite(limit) || limit <= 0) return null; // limit tanımlı değil

    const kidsSnap = await db.ref('cocuklar').orderByChild('kresId').equalTo(kresId).once('value');
    let activeCount = 0;
    kidsSnap.forEach((c) => { if (isActive(c.val())) activeCount += 1; });
    if (activeCount <= limit) return null;

    const cocukId = context.params.cocukId;
    console.warn(`[enforceStudentLimit] kres=${kresId} limit=${limit} aktif=${activeCount} → ${cocukId} geri alınıyor`);

    if (before) {
      // Tekrar aktif yapılmıştı → eski haline döndür
      await change.after.ref.set(before);
      return null;
    }

    // Yeni eklenmişti → kaydı ve index'lerini sil
    const updates = { [`cocuklar/${cocukId}`]: null, [`kresCocuklari/${kresId}/${cocukId}`]: null };
    if (after.sinifId) updates[`sinifCocuklari/${after.sinifId}/${cocukId}`] = null;
    arr(after.veliIds).forEach((veliId) => { updates[`veliCocuklari/${veliId}/${cocukId}`] = null; });
    await db.ref().update(updates);
    return null;
  });
