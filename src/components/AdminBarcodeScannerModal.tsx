import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/library';
import { Camera, Loader2, QrCode, Sparkles, Upload, X } from 'lucide-react';
import { scanProductBarcodeWithAi, type ScannedProductDraftClient } from '../services/givyApiClient';
import { requestAppPermission } from '../utils/permissions';
import type { Language } from '../types/store';

interface AdminBarcodeScannerModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
  onProductExtracted: (draft: ScannedProductDraftClient) => void;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): Promise<Array<{ rawValue?: string }>>;
}

function readFileAsBase64(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        dataUrl: String(reader.result || ''),
        mimeType: file.type || 'image/jpeg',
      });
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

async function decodeImageLocally(dataUrl: string): Promise<string | undefined> {
  try {
    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
    });

    const DetectorCtor = (window as unknown as Record<string, unknown>).BarcodeDetector as
      | (new (opts?: { formats?: string[] }) => BarcodeDetectorLike)
      | undefined;
    if (DetectorCtor) {
      try {
        const detector = new DetectorCtor();
        const found = await detector.detect(img);
        const val = found.find((b) => b.rawValue?.trim())?.rawValue?.trim();
        if (val) return val;
      } catch {
        // Fallback to ZXing
      }
    }

    const reader = new BrowserMultiFormatReader();
    const res = await reader.decodeFromImageElement(img);
    const text = res?.getText()?.trim();
    return text || undefined;
  } catch {
    return undefined;
  }
}

