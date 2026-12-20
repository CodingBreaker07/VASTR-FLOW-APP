import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, CheckCircle2, Keyboard, Plus, RefreshCw, X } from 'lucide-react';
import React, { useEffect, useId, useRef, useState } from 'react';

interface BarcodeScannerModalProps {
  title?: string;
  onScan: (code: string) => { found: boolean; message: string };
  onCreateNewWithBarcode?: (code: string) => void;
  onClose: () => void;
  allowContinuous?: boolean;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  title = 'Scan Barcode / QR',
  onScan,
  onCreateNewWithBarcode,
  onClose,
  allowContinuous = true,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const readerId = `barcode-reader-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const mountedRef = useRef(true);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);
  const [continuous, setContinuous] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [lastResult, setLastResult] = useState<{
    code: string;
    found: boolean;
    message: string;
  } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
      inst.clear();
    } catch {
      // Ignore cleanup errors when camera wasn't active
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    let active = true;

    const startScanner = async () => {
      setStarting(true);
      setCameraError(null);

      try {
        const html5QrCode = new Html5Qrcode(readerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const w = Math.min(300, Math.floor(viewfinderWidth * 0.82));
              const h = Math.min(180, Math.floor(viewfinderHeight * 0.45));
              return { width: Math.max(180, w), height: Math.max(120, h) };
            },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            if (!active || !mountedRef.current) return;
            const code = decodedText.trim();
            if (!code) return;

            const now = Date.now();
            if (
              lastScanRef.current.code === code &&
              now - lastScanRef.current.time < 1800
            ) {
              return;
            }
            lastScanRef.current = { code, time: now };

            const res = onScan(code);
            setLastResult({ code, found: res.found, message: res.message });

            if (res.found && !continuous) {
              stopCamera().finally(() => {
                if (mountedRef.current) onClose();
              });
            }
          },
          () => {
            // Frame decode miss — normal during live scanning
          }
        );

        if (active && mountedRef.current) {
          setStarting(false);
        }
      } catch (err) {
        if (!active || !mountedRef.current) return;
        setStarting(false);
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Camera access denied or unavailable.';
        setCameraError(
          msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')
            ? 'Camera permission was blocked. Allow camera access in your browser settings or type the barcode below.'
            : 'Unable to open rear camera on this device. You can type the barcode below instead.'
        );
      }
    };

    startScanner();

    return () => {
      active = false;
      mountedRef.current = false;
      void stopCamera();
    };
    // Intentionally re-run only when readerId or manual retry changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readerId, retryCount]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    const res = onScan(code);
    setLastResult({ code, found: res.found, message: res.message });
    setManualCode('');
    if (res.found && !continuous) {
      void stopCamera().finally(onClose);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white w-full md:max-w-md max-h-[92vh] rounded-t-3xl md:rounded-2xl overflow-hidden border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-5 h-5 text-blue-700 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 truncate">{title}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCamera().finally(onClose);
            }}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Close barcode scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-4 space-y-3 overflow-y-auto">
          <div className="relative bg-slate-900 rounded-2xl overflow-hidden min-h-[240px] flex items-center justify-center">
            <div id={readerId} className="w-full" />

            {starting && !cameraError ? (
              <div className="absolute inset-0 bg-slate-900/90 flex flex-col items-center justify-center gap-2 text-white text-xs">
                <Camera className="w-7 h-7 animate-pulse text-blue-400" />
                <span>Opening rear camera...</span>
              </div>
            ) : null}

            {cameraError ? (
              <div className="absolute inset-0 bg-slate-900 p-5 flex flex-col items-center justify-center text-center gap-3">
                <p className="text-xs text-slate-200 leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="h-9 px-3.5 bg-white text-slate-900 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Camera
                </button>
              </div>
            ) : null}
          </div>

          <p className="text-[11px] text-slate-500 text-center">
            Point camera at garment barcode tag (EAN-13, Code-128, UPC) or QR code.
          </p>

          {/* Last Scan Status */}
          {lastResult ? (
            <div
              className={`p-3 rounded-xl border text-xs flex flex-col gap-2 ${
                lastResult.found
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {lastResult.found ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : null}
                <div className="min-w-0">
                  <p className="font-semibold">{lastResult.message}</p>
                  <p className="font-mono-num text-[11px] opacity-80 mt-0.5">
                    Code: {lastResult.code}
                  </p>
                </div>
              </div>

              {!lastResult.found && onCreateNewWithBarcode ? (
                <button
                  type="button"
                  onClick={() => {
                    const code = lastResult.code;
                    void stopCamera().finally(() => {
                      onClose();
                      onCreateNewWithBarcode(code);
                    });
                  }}
                  className="h-9 px-3 bg-blue-700 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add New Product with This Barcode
                </button>
              ) : null}
            </div>
          ) : null}

          {allowContinuous ? (
            <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <span className="text-xs font-medium text-slate-700">
                Keep scanning multiple items
              </span>
              <input
                type="checkbox"
                checked={continuous}
                onChange={(e) => setContinuous(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
            </label>
          ) : null}

          {/* Manual Barcode Fallback */}
          <form onSubmit={handleManualSubmit} className="pt-2 border-t border-slate-100 flex gap-2">
            <div className="relative flex-1">
              <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter barcode / SKU manually..."
                className="w-full h-10 pl-9 pr-3 text-xs font-mono-num border border-slate-200 rounded-xl"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 bg-slate-900 text-white text-xs font-semibold rounded-xl shrink-0"
            >
              Add
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
