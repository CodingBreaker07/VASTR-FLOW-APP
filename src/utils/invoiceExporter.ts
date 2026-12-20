import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { BusinessProfile, Invoice, InvoiceTheme } from '../types/billing';
import {
  buildUpiUri,
  formatShortDate,
  numberToIndianWords,
} from './indianFormat';

function docTypeHeading(docType: Invoice['docType']): string {
  switch (docType) {
    case 'TAX_INVOICE':
      return 'TAX INVOICE';
    case 'BILL_OF_SUPPLY':
      return 'BILL OF SUPPLY';
    case 'ESTIMATE':
      return 'ESTIMATE / QUOTATION';
    case 'CREDIT_NOTE':
      return 'CREDIT NOTE / RETURN';
  }
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  alignRight = false
) {
  const ratio = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  const dx = alignRight ? x + maxW - w : x + (maxW - w) / 2;
  const dy = y + (maxH - h) / 2;
  ctx.drawImage(img, dx, dy, w, h);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${current} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function fmtMoney(n: number): string {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function renderThermalCanvas(
  invoice: Invoice,
  business: BusinessProfile,
  upiQrImg: HTMLImageElement | null,
  irnQrImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  sigImg: HTMLImageElement | null
): Promise<HTMLCanvasElement> {
  const width = 680;
  const pad = 32;
  const inner = width - pad * 2;
  const estHeight =
    920 +
    invoice.items.length * 64 +
    (logoImg ? 110 : 0) +
    (upiQrImg ? 210 : 0) +
    (irnQrImg ? 180 : 0) +
    (sigImg ? 110 : 0);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = estHeight;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, estHeight);

  let y = 28;
  if (logoImg) {
    drawImageContain(ctx, logoImg, width / 2 - 48, y, 96, 84);
    y += 98;
  }

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(business.businessName.toUpperCase(), width / 2, y);
  y += 28;

  ctx.font = '16px "DM Sans", sans-serif';
  ctx.fillStyle = '#334155';
  for (const line of wrapText(ctx, business.address, inner)) {
    ctx.fillText(line, width / 2, y);
    y += 22;
  }
  ctx.fillText(`Ph: ${business.phone} | GSTIN: ${business.gstin}`, width / 2, y);
  y += 24;

  const dash = () => {
    ctx.save();
    ctx.strokeStyle = '#94A3B8';
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();
    ctx.restore();
    y += 22;
  };

  dash();
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(docTypeHeading(invoice.docType), width / 2, y);
  y += 28;

  ctx.textAlign = 'left';
  ctx.font = '16px "JetBrains Mono", monospace';
  ctx.fillText(`Bill No: ${invoice.invoiceNumber}`, pad, y);
  ctx.textAlign = 'right';
  ctx.fillText(`Date: ${formatShortDate(invoice.invoiceDate)}`, width - pad, y);
  y += 24;

  ctx.textAlign = 'left';
  ctx.font = '16px "DM Sans", sans-serif';
  ctx.fillText(`Party: ${invoice.partyName}`, pad, y);
  if (invoice.partyPhone) {
    ctx.textAlign = 'right';
    ctx.fillText(invoice.partyPhone, width - pad, y);
  }
  y += 22;
  if (invoice.partyGstin) {
    ctx.textAlign = 'left';
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillText(`Party GSTIN: ${invoice.partyGstin}`, pad, y);
    y += 22;
  }

  dash();

  ctx.font = 'bold 15px "DM Sans", sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.fillText('ITEM', pad, y);
  ctx.textAlign = 'right';
  ctx.fillText('QTY', width - pad - 205, y);
  ctx.fillText('RATE', width - pad - 115, y);
  ctx.fillText('AMT', width - pad, y);
  y += 14;
  dash();

  for (const item of invoice.items) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 16px "DM Sans", sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`${item.name} (${item.size})`.slice(0, 34), pad, y);
    y += 22;
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText(`HSN ${item.hsnCode} | GST ${item.gstRate}%`, pad, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`${item.qty} ${item.unit}`, width - pad - 205, y);
    ctx.fillText(item.rate.toFixed(0), width - pad - 115, y);
    ctx.font = 'bold 15px "JetBrains Mono", monospace';
    ctx.fillText(item.amount.toFixed(2), width - pad, y);
    y += 28;
  }

  dash();

  const row = (label: string, val: string, bold = false) => {
    ctx.textAlign = 'left';
    ctx.font = `${bold ? 'bold 20px' : '16px'} "DM Sans", sans-serif`;
    ctx.fillStyle = '#0F172A';
    ctx.fillText(label, pad, y);
    ctx.textAlign = 'right';
    ctx.font = `${bold ? 'bold 20px' : '16px'} "JetBrains Mono", monospace`;
    ctx.fillText(val, width - pad, y);
    y += bold ? 30 : 24;
  };

  row('Taxable Value', fmtMoney(invoice.taxableTotal));
  if (invoice.taxMode === 'INTRA_STATE') {
    row('CGST', fmtMoney(invoice.cgstTotal));
    row('SGST', fmtMoney(invoice.sgstTotal));
  } else {
    row('IGST', fmtMoney(invoice.igstTotal));
  }
  if (invoice.overallDiscount > 0) {
    row('Discount', `-${fmtMoney(invoice.overallDiscount)}`);
  }
  if (invoice.additionalChargeAmount > 0) {
    row(invoice.additionalChargeLabel || 'Extra Charges', fmtMoney(invoice.additionalChargeAmount));
  }
  y += 6;
  row('GRAND TOTAL', fmtMoney(invoice.grandTotal), true);
  row(`Received (${invoice.paymentMode})`, fmtMoney(invoice.amountReceived));
  if (invoice.balanceDue > 0) {
    row('Balance Due (Udhari)', fmtMoney(invoice.balanceDue));
  }

  dash();

  if (invoice.eInvoice.enabled && irnQrImg) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px "DM Sans", sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText('E-INVOICE DETAILS', pad, y);
    y += 20;
    ctx.font = '12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText(`IRN: ${invoice.eInvoice.irn.slice(0, 32)}`, pad, y);
    y += 16;
    ctx.fillText(`     ${invoice.eInvoice.irn.slice(32)}`, pad, y);
    y += 18;
    ctx.fillText(`Ack: ${invoice.eInvoice.ackNo} (${formatShortDate(invoice.eInvoice.ackDate)})`, pad, y);
    ctx.drawImage(irnQrImg, width - pad - 110, y - 56, 110, 110);
    y += 68;
    dash();
  }

  if (upiQrImg) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px "DM Sans", sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`Scan & Pay via UPI${business.upiId ? ` (${business.upiId})` : ''}`, width / 2, y);
    y += 12;
    drawImageContain(ctx, upiQrImg, width / 2 - 80, y, 160, 160);
    y += 176;
  }

  if (sigImg) {
    drawImageContain(ctx, sigImg, width / 2 - 90, y, 180, 64);
    y += 72;
    ctx.textAlign = 'center';
    ctx.font = '13px "DM Sans", sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(business.signatureLabel || 'Authorized Signatory', width / 2, y);
    y += 24;
  }

  ctx.textAlign = 'center';
  ctx.font = '14px "DM Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Thank you for your business!', width / 2, y);
  y += 32;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = width;
  finalCanvas.height = Math.min(y + 12, estHeight);
  finalCanvas.getContext('2d')!.drawImage(canvas, 0, 0);
  return finalCanvas;
}

