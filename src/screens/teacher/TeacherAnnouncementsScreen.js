// ============================================================
// YUMURCAK — TeacherAnnouncementsScreen.js
// Öğretmen duyuru yönetimi - modern kartlı görünüm
// ============================================================
import React, { useCallback, useMemo, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
  Modal,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { ref, push, update } from 'firebase/database';
import { database, functions } from '../../config/firebase';
import { httpsCallable } from 'firebase/functions';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { markAnnouncementViewed } from '../../utils/announcementViews';
import { THEME, useTeacherData, ScreenHeader, LoadingState, EmptyState, formatDate } from './teacherShared';
import AppSuccessToast from '../../components/AppSuccessToast';

function targetRoleOf(item) {
  return item.targetRole || item.hedefRol || item.hedefTipi || 'all';
}

function classIdsOf(item) {
  const raw = item.sinifIds || item.classIds || [];
  const values = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.keys(raw).filter((key) => raw[key]) : []);
  return [...new Set([...values, item.sinifId, item.classId].filter(Boolean).map(String))];
}

function titleOf(item) {
  return item.baslik || item.title || 'Duyuru';
}

function textOf(item) {
  return item.icerik || item.message || item.metin || item.aciklama || '-';
}

function isImportant(item) {
  const title = titleOf(item).toLocaleLowerCase('tr-TR');
  const text = textOf(item).toLocaleLowerCase('tr-TR');
  return item.onemli === true || item.important === true || title.includes('önem') || text.includes('önem');
}

