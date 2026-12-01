import { saveMedia } from './storage';
import React from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
export type CodeType = string;
const formats: Record<string, BarcodeFormat> = { 'code-39': BarcodeFormat.CODE_39, 'code-128': BarcodeFormat.CODE_128, 'pdf-417': BarcodeFormat.PDF_417, qr: BarcodeFormat.QR_CODE, 'data-matrix': BarcodeFormat.DATA_MATRIX };
export function useCameraDevice(position: string) { return navigator.mediaDevices ? { position } : undefined; }
export function useCodeScanner(options: any) { return options; }
/** Saves the current video frame as a JPEG, like VisionCamera's takePhoto(). */
async function captureFrame(video: HTMLVideoElement): Promise<{ path: string; fileSize: number }> {
  if (!video.videoWidth) throw new Error('Camera is not ready yet.');
  const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  canvas.getContext('2d')!.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Could not capture a photo.');
  return { path: await saveMedia(blob), fileSize: blob.size };
}
const CameraView = React.forwardRef(function CameraView({ device, isActive, codeScanner, torch }: any, handle: React.Ref<{ takePhoto: () => Promise<{ path: string; fileSize: number }> }>) {
  const ref = React.useRef<HTMLVideoElement>(null); const scannerRef = React.useRef(codeScanner); scannerRef.current = codeScanner;
  React.useImperativeHandle(handle, () => ({ takePhoto: () => ref.current ? captureFrame(ref.current) : Promise.reject(new Error('Camera is not ready yet.')) }), []);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    if (!isActive || !ref.current) return; let controls: any, stopped = false; const video = ref.current;
    const hints = new Map(); hints.set(DecodeHintType.POSSIBLE_FORMATS, (scannerRef.current.codeTypes || []).map((f: string) => formats[f]).filter(f => f !== undefined));
    // Thin VIN bars (Code 39) need the slower, more thorough decoder pass.
    hints.set(DecodeHintType.TRY_HARDER, true);
    // zxing waits 500 ms between attempts by default; retry sooner so a steady aim reads quickly.
    const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
    let captured = false;
    // Ask for HD: browsers default to ~640x480, too few pixels per bar for VIN barcodes.
    const videoConstraints: MediaTrackConstraints = {
      facingMode: device?.position === 'front' ? 'user' : { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      advanced: [{ focusMode: 'continuous' } as any],
    };
    reader.decodeFromConstraints({ video: videoConstraints }, video, async result => {
      if (!result || stopped || captured) return;
      captured = true;
      try {
        const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        canvas.getContext('2d')!.drawImage(video, 0, 0);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
        const photoUri = blob ? await saveMedia(blob) : undefined;
        if (!stopped) scannerRef.current.onCodeScanned([{ value: result.getText(), photoUri, fileSize: blob?.size }]);
      } catch { if (!stopped) scannerRef.current.onCodeScanned([{ value: result.getText() }]); }
    }).then(c => { controls = c; if (stopped) c.stop(); }).catch(e => setError(`Camera unavailable: ${e.message}. Enter the code below.`));
    return () => { stopped = true; controls?.stop(); const stream = video.srcObject as MediaStream; stream?.getTracks().forEach(t => t.stop()); };
  }, [isActive, device?.position]);
  React.useEffect(() => { const track = (ref.current?.srcObject as MediaStream)?.getVideoTracks()[0]; if ((track?.getCapabilities() as any)?.torch) track?.applyConstraints({ advanced: [{ torch: torch === 'on' } as any] }).catch(() => {}); }, [torch]);
  return <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#0b1221' }}><video ref={ref} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />{error && <p className="camera-error" role="status" style={{ position: 'absolute', top: 0 }}>{error}</p>}</div>;
});
export const Camera = Object.assign(CameraView, { async requestCameraPermission() { try { const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach(t => t.stop()); return 'granted' as const; } catch { return 'denied' as const; } } });
