import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { ScreenShell, useNodeList, useParentBase, LoadingScreen, EmptyState, includesId, pad2 } from './parentShared';
import { useAppTheme } from '../../theme/ThemeProvider';
import { formatDisplayDate } from '../../utils/dateFormat';
import { getPaymentAmount, getCollectedAmount, getRemainingAmount, getPaymentStatus } from '../../utils/paymentHelpers';

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function formatMonthLabel(monthKey, t) {
  const parts = String(monthKey || '').split('-');
  const year = parts[0];
  const monthIndex = Number(parts[1]) - 1;
  const monthName = MONTH_KEYS[monthIndex] ? t(`common.months.${MONTH_KEYS[monthIndex]}`) : t('parent.payments.monthFallback');
  return `${monthName} ${year || ''}`.trim();
}

function getStatusMeta(statusKey, t) {
  const META = {
    odendi: { label: t('parent.payments.statusPaid'), icon: '✅', color: '#20B45B', bg: '#E9FBEF' },
    bekliyor: { label: t('parent.payments.statusWaiting'), icon: '⏳', color: '#FF9F1C', bg: '#FFF3DF' },
    gecikti: { label: t('parent.payments.statusOverdue'), icon: '❗', color: '#FF4D6D', bg: '#FFE8EC' },
    kayitYok: { label: t('parent.payments.statusNoRecord'), icon: '—', color: '#707386', bg: '#F1F2F6' },
    kismi: { label: 'Kısmi ödendi', icon: '🟠', color: '#D98200', bg: '#FFF3DF' },
  };
  return META[statusKey] || META.bekliyor;
}

