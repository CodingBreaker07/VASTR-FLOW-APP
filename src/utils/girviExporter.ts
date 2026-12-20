import { jsPDF } from 'jspdf';
import type { BusinessProfile, GirviRecord } from '../types/billing';
import { calculateGirviInterest } from './imageHelpers';
import { formatShortDate, numberToIndianWords } from './indianFormat';
import { canvasToPngBlob } from './invoiceExporter';

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  maxW: number,
  maxH: number
) {
  const ratio = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  ctx.drawImage(img, x + (maxW - w) / 2, y + (maxH - h) / 2, w, h);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${cur} ${words[i]}`;
    if (ctx.measureText(next).width <= maxW) {
      cur = next;
    } else {
      lines.push(cur);
      cur = words[i];
    }
  }
  lines.push(cur);
  return lines;
}

function fmtMoney(n: number): string {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function renderGirviReceiptToCanvas(
  record: GirviRecord,
  business: BusinessProfile
): Promise<HTMLCanvasElement> {
  const calc = calculateGirviInterest(record);
  const W = 1240;
  const H = 1754;
  const M = 56;
  const innerW = W - M * 2;

  const [logoImg, ownerSigImg, borrowerImg, thumbImg, borrowerSigImg, ...itemImgs] =
    await Promise.all([
      business.logoImage ? loadImg(business.logoImage).catch(() => null) : Promise.resolve(null),
      business.signatureImage
        ? loadImg(business.signatureImage).catch(() => null)
        : Promise.resolve(null),
      record.borrowerPhoto ? loadImg(record.borrowerPhoto).catch(() => null) : Promise.resolve(null),
      record.thumbImprintImage
        ? loadImg(record.thumbImprintImage).catch(() => null)
        : Promise.resolve(null),
      record.borrowerSignatureImage
        ? loadImg(record.borrowerSignatureImage).catch(() => null)
        : Promise.resolve(null),
      ...record.itemPhotos.slice(0, 3).map((src) => loadImg(src).catch(() => null)),
    ]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(M - 16, M - 16, innerW + 32, H - (M - 16) * 2);

  let y = M;

  // Top Header Strip
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GIRVI PARCHI / PLEDGE RECEIPT', M, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = record.status === 'RELEASED' ? '#059669' : calc.isOverdue ? '#DC2626' : '#1D4ED8';
  ctx.font = 'bold 15px "JetBrains Mono", monospace';
  ctx.fillText(
    `STATUS: ${record.status === 'RELEASED' ? 'RELEASED (CLOSED)' : calc.isOverdue ? 'OVERDUE' : 'ACTIVE PLEDGE'}`,
    W - M,
    y
  );
  y += 26;

  // Business Header
  let headerTextX = M;
  if (logoImg) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(M, y - 4, 96, 96);
    drawContain(ctx, logoImg, M + 4, y, 88, 88);
    headerTextX = M + 114;
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(business.businessName, headerTextX, y + 18);

  ctx.fillStyle = '#475569';
  ctx.font = '15px "DM Sans", sans-serif';
  ctx.fillText(business.address, headerTextX, y + 44);
  ctx.fillText(`Owner: ${business.ownerName}  |  Ph: ${business.phone}`, headerTextX, y + 68);

  // Girvi Metadata right side
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText(record.girviNumber, W - M, y + 18);
  ctx.font = '14px "DM Sans", sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(`Start Date: ${formatShortDate(record.startDate)}`, W - M, y + 44);
  ctx.fillText(`Due Date: ${formatShortDate(record.dueDate)}`, W - M, y + 66);
  if (record.packetLocation) {
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`Locker/Packet: ${record.packetLocation}`, W - M, y + 88);
  }

  y += 116;

  // Borrower Box + Borrower Photo
  const bBoxH = 190;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(M, y, innerW, bBoxH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(M, y, innerW, bBoxH);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 13px "DM Sans", sans-serif';
  ctx.fillText('BORROWER / PLEDGER DETAILS', M + 18, y + 26);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${record.borrowerName}${record.guardianName ? ` (${record.guardianName})` : ''}`,
    M + 18,
    y + 58
  );

  ctx.font = '15px "DM Sans", sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(`Mobile: ${record.borrowerPhone || '—'}`, M + 18, y + 86);
  ctx.fillText(`Address: ${record.borrowerAddress || '—'}`, M + 18, y + 112);
  ctx.font = '14px "JetBrains Mono", monospace';
  ctx.fillText(
    `ID Proof: ${record.idProofType}${record.idProofNumber ? ` — ${record.idProofNumber}` : ''}`,
    M + 18,
    y + 138
  );
  if (record.witnessName) {
    ctx.font = '14px "DM Sans", sans-serif';
    ctx.fillText(
      `Witness / Guarantor: ${record.witnessName}${record.witnessPhone ? ` (${record.witnessPhone})` : ''}`,
      M + 18,
      y + 164
    );
  }

  // Borrower Photo on right inside Borrower Box
  const photoBoxW = 148;
  const photoBoxH = 158;
  const photoX = W - M - photoBoxW - 16;
  const photoY = y + 16;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(photoX, photoY, photoBoxW, photoBoxH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(photoX, photoY, photoBoxW, photoBoxH);
  if (borrowerImg) {
    drawContain(ctx, borrowerImg, photoX + 4, photoY + 4, photoBoxW - 8, photoBoxH - 24);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '13px "DM Sans", sans-serif';
    ctx.fillText('Borrower Photo', photoX + photoBoxW / 2, photoY + photoBoxH / 2);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 11px "DM Sans", sans-serif';
  ctx.fillText('BORROWER PHOTO', photoX + photoBoxW / 2, photoY + photoBoxH - 6);

  y += bBoxH + 24;

  // Pledged Item Details Section
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(M, y, innerW, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px "DM Sans", sans-serif';
  ctx.fillText('PLEDGED ITEM / COLLATERAL PARTICULARS', M + 16, y + 25);
  y += 40;

  const itemDetailH = 166;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(M, y, innerW, itemDetailH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(M, y, innerW, itemDetailH);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${record.itemName} (${record.itemCategory})`, M + 18, y + 34);

  ctx.font = '15px "DM Sans", sans-serif';
  ctx.fillStyle = '#334155';
  let descY = y + 62;
  for (const ln of wrapText(ctx, record.itemDescription, innerW - 36).slice(0, 2)) {
    ctx.fillText(ln, M + 18, descY);
    descY += 22;
  }

  ctx.font = 'bold 14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#0F172A';
  const specs = [
    record.purityOrModel ? `Purity/Model: ${record.purityOrModel}` : '',
    record.grossWeightGrams ? `Gross Wt: ${record.grossWeightGrams}g` : '',
    record.netWeightGrams ? `Net Wt: ${record.netWeightGrams}g` : '',
    record.estimatedValue > 0 ? `Est. Value: ${fmtMoney(record.estimatedValue)}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');
  ctx.fillText(specs || 'As inspected & pledged', M + 18, y + 136);

  y += itemDetailH + 20;

  // Pledged Item Photos Gallery (up to 3)
  const validItemImgs = itemImgs.filter((img): img is HTMLImageElement => Boolean(img));
  if (validItemImgs.length > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.fillText('PLEDGED ITEM PHOTOGRAPHS', M, y + 14);
    y += 24;

    const slotW = (innerW - 24) / 3;
    const slotH = 196;
    validItemImgs.forEach((img, idx) => {
      const sx = M + idx * (slotW + 12);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(sx, y, slotW, slotH);
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(sx, y, slotW, slotH);
      drawContain(ctx, img, sx + 6, y + 6, slotW - 12, slotH - 12);
    });
    y += slotH + 24;
  }

  // Loan & Interest Summary Box
  const loanH = 216;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(M, y, innerW, loanH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(M, y, innerW, loanH);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('LOAN & INTEREST SUMMARY', M + 18, y + 28);

  const lColX = M + 18;
  const rColX = M + innerW * 0.52;

  const kv = (x: number, rowY: number, label: string, val: string, bold = false, color = '#0F172A') => {
    ctx.textAlign = 'left';
    ctx.font = '15px "DM Sans", sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(label, x, rowY);
    ctx.textAlign = 'right';
    ctx.font = `${bold ? 'bold ' : ''}16px "JetBrains Mono", monospace`;
    ctx.fillStyle = color;
    ctx.fillText(val, x + innerW * 0.44, rowY);
  };

  kv(lColX, y + 64, 'Principal Amount Given', fmtMoney(record.principalAmount), true);
  kv(lColX, y + 96, 'Interest Rate (Monthly)', `${record.monthlyInterestRate}% / month`, true);
  kv(lColX, y + 128, 'Elapsed Duration', `${calc.elapsedDays} days (${calc.elapsedMonths} mo)`);
  kv(lColX, y + 160, 'Principal Repaid', fmtMoney(record.principalRepaid));

  kv(rColX, y + 64, 'Accrued Interest', fmtMoney(calc.totalAccruedInterest));
  kv(rColX, y + 96, 'Interest Paid So Far', fmtMoney(record.interestPaid), false, '#059669');
  kv(rColX, y + 128, 'Net Interest Due', fmtMoney(calc.netInterestDue), true, '#B45309');
  kv(
    rColX,
    y + 164,
    record.status === 'RELEASED' ? 'Final Status' : 'Total Payable Today',
    record.status === 'RELEASED' ? 'SETTLED & RELEASED' : fmtMoney(calc.totalPayableNow),
    true,
    record.status === 'RELEASED' ? '#059669' : '#DC2626'
  );

  ctx.textAlign = 'left';
  ctx.font = 'bold 13px "DM Sans", sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(`Principal in Words: ${numberToIndianWords(record.principalAmount)}`, M + 18, y + 198);

  y += loanH + 26;

  // Declaration & Verification Signatures / Thumb Impression (3 columns at bottom)
  const sigY = Math.max(y, H - 320);

  ctx.textAlign = 'left';
  ctx.font = '13px "DM Sans", sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(
    'Declaration: I confirm pledging the above item(s) voluntarily against the stated loan amount and agree to the monthly interest & release terms.',
    M,
    sigY
  );

  const boxY = sigY + 20;
  const colW = (innerW - 32) / 3;
  const boxH = 190;

  const drawProofBox = (
    idx: number,
    title: string,
    img: HTMLImageElement | null,
    fallbackText: string
  ) => {
    const bx = M + idx * (colW + 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(bx, boxY, colW, boxH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(bx, boxY, colW, boxH);

    if (img) {
      drawContain(ctx, img, bx + 10, boxY + 10, colW - 20, boxH - 46);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'italic 16px Georgia, serif';
      ctx.fillText(fallbackText, bx + colW / 2, boxY + boxH / 2 - 6);
    }

    ctx.strokeStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(bx + 16, boxY + boxH - 32);
    ctx.lineTo(bx + colW - 16, boxY + boxH - 32);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.fillText(title, bx + colW / 2, boxY + boxH - 12);
  };

  // First box: Thumb Imprint image and/or Mobile Biometric Fingerprint verification stamp
  {
    const bx = M;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(bx, boxY, colW, boxH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(bx, boxY, colW, boxH);

    if (thumbImg) {
      drawContain(
        ctx,
        thumbImg,
        bx + 10,
        boxY + 10,
        colW - 20,
        record.biometricThumb?.verified ? boxH - 68 : boxH - 46
      );
      if (record.biometricThumb?.verified) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#059669';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.fillText(
          `✓ FINGERPRINT ${record.biometricThumb.credentialId}`,
          bx + colW / 2,
          boxY + boxH - 42
        );
      }
    } else if (record.biometricThumb?.verified) {
      ctx.fillStyle = '#ECFDF5';
      ctx.fillRect(bx + 16, boxY + 26, colW - 32, 102);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx + 16, boxY + 26, colW - 32, 102);
      ctx.lineWidth = 1;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#047857';
      ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('✓ FINGERPRINT VERIFIED', bx + colW / 2, boxY + 60);
      ctx.font = 'bold 13px "JetBrains Mono", monospace';
      ctx.fillStyle = '#065F46';
      ctx.fillText(record.biometricThumb.credentialId, bx + colW / 2, boxY + 86);
      ctx.font = '11px "DM Sans", sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText(
        new Date(record.biometricThumb.verifiedAt).toLocaleString('en-IN'),
        bx + colW / 2,
        boxY + 110
      );
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'italic 16px Georgia, serif';
      ctx.fillText('Optional / Not Taken', bx + colW / 2, boxY + boxH / 2 - 6);
    }

    ctx.strokeStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(bx + 16, boxY + boxH - 32);
    ctx.lineTo(bx + colW - 16, boxY + boxH - 32);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.fillText('THUMB / FINGERPRINT', bx + colW / 2, boxY + boxH - 12);
  }
  drawProofBox(1, 'BORROWER SIGNATURE', borrowerSigImg, record.borrowerName);
  drawProofBox(2, `OWNER (${business.ownerName})`, ownerSigImg, business.ownerName);

  return canvas;
}

export async function exportGirviAsImage(
  record: GirviRecord,
  business: BusinessProfile
): Promise<{ blob: Blob; filename: string }> {
  const canvas = await renderGirviReceiptToCanvas(record, business);
  const blob = await canvasToPngBlob(canvas);
  const filename = `${record.girviNumber}-${record.borrowerName.replace(/[^a-z0-9]+/gi, '_')}.png`;
  return { blob, filename };
}

export async function exportGirviAsPdf(
  record: GirviRecord,
  business: BusinessProfile
): Promise<{ blob: Blob; filename: string }> {
  const canvas = await renderGirviReceiptToCanvas(record, business);
  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  const blob = pdf.output('blob');
  const filename = `${record.girviNumber}-${record.borrowerName.replace(/[^a-z0-9]+/gi, '_')}.pdf`;
  return { blob, filename };
}