function timeTextOf(item) {
  const raw = item.createdAt || item.updatedAt || item.tarih;
  if (!raw) return '';
  const date = typeof raw === 'number' ? new Date(raw) : new Date(String(raw));
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export default function TeacherAnnouncementsScreen() {
  const { t } = useTranslation();
  const [headerHeight, setHeaderHeight] = useState(0);
  const onHeaderLayout = useCallback((e) => setHeaderHeight(e.nativeEvent.layout.height), []);
  const navigation = useNavigation();
  const { loading, teacherId, kresId, currentClass, announcements } = useTeacherData();

  const [showForm, setShowForm] = useState(false);
  const [baslik, setBaslik] = useState('');
  const [icerik, setIcerik] = useState('');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('all');
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
  const [readStats, setReadStats] = useState(null);
  const [readStatsLoading, setReadStatsLoading] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [successToast, setSuccessToast] = useState(false);
  const [successMessage, setSuccessMessage] = useState(t('teacher.announcements.publishedSuccess'));

  const visible = useMemo(() => {
    if (!currentClass?.id) return [];

    return announcements
      .filter((item) => item.aktif !== false)
      .filter((item) => !kresId || !item.kresId || item.kresId === kresId)
      .filter((item) => {
        const targetRole = targetRoleOf(item);
        const itemClassIds = classIdsOf(item);
        if (item.olusturanRol === 'ogretmen' && itemClassIds.includes(String(currentClass.id))) return true;
        if (targetRole === 'veli') return false;
        if (targetRole === 'ogretmen') return true;
        if (targetRole === 'sinif') return itemClassIds.includes(String(currentClass.id));
        return itemClassIds.length === 0 || itemClassIds.includes(String(currentClass.id));
      })
      .filter((item) => {
        if (filter === 'class') return targetRoleOf(item) === 'sinif' || item.olusturanRol === 'ogretmen';
        if (filter === 'school') return targetRoleOf(item) !== 'sinif' && item.olusturanRol !== 'ogretmen';
        if (filter === 'mine') return item.olusturanRol === 'ogretmen' && classIdsOf(item).includes(String(currentClass.id));
        if (filter === 'important') return isImportant(item);
        return true;
      })
      .sort((a, b) => String(b.createdAt || b.tarih || '').localeCompare(String(a.createdAt || a.tarih || '')));
  }, [announcements, currentClass?.id, kresId, filter]);

  const stats = useMemo(() => {
    const classCount = visible.filter((item) => targetRoleOf(item) === 'sinif' || item.olusturanRol === 'ogretmen').length;
    const schoolCount = visible.filter((item) => targetRoleOf(item) !== 'sinif' && item.olusturanRol !== 'ogretmen').length;
    return { total: visible.length, classCount, schoolCount };
  }, [visible]);

  const openAnnouncement = (item) => {
    markAnnouncementViewed(item.id).catch((error) => console.warn('Duyuru görüntülenme kaydı oluşturulamadı:', error?.message || error));
    setSelectedAnnouncement(item);
    setReadStats(null);
  };

  const loadParentReadStats = async (item) => {
    setReadStatsLoading(true);
    setReadStats(null);
    try {
      const callable = httpsCallable(functions, 'getAnnouncementReadStats');
      const response = await callable({ announcementId: item.id });
      const data = response.data || {};
      setReadStats({ ...data, recipients: (data.recipients || []).filter((person) => person.rol === 'veli') });
    } catch (error) {
      Alert.alert('Görüntülenme bilgisi alınamadı', error?.message || 'Bu duyuru için görüntülenme bilgisi alınamadı.');
    } finally {
      setReadStatsLoading(false);
    }
  };

  if (loading) return <LoadingState text={t('teacher.announcements.loading')} />;

  const resetForm = () => {
    setBaslik('');
    setIcerik('');
    setEditingId(null);
  };

  const openCreateForm = () => {
    if (showForm && !editingId) {
      setShowForm(false);
      resetForm();
      return;
    }
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (item) => {
    if (item.olusturanRol !== 'ogretmen') {
      Alert.alert(t('teacher.announcements.infoTitle'), t('teacher.announcements.schoolAnnouncementsNoEditDesc'));
      return;
    }
    setEditingId(item.id);
    setBaslik(titleOf(item));
    setIcerik(textOf(item));
    setShowForm(true);
  };

  const saveAnnouncement = async () => {
    if (!currentClass?.id) return Alert.alert(t('teacher.announcements.errorTitle'), t('teacher.announcements.classNotFoundDesc'));
    if (!baslik.trim() || !icerik.trim()) return Alert.alert(t('teacher.announcements.missingInfoTitle'), t('teacher.announcements.titleAndTextRequiredDesc'));

    setSaving(true);
    try {
      if (editingId) {
        await update(ref(database, `duyurular/${editingId}`), {
          baslik: baslik.trim(),
          title: baslik.trim(),
          icerik: icerik.trim(),
          message: icerik.trim(),
          updatedAt: Date.now(),
        });
        setSuccessMessage(t('teacher.announcements.updatedSuccess'));
      } else {
        await push(ref(database, 'duyurular'), {
          kresId: kresId || currentClass.kresId || '',
          sinifId: currentClass.id,
          olusturanId: teacherId || '',
          olusturanRol: 'ogretmen',
          hedefRol: 'veli',
          hedefTipi: 'sinif',
          targetRole: 'sinif',
          baslik: baslik.trim(),
          title: baslik.trim(),
          icerik: icerik.trim(),
          message: icerik.trim(),
          tarih: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(),
          aktif: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        setSuccessMessage(t('teacher.announcements.sentToClassSuccess'));
      }

      resetForm();
      setShowForm(false);
      setSuccessToast(true);
    } catch (err) {
      console.error(err);
      Alert.alert(t('teacher.announcements.errorTitle'), t('teacher.announcements.saveErrorDesc'));
    } finally {
      setSaving(false);
    }
  };

  const removeAnnouncement = (item) => {
    if (item.olusturanRol !== 'ogretmen') {
      Alert.alert(t('teacher.announcements.infoTitle'), t('teacher.announcements.schoolAnnouncementsNoRemoveDesc'));
      return;
    }

    Alert.alert(t('teacher.announcements.removeConfirmTitle'), t('teacher.announcements.removeConfirmDesc'), [
      { text: t('teacher.announcements.cancelButton'), style: 'cancel' },
      {
        text: t('teacher.announcements.removeButton'),
        style: 'destructive',
        onPress: async () => {
          try {
            await update(ref(database, `duyurular/${item.id}`), {
              aktif: false,
              updatedAt: Date.now(),
            });
            setSuccessMessage(t('teacher.announcements.removedSuccess'));
            setSuccessToast(true);
          } catch (err) {
            Alert.alert(t('teacher.announcements.errorTitle'), t('teacher.announcements.removeErrorDesc'));
          }
        },
      },
    ]);
  };

  const getBadgeText = (item) => {
    const targetRole = targetRoleOf(item);
    if (item.olusturanRol === 'ogretmen') return t('teacher.announcements.badgeClassTeacher');
    if (targetRole === 'ogretmen') return t('teacher.announcements.badgeTeacherAnnouncement');
    if (targetRole === 'sinif') return t('teacher.announcements.badgeClassAnnouncement');
    return t('teacher.announcements.badgeSchoolAnnouncement');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppSuccessToast visible={successToast} message={successMessage} onHide={() => setSuccessToast(false)} />
      <View onLayout={onHeaderLayout}>
        <ScreenHeader
        navigation={navigation}
        title={t('teacher.announcements.title')}
        subtitle={currentClass?.ad || t('teacher.announcements.myClassFallback')}
        rightText={showForm ? t('teacher.announcements.closeButton') : t('teacher.announcements.addButton')}
        onRightPress={showForm ? () => { setShowForm(false); resetForm(); } : openCreateForm}
      />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.filterRow}>
          <FilterChip active={filter === 'all'} label={t('teacher.announcements.filterAll')} onPress={() => setFilter('all')} />
          <FilterChip active={filter === 'class'} label={t('teacher.announcements.filterClass')} onPress={() => setFilter('class')} />
          <FilterChip active={filter === 'school'} label={t('teacher.announcements.filterSchool')} onPress={() => setFilter('school')} />
          <FilterChip active={filter === 'important'} label={t('teacher.announcements.filterImportant')} onPress={() => setFilter('important')} />
        </View>

        <View style={styles.infoBanner}>
          <View style={styles.bannerIconBox}><Text style={styles.bannerIcon}>🔔</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>{t('teacher.announcements.bannerTitle')}</Text>
            <Text style={styles.bannerText}>{t('teacher.announcements.bannerText')}</Text>
          </View>
          <Text style={styles.bannerDecor}>📣</Text>
        </View>

        <View style={styles.statsRow}>
          <StatBox value={stats.total} label={t('teacher.announcements.statTotal')} icon="📣" />
          <StatBox value={stats.classCount} label={t('teacher.announcements.statClass')} icon="👥" />
          <StatBox value={stats.schoolCount} label={t('teacher.announcements.statSchool')} icon="🏫" />
        </View>

        {showForm ? (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingId ? t('teacher.announcements.formTitleEdit') : t('teacher.announcements.formTitleNew')}</Text>
            <TextInput style={styles.input} value={baslik} onChangeText={setBaslik} placeholder={t('teacher.announcements.titlePlaceholder')} placeholderTextColor="#999" />
            <TextInput style={[styles.input, styles.textArea]} value={icerik} onChangeText={setIcerik} placeholder={t('teacher.announcements.textPlaceholder')} multiline placeholderTextColor="#999" />
            <TouchableOpacity style={styles.saveButton} onPress={saveAnnouncement} disabled={saving} activeOpacity={0.85}>
              {saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveText}>{editingId ? t('teacher.announcements.updateButton') : t('teacher.announcements.sendButton')}</Text>}
            </TouchableOpacity>
          </View>
        ) : null}

        {visible.length === 0 ? (
          <EmptyState icon="📣" title={t('teacher.announcements.emptyTitle')} desc={t('teacher.announcements.emptyDesc')} />
        ) : (
          visible.map((item) => {
            const role = targetRoleOf(item);
            const isClass = role === 'sinif' || item.olusturanRol === 'ogretmen';
            const canEdit = item.olusturanRol === 'ogretmen';
            const dateText = item.tarih ? formatDate(item.tarih) : formatDate(item.createdAt || item.updatedAt || '');
            const timeText = timeTextOf(item);

            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTopRow}>
                  <Text style={[styles.typePill, isClass ? styles.classPill : styles.schoolPill]}>{isClass ? '👥 ' : '🏫 '}{getBadgeText(item)}</Text>
                  <View style={styles.topRightRow}>
                    <Text style={styles.date}>{dateText || '-'}</Text>
                    {isImportant(item) ? <Text style={styles.importantPill}>{t('teacher.announcements.importantBadge')}</Text> : null}
                  </View>
                </View>
                <Text style={styles.title}>{titleOf(item)}</Text>
                <Text style={styles.body} numberOfLines={2}>{textOf(item)}</Text>
                <View style={styles.bottomRow}>
                  <View style={[styles.dateIconBox, isClass ? styles.classDateIcon : styles.schoolDateIcon]}><Text style={styles.dateIcon}>📅</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dateText}>{dateText || t('teacher.announcements.noDateFallback')}</Text>
                    {timeText ? <Text style={styles.timeText}>{timeText}</Text> : null}
                    {item.senderName ? <Text style={styles.timeText}>{item.senderName}</Text> : null}
                  </View>
                  <TouchableOpacity style={styles.actionButtonSoft} onPress={() => openAnnouncement(item)} activeOpacity={0.85}>
                    <Text style={styles.actionButtonSoftText}>Detay</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.editButton, !canEdit && styles.disabledAction]} onPress={() => openEditForm(item)} activeOpacity={0.85}>
                    <Text style={styles.editButtonText}>{t('teacher.announcements.editButton')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.removeButton, !canEdit && styles.disabledAction]} onPress={() => removeAnnouncement(item)} activeOpacity={0.85}>
                    <Text style={styles.removeButtonText}>{t('teacher.announcements.deleteButton')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
     </KeyboardAvoidingView>
      <Modal visible={!!selectedAnnouncement} transparent animationType="slide" onRequestClose={() => { setSelectedAnnouncement(null); setReadStats(null); }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalEyebrow}>DUYURU DETAYI</Text>
              <TouchableOpacity style={styles.modalClose} onPress={() => { setSelectedAnnouncement(null); setReadStats(null); }}><Text style={styles.modalCloseText}>✕</Text></TouchableOpacity>
            </View>
            {selectedAnnouncement ? <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>{titleOf(selectedAnnouncement)}</Text>
              <Text style={styles.modalBody}>{textOf(selectedAnnouncement)}</Text>
              <View style={styles.modalDivider} />
              <Text style={styles.modalMeta}>🏫 {getBadgeText(selectedAnnouncement)}</Text>
              <Text style={styles.modalMeta}>📅 {formatDate(selectedAnnouncement.tarih || selectedAnnouncement.createdAt || selectedAnnouncement.updatedAt || '')} {timeTextOf(selectedAnnouncement)}</Text>
              {selectedAnnouncement.senderName ? <Text style={styles.modalMeta}>👤 {selectedAnnouncement.senderName}</Text> : null}
              {classIdsOf(selectedAnnouncement).includes(String(currentClass?.id)) ? <TouchableOpacity style={styles.readStatsButton} onPress={() => loadParentReadStats(selectedAnnouncement)} disabled={readStatsLoading}>
                {readStatsLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.readStatsButtonText}>Velilerin görüntüleme durumunu gör</Text>}
              </TouchableOpacity> : null}
              {readStats ? <View style={styles.readStatsCard}>
                <View style={styles.readStatsSummary}>
                  <View style={styles.readStat}><Text style={styles.readStatValue}>{readStats.hedeflenen}</Text><Text style={styles.readStatLabel}>Hedef veli</Text></View>
                  <View style={styles.readStat}><Text style={[styles.readStatValue,{color:'#159957'}]}>{readStats.goruntulenen}</Text><Text style={styles.readStatLabel}>Gördü</Text></View>
                  <View style={styles.readStat}><Text style={[styles.readStatValue,{color:'#D97706'}]}>{readStats.goruntulenmeyen}</Text><Text style={styles.readStatLabel}>Görmedi</Text></View>
                </View>
                {readStats.recipients.map((person) => <View key={person.userId} style={styles.recipientRow}>
                  <View style={{flex:1}}><Text style={styles.recipientName}>{person.adSoyad}</Text>{person.sinif ? <Text style={styles.recipientClass}>{person.sinif}</Text> : null}</View>
                  <View style={{alignItems:'flex-end'}}><Text style={[styles.recipientStatus,{color:person.goruldu?'#159957':'#D97706'}]}>{person.goruldu?'Görüntüledi':'Görüntülemedi'}</Text>{person.gorulduAt ? <Text style={styles.recipientDate}>{new Date(person.gorulduAt).toLocaleString('tr-TR')}</Text> : null}</View>
                </View>)}
              </View> : null}
            </ScrollView> : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function FilterChip({ active, label, onPress }) {
  return <TouchableOpacity style={[styles.filterChip, active && styles.filterChipActive]} onPress={onPress} activeOpacity={0.86}><Text style={[styles.filterText, active && styles.filterTextActive]}>{label}</Text></TouchableOpacity>;
}

function StatBox({ value, label, icon }) {
  return <View style={styles.statBox}><Text style={styles.statIcon}>{icon}</Text><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(12,18,35,0.55)', justifyContent: 'flex-end' },
  modalSheet: { maxHeight: '88%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: 30 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalEyebrow: { color: THEME.primary, fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  modalClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F4F8', alignItems: 'center', justifyContent: 'center' },
  modalCloseText: { color: '#526071', fontWeight: '900', fontSize: 17 },
  modalTitle: { color: THEME.text, fontWeight: '900', fontSize: 23, marginBottom: 14 },
  modalBody: { color: THEME.text, fontSize: 16, lineHeight: 25 },
  modalDivider: { height: 1, backgroundColor: '#E8EDF3', marginVertical: 18 },
  modalMeta: { color: THEME.muted, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  readStatsButton: { backgroundColor: THEME.primary, borderRadius: 15, padding: 14, alignItems: 'center', marginTop: 12, marginBottom: 12 },
  readStatsButtonText: { color: '#FFF', fontWeight: '900', fontSize: 13 },
  readStatsCard: { backgroundColor: '#F8FAFC', borderRadius: 18, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: THEME.border },
  readStatsSummary: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  readStat: { flex: 1, backgroundColor: '#FFF', borderRadius: 12, padding: 10, alignItems: 'center' },
  readStatValue: { color: THEME.primary, fontWeight: '900', fontSize: 20 },
  readStatLabel: { color: THEME.muted, fontWeight: '800', fontSize: 10, marginTop: 3 },
  recipientRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderTopWidth: 1, borderTopColor: '#E8EDF3', gap: 8 },
  recipientName: { color: THEME.text, fontWeight: '900', fontSize: 13 },
  recipientClass: { color: THEME.muted, fontSize: 11, marginTop: 3 },
  recipientStatus: { fontWeight: '900', fontSize: 11 },
  recipientDate: { color: THEME.muted, fontSize: 10, marginTop: 3 },
  safeArea: { flex: 1, backgroundColor: THEME.bg },
  content: { padding: 16, paddingBottom: 32 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  filterChip: { flexGrow: 1, backgroundColor: '#F7FCFF', borderWidth: 1, borderColor: '#BFE6FF', borderRadius: 18, paddingVertical: 11, paddingHorizontal: 12, alignItems: 'center' },
  filterChipActive: { backgroundColor: '#1976F3', borderColor: '#1976F3' },
  filterText: { color: THEME.text, fontWeight: '900', fontSize: 13 },
  filterTextActive: { color: '#FFF' },
  infoBanner: { backgroundColor: '#EAF7FF', borderWidth: 1, borderColor: '#BFE6FF', borderRadius: 22, padding: 14, marginBottom: 14, flexDirection: 'row', alignItems: 'center' },
  bannerIconBox: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#D8EEFF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  bannerIcon: { fontSize: 28 },
  bannerTitle: { color: THEME.text, fontWeight: '900', fontSize: 16 },
  bannerText: { color: THEME.muted, fontWeight: '700', marginTop: 4, lineHeight: 18 },
  bannerDecor: { fontSize: 34, marginLeft: 8 },
  statsRow: { flexDirection: 'row', gap: 9, marginBottom: 14 },
  statBox: { flex: 1, backgroundColor: THEME.card, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: THEME.border, alignItems: 'center' },
  statIcon: { fontSize: 20 },
  statValue: { color: THEME.primary, fontWeight: '900', fontSize: 18, marginTop: 3 },
  statLabel: { color: THEME.muted, fontWeight: '800', fontSize: 11, marginTop: 2 },
  formCard: { backgroundColor: THEME.card, borderRadius: 22, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: THEME.border, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, elevation: 2 },
  formTitle: { color: THEME.primary, fontWeight: '900', fontSize: 17, marginBottom: 10 },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 10, color: THEME.text, borderWidth: 1, borderColor: THEME.border, fontWeight: '700' },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  saveButton: { backgroundColor: THEME.primary, borderRadius: 14, padding: 14, alignItems: 'center' },
  saveText: { color: '#FFF', fontWeight: '900' },
  card: { backgroundColor: THEME.card, borderRadius: 25, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: THEME.border, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 13, elevation: 3 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 },
  topRightRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  typePill: { borderRadius: 99, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 8, fontWeight: '900', fontSize: 12 },
  classPill: { backgroundColor: '#EDE7FF', color: '#6C3DEB' },
  schoolPill: { backgroundColor: '#E9FAEE', color: '#16A05A' },
  importantPill: { backgroundColor: '#FFE7EE', color: '#E33355', borderRadius: 99, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 7, fontWeight: '900', fontSize: 11 },
  date: { color: THEME.muted, fontWeight: '900', fontSize: 12 },
  title: { fontSize: 20, fontWeight: '900', color: THEME.text, marginBottom: 8 },
  body: { color: THEME.muted, lineHeight: 22, fontWeight: '700', fontSize: 15 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  dateIconBox: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  classDateIcon: { backgroundColor: '#E9F5FF' },
  schoolDateIcon: { backgroundColor: '#EAF9F0' },
  dateIcon: { fontSize: 23 },
  dateText: { color: THEME.text, fontWeight: '900', fontSize: 13 },
  timeText: { color: THEME.muted, fontWeight: '700', fontSize: 11, marginTop: 3 },
  actionButtonSoft: { backgroundColor: '#EEF7FF', borderRadius: 15, paddingVertical: 11, paddingHorizontal: 10, marginLeft: 6 },
  actionButtonSoftText: { color: '#1976F3', fontWeight: '900', fontSize: 12 },
  editButton: { borderWidth: 1, borderColor: '#1976F3', borderRadius: 15, paddingVertical: 11, paddingHorizontal: 10, marginLeft: 6, backgroundColor: '#FFF' },
  editButtonText: { color: '#1976F3', fontWeight: '900', fontSize: 12 },
  removeButton: { borderWidth: 1, borderColor: '#FFD0D8', borderRadius: 15, paddingVertical: 11, paddingHorizontal: 10, marginLeft: 6, backgroundColor: '#FFF5F7' },
  removeButtonText: { color: '#E33355', fontWeight: '900', fontSize: 12 },
  disabledAction: { opacity: 0.45 },
});