export default function ParentPaymentsScreen({ navigation }) {
  const { t } = useTranslation();
  const base = useParentBase();
  const { theme } = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [tab, setTab] = useState('son12');

  const { loading, selectedChild, children, parentId, kresId, kresAdi, kres } = base;
  const payments = useNodeList('odemeler', kresId);
  const childIds = useMemo(() => children.map((c) => String(c.id)).filter(Boolean), [children]);

  const myPayments = useMemo(() => {
    if (!childIds.length && !parentId) return [];

    return payments
      .filter(Boolean)
      .filter((item) => {
        const itemChildId = String(item.cocukId || item.childId || '');
        const sameChild = itemChildId && childIds.includes(itemChildId);
        const directParent = parentId && (item.veliId === parentId || item.parentId === parentId);
        const paymentParentArray = parentId && includesId(item.veliIds || item.parentIds, parentId);
        return sameChild || directParent || paymentParentArray;
      })
      .filter((item) => !kresId || !item.kresId || item.kresId === kresId || item.kurumId === kresId)
      .map((item) => ({
        ...item,
        durum: normalizeStatus(item),
        monthKey: getPaymentMonthKey(item),
        tutarNumber: getPaymentAmount(item),
        tahsilatNumber: getCollectedAmount(item),
        kalanTutarNumber: getRemainingAmount(item),
      }))
      .sort((a, b) => getSortValue(b) - getSortValue(a));
  }, [payments, childIds, parentId, kresId]);

  const last12Months = useMemo(() => buildLastMonths(12, t), [t]);

  const monthlyRows = useMemo(() => {
    const targetChildId = selectedChild?.id ? String(selectedChild.id) : childIds[0];
    return last12Months.map((month) => {
      const record = myPayments.find((item) => {
        const sameMonth = item.monthKey === month.key;
        const itemChildId = String(item.cocukId || item.childId || '');
        return sameMonth && (!targetChildId || itemChildId === targetChildId);
      });
      return {
        ...month,
        record: record || null,
        status: record ? record.durum : 'kayitYok',
      };
    });
  }, [last12Months, myPayments, selectedChild?.id, childIds]);

  const stats = useMemo(() => {
    const son12Records = monthlyRows.map((row) => row.record).filter(Boolean);
    return {
      totalAmount: son12Records.reduce((sum, item) => sum + item.tutarNumber, 0),
      collectedAmount: son12Records.reduce((sum, item) => sum + item.tahsilatNumber, 0),
      remainingAmount: son12Records.reduce((sum, item) => sum + item.kalanTutarNumber, 0),
      paidCount: son12Records.filter((item) => item.durum === 'odendi').length,
      waitingCount: son12Records.filter((item) => item.durum === 'bekliyor').length,
      partialCount: son12Records.filter((item) => item.durum === 'kismi').length,
      overdueCount: son12Records.filter((item) => item.durum === 'gecikti').length,
      openAmount: son12Records.reduce((sum, item) => sum + item.kalanTutarNumber, 0),
    };
  }, [monthlyRows]);

  if (loading) return <LoadingScreen text={t('parent.payments.loading')} />;

  const iban = kres?.iban || kres?.IBAN || kres?.bankaIban || kres?.hesapIban || '';
  const ibanHolder = kres?.ibanAdSoyad || kres?.ibanHesapSahibi || kres?.hesapSahibi || '';

  function showIban() {
    if (!iban) {
      Alert.alert(t('parent.payments.ibanTitle'), t('parent.payments.ibanMissingDesc'));
      return;
    }
    Alert.alert(t('parent.payments.institutionIbanTitle'), `${ibanHolder ? `${ibanHolder}\\n\\n` : ''}${iban}`, [
      ...(ibanHolder ? [{ text: 'Hesap sahibini kopyala', onPress: () => Clipboard.setStringAsync(ibanHolder) }] : []),
      { text: 'IBAN kopyala', onPress: () => Clipboard.setStringAsync(iban) },
      { text: 'İkisini birlikte kopyala', onPress: () => Clipboard.setStringAsync(`${ibanHolder ? `${ibanHolder}\\n` : ''}${iban}`) },
      { text: 'Kapat', style: 'cancel' },
    ]);
  }

  return (
    <ScreenShell title={t('parent.payments.title')} emoji="💳" navigation={navigation} subtitle={kresAdi}>
      <View style={styles.heroCard}>
        <Text style={styles.heroTitle}>{t('parent.payments.heroTitle')}</Text>
        <Text style={styles.heroSubtitle}>{selectedChild ? getChildName(selectedChild, t) : t('parent.payments.heroSubtitleFallback')}</Text>
        <View style={styles.statGrid}>
          <StatBox styles={styles} label="Toplam borç" value={formatMoney(stats.totalAmount)} />
          <StatBox styles={styles} label="Tahsil edilen" value={formatMoney(stats.collectedAmount)} />
          <StatBox styles={styles} label="Kalan borç" value={formatMoney(stats.remainingAmount)} danger={stats.remainingAmount > 0} />
          <StatBox styles={styles} label={t('parent.payments.statPaid')} value={String(stats.paidCount)} />
          <StatBox styles={styles} label="Kısmi ödeme" value={String(stats.partialCount)} />
          <StatBox styles={styles} label={t('parent.payments.statOverdue')} value={String(stats.overdueCount)} danger={stats.overdueCount > 0} />
        </View>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabButton, tab === 'son12' && styles.tabActive]} onPress={() => setTab('son12')} activeOpacity={0.85}>
          <Text style={[styles.tabText, tab === 'son12' && styles.tabActiveText]}>{t('parent.payments.tabLast12')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, tab === 'tum' && styles.tabActive]} onPress={() => setTab('tum')} activeOpacity={0.85}>
          <Text style={[styles.tabText, tab === 'tum' && styles.tabActiveText]}>{t('parent.payments.tabAll')}</Text>
        </TouchableOpacity>
      </View>

      {!selectedChild ? (
        <EmptyState icon="👧" title={t('parent.payments.noChildTitle')} desc={t('parent.payments.noChildDesc')} />
      ) : tab === 'son12' ? (
        <View>
          {monthlyRows.map((row) => <MonthPaymentCard key={row.key} row={row} styles={styles} t={t} />)}
        </View>
      ) : myPayments.length === 0 ? (
        <EmptyState icon="💳" title={t('parent.payments.noRecordsTitle')} desc={t('parent.payments.noRecordsDesc')} />
      ) : (
        <View>
          {myPayments.map((item, index) => <PaymentCard key={item.id || `${item.cocukId || 'odeme'}-${index}`} item={item} styles={styles} t={t} />)}
        </View>
      )}

      <TouchableOpacity style={styles.ibanButton} onPress={showIban} activeOpacity={0.85}>
        <Text style={styles.ibanText}>{t('parent.payments.ibanButton')}</Text>
      </TouchableOpacity>
    </ScreenShell>
  );
}