export const AdminBarcodeScannerModal: React.FC<AdminBarcodeScannerModalProps> = ({
  isOpen,
  lang,
  onClose,
  onProductExtracted,
}) => {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingReaderRef = useRef<BrowserMultiFormatReader | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const detectedOnceRef = useRef(false);

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    try {
      zxingReaderRef.current?.reset();
    } catch {
      // ignore
    }
    zxingReaderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCameraError('');
      setStatusMessage('');
      setAnalyzing(false);
      detectedOnceRef.current = false;
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const analyzeAndApply = async (payload: {
    codeText?: string;
    imageBase64?: string;
    mimeType?: string;
  }) => {
    if (analyzing) return;
    setAnalyzing(true);
    setCameraError('');
    setStatusMessage(
      lang === 'ar'
        ? 'تم قراءة الكود! جاري استخراج الاسم والمواصفات وتجهيز بيانات المنتج...'
        : 'Code detected! Preparing phone name & product specs...'
    );

    try {
      const draft = await scanProductBarcodeWithAi(payload);
      stopCamera();
      onProductExtracted(draft);
      onClose();
    } catch (err) {
      setCameraError(
        err instanceof Error && err.message
          ? err.message
          : lang === 'ar'
            ? 'تعذر تحليل الكود حالياً. حاول مرة أخرى أو أدخل الكود يدوياً.'
            : 'Unable to analyze barcode right now.'
      );
      setStatusMessage('');
      detectedOnceRef.current = false;
    } finally {
      setAnalyzing(false);
    }
  };

  const startLiveCameraScan = async () => {
    setCameraError('');
    detectedOnceRef.current = false;

    const perm = await requestAppPermission('camera');
    if (perm === 'denied') {
      setCameraError(
        lang === 'ar'
          ? 'تم رفض إذن الكاميرا من المتصفح. اسمح بالكاميرا من إعدادات المتصفح أو ارفع صورة العلبة بالأسفل.'
          : 'Camera permission was denied. Allow camera access or upload a photo below.'
      );
      return;
    }
    if (perm === 'unsupported' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        lang === 'ar'
          ? 'لا توجد كاميرا متاحة على هذا الجهاز حالياً — يمكنك رفع صورة العلبة أو إدخال الكود يدوياً.'
          : 'No camera available on this device — upload a photo or enter the code manually.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraActive(true);

      await new Promise((r) => setTimeout(r, 60));
      const videoEl = videoRef.current;
      if (!videoEl) return;

      videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});

      const DetectorCtor = (window as unknown as Record<string, unknown>).BarcodeDetector as
        | (new () => BarcodeDetectorLike)
        | undefined;
      const detector = DetectorCtor ? new DetectorCtor() : null;
      const reader = new BrowserMultiFormatReader();
      zxingReaderRef.current = reader;

      const canvas = document.createElement('canvas');

      scanTimerRef.current = window.setInterval(async () => {
        if (detectedOnceRef.current || !videoRef.current || videoRef.current.readyState < 2) {
          return;
        }
        try {
          if (detector) {
            const barcodes = await detector.detect(videoRef.current);
            const raw = barcodes.find((b) => b.rawValue?.trim())?.rawValue?.trim();
            if (raw && !detectedOnceRef.current) {
              detectedOnceRef.current = true;
              setManualCode(raw);
              await analyzeAndApply({ codeText: raw });
              return;
            }
          }

          // Canvas frame decode with ZXing
          const w = videoRef.current.videoWidth;
          const h = videoRef.current.videoHeight;
          if (w > 0 && h > 0) {
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(videoRef.current, 0, 0, w, h);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
              const img = new Image();
              img.src = dataUrl;
              await new Promise<void>((res) => {
                img.onload = () => res();
                img.onerror = () => res();
              });
              try {
                const decoded = await reader.decodeFromImageElement(img);
                const text = decoded?.getText()?.trim();
                if (text && !detectedOnceRef.current) {
                  detectedOnceRef.current = true;
                  setManualCode(text);
                  await analyzeAndApply({ codeText: text });
                }
              } catch {
                // No code in this frame yet
              }
            }
          }
        } catch {
          // Continue scanning next interval
        }
      }, 450);
    } catch {
      stopCamera();
      setCameraError(
        lang === 'ar'
          ? 'تعذر تشغيل الكاميرا الآن. تأكد من عدم استخدامها في تطبيق آخر أو استخدم رفع الصورة.'
          : 'Could not start camera. Try uploading a photo instead.'
      );
    }
  };

  const handleCaptureCameraPhoto = async () => {
    if (!videoRef.current || videoRef.current.readyState < 2) return;
    const w = videoRef.current.videoWidth || 1080;
    const h = videoRef.current.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const localCode = await decodeImageLocally(dataUrl);
    await analyzeAndApply({
      codeText: localCode,
      imageBase64: dataUrl,
      mimeType: 'image/jpeg',
    });
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    setStatusMessage(
      lang === 'ar'
        ? 'جاري قراءة الكود من الصورة وتحليله بالذكاء الاصطناعي...'
        : 'Decoding image & analyzing with AI...'
    );
    try {
      const { dataUrl, mimeType } = await readFileAsBase64(file);
      const decodedText = await decodeImageLocally(dataUrl);
      if (decodedText) setManualCode(decodedText);
      await analyzeAndApply({
        codeText: decodedText,
        imageBase64: dataUrl,
        mimeType,
      });
    } catch {
      setCameraError(
        lang === 'ar' ? 'تعذر قراءة ملف الصورة المرفوع.' : 'Failed to read uploaded image.'
      );
      setStatusMessage('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'قارئ QR Code وباركود العلبة الذكي' : 'Smart QR & Barcode Scanner'}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="flex items-center justify-between bg-[#111317] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#FFCC00]" />
            <h3 className="text-sm font-extrabold">
              {lang === 'ar'
                ? 'التصوير وقراءة الـ QR Code / الباركود'
                : 'Smart Box QR & Barcode Scanner'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/10"
            aria-label={lang === 'ar' ? 'إغلاق الماسح' : 'Close scanner'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Live Camera Viewport */}
          <div
            className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-xl border bg-[#0E1014]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-dashed border-[#FFCC00]/80" />
              </>
            ) : (
              <div className="flex flex-col items-center gap-2.5 p-5 text-center text-white">
                <Camera className="h-10 w-10 text-[#FFCC00]" />
                <p className="text-xs opacity-85">
                  {lang === 'ar'
                    ? 'وجّه كاميرا الموبايل نحو الـ QR Code أو باركود العلبة ليتم ملء بيانات الجهاز ولونه وصوره تلقائياً.'
                    : 'Point camera at the phone box QR or barcode to auto-fill specs, color & images.'}
                </p>
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={startLiveCameraScan}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FFCC00] px-4 py-2 text-xs font-extrabold text-[#111317] hover:bg-[#E6B800] disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                  <span>{lang === 'ar' ? 'فتح الكاميرا والمسح المباشر' : 'Open Camera & Scan'}</span>
                </button>
              </div>
            )}
          </div>

          {cameraActive && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={analyzing}
                onClick={handleCaptureCameraPhoto}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFCC00] px-3 py-2 text-xs font-extrabold text-[#111317] disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {lang === 'ar'
                    ? 'التقاط صورة العلبة وتحليلها بالذكاء الاصطناعي'
                    : 'Capture & Analyze Box'}
                </span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[40px] rounded-xl border px-3 py-2 text-xs font-bold"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {lang === 'ar' ? 'إيقاف' : 'Stop'}
              </button>
            </div>
          )}

          {/* Upload Photo Alternative */}
          <div className="flex flex-wrap items-center gap-2">
            <label
              className="flex-1 min-h-[40px] cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold hover:border-[#FFCC00]"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <Upload className="h-4 w-4 text-[#FFCC00]" />
              <span>
                {lang === 'ar' ? 'رفع صورة الكود / العلبة كبديل' : 'Upload Barcode / Box Photo'}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={analyzing}
                onChange={handleUploadImage}
              />
            </label>
          </div>

          {/* Manual Barcode / Part Number Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualCode.trim()) return;
              void analyzeAndApply({ codeText: manualCode.trim() });
            }}
            className="flex items-center gap-2"
          >
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              disabled={analyzing}
              placeholder={
                lang === 'ar'
                  ? 'أو اكتب رقم الباركود / الموديل (مثال: SM-S938BZKDEGY)'
                  : 'Or enter barcode / model code (e.g. SM-S938BZKDEGY)'
              }
              className="h-10 flex-1 rounded-xl border px-3 text-xs font-mono-num outline-none focus:border-[#FFCC00]"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
            />
            <button
              type="submit"
              disabled={analyzing || !manualCode.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 text-xs font-extrabold text-[#FFCC00] disabled:opacity-50"
            >
              {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>{lang === 'ar' ? 'تحليل' : 'Analyze'}</span>
            </button>
          </form>

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-[#FFCC00]/40 bg-[#FFCC00]/10 p-3 text-xs font-bold">
              {analyzing && <Loader2 className="h-4 w-4 animate-spin shrink-0 text-[#B58900] dark:text-[#FFCC00]" />}
              <span>{statusMessage}</span>
            </div>
          )}

          {cameraError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-bold text-red-600 dark:text-red-400">
              {cameraError}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
