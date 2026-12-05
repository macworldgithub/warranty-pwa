import { describe, expect, it } from 'vitest';
import { describeRelevance, needsReview, type EvidenceRelevance } from '../src/components/evidence/evidenceRelevance';

const verdict = (category: EvidenceRelevance['category'], reason = ''): EvidenceRelevance => ({
  category, matches: category === 'matches', flagged: category === 'wrong_view' || category === 'not_vehicle_related', reason });

describe('photo relevance wording', () => {
  it('shows nothing before a photo has been analysed', () => {
    expect(describeRelevance(undefined, 'FRONT')).toBeUndefined();
    expect(needsReview(undefined)).toBe(false);
  });
  it('confirms a matching photo', () => {
    expect(describeRelevance(verdict('matches'), 'FRONT')).toMatchObject({ tone: 'ok', title: 'Looks right for FRONT' });
  });
  it('warns, with the reason, only for a wrong view or an unrelated photo', () => {
    expect(describeRelevance(verdict('wrong_view', 'Shows the rear'), 'FRONT')).toMatchObject({ tone: 'warn', detail: 'Shows the rear' });
    expect(describeRelevance(verdict('not_vehicle_related', 'A person'), 'FRONT')).toMatchObject({ tone: 'warn', detail: 'A person' });
    expect(needsReview(verdict('wrong_view'))).toBe(true);
    expect(needsReview(verdict('not_vehicle_related'))).toBe(true);
  });
  it('does not warn when the photo is unreadable or the AI is unsure', () => {
    expect(describeRelevance(verdict('unreadable'), 'VIN PLATE')?.tone).toBe('info');
    expect(describeRelevance(verdict('cannot_tell'), 'VIN PLATE')?.tone).toBe('info');
    expect(needsReview(verdict('unreadable'))).toBe(false);
    expect(needsReview(verdict('cannot_tell'))).toBe(false);
  });
  it('gives wording when the reason is empty', () => {
    expect(describeRelevance(verdict('not_vehicle_related'), 'REAR')?.detail).toMatch(/Retake/);
  });
});