function StatBox({ styles, label, value, danger }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, danger && styles.statDanger]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function MonthPaymentCard({ row, styles, t }) {
  const record = row.record;
  const status = getStatusMeta(record ? row.status : 'kayitYok', t);
  return (
    <View style={styles.monthCard}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.monthTitle}>{row.label}</Text>
        <Text style={styles.monthDesc} numberOfLines={1}>{record?.baslik || record?.title || record?.aciklama || t('parent.payments.monthlyRecordFallback')}</Text>
        {record?.sonOdemeTarihi ? <Text style={styles.dueDate}>{t('parent.payments.dueDate')}: {formatDisplayDate(record.sonOdemeTarihi)}</Text> : null}
        {record?.odemeTarihi ? <Text style={styles.paidDate}>{t('parent.payments.paidDate')}: {formatDisplayDate(record.odemeTarihi)}</Text> : null}
        {record?.tahsilatNumber > 0 ? <Text style={styles.collectedLine}>Tahsil edilen: {formatMoney(record.tahsilatNumber)}</Text> : null}
        {record?.kalanTutarNumber > 0 && record?.tahsilatNumber > 0 ? <Text style={styles.remainingLine}>Kalan: {formatMoney(record.kalanTutarNumber)}</Text> : null}
        {record?.tahsilatlar ? <CollectionHistory entries={record.tahsilatlar} styles={styles} /> : null}
      </View>
      <View style={styles.amountBlock}>
        <Text style={styles.amount}>{record ? formatMoney(record.tutarNumber) : '-'}</Text>
        <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
          <Text style={[styles.statusText, { color: status.color }]}>{status.icon} {status.label}</Text>
        </View>
      </View>
    </View>
  );
}

function PaymentCard({ item, styles, t }) {
  const status = getStatusMeta(item.durum, t);
  return (
    <View style={styles.paymentCard}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.paymentTitle} numberOfLines={1}>{item.baslik || item.aciklama || item.description || t('parent.payments.paymentFallback')}</Text>
        <Text style={styles.paymentDesc}>{item.donem || item.tarih || `${item.ay || ''} ${item.yil || ''}`.trim() || t('parent.payments.periodFallback')}</Text>
        {item.sonOdemeTarihi ? <Text style={styles.dueDate}>{t('parent.payments.dueDate')}: {formatDisplayDate(item.sonOdemeTarihi)}</Text> : null}
        {item.tahsilatNumber > 0 ? <Text style={styles.collectedLine}>Tahsil edilen: {formatMoney(item.tahsilatNumber)}</Text> : null}
        {item.kalanTutarNumber > 0 && item.tahsilatNumber > 0 ? <Text style={styles.remainingLine}>Kalan: {formatMoney(item.kalanTutarNumber)}</Text> : null}
        {item.tahsilatlar ? <CollectionHistory entries={item.tahsilatlar} styles={styles} /> : null}
      </View>
      <View style={styles.amountBlock}>
        <Text style={styles.amount}>{formatMoney(item.tutarNumber)}</Text>
        <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
          <Text style={[styles.statusText, { color: status.color }]}>{status.icon} {status.label}</Text>
        </View>
      </View>
    </View>
  );
}

function CollectionHistory({ entries, styles }) {
  const list = (Array.isArray(entries) ? entries : Object.values(entries || {})).filter(Boolean);
  if (!list.length) return null;
  return (
    <View style={styles.collectionHistory}>
      <Text style={styles.collectionHistoryTitle}>Tahsilat geçmişi</Text>
      {list.map((entry, index) => (
        <Text key={entry.id || `${entry.tarih || 'tarih'}-${index}`} style={styles.collectionHistoryLine}>
          {formatMoney(entry.tutar ?? entry.amount)} · {entry.tarih ? formatDisplayDate(entry.tarih) : 'Tarih yok'} · {methodLabel(entry.yontem)}{entry.aciklama ? ` · ${entry.aciklama}` : ''}
        </Text>
      ))}
    </View>
  );
}

function methodLabel(value) {
  return ({ nakit: 'Nakit', havale: 'Havale / EFT', kart: 'Kart', diger: 'Diğer' })[value] || value || 'Belirtilmedi';
}

function buildLastMonths(count, t) {
  const now = new Date();
  return Array.from({ length: count }).map((_, index) => {
    const d = new Date(now.getFullYear(), now.getMonth() - index, 1);
    const key = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    return { key, label: formatMonthLabel(key, t) };
  });
}

function normalizeStatus(item) {
  const helperStatus = getPaymentStatus(item);
  if (helperStatus === 'odendi') return 'odendi';
  if (helperStatus === 'kismi') return 'kismi';
  const raw = String(item?.durum || item?.status || '').toLowerCase().trim();
  if (['odendi', 'ödendi', 'paid', 'tamamlandi', 'tamamlandı'].includes(raw)) return 'odendi';
  if (['gecikti', 'geçti', 'late', 'overdue'].includes(raw)) return 'gecikti';
  const due = item?.sonOdemeTarihi || item?.dueDate;
  if (due && Date.parse(due) < Date.now()) return 'gecikti';
  return 'bekliyor';
}

