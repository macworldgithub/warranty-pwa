import { apiClient } from '../../api/client';
import { appendMedia } from '../../../web/storage';
import type { EvidenceAiResult } from './EvidenceAiPanel';

/**
 * Asks the backend whether a freshly captured photo shows what the evidence rule asked for.
 * It never blocks or fails a capture: with no signal, no AI key, a slow answer or any error it
 * returns undefined and the photo is simply not checked.
 */
export async function checkPhotoRelevance(uri: string, ruleKey: string, mimeType?: string, fileName?: string): Promise<EvidenceAiResult | undefined> {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined;
    const form = new FormData();
    await appendMedia(form, 'file', { uri, type: mimeType || 'image/jpeg', name: fileName || 'evidence.jpg' } as any);
    form.append('ruleKey', ruleKey);
    return await apiClient.uploadFormData<EvidenceAiResult>('/evidence-ai/analyze', form, undefined, 60000);
  } catch {
    return undefined;
  }
}
