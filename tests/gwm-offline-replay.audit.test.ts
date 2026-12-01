import { expect, it, vi } from 'vitest';
vi.mock('../web/storage', () => ({
  serializeMedia: async (value: unknown) => value,
  appendMedia: vi.fn(),
  isLocalMedia: () => false,
}));
import { replayCase } from '../web/replay';

// Regression coverage for Three C's in the shared foreground/service-worker
// replay path; no live requests are made.
it.each(['new offline case', 'existing case edits', 'resumed submission'])(
  'preserves Three Cs when syncing %s', async mode => {
    const technicianNotes = { concern: 'Brake vibration', cause: 'Disc runout', correction: 'Replaced discs and verified' };
    const item: any = {
      id: mode === 'new offline case' ? 'local_gwm_case' : 'server-gwm-case',
      brandId: 'brand_gwm', siteId: 'site_dandenong_gwm', technicianNotes,
      concernTitle: technicianNotes.concern, faultCategory: 'Brakes', evidenceItems: [], voiceNotes: [],
      ...(mode === 'resumed submission' ? { submission: { caseId: 'server-gwm-case', apiUrl: 'https://backend.test/api/v1' } } : {}),
    };
    const api = {
      createCase: vi.fn(async () => ({ id: 'server-gwm-case' })),
      updateCase: vi.fn(async () => ({})),
      uploadEvidenceFile: vi.fn(), addEvidence: vi.fn(), getCases: vi.fn(), addVoiceNotes: vi.fn(),
      submitFromWorkshop: vi.fn(async () => ({})),
    };
    await replayCase(item, api as any, 'https://backend.test/api/v1', async () => undefined, async () => true);
    const payload = mode === 'new offline case' ? (api.createCase.mock.calls[0] as any[])[0] : (api.updateCase.mock.calls[0] as any[])[1];
    expect(payload.technicianNotes).toEqual(technicianNotes);
  },
);
