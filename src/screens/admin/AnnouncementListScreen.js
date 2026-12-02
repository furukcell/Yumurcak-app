// ============================================================
// YUMURCAK — AnnouncementListScreen.js
// Duyuru listesi
// ============================================================
import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, ActivityIndicator, Modal, ScrollView, Alert } from 'react-native';
import { ref, onValue, query, orderByChild, equalTo } from 'firebase/database';
import { database, functions } from '../../config/firebase';
import { httpsCallable } from 'firebase/functions';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

export default function AnnouncementListScreen() {
  const { i18n } = useTranslation();
  const navigation = useNavigation();
  const { kres, kullanici } = useAuth();
  const kresId = kres?.id || kullanici?.kresId;
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
  const [readStats, setReadStats] = useState(null);
  const [readStatsLoading, setReadStatsLoading] = useState(false);

  useEffect(() => {
    if (!kresId) {
      setAnnouncements([]);
      setLoading(false);
      return undefined;
    }

    const announcementsRef = query(ref(database, 'duyurular'), orderByChild('kresId'), equalTo(kresId));
    const unsubscribe = onValue(
      announcementsRef,
      (snapshot) => {
        const data = snapshot.val();
        if (data) {
          const list = Object.entries(data).map(([id, val]) => ({ id, ...val }));
          list.sort((a, b) => b.createdAt - a.createdAt);
          setAnnouncements(list);
        } else {
          setAnnouncements([]);
        }
        setLoading(false);
      },
      (error) => {
        console.warn('Duyurular okunamadı:', error);
        setAnnouncements([]);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [kresId]);

  const openAnnouncement = (item) => {
    setSelectedAnnouncement(item);
    setReadStats(null);
  };

  const loadReadStats = async () => {
    if (!selectedAnnouncement?.id) return;
    setReadStatsLoading(true);
    setReadStats(null);
    try {
      const callable = httpsCallable(functions, 'getAnnouncementReadStats');
      const response = await callable({ announcementId: selectedAnnouncement.id });
      setReadStats(response.data || {});
    } catch (error) {
      Alert.alert('Görüntülenme bilgisi alınamadı', error?.message || 'Duyuru istatistikleri alınamadı.');
    } finally {
      setReadStatsLoading(false);
    }
  };

  const targetLabel = (item) => {
    const target = item.targetRole || item.hedefRol || item.hedefTipi || 'all';
    if (target === 'sinif') return 'Sınıf duyurusu';
    if (target === 'veli') return 'Velilere';
    if (target === 'ogretmen') return 'Öğretmenlere';
    return 'Kurum duyurusu';
  };

  const dateLabel = (value) => {
    if (!value) return '-';
    const raw = String(value);
    const date = /^\\d{10,13}$/.test(raw)
      ? new Date(raw.length === 10 ? Number(raw) * 1000 : Number(raw))
      : new Date(value);
    return Number.isNaN(date.getTime()) ? raw : date.toLocaleString('tr-TR');
  };

  const renderItem = ({ item }) => (
    <TouchableOpacity
      style={[styles.card, item.priority === 'urgent' && styles.urgentCard]}
      onPress={() => openAnnouncement(item)}
      activeOpacity={0.86}
    >
      <Text style={styles.title}>{item.title || item.baslik || 'Duyuru'}</Text>
      <Text style={styles.msg} numberOfLines={2}>{item.message || item.icerik || '-'}</Text>
      <Text style={styles.date}>
        {item.senderName ? `${item.senderName} · ` : ''}
        {dateLabel(item.createdAt || item.tarih)}
      </Text>
      <Text style={styles.openHint}>Detayları gör ›</Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#27500A" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={announcements}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
      />
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('AnnouncementForm')}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      <Modal
        visible={!!selectedAnnouncement}
        transparent
        animationType="slide"
        onRequestClose={() => { setSelectedAnnouncement(null); setReadStats(null); }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalEyebrow}>DUYURU DETAYI</Text>
              <TouchableOpacity style={styles.modalClose} onPress={() => { setSelectedAnnouncement(null); setReadStats(null); }}>
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
            {selectedAnnouncement ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.modalTitle}>{selectedAnnouncement.title || selectedAnnouncement.baslik || 'Duyuru'}</Text>
                <Text style={styles.modalBody}>{selectedAnnouncement.message || selectedAnnouncement.icerik || '-'}</Text>
                <View style={styles.modalDivider} />
                <Text style={styles.modalMeta}>📢 {targetLabel(selectedAnnouncement)}</Text>
                <Text style={styles.modalMeta}>👤 {selectedAnnouncement.senderName || 'Kurum yönetimi'}</Text>
                <Text style={styles.modalMeta}>📅 {dateLabel(selectedAnnouncement.createdAt || selectedAnnouncement.tarih || selectedAnnouncement.updatedAt)}</Text>
                {selectedAnnouncement.priority === 'urgent' ? <Text style={styles.urgentMeta}>🚨 Acil duyuru</Text> : null}

                <TouchableOpacity style={styles.readStatsButton} onPress={loadReadStats} disabled={readStatsLoading}>
                  {readStatsLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.readStatsButtonText}>Görüntülenme durumunu gör</Text>}
                </TouchableOpacity>

                {readStats ? (
                  <View style={styles.readStatsCard}>
                    <View style={styles.readStatsSummary}>
                      <View style={styles.readStat}><Text style={styles.readStatValue}>{readStats.hedeflenen ?? 0}</Text><Text style={styles.readStatLabel}>Hedef kişi</Text></View>
                      <View style={styles.readStat}><Text style={[styles.readStatValue,{color:'#159957'}]}>{readStats.goruntulenen ?? 0}</Text><Text style={styles.readStatLabel}>Gördü</Text></View>
                      <View style={styles.readStat}><Text style={[styles.readStatValue,{color:'#D97706'}]}>{readStats.goruntulenmeyen ?? 0}</Text><Text style={styles.readStatLabel}>Görmedi</Text></View>
                    </View>
                    {(readStats.recipients || []).map((person) => (
                      <View key={person.userId} style={styles.recipientRow}>
                        <View style={{flex:1}}>
                          <Text style={styles.recipientName}>{person.adSoyad || 'İsimsiz kullanıcı'}</Text>
                          <Text style={styles.recipientClass}>{person.rol === 'veli' ? 'Veli' : person.rol === 'ogretmen' ? 'Öğretmen' : person.rol || ''}{person.sinif ? ` · ${person.sinif}` : ''}</Text>
                        </View>
                        <View style={{alignItems:'flex-end'}}>
                          <Text style={[styles.recipientStatus,{color:person.goruldu?'#159957':'#D97706'}]}>{person.goruldu?'Görüntüledi':'Görüntülemedi'}</Text>
                          {person.gorulduAt ? <Text style={styles.recipientDate}>{dateLabel(person.gorulduAt)}</Text> : null}
                        </View>
                      </View>
                    ))}
                    {(readStats.recipients || []).length === 0 ? <Text style={styles.emptyStats}>Bu duyuru için hedef kullanıcı bulunamadı.</Text> : null}
                  </View>
                ) : null}

                <TouchableOpacity style={styles.editButton} onPress={() => {
                  const id = selectedAnnouncement.id;
                  setSelectedAnnouncement(null);
                  setReadStats(null);
                  navigation.navigate('AnnouncementForm', { announcementId: id });
                }}>
                  <Text style={styles.editButtonText}>Duyuruyu düzenle</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16 },
  card: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12,
    marginBottom: 12, borderLeftWidth: 4, borderLeftColor: '#27500A',
  },
  urgentCard: { borderLeftColor: 'red', backgroundColor: '#fff0f0' },
  title: { fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  msg: { color: '#666' },
  date: { color: '#999', fontSize: 12, marginTop: 8, textAlign: 'right' },
  openHint: { color: '#27500A', fontWeight: '800', fontSize: 12, marginTop: 10, textAlign: 'right' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(12,18,35,0.55)', justifyContent: 'flex-end' },
  modalSheet: { maxHeight: '88%', backgroundColor: '#FFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 22, paddingBottom: 28 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalEyebrow: { color: '#27500A', fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  modalClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F4F8', alignItems: 'center', justifyContent: 'center' },
  modalCloseText: { color: '#526071', fontWeight: '900', fontSize: 17 },
  modalTitle: { color: '#17202A', fontWeight: '900', fontSize: 23, marginBottom: 14 },
  modalBody: { color: '#263238', fontSize: 16, lineHeight: 25 },
  modalDivider: { height: 1, backgroundColor: '#E8EDF3', marginVertical: 18 },
  modalMeta: { color: '#667085', fontSize: 13, fontWeight: '700', marginBottom: 9 },
  urgentMeta: { color: '#D92D20', fontWeight: '900', marginBottom: 8 },
  readStatsButton: { backgroundColor: '#27500A', borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 12, marginBottom: 12 },
  readStatsButtonText: { color: '#FFF', fontWeight: '900', fontSize: 13 },
  readStatsCard: { backgroundColor: '#F8FAFC', borderRadius: 18, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  readStatsSummary: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  readStat: { flex: 1, backgroundColor: '#FFF', borderRadius: 12, padding: 10, alignItems: 'center' },
  readStatValue: { color: '#27500A', fontWeight: '900', fontSize: 20 },
  readStatLabel: { color: '#667085', fontWeight: '800', fontSize: 10, marginTop: 3 },
  recipientRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderTopWidth: 1, borderTopColor: '#E8EDF3', gap: 8 },
  recipientName: { color: '#17202A', fontWeight: '900', fontSize: 13 },
  recipientClass: { color: '#667085', fontSize: 11, marginTop: 3 },
  recipientStatus: { fontWeight: '900', fontSize: 11 },
  recipientDate: { color: '#667085', fontSize: 10, marginTop: 3 },
  emptyStats: { color: '#667085', fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  editButton: { backgroundColor: '#EEF7FF', borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 8, marginBottom: 10 },
  editButtonText: { color: '#1976F3', fontWeight: '900' },
  fab: {
    position: 'absolute', right: 20, bottom: 20, width: 56, height: 56,
    borderRadius: 28, backgroundColor: '#27500A', justifyContent: 'center',
    alignItems: 'center', elevation: 4,
  },
  fabText: { fontSize: 30, color: '#fff' },
});
