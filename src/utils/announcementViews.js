import { httpsCallable } from 'firebase/functions';
import { functions } from '../config/firebase';

const markAnnouncementViewedCallable = httpsCallable(functions, 'markAnnouncementViewed');

export async function markAnnouncementViewed(announcementId) {
  if (!announcementId) return null;
  const result = await markAnnouncementViewedCallable({ announcementId: String(announcementId) });
  return result.data || null;
}
