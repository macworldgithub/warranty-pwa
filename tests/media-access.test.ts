import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resolveMedia } from '../web/storage';

beforeEach(() => {
  vi.stubEnv('VITE_API_HOST', 'https://backend.test');
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.stubGlobal('sessionStorage', { getItem: () => 'test-session' });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it('authenticates local attachment previews without changing their stored URL', () => {
  const stored = '/uploads/case-a/photo.jpg';
  const rendered = new URL(resolveMedia(stored));
  expect(stored).toBe('/uploads/case-a/photo.jpg');
  expect(rendered.origin).toBe('https://backend.test');
  expect(rendered.searchParams.get('access_token')).toBe('test-session');
});
it('routes S3 previews through the backend site check before downloading', () => {
  const original = 'https://bucket.s3.ap-southeast-2.amazonaws.com/cases/case-a/photo.jpg';
  const rendered = new URL(resolveMedia(original));
  expect(rendered.origin).toBe('https://backend.test');
  expect(rendered.pathname).toBe('/api/v1/media');
  expect(rendered.searchParams.get('url')).toBe(original);
  expect(rendered.searchParams.get('access_token')).toBe('test-session');
});
it('never adds a session token to third-party images or local camera blobs', () => {
  expect(resolveMedia('https://external.test/uploads/image.jpg')).toBe('https://external.test/uploads/image.jpg');
  expect(resolveMedia('blob:local-camera')).toBe('blob:local-camera');
  expect(resolveMedia('data:image/png;base64,test')).toBe('data:image/png;base64,test');
});
it.each(['/assets/logo-hash.png', '/src/assets/images/logo.png', '/warranty/assets/logo.png', '/icons/icon-192.png', '/ocr/worker.js'])('keeps bundled asset %s on the application origin', uri => {
  expect(resolveMedia(uri)).toBe(uri);
});
it('still authenticates evidence folders named assets', () => {
  const url = new URL(resolveMedia('/uploads/case-a/assets/photo.png'));
  expect(url.origin).toBe('https://backend.test');
  expect(url.searchParams.get('access_token')).toBe('test-session');
});
it('authenticates stored loan photos and signatures', () => {
  const url = new URL(resolveMedia('/uploads/loan-agreements/lagr_1/borrower-signature-1a2b3c4d.png'));
  expect(url.origin).toBe('https://backend.test');
  expect(url.searchParams.get('access_token')).toBe('test-session');
});