function getPaymentMonthKey(item) {
  if (item?.tarih && String(item.tarih).length >= 7) return String(item.tarih).slice(0, 7);
  if (item?.donemKey) return String(item.donemKey).slice(0, 7);
  const year = Number(item?.yil || item?.year);
  const month = Number(item?.ay || item?.month);
  if (year && month) return `${year}-${pad2(month)}`;
  return '';
}

function getSortValue(item) {
  const monthKey = getPaymentMonthKey(item);
  if (monthKey) return Date.parse(`${monthKey}-01`);
  const raw = item?.sonOdemeTarihi || item?.tarih || item?.createdAt || item?.updatedAt || '';
  if (typeof raw === 'number') return raw;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMoney(value) {
  const number = toNumber(value);
  if (!Number.isFinite(number) || !number) return '-';
  return `${number.toLocaleString('tr-TR')} TL`;
}

function toNumber(value) {
  if (typeof value === 'number') return value;
  const clean = String(value || '0').replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
  const number = Number(clean);
  return Number.isFinite(number) ? number : 0;
}

function getChildName(child = {}, t) {
  return `${child.ad || ''} ${child.soyad || ''}`.trim() || child.adSoyad || child.isim || t('parent.payments.childFallback');
}

const createStyles = (theme) => {
  const t = theme || {};
  return StyleSheet.create({
    heroCard: { backgroundColor: t.primary, borderRadius: 24, padding: 18, marginBottom: 16, shadowColor: t.primary, shadowOpacity: 0.2, shadowRadius: 16, elevation: 5 },
    heroTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
    heroSubtitle: { color: 'rgba(255,255,255,0.82)', fontSize: 13, fontWeight: '700', marginTop: 4 },
    statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 14 },
    statBox: { width: '48%', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 16, padding: 12, marginTop: 8 },
    statLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '800' },
    statValue: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 4 },
    statDanger: { color: '#FFE08A' },
    tabRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    tabButton: { flex: 1, backgroundColor: t.card, borderRadius: 18, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: t.border },
    tabActive: { backgroundColor: t.primary, borderColor: t.primary },
    tabText: { color: t.text, fontWeight: '900', fontSize: 14 },
    tabActiveText: { color: '#FFFFFF' },
    monthCard: { backgroundColor: t.card, borderRadius: 20, padding: 15, marginBottom: 10, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: t.border },
    monthTitle: { color: t.text, fontSize: 15, fontWeight: '900' },
    monthDesc: { color: t.muted, fontSize: 12, fontWeight: '700', marginTop: 4 },
    paymentCard: { backgroundColor: t.card, borderRadius: 20, padding: 15, marginBottom: 10, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: t.border },
    paymentTitle: { color: t.text, fontSize: 15, fontWeight: '900' },
    paymentDesc: { color: t.muted, fontSize: 12, fontWeight: '700', marginTop: 4 },
    dueDate: { color: t.orange, fontSize: 11, fontWeight: '800', marginTop: 4 },
    paidDate: { color: t.green, fontSize: 11, fontWeight: '800', marginTop: 4 },
    collectedLine: { color: t.green, fontSize: 11, fontWeight: '800', marginTop: 4 },
    remainingLine: { color: t.orange, fontSize: 11, fontWeight: '800', marginTop: 3 },
    collectionHistory: { marginTop: 7, paddingTop: 6, borderTopWidth: 1, borderTopColor: t.border },
    collectionHistoryTitle: { color: t.text, fontSize: 10, fontWeight: '900', marginBottom: 3 },
    collectionHistoryLine: { color: t.muted, fontSize: 10, fontWeight: '700', marginTop: 2 },
    amountBlock: { alignItems: 'flex-end', marginLeft: 10, maxWidth: 126 },
    amount: { color: t.text, fontSize: 16, fontWeight: '900', textAlign: 'right' },
    statusBadge: { marginTop: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99 },
    statusText: { fontSize: 11, fontWeight: '900' },
    ibanButton: { alignSelf: 'flex-end', marginTop: 16, backgroundColor: t.primary, borderRadius: 20, paddingHorizontal: 24, paddingVertical: 14 },
    ibanText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  });
};
