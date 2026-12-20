import { Camera, Check, Eraser, PenTool, Trash2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { compressImageFile } from '../utils/imageHelpers';

interface SignaturePadProps {
  label: string;
  helperText?: string;
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  allowCameraUpload?: boolean;
  cameraLabel?: string;
  inkColor?: string;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  label,
  helperText,
  value,
  onChange,
  allowCameraUpload = true,
  cameraLabel = 'Photo / Upload',
  inkColor = '#0F172A',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [showPad, setShowPad] = useState(!value);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!showPad) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [showPad, inkColor]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  const saveCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokes) return;
    onChange(canvas.toDataURL('image/png'));
    setShowPad(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      const compressed = await compressImageFile(file, {
        maxDim: 520,
        quality: 0.8,
        outputPng: false,
      });
      onChange(compressed);
      setShowPad(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load image');
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-800">{label}</p>
          {helperText ? <p className="text-[11px] text-slate-500">{helperText}</p> : null}
        </div>
        <div className="flex items-center gap-1.5">
          {!showPad ? (
            <button
              type="button"
              onClick={() => {
                setShowPad(true);
                setHasStrokes(false);
              }}
              className="h-9 px-3 text-xs font-semibold bg-slate-100 text-slate-800 rounded-lg hover:bg-slate-200 inline-flex items-center gap-1.5"
            >
              <PenTool className="w-3.5 h-3.5" />
              Draw Sign
            </button>
          ) : null}

          {allowCameraUpload ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-9 px-3 text-xs font-semibold bg-slate-100 text-slate-800 rounded-lg hover:bg-slate-200 inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraLabel}
              </button>
            </>
          ) : null}

          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setShowPad(true);
                setHasStrokes(false);
              }}
              className="h-9 w-9 inline-flex items-center justify-center text-red-600 bg-red-50 rounded-lg hover:bg-red-100"
              aria-label={`Remove ${label}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {uploadError ? <p className="text-xs text-red-600">{uploadError}</p> : null}

      {showPad ? (
        <div className="border border-slate-300 rounded-xl overflow-hidden bg-white">
          <canvas
            ref={canvasRef}
            width={640}
            height={220}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="w-full h-36 sm:h-40 touch-none cursor-crosshair bg-white block"
          />
          <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-t border-slate-200">
            <span className="text-[11px] text-slate-500">Sign with finger or stylus above</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearCanvas}
                className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg inline-flex items-center gap-1"
              >
                <Eraser className="w-3.5 h-3.5" />
                Clear
              </button>
              <button
                type="button"
                onClick={saveCanvas}
                disabled={!hasStrokes}
                className="h-8 px-3 text-xs font-semibold text-white bg-blue-700 rounded-lg disabled:opacity-40 inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Save Sign
              </button>
            </div>
          </div>
        </div>
      ) : value ? (
        <div className="border border-slate-200 rounded-xl p-3 bg-white flex items-center justify-center">
          <img
            src={value}
            alt={label}
            className="max-h-28 object-contain"
          />
        </div>
      ) : null}
    </div>
  );
};
