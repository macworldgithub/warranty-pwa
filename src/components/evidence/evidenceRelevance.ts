export type RelevanceCategory = 'matches' | 'wrong_view' | 'not_vehicle_related' | 'unreadable' | 'cannot_tell';

/** The AI check of whether a photo shows what the evidence rule asked for. */
export interface EvidenceRelevance { category: RelevanceCategory; matches: boolean; flagged: boolean; reason: string }

export interface RelevanceNotice { tone: 'ok' | 'warn' | 'info'; title: string; detail: string }

/** Plain wording for the AI panel. Only a clearly wrong or unrelated photo is a warning. */
export function describeRelevance(relevance: EvidenceRelevance | undefined, ruleName: string): RelevanceNotice | undefined {
  if (!relevance) return undefined;
  const reason = relevance.reason?.trim() || '';
  switch (relevance.category) {
    case 'matches':
      return { tone: 'ok', title: `Looks right for ${ruleName}`, detail: reason };
    case 'wrong_view':
      return { tone: 'warn', title: `This may not be the ${ruleName} photo`, detail: reason || 'It shows a different view. Retake it if it is not the right one.' };
    case 'not_vehicle_related':
      return { tone: 'warn', title: 'This photo does not look related to the vehicle', detail: reason || 'Retake it with the vehicle or the requested item in view.' };
    case 'unreadable':
      return { tone: 'info', title: 'The photo is hard to read', detail: reason || 'It may be too dark, blurred or cropped. Retake it if details are not clear.' };
    default:
      return { tone: 'info', title: 'The AI could not tell if this is the right photo', detail: reason };
  }
}

/**
 * True when the photo should carry a "Needs review" mark and prompt Keep or Replace after capture:
 * a clearly wrong view, an unrelated photo, or one too dark or blurred to use as evidence.
 * "cannot_tell" never prompts, so an unsure AI does not interrupt a real photo.
 */
export const needsReview = (relevance?: EvidenceRelevance) => !!relevance && (relevance.flagged || relevance.category === 'unreadable');

/** Wording for the Keep or Replace prompt shown after capture. */
export function replacePrompt(relevance: EvidenceRelevance | undefined, ruleName: string): { title: string; body: string } | undefined {
  if (!needsReview(relevance)) return undefined;
  const reason = relevance!.reason?.trim();
  if (relevance!.category === 'unreadable') {
    return { title: 'This photo is hard to read', body: reason || `It looks too dark or blurred to use as the ${ruleName} photo.` };
  }
  return { title: 'This photo may be invalid', body: reason || `It may not show the requested ${ruleName} photo.` };
}
