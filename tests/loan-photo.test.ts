import { expect, it, vi } from 'vitest';
vi.mock('../web/storage', () => ({ readMedia: vi.fn(async () => { throw new Error('should not read'); }) }));
import { loanPhotoDataUrl } from '../web/loan-photo';

it('returns nothing for a missing photo', async () => {
  expect(await loanPhotoDataUrl(undefined)).toBeUndefined();
  expect(await loanPhotoDataUrl('')).toBeUndefined();
});
it.each(['data:image/jpeg;base64,abc', '/uploads/loan-agreements/lagr_1/out-front-1a2b3c4d.jpg', 'https://example.test/loan.jpg'])(
  'keeps an already inline or stored photo unchanged: %s', async uri => {
    expect(await loanPhotoDataUrl(uri)).toBe(uri);
  });
it('reports a clear error when a local photo cannot be read', async () => {
  await expect(loanPhotoDataUrl('blob:gone')).rejects.toThrow('could not be read');
});
