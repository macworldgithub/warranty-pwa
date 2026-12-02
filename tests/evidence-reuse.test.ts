import { describe, expect, it, vi } from 'vitest';
vi.mock('../web/storage', () => ({
  serializeMedia: async (value: unknown) => value,
  appendMedia: vi.fn(),
  isLocalMedia: (uri?: string) => /^(blob:|data:|file:|content:)/.test(uri || ''),
}));
import { replayCase } from '../web/replay';
import { isEvidenceOnCase, reuseEvidenceForNewCase } from '../src/utils/evidence';

// Regression: evidence reused from an earlier case of the same VIN arrived
// marked isUploaded, so a new case was submitted with no evidence at all.
const oldCaseItem: any = {
  id: 'ev_front', ruleKey: 'front', ruleName: 'FRONT', mediaType: 'image',
  storageUrl: '/uploads/old-case/front.jpg', isUploaded: true,
};

describe('evidence reused across cases', () => {
  it('only counts as uploaded on the case it was uploaded to', () => {
    expect(isEvidenceOnCase({ ...oldCaseItem, uploadedCaseId: 'CASE-A' }, 'CASE-A', false)).toBe(true);
    expect(isEvidenceOnCase({ ...oldCaseItem, uploadedCaseId: 'CASE-A' }, 'CASE-B', true)).toBe(false);
    expect(isEvidenceOnCase(oldCaseItem, 'CASE-NEW', false)).toBe(false);
    expect(isEvidenceOnCase(oldCaseItem, 'CASE-LOADED', true)).toBe(true);
  });

  it('clears the uploaded flag when evidence is reused for a new case', () => {
    const reused = reuseEvidenceForNewCase({ ...oldCaseItem, uploadedCaseId: 'CASE-A' });
    expect(reused.isUploaded).toBe(false);
    expect(reused.uploadedCaseId).toBeUndefined();
    expect(reused.storageUrl).toBe(oldCaseItem.storageUrl);
  });

  it('sends evidence marked uploaded elsewhere when replay creates a new case', async () => {
    const item: any = {
      id: 'draft_123', idempotencyKey: 'draft_123', brandId: 'brand_chery', siteId: 'site_x',
      technicianNotes: { concern: '', cause: '', correction: '' }, voiceNotes: [],
      evidenceItems: [{ ...oldCaseItem }, { id: 'ev_vin', ruleKey: 'vin_plate', ruleName: 'VIN Plate', mediaType: 'image', fileUri: 'blob:vin', isUploaded: true }],
    };
    const api = {
      createCase: vi.fn(async () => ({ id: 'CASE-NEW' })),
      updateCase: vi.fn(async () => ({})),
      uploadEvidenceFile: vi.fn(async () => ({})), addEvidence: vi.fn(async () => ({})),
      getCases: vi.fn(), addVoiceNotes: vi.fn(),
      submitFromWorkshop: vi.fn(async () => ({})),
    };
    await replayCase(item, api as any, 'https://backend.test/api/v1', async () => undefined, async () => true);
    expect(api.addEvidence).toHaveBeenCalledWith('CASE-NEW', expect.objectContaining({ ruleKey: 'front', storageUrl: oldCaseItem.storageUrl }));
    expect(api.uploadEvidenceFile).toHaveBeenCalledWith('CASE-NEW', expect.anything());
    expect(item.evidenceItems.every((ev: any) => ev.uploadedCaseId === 'CASE-NEW')).toBe(true);
  });
});
