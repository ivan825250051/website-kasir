'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, StatusMessage, type StatusState } from '@/components/ui/Icon';
import {
  decodeVoucherCodeFromImageData,
  extractVoucherCodeFromFileName,
} from '@/lib/code39';

interface WebcamScannerModalProps {
  isOpen: boolean;
  onDetected: (kode: string) => void;
  onShowAlert?: (title: string, msg: string) => void;
  onClose: () => void;
}

export function WebcamScannerModal({
  isOpen,
  onDetected,
  onShowAlert,
  onClose,
}: WebcamScannerModalProps) {
  const [step, setStep] = useState<'PERMISSION' | 'SCANNER'>('PERMISSION');
  const [status, setStatus] = useState<StatusState>({
    kind: 'info',
    text: 'Menghubungkan ke kamera laptop...',
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!previewUrl) return;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopCamera = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startLiveCamera = useCallback(async () => {
    stopCamera();
    setPreviewUrl(null);
    setStatus({
      kind: 'info',
      text: 'Menghubungkan ke kamera laptop...',
    });

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setStatus({
        kind: 'error',
        text: 'Kamera tidak terdeteksi di perangkat ini. Gunakan tombol Pilih Gambar Barcode (.PNG)',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      setStatus({
        kind: 'success',
        text: 'Kamera laptop aktif! Arahkan barcode voucher ke tengah kamera...',
      });

      scanIntervalRef.current = setInterval(() => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || video.readyState < 2) return;
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w <= 0 || h <= 0) return;

        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const decoded = decodeVoucherCodeFromImageData(imageData);
        if (decoded && decoded.startsWith('VCR-')) {
          stopCamera();
          onDetected(decoded);
          onClose();
        }
      }, 150);
    } catch {
      setStatus({
        kind: 'error',
        text: 'Gagal mengakses kamera (pastikan izin kamera browser aktif & tidak dipakai aplikasi lain)',
      });
    }
  }, [onClose, onDetected, stopCamera]);

  useEffect(() => {
    if (isOpen) {
      setStep('PERMISSION');
      setPreviewUrl(null);
      setStatus({
        kind: 'info',
        text: 'Menghubungkan ke kamera laptop...',
      });
    } else {
      stopCamera();
      setPreviewUrl(null);
    }
    return () => stopCamera();
  }, [isOpen, stopCamera]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose, stopCamera]);

  if (!isOpen) return null;

  const handlePermissionDecision = (allow: boolean) => {
    setStep('SCANNER');
    if (allow) {
      setTimeout(() => {
        void startLiveCamera();
      }, 50);
    } else {
      setStatus({
        kind: 'info',
        text: "Akses kamera ditolak. Klik 'Aktifkan Kamera' atau pilih gambar barcode (.PNG)",
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCamera();
    const objUrl = URL.createObjectURL(file);
    setPreviewUrl(objUrl);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let decoded: string | null = null;
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        decoded = decodeVoucherCodeFromImageData(imageData);
      }
      if (!decoded) {
        decoded = extractVoucherCodeFromFileName(file.name);
      }
      if (decoded) {
        onDetected(decoded);
        onClose();
      } else {
        setStatus({
          kind: 'error',
          text: 'Barcode tidak terbaca dari gambar tersebut. Pastikan gambar jelas',
        });
      }
    };
    img.onerror = () => {
      const errText = 'File gambar tidak valid atau rusak.';
      setStatus({ kind: 'error', text: errText });
      onShowAlert?.('Gagal Membaca Gambar', errText);
    };
    img.src = objUrl;
  };

  if (step === 'PERMISSION') {
    return (
      <div
        data-rp-modal="open"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(24,14,10,0.42)] p-4 dark:bg-[rgba(8,5,4,0.58)]"
        role="dialog"
        aria-modal="true"
      >
        <div className="max-h-[90dvh] w-full max-w-[430px] overflow-y-auto rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-6 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18]">
          <div className="flex flex-col items-center gap-3.5 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-[#F2C794] bg-[#FFF4E4] dark:border-[#734D28] dark:bg-[#3B2818]">
              <Icon name="CAMERA" className="h-7 w-7 text-[#D97724]" />
            </div>

            <h3 className="text-[16.5px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
              Izinkan Rock Pizza mengakses kamera perangkat?
            </h3>

            <div className="w-full whitespace-pre-line rounded-[10px] border border-[#F2C794] bg-[#FFF6EA] px-3.5 py-3 text-xs font-bold text-[#9A4810] dark:border-[#664526] dark:bg-[#342416] dark:text-[#F7C644]">
              {
                'Aplikasi memerlukan izin kamera untuk memindai barcode voucher secara langsung di dalam aplikasi\n\nJika ditolak, Anda tetap dapat memindai barcode melalui file gambar (.PNG)'
              }
            </div>

            <div className="mt-1.5 flex w-full flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => handlePermissionDecision(false)}
                className="h-[38px] flex-1 rounded-lg border border-[#D9C8B4] bg-white px-4 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
              >
                Tolak
              </button>
              <button
                type="button"
                onClick={() => handlePermissionDecision(true)}
                className="inline-flex h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#D97724] px-4 text-xs font-bold text-white transition hover:bg-[#BA6017]"
              >
                <Icon name="CAMERA" className="h-4 w-4" />
                <span>Izinkan Kamera</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-rp-modal="open"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(24,14,10,0.42)] p-4 dark:bg-[rgba(8,5,4,0.58)]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90dvh] w-full max-w-[490px] overflow-y-auto rounded-2xl border-[1.5px] border-[#DECDB8] bg-white p-5 shadow-2xl dark:border-[#4A3930] dark:bg-[#241C18] sm:p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <h3 className="text-[16.5px] font-bold text-[#2C1810] dark:text-[#FAF3EA]">
            SCAN BARCODE VOUCHER
          </h3>

          <StatusMessage
            status={
              status.kind === 'info'
                ? { kind: 'info', text: status.text }
                : status
            }
            className="justify-center text-center"
          />

          <div className="relative flex h-[265px] w-full items-center justify-center overflow-hidden rounded-[10px] border border-[#D9C8B4] bg-[#16110F] dark:border-[#4D3C33]">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Preview Barcode"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".png,image/png"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex w-full flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3F8C35] px-3.5 text-xs font-bold text-white transition hover:bg-[#32732A] dark:bg-[#46993B] dark:hover:bg-[#398030]"
            >
              <Icon name="FOLDER" className="h-4 w-4" />
              <span>Pilih Gambar Barcode (.PNG)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setStep('PERMISSION');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#F2C794] bg-[#FFF4E4] px-3 text-xs font-bold text-[#A84A10] transition hover:border-[#E08236] hover:bg-[#FCE6C9] dark:border-[#6B4828] dark:bg-[#3A281A] dark:text-[#F7C644] dark:hover:border-[#F7C644] dark:hover:bg-[#4C3420]"
            >
              <Icon name="CAMERA" className="h-4 w-4" />
              <span>Aktifkan Kamera</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="h-9 rounded-lg border border-[#D9C8B4] bg-white px-4 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#F4ECE1] dark:border-[#4F3E35] dark:bg-[#2B211C] dark:text-[#E8D8C8] dark:hover:bg-[#382B24]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
