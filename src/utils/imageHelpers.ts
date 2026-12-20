import type { GirviRecord } from '../types/billing';
import { round2 } from './indianFormat';

/**
 * Resizes and compresses a mobile camera or gallery image file into a compact data URL
 * so photos, logos, QR codes, signatures, and thumbprints fit comfortably in localStorage.
 */
export async function compressImageFile(
  file: File,
  options: { maxDim?: number; quality?: number; outputPng?: boolean } = {}
): Promise<string> {
  const maxDim = options.maxDim ?? 640;
  const quality = options.quality ?? 0.76;
  const outputPng = options.outputPng ?? false;

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  if (!outputPng) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);

  return outputPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality);
}

export interface GirviCalculation {
  elapsedDays: number;
  elapsedMonths: number;
  remainingPrincipal: number;
  totalAccruedInterest: number;
  netInterestDue: number;
  totalPayableNow: number;
  isOverdue: boolean;
}

export function calculateGirviInterest(record: GirviRecord): GirviCalculation {
  const startMs = new Date(record.startDate).getTime();
  const endMs =
    record.status === 'RELEASED' && record.releasedDate
      ? new Date(record.releasedDate).getTime()
      : Date.now();

  const elapsedDays = Math.max(1, Math.floor((endMs - startMs) / 86_400_000));
  const elapsedMonths = round2(elapsedDays / 30);
  const remainingPrincipal = Math.max(0, round2(record.principalAmount - record.principalRepaid));

  // Simple monthly interest calculated pro-rata per day (30-day month standard in Indian Girvi)
  const totalAccruedInterest = round2(
    (record.principalAmount * (record.monthlyInterestRate / 100) * elapsedDays) / 30
  );
  const netInterestDue = Math.max(0, round2(totalAccruedInterest - record.interestPaid));
  const totalPayableNow =
    record.status === 'RELEASED' ? 0 : Math.round(remainingPrincipal + netInterestDue);

  const dueMs = new Date(record.dueDate).getTime();
  const isOverdue = record.status !== 'RELEASED' && !Number.isNaN(dueMs) && Date.now() > dueMs;

  return {
    elapsedDays,
    elapsedMonths,
    remainingPrincipal,
    totalAccruedInterest,
    netInterestDue,
    totalPayableNow,
    isOverdue,
  };
}
