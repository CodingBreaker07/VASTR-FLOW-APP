import {
  Check,
  Download,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { BusinessProfile, Invoice, InvoiceTheme } from '../types/billing';
import {
  exportInvoiceAsImage,
  exportInvoiceAsPdf,
  renderInvoiceToCanvas,
  triggerFileDownload,
} from '../utils/invoiceExporter';
import { buildWhatsAppLink, formatINR, formatShortDate } from '../utils/indianFormat';

interface InvoiceShareModalProps {
  invoice: Invoice;
  business: BusinessProfile;
  onClose: () => void;
  onMarkPaid?: (invoiceId: string) => void;
}

export const InvoiceShareModal: React.FC<InvoiceShareModalProps> = ({
  invoice,
  business,
  onClose,
  onMarkPaid,
}) => {
  const [theme, setTheme] = useState<InvoiceTheme>(invoice.theme || business.defaultTheme);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setRendering(true);
    renderInvoiceToCanvas(invoice, business, theme)
      .then((canvas) => {
        if (!active) return;
        setPreviewUrl(canvas.toDataURL('image/png'));
      })
      .catch(() => {
        if (!active) return;
        setStatusMessage('Unable to render invoice preview.');
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [invoice, business, theme]);

  const shareSummaryText = [
    `नमस्ते ${invoice.partyName} जी,`,
    `*${business.businessName}* की ओर से बिल विवरण:`,
    `बिल सं.: ${invoice.invoiceNumber} (${formatShortDate(invoice.invoiceDate)})`,
    `कुल राशि: ${formatINR(invoice.grandTotal, true)}`,
    invoice.balanceDue > 0
      ? `बकाया भुगतान: *${formatINR(invoice.balanceDue, true)}*\nकृपया जल्द भुगतान करने की कृपा करें।`
      : 'स्थिति: भुगतान पूर्ण (PAID)',
    business.upiId ? `UPI द्वारा भुगतान करें: ${business.upiId}` : '',
    invoice.eInvoice.enabled ? `IRN: ${invoice.eInvoice.irn.slice(0, 18)}...` : '',
    `धन्यवाद!\n— ${business.ownerName}`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleDownloadImage = async () => {
    setBusyAction('img');
    setStatusMessage(null);
    try {
      const { blob, filename } = await exportInvoiceAsImage(invoice, business, theme);
      triggerFileDownload(blob, filename);
      setStatusMessage(`Saved bill image (${filename}).`);
    } catch {
      setStatusMessage('Failed to generate PNG image.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    setStatusMessage(null);
    try {
      const { blob, filename } = await exportInvoiceAsPdf(invoice, business, theme);
      triggerFileDownload(blob, filename);
      setStatusMessage(`Saved E-Invoice PDF (${filename}).`);
    } catch {
      setStatusMessage('Failed to generate PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeShare = async (format: 'png' | 'pdf') => {
    setBusyAction(`share-${format}`);
    setStatusMessage(null);
    try {
      const { blob, filename } =
        format === 'png'
          ? await exportInvoiceAsImage(invoice, business, theme)
          : await exportInvoiceAsPdf(invoice, business, theme);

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
          title: `${business.businessName} - ${invoice.invoiceNumber}`,
          text: shareSummaryText,
          files: [file],
        });
        setStatusMessage(`Shared ${format.toUpperCase()} bill.`);
      } else {
        triggerFileDownload(blob, filename);
        setStatusMessage(
          `Downloaded ${filename} — attach it directly in WhatsApp or Email.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setStatusMessage(null);
      } else {
        setStatusMessage(`Saved file instead of system share.`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const whatsappHref = invoice.partyPhone
    ? buildWhatsAppLink(invoice.partyPhone, shareSummaryText)
    : `https://wa.me/?text=${encodeURIComponent(shareSummaryText)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${invoice.invoiceNumber} preview and export`}
    >
      <div className="bg-white w-full md:max-w-4xl max-h-[94vh] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate font-mono-num">
              {invoice.invoiceNumber} — {invoice.partyName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatShortDate(invoice.invoiceDate)} · {formatINR(invoice.grandTotal, true)} ·{' '}
              <span
                className={
                  invoice.paymentStatus === 'PAID'
                    ? 'text-emerald-700 font-semibold'
                    : 'text-amber-700 font-semibold'
                }
              >
                {invoice.paymentStatus}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Close invoice preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Theme Switcher Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                ['classic', 'Classic GST'],
                ['modern', 'Modern A4'],
                ['thermal', '80mm Thermal'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  theme === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {invoice.balanceDue > 0 && onMarkPaid ? (
            <button
              type="button"
              onClick={() => onMarkPaid(invoice.id)}
              className="h-9 px-3.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              Mark Fully Paid
            </button>
          ) : null}
        </div>

        {/* Live Rendered E-Invoice Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 md:p-6 flex justify-center">
          {rendering ? (
            <div className="py-20 text-sm text-slate-500">Rendering E-Invoice preview...</div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={`Invoice ${invoice.invoiceNumber}`}
              className={`shadow-md border border-slate-200 bg-white h-fit ${
                theme === 'thermal' ? 'max-w-[360px] w-full' : 'max-w-[680px] w-full'
              }`}
            />
          ) : null}
        </div>

        {/* Share & Download Action Footer */}
        <div className="p-4 border-t border-slate-200 bg-white space-y-2.5 shrink-0">
          {statusMessage ? (
            <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
              {statusMessage}
            </p>
          ) : null}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              type="button"
              onClick={() => handleNativeShare('png')}
              disabled={busyAction !== null}
              className="min-h-[46px] px-3 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              Send Image
            </button>

            <button
              type="button"
              onClick={() => handleNativeShare('pdf')}
              disabled={busyAction !== null}
              className="min-h-[46px] px-3 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-4 h-4 shrink-0" />
              Send PDF
            </button>

            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={busyAction !== null}
              className="min-h-[46px] px-3 bg-slate-100 text-slate-900 text-xs font-semibold rounded-xl hover:bg-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              Save PNG
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={busyAction !== null}
              className="min-h-[46px] px-3 bg-slate-100 text-slate-900 text-xs font-semibold rounded-xl hover:bg-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              Save PDF
            </button>

            <a
              href={whatsappHref}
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
