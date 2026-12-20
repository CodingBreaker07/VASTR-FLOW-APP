import { Download, FileText, Image as ImageIcon, MessageCircle, Share2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { BusinessProfile, GirviRecord } from '../types/billing';
import {
  exportGirviAsImage,
  exportGirviAsPdf,
  renderGirviReceiptToCanvas,
} from '../utils/girviExporter';
import { calculateGirviInterest } from '../utils/imageHelpers';
import { buildWhatsAppLink, formatINR, formatShortDate } from '../utils/indianFormat';
import { triggerFileDownload } from '../utils/invoiceExporter';

interface GirviReceiptModalProps {
  record: GirviRecord;
  business: BusinessProfile;
  onClose: () => void;
}

export const GirviReceiptModal: React.FC<GirviReceiptModalProps> = ({
  record,
  business,
  onClose,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const calc = calculateGirviInterest(record);

  useEffect(() => {
    let active = true;
    setRendering(true);
    renderGirviReceiptToCanvas(record, business)
      .then((canvas) => {
        if (active) setPreviewUrl(canvas.toDataURL('image/png'));
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [record, business]);

  const summaryText = [
    `नमस्ते ${record.borrowerName} जी,`,
    `*${business.businessName}* — गिरवी पर्ची`,
    `पर्ची सं.: ${record.girviNumber} (${formatShortDate(record.startDate)})`,
    `वस्तु: ${record.itemName} (${record.itemCategory})`,
    `मूलधन: ${formatINR(record.principalAmount)} @ ${record.monthlyInterestRate}%/माह`,
    record.status === 'RELEASED'
      ? 'स्थिति: छुड़ाई गई (बंद)'
      : `आज कुल देय: *${formatINR(calc.totalPayableNow)}* (ब्याज: ${formatINR(calc.netInterestDue)})`,
    business.upiId ? `UPI: ${business.upiId}` : '',
    `धन्यवाद!\n— ${business.ownerName}`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleDownload = async (format: 'png' | 'pdf') => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const { blob, filename } =
        format === 'png'
          ? await exportGirviAsImage(record, business)
          : await exportGirviAsPdf(record, business);
      triggerFileDownload(blob, filename);
      setStatusMsg(`Saved Girvi Parchi (${filename}).`);
    } catch {
      setStatusMsg('Could not export Girvi Parchi.');
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async (format: 'png' | 'pdf') => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const { blob, filename } =
        format === 'png'
          ? await exportGirviAsImage(record, business)
          : await exportGirviAsPdf(record, business);
      const file = new File([blob], filename, {
        type: format === 'png' ? 'image/png' : 'application/pdf',
      });
      if (
        typeof navigator !== 'undefined' &&
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `Girvi Parchi ${record.girviNumber}`,
          text: summaryText,
          files: [file],
        });
      } else {
        triggerFileDownload(blob, filename);
        setStatusMsg(`Downloaded ${filename} — attach it in WhatsApp.`);
      }
    } catch {
      setStatusMsg(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Girvi Parchi ${record.girviNumber}`}
    >
      <div className="bg-white w-full md:max-w-4xl max-h-[94vh] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden border border-slate-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate font-mono-num">
              {record.girviNumber} — {record.borrowerName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {record.itemName} · Principal {formatINR(record.principalAmount)} · {record.monthlyInterestRate}%/mo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Close Girvi receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 md:p-6 flex justify-center">
          {rendering ? (
            <div className="py-20 text-sm text-slate-500">Rendering Girvi Parchi...</div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={`Girvi Parchi ${record.girviNumber}`}
              className="max-w-[680px] w-full h-fit shadow-md border border-slate-200 bg-white"
            />
          ) : null}
        </div>

        <div className="p-4 border-t border-slate-200 bg-white space-y-2.5 shrink-0">
          {statusMsg ? (
            <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
              {statusMsg}
            </p>
          ) : null}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              type="button"
              onClick={() => handleShare('png')}
              disabled={busy}
              className="min-h-[46px] px-3 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              Send Image
            </button>
            <button
              type="button"
              onClick={() => handleShare('pdf')}
              disabled={busy}
              className="min-h-[46px] px-3 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-4 h-4 shrink-0" />
              Send PDF
            </button>
            <button
              type="button"
              onClick={() => handleDownload('png')}
              disabled={busy}
              className="min-h-[46px] px-3 bg-slate-100 text-slate-900 text-xs font-semibold rounded-xl hover:bg-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              Save PNG
            </button>
            <button
              type="button"
              onClick={() => handleDownload('pdf')}
              disabled={busy}
              className="min-h-[46px] px-3 bg-slate-100 text-slate-900 text-xs font-semibold rounded-xl hover:bg-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              Save PDF
            </button>
            <a
              href={
                record.borrowerPhone
                  ? buildWhatsAppLink(record.borrowerPhone, summaryText)
                  : `https://wa.me/?text=${encodeURIComponent(summaryText)}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="col-span-2 sm:col-span-1 min-h-[46px] px-3 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
