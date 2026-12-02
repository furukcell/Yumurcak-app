// ============================================================
// YUMURCAK — paymentHelpers.js
// Ortak ödeme / tahsilat hesapları. Eski ödeme kayıtlarıyla uyumludur.
// ============================================================

function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function paymentNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const clean = String(value ?? '0')
    .replace(/\./g, '')
    .replace(',', '.')
    .replace(/[^0-9.-]/g, '');
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getPaymentAmount(payment = {}) {
  return Math.max(0, paymentNumber(payment.tutar ?? payment.amount));
}

export function getCollectedAmount(payment = {}) {
  const amount = getPaymentAmount(payment);
  const rawStatus = String(payment.durum ?? payment.status ?? '').toLowerCase().trim();
  const raw = payment.tahsilatlar ?? payment.collections;
  const entries = Array.isArray(raw)
    ? raw
    : Object.values(safeObject(raw));

  const collectionTotal = entries.reduce((sum, entry) => {
    const item = safeObject(entry);
    return sum + Math.max(0, paymentNumber(
      item.tutar ?? item.tahsilatTutari ?? item.amount ?? item.miktar
    ));
  }, 0);

  // Eski kayıtlar tahsilat geçmişi tutmadan doğrudan "ödendi" olarak işaretlenmiş olabilir.
  const legacyPaid = ['odendi', 'ödendi', 'paid', 'tamamlandi', 'tamamlandı'].includes(rawStatus);
  const storedTotal = paymentNumber(
    payment.tahsilatToplam ?? payment.collectedAmount ?? payment.paidAmount
  );

  if (legacyPaid && collectionTotal <= 0 && storedTotal <= 0) return amount;
  return Math.min(amount, Math.max(collectionTotal, storedTotal, 0));
}

export function getRemainingAmount(payment = {}) {
  return Math.max(0, getPaymentAmount(payment) - getCollectedAmount(payment));
}

export function getPaymentStatus(payment = {}) {
  const rawStatus = String(payment.durum ?? payment.status ?? '').toLowerCase().trim();
  const amount = getPaymentAmount(payment);
  const collected = getCollectedAmount(payment);
  const remaining = getRemainingAmount(payment);

  if (['odendi', 'ödendi', 'paid', 'tamamlandi', 'tamamlandı'].includes(rawStatus)) return 'odendi';
  if (amount > 0 && remaining <= 0 && collected > 0) return 'odendi';
  if (['gecikti', 'geçti', 'late', 'overdue'].includes(rawStatus)) return 'gecikti';
  if (collected > 0 && remaining > 0) return 'kismi';
  return 'bekliyor';
}
