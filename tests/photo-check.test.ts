import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const upload = vi.fn();
vi.mock('../src/api/client', () => ({ apiClient: { uploadFormData: (...args: unknown[]) => upload(...args) } }));
vi.mock('../web/storage', () => ({ appendMedia: vi.fn(async () => undefined) }));
import { checkPhotoRelevance } from '../src/components/evidence/photoCheck';

beforeEach(() => { upload.mockReset(); vi.stubGlobal('navigator', { onLine: true }); });
afterEach(() => { vi.unstubAllGlobals(); });

it('returns the AI result with its relevance verdict', async () => {
  upload.mockResolvedValue({ id: 'ai1', relevance: { category: 'not_vehicle_related', flagged: true, matches: false, reason: 'A person' } });
  const result = await checkPhotoRelevance('blob:photo', 'front_vehicle_photo');
  expect(result?.relevance?.flagged).toBe(true);
  expect(upload.mock.calls[0][0]).toBe('/evidence-ai/analyze');
});
it('never blocks a capture: an error, a missing key or a timeout returns nothing', async () => {
  upload.mockRejectedValue(new Error('AI analysis is unavailable. Configure OPENAI_API_KEY on the backend.'));
  expect(await checkPhotoRelevance('blob:photo', 'front_vehicle_photo')).toBeUndefined();
});
it('skips the check, without a request, when the phone is offline', async () => {
  vi.stubGlobal('navigator', { onLine: false });
  expect(await checkPhotoRelevance('blob:photo', 'front_vehicle_photo')).toBeUndefined();
  expect(upload).not.toHaveBeenCalled();
});