export async function renderInvoiceToCanvas(
  invoice: Invoice,
  business: BusinessProfile,
  overrideTheme?: InvoiceTheme
): Promise<HTMLCanvasElement> {
  const theme = overrideTheme ?? invoice.theme ?? business.defaultTheme;

  const upiAmount = invoice.balanceDue > 0 ? invoice.balanceDue : invoice.grandTotal;
  const upiQrUrl =
    business.useCustomUpiQr && business.upiQrImage
      ? business.upiQrImage
      : business.upiId
        ? await QRCode.toDataURL(
            buildUpiUri(business.upiId, business.businessName, upiAmount, invoice.invoiceNumber),
            { margin: 1, width: 240, color: { dark: '#0F172A', light: '#FFFFFF' } }
          )
        : null;

  const irnPayload = JSON.stringify({
    SellerGstin: business.gstin,
    BuyerGstin: invoice.partyGstin || 'URP',
    DocNo: invoice.invoiceNumber,
    DocDt: invoice.invoiceDate,
    TotInvVal: invoice.grandTotal,
    Irn: invoice.eInvoice.irn,
  });

  const irnQrUrl = invoice.eInvoice.enabled
    ? await QRCode.toDataURL(irnPayload, {
        margin: 1,
        width: 240,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      })
    : null;

  const [upiQrImg, irnQrImg, logoImg, sigImg] = await Promise.all([
    upiQrUrl ? loadImg(upiQrUrl).catch(() => null) : Promise.resolve(null),
    irnQrUrl ? loadImg(irnQrUrl).catch(() => null) : Promise.resolve(null),
    business.logoImage ? loadImg(business.logoImage).catch(() => null) : Promise.resolve(null),
    business.signatureImage
      ? loadImg(business.signatureImage).catch(() => null)
      : Promise.resolve(null),
  ]);

  if (theme === 'thermal') {
    return renderThermalCanvas(invoice, business, upiQrImg, irnQrImg, logoImg, sigImg);
  }

  const W = 1240;
  const H = 1754;
  const M = 56;
  const innerW = W - M * 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const accent = theme === 'modern' ? '#1D4ED8' : '#0F172A';
  const softBg = theme === 'modern' ? '#EFF6FF' : '#F8FAFC';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  if (theme === 'classic') {
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(M - 16, M - 16, innerW + 32, H - (M - 16) * 2);
  }

  let y = M;

  if (theme === 'modern') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 16);
    y = M + 8;
  }

  ctx.fillStyle = accent;
  ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(docTypeHeading(invoice.docType), M, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748B';
  ctx.font = '14px "DM Sans", sans-serif';
  ctx.fillText('ORIGINAL FOR RECIPIENT', W - M, y);
  y += 26;

  // Business Logo + Details (Left)
  let textStartX = M;
  if (logoImg) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(M, y - 6, 112, 112);
    drawImageContain(ctx, logoImg, M + 4, y - 2, 104, 104);
    textStartX = M + 130;
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(business.businessName, textStartX, y + 16);

  ctx.fillStyle = '#475569';
  ctx.font = '15px "DM Sans", sans-serif';
  ctx.fillText(business.tagline || business.businessCategory || 'Retail & Wholesale', textStartX, y + 40);

  const addrLines = wrapText(ctx, business.address, logoImg ? 560 : 680);
  let ay = y + 64;
  for (const line of addrLines) {
    ctx.fillText(line, textStartX, ay);
    ay += 21;
  }
  ctx.font = 'bold 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#0F172A';
  const regLine = [
    `GSTIN: ${business.gstin}`,
    business.panNumber ? `PAN: ${business.panNumber}` : '',
    `State: ${business.state} (${business.stateCode})`,
  ]
    .filter(Boolean)
    .join('  |  ');
  ctx.fillText(regLine, textStartX, ay + 6);

  ctx.font = '14px "DM Sans", sans-serif';
  ctx.fillStyle = '#334155';
  const contactLine = [
    `Ph: ${business.phone}`,
    business.alternatePhone ? business.alternatePhone : '',
    business.email ? `Email: ${business.email}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  ctx.fillText(contactLine, textStartX, ay + 28);

  if (invoice.eInvoice.enabled && irnQrImg) {
    const qrSize = 134;
    const qrX = W - M - qrSize;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(qrX - 8, y - 10, qrSize + 16, qrSize + 36);
    ctx.drawImage(irnQrImg, qrX, y - 2, qrSize, qrSize);
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px "DM Sans", sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('SIGNED E-INVOICE QR', qrX + qrSize / 2, y + qrSize + 18);
  }

  y = Math.max(ay + 50, y + 174);

  if (invoice.eInvoice.enabled) {
    ctx.fillStyle = softBg;
    ctx.fillRect(M, y, innerW, 56);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.strokeRect(M, y, innerW, 56);

    ctx.textAlign = 'left';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText('IRN:', M + 14, y + 22);
    ctx.font = '13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(invoice.eInvoice.irn, M + 54, y + 22);

    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText('Ack No:', M + 14, y + 44);
    ctx.font = '13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(
      `${invoice.eInvoice.ackNo}     |     Ack Date: ${formatShortDate(invoice.eInvoice.ackDate)}`,
      M + 74,
      y + 44
    );
    y += 72;
  }

  // Bill To & Invoice Meta
  const metaH = 148;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(M, y, innerW, metaH);
  ctx.beginPath();
  ctx.moveTo(M + innerW * 0.56, y);
  ctx.lineTo(M + innerW * 0.56, y + metaH);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 13px "DM Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('BILL TO', M + 16, y + 24);
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(invoice.partyName, M + 16, y + 52);

  ctx.font = '15px "DM Sans", sans-serif';
  ctx.fillStyle = '#334155';
  let by = y + 76;
  if (invoice.partyAddress) {
    for (const ln of wrapText(ctx, invoice.partyAddress, innerW * 0.52).slice(0, 2)) {
      ctx.fillText(ln, M + 16, by);
      by += 20;
    }
  }
  const partyMetaLine = [
    invoice.partyPhone ? `Ph: ${invoice.partyPhone}` : '',
    invoice.partyGstin ? `GSTIN: ${invoice.partyGstin}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');
  if (partyMetaLine) {
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillText(partyMetaLine, M + 16, y + 132);
  }

  const rx = M + innerW * 0.56 + 18;
  const rv = W - M - 16;
  const metaRows: Array<[string, string]> = [
    ['Invoice No.', invoice.invoiceNumber],
    ['Invoice Date', formatShortDate(invoice.invoiceDate)],
    ['Due Date', formatShortDate(invoice.dueDate)],
    ['Place of Supply', `${invoice.placeOfSupply} (${invoice.placeOfSupplyCode})`],
    ['Payment Status', `${invoice.paymentStatus} (${invoice.paymentMode})`],
  ];
  let my = y + 28;
  for (const [label, val] of metaRows) {
    ctx.textAlign = 'left';
    ctx.font = '14px "DM Sans", sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText(label, rx, my);
    ctx.textAlign = 'right';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(val, rv, my);
    my += 26;
  }

  y += metaH + 20;

  // Items Table
  const headerH = 44;
  ctx.fillStyle = accent;
  ctx.fillRect(M, y, innerW, headerH);

  const cols = {
    sno: M + 14,
    item: M + 58,
    hsn: M + 490,
    qty: M + 610,
    rate: M + 740,
    disc: M + 845,
    gst: M + 960,
    amt: W - M - 14,
  };

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('#', cols.sno, y + 27);
  ctx.fillText('GARMENT / ITEM', cols.item, y + 27);
  ctx.fillText('HSN', cols.hsn, y + 27);
  ctx.textAlign = 'right';
  ctx.fillText('QTY', cols.qty, y + 27);
  ctx.fillText('RATE', cols.rate, y + 27);
  ctx.fillText('DISC', cols.disc, y + 27);
  ctx.fillText('GST', cols.gst, y + 27);
  ctx.fillText('AMOUNT', cols.amt, y + 27);

  y += headerH;

  invoice.items.forEach((item, idx) => {
    const rowH = 54;
    ctx.fillStyle = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
    ctx.fillRect(M, y, innerW, rowH);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(M, y, innerW, rowH);

    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillText(String(idx + 1), cols.sno, y + 24);

    ctx.font = 'bold 15px "DM Sans", sans-serif';
    ctx.fillText(item.name.slice(0, 36), cols.item, y + 23);
    ctx.font = '12px "DM Sans", sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText(`SKU: ${item.sku} · Size: ${item.size}`, cols.item, y + 42);

    ctx.fillStyle = '#334155';
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillText(item.hsnCode, cols.hsn, y + 28);

    ctx.textAlign = 'right';
    ctx.fillText(`${item.qty} ${item.unit}`, cols.qty, y + 28);
    ctx.fillText(item.rate.toFixed(2), cols.rate, y + 28);
    ctx.fillText(item.discountAmount > 0 ? item.discountAmount.toFixed(0) : '-', cols.disc, y + 28);
    ctx.fillText(`${item.gstRate}%`, cols.gst, y + 28);

    ctx.font = 'bold 15px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(item.amount.toFixed(2), cols.amt, y + 28);
    y += rowH;
  });

  y += 22;

  const leftW = innerW * 0.54;
  const rightX = M + leftW + 24;
  const rightW = innerW - leftW - 24;

  ctx.fillStyle = softBg;
  ctx.fillRect(M, y, leftW, 92);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(M, y, leftW, 92);

  ctx.textAlign = 'left';
  ctx.font = 'bold 13px "DM Sans", sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText('GST TAX SUMMARY', M + 14, y + 24);

  ctx.font = '14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(`Taxable Value: ${fmtMoney(invoice.taxableTotal)}`, M + 14, y + 50);
  if (invoice.taxMode === 'INTRA_STATE') {
    ctx.fillText(
      `CGST: ${fmtMoney(invoice.cgstTotal)}   |   SGST: ${fmtMoney(invoice.sgstTotal)}`,
      M + 14,
      y + 74
    );
  } else {
    ctx.fillText(`IGST (Inter-State): ${fmtMoney(invoice.igstTotal)}`, M + 14, y + 74);
  }

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 13px "DM Sans", sans-serif';
  ctx.fillText('AMOUNT IN WORDS', M, y + 122);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 15px "DM Sans", sans-serif';
  let wy = y + 146;
  for (const ln of wrapText(ctx, numberToIndianWords(invoice.grandTotal), leftW)) {
    ctx.fillText(ln, M, wy);
    wy += 22;
  }

  let ty = y;
  const totalBoxH = 236;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(rightX, ty, rightW, totalBoxH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(rightX, ty, rightW, totalBoxH);

  const tRow = (label: string, val: string, opts?: { bold?: boolean; highlight?: boolean; color?: string }) => {
    if (opts?.highlight) {
      ctx.fillStyle = accent;
      ctx.fillRect(rightX, ty, rightW, 44);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.font = 'bold 17px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(label, rightX + 16, ty + 28);
      ctx.textAlign = 'right';
      ctx.font = 'bold 19px "JetBrains Mono", monospace';
      ctx.fillText(val, rightX + rightW - 16, ty + 28);
      ty += 44;
      return;
    }
    ctx.textAlign = 'left';
    ctx.font = `${opts?.bold ? 'bold ' : ''}15px "DM Sans", sans-serif`;
    ctx.fillStyle = opts?.color || '#334155';
    ctx.fillText(label, rightX + 16, ty + 24);
    ctx.textAlign = 'right';
    ctx.font = `${opts?.bold ? 'bold ' : ''}15px "JetBrains Mono", monospace`;
    ctx.fillStyle = opts?.color || '#0F172A';
    ctx.fillText(val, rightX + rightW - 16, ty + 24);
    ty += 30;
  };

  tRow('Subtotal', fmtMoney(invoice.subtotal));
  if (invoice.overallDiscount > 0) {
    tRow('Bill Discount', `-${fmtMoney(invoice.overallDiscount)}`, { color: '#059669' });
  }
  if (invoice.additionalChargeAmount > 0) {
    tRow(invoice.additionalChargeLabel || 'Extra Charges', fmtMoney(invoice.additionalChargeAmount));
  }
  tRow('Total GST', fmtMoney(invoice.cgstTotal + invoice.sgstTotal + invoice.igstTotal));
  if (invoice.roundOff !== 0) {
    tRow('Round Off', `${invoice.roundOff > 0 ? '+' : ''}${invoice.roundOff.toFixed(2)}`);
  }
  ty += 6;
  tRow('GRAND TOTAL', fmtMoney(invoice.grandTotal), { highlight: true });
  ty += 4;
  tRow(`Received (${invoice.paymentMode})`, fmtMoney(invoice.amountReceived), { bold: true, color: '#059669' });
  tRow('Balance Due', fmtMoney(invoice.balanceDue), {
    bold: true,
    color: invoice.balanceDue > 0 ? '#DC2626' : '#0F172A',
  });

  // Bottom Bank + UPI QR + Owner Signature + Terms
  const footerY = Math.max(y + totalBoxH + 36, H - 360);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(M, footerY);
  ctx.lineTo(W - M, footerY);
  ctx.stroke();

  if (upiQrImg) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.strokeRect(M, footerY + 18, 146, 146);
    drawImageContain(ctx, upiQrImg, M + 4, footerY + 22, 138, 138);
  }
  const bankX = upiQrImg ? M + 164 : M;
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText('BANK & UPI PAYMENT DETAILS', bankX, footerY + 38);
  ctx.font = '14px "DM Sans", sans-serif';
  ctx.fillStyle = '#334155';
  if (business.upiId) ctx.fillText(`UPI ID: ${business.upiId}`, bankX, footerY + 62);
  if (business.bankAccountHolder) ctx.fillText(`A/C Name: ${business.bankAccountHolder}`, bankX, footerY + 84);
  ctx.fillText(`Bank: ${business.bankName}`, bankX, footerY + 106);
  ctx.font = '14px "JetBrains Mono", monospace';
  ctx.fillText(`A/C: ${business.accountNo}  |  IFSC: ${business.ifsc}`, bankX, footerY + 130);
  if (business.udyamNumber) {
    ctx.font = '12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#64748B';
    ctx.fillText(`MSME / Udyam: ${business.udyamNumber}`, bankX, footerY + 152);
  }

  // Owner Signature Block (Right)
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(`For ${business.businessName}`, W - M, footerY + 38);

  if (sigImg) {
    drawImageContain(ctx, sigImg, W - M - 240, footerY + 48, 240, 80, true);
  } else {
    ctx.font = 'italic 28px Georgia, serif';
    ctx.fillStyle = accent;
    ctx.fillText(business.ownerName, W - M, footerY + 112);
  }

  ctx.strokeStyle = '#94A3B8';
  ctx.beginPath();
  ctx.moveTo(W - M - 240, footerY + 136);
  ctx.lineTo(W - M, footerY + 136);
  ctx.stroke();

  ctx.font = '13px "DM Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText(business.signatureLabel || 'Authorized Signatory', W - M, footerY + 158);

  ctx.textAlign = 'left';
  ctx.font = 'bold 13px "DM Sans", sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText('TERMS & CONDITIONS', M, footerY + 202);
  ctx.font = '13px "DM Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  let termY = footerY + 224;
  for (const ln of wrapText(ctx, invoice.terms || business.defaultTerms, innerW).slice(0, 4)) {
    ctx.fillText(ln, M, termY);
    termY += 20;
  }

  return canvas;
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode invoice image'));
    }, 'image/png');
  });
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportInvoiceAsImage(
  invoice: Invoice,
  business: BusinessProfile,
  theme?: InvoiceTheme
): Promise<{ blob: Blob; filename: string }> {
  const canvas = await renderInvoiceToCanvas(invoice, business, theme);
  const blob = await canvasToPngBlob(canvas);
  const filename = `${invoice.invoiceNumber}-${invoice.partyName.replace(/[^a-z0-9]+/gi, '_')}.png`;
  return { blob, filename };
}

export async function exportInvoiceAsPdf(
  invoice: Invoice,
  business: BusinessProfile,
  theme?: InvoiceTheme
): Promise<{ blob: Blob; filename: string }> {
  const activeTheme = theme ?? invoice.theme ?? business.defaultTheme;
  const canvas = await renderInvoiceToCanvas(invoice, business, activeTheme);
  const imgData = canvas.toDataURL('image/png');

  let pdf: jsPDF;
  if (activeTheme === 'thermal') {
    const widthMm = 80;
    const heightMm = Math.max(120, Math.round((canvas.height / canvas.width) * widthMm));
    pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [widthMm, heightMm],
    });
    pdf.addImage(imgData, 'PNG', 0, 0, widthMm, heightMm);
  } else {
    pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  }

  const blob = pdf.output('blob');
  const filename = `${invoice.invoiceNumber}-${invoice.partyName.replace(/[^a-z0-9]+/gi, '_')}.pdf`;
  return { blob, filename };
}
