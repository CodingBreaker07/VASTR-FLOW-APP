export interface IndianState {
  code: string;
  name: string;
}

export const INDIAN_STATES: IndianState[] = [
  { code: '27', name: 'Maharashtra' },
  { code: '07', name: 'Delhi' },
  { code: '24', name: 'Gujarat' },
  { code: '29', name: 'Karnataka' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '08', name: 'Rajasthan' },
  { code: '19', name: 'West Bengal' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '36', name: 'Telangana' },
  { code: '32', name: 'Kerala' },
  { code: '06', name: 'Haryana' },
  { code: '03', name: 'Punjab' },
];

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number, showDecimals = false): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  }).format(value);
}

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function daysPastDue(dueDateIso: string): number {
  const due = new Date(dueDateIso).getTime();
  if (Number.isNaN(due)) return 0;
  const diff = Math.floor((Date.now() - due) / 86_400_000);
  return Math.max(0, diff);
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`.trim();
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigits(rem));
  return parts.join(' ');
}

export function numberToIndianWords(amount: number): string {
  const num = Math.round(Math.abs(amount));
  if (num === 0) return 'Rupees Zero Only';

  const crore = Math.floor(num / 10_000_000);
  const lakh = Math.floor((num % 10_000_000) / 100_000);
  const thousand = Math.floor((num % 100_000) / 1_000);
  const rest = num % 1_000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigits(rest));

  return `Rupees ${parts.join(' ')} Only`;
}

/** Deterministic 64-char hex IRN fingerprint for GST e-invoice preview & QR payload */
export function generateEInvoiceMeta(gstin: string, invoiceNo: string, dateIso: string) {
  const seed = `${gstin}|${invoiceNo}|${dateIso}|VASTRAFLOW-EINVOICE`;
  let hashHex = '';
  for (let round = 0; round < 8; round++) {
    let h = 0x811c9dc5 ^ (round * 2654435761);
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    hashHex += (h >>> 0).toString(16).padStart(8, '0');
  }
  const ackSeed = parseInt(hashHex.slice(0, 10), 16) % 900000000000;
  const ackNo = String(112600000000000 + ackSeed);
  return {
    enabled: true,
    irn: hashHex,
    ackNo,
    ackDate: dateIso,
  };
}

export function buildUpiUri(upiId: string, businessName: string, amount: number, invoiceNo: string): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: businessName,
    am: amount > 0 ? amount.toFixed(2) : '',
    cu: 'INR',
    tn: `Bill ${invoiceNo}`,
  });
  return `upi://pay?${params.toString()}`;
}

export function buildWhatsAppLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}
