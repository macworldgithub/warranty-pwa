import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { minimumEvidenceRules, type EvidenceContext } from '../src/services/minimumEvidence';
import { qualityGates } from '../src/services/qualityGates';
import { VEHICLE_PHOTO_CATEGORIES } from '../src/services/vehiclePhotos';
import { brandPacksService } from '../src/services/brandPacks.service';
import { caseFields } from '../web/replay';
import type { EvidenceItem } from '../src/types';

const walkaround = VEHICLE_PHOTO_CATEGORIES.filter(rule => rule.isMandatory).map(rule => ({ ruleKey: rule.ruleKey, mediaType: 'image', fileUri: `blob:${rule.ruleKey}` }));
function fixture(context: EvidenceContext) {
  const rules = minimumEvidenceRules([], context);
  const evidence = [...walkaround, ...rules.filter(rule => rule.isMandatory).map(rule => ({
    ruleKey: rule.ruleKey, mediaType: rule.mediaType, fileUri: `blob:${rule.ruleKey}`,
    mimeType: rule.ruleKey === 'technical_hotline_pdf' ? 'application/pdf' : undefined,
    uploadedByRole: 'TECHNICIAN',
  }))] as EvidenceItem[];
  return { rules, evidence, readiness: (items = evidence, override: EvidenceContext = {}) => qualityGates.evaluateSubmissionReadiness(rules, items, context.brandId, { causalPartNumber: 'OEM-123', ...context, ...override }) };
}

describe('Alex minimum evidence policy', () => {
  it('keeps the server and offline policies identical', () => {
    expect(readFileSync(new URL('../src/services/minimumEvidence.ts', import.meta.url), 'utf8')).toBe(readFileSync(new URL('../../warranty-evidence-backend/src/modules/brand-packs/minimum-evidence.ts', import.meta.url), 'utf8'));
  });

  it.each(['brand_byd', 'brand_chery', 'brand_kia', 'brand_isuzu', 'brand_isuzu_ute', 'brand_toyota', 'brand_custom'])('%s requires distinct incoming and outgoing odometer images', brandId => {
    const { rules, evidence, readiness } = fixture({ brandId });
    expect(readiness().isReady).toBe(true);
    for (const key of ['vin_photo', 'odometer_photo', 'odometer_out_photo']) {
      expect(rules.find(rule => rule.ruleKey === key)?.isMandatory).toBe(true);
      expect(readiness(evidence.filter(item => item.ruleKey !== key)).isReady).toBe(false);
    }
  });

  it.each(['brand_chery', 'brand_kia', 'brand_isuzu_ute'])('%s requires causal number without part replacement and a real PDF', brandId => {
    const { evidence, readiness } = fixture({ brandId });
    expect(readiness(undefined, { causalPartNumber: '  ' }).missingRules.map(rule => rule.ruleKey)).toContain('causal_part_number');
    expect(readiness(evidence.filter(item => item.ruleKey !== 'technical_hotline_pdf')).isReady).toBe(false);
    expect(readiness(evidence.map(item => item.ruleKey === 'technical_hotline_pdf' ? { ...item, mimeType: 'text/plain' } : item)).isReady).toBe(false);
    expect(readiness(evidence.map(item => item.ruleKey === 'technical_hotline_pdf' ? { ...item, mediaType: 'image' } : item)).isReady).toBe(false);
  });

  it('exempts only Chery PWA from Odometer Out and requires it when converted to a claim', () => {
    for (const brandId of ['brand_chery', 'brand_kia', 'brand_isuzu_ute', 'brand_byd']) {
      const { rules, evidence, readiness } = fixture({ brandId, submissionType: 'PWA' });
      expect(rules.find(rule => rule.ruleKey === 'odometer_out_photo')?.isMandatory).toBe(brandId !== 'brand_chery');
      expect(readiness(evidence.filter(item => item.ruleKey !== 'odometer_out_photo')).isReady).toBe(brandId === 'brand_chery');
      expect(readiness(evidence.filter(item => item.ruleKey !== 'odometer_out_photo'), { submissionType: 'CLAIM' }).isReady).toBe(false);
    }
  });

  it.each(['VISUAL', 'OPERATIONAL', 'BOTH'] as const)('Chery %s selects photos and video independently of repair stage', concernType => {
    const rules = minimumEvidenceRules([], { brandId: 'brand_chery', concernType });
    expect(rules.find(rule => rule.ruleKey === 'failure_images')?.isMandatory).toBe(concernType !== 'OPERATIONAL');
    expect(rules.find(rule => rule.ruleKey === 'fault_video')?.isMandatory).toBe(concernType !== 'VISUAL');
    expect(rules.find(rule => rule.ruleKey === 'part_barcode')?.isMandatory).toBe(true);
  });

  it('exempts custom brand-pack audio/video rules when Concern Type is VISUAL', () => {
    const customPackRules = [
      { id: 'c1', ruleKey: 'regen_braking_sweep', name: 'Regenerative Braking Deceleration Audio Video', description: '', namingConvention: 'regen.mp4', tier: 2 as const, mediaType: 'video' as const, isMandatory: true },
      { id: 'c2', ruleKey: 'steering_column_knock_audio_video', name: 'Steering Column Knock Audio Video', description: '', namingConvention: 'knock.mp4', tier: 2 as const, mediaType: 'video' as const, isMandatory: true },
    ];
    const visualRules = minimumEvidenceRules(customPackRules, { brandId: 'brand_chery', submissionType: 'PWA', concernType: 'VISUAL' });
    expect(visualRules.find(r => r.ruleKey === 'regen_braking_sweep')?.isMandatory).toBe(false);
    expect(visualRules.find(r => r.ruleKey === 'steering_column_knock_audio_video')?.isMandatory).toBe(false);

    const operationalRules = minimumEvidenceRules(customPackRules, { brandId: 'brand_chery', submissionType: 'PWA', concernType: 'OPERATIONAL' });
    expect(operationalRules.find(r => r.ruleKey === 'regen_braking_sweep')?.isMandatory).toBe(true);
    expect(operationalRules.find(r => r.ruleKey === 'steering_column_knock_audio_video')?.isMandatory).toBe(true);
  });

  it.each(['EV', 'ICE', 'Hybrid'])('Kia %s checks who provided the Hotline PDF', powertrain => {
    const { evidence, readiness } = fixture({ brandId: 'brand_kia', powertrain });
    expect(readiness().isReady).toBe(true);
    const clerkPdf = evidence.map(item => item.ruleKey === 'technical_hotline_pdf' ? { ...item, uploadedByRole: 'CLERK' } : item);
    expect(readiness(clerkPdf).isReady).toBe(powertrain !== 'EV');
    expect(readiness(evidence.map(item => item.ruleKey === 'technical_hotline_pdf' ? { ...item, uploadedByRole: undefined } : item)).isReady).toBe(powertrain !== 'EV');
  });

  it('enforces mandatory custom pack requirements for all brands', () => {
    const { rules, evidence } = fixture({ brandId: 'brand_kia' });
    rules.push({ id: 'custom', ruleKey: 'custom_pdf', name: 'OEM approval', description: '', namingConvention: 'approval.pdf', tier: 1, mediaType: 'document', isMandatory: true });
    expect(qualityGates.evaluateSubmissionReadiness(rules, evidence, 'brand_kia', { causalPartNumber: 'OEM-123' }).missingRules.map(rule => rule.ruleKey)).toContain('custom_pdf');
  });

  it('includes minimum requirements in the offline evaluated brand packs', () => {
    for (const brandId of ['brand_chery', 'brand_kia', 'brand_isuzu_ute']) {
      const result = brandPacksService.evaluateRules({ brandId, faultCategory: 'General / other', partReplaced: false, noiseFault: false, diagnosticsAvailable: false, repairStage: 'Pre-repair only', submissionType: 'PWA', concernType: 'VISUAL' });
      expect(result.resolvedRules.find(rule => rule.ruleKey === 'technical_hotline_pdf')?.isMandatory).toBe(true);
      expect(result.resolvedRules.find(rule => rule.ruleKey === 'odometer_out_photo')?.isMandatory).toBe(brandId !== 'brand_chery');
    }
  });

  it('preserves purpose, concern type and causal part number through background synchronization', () => {
    expect(caseFields({ submissionType: 'PWA', concernType: 'BOTH', causalPartNumber: 'OEM-123' })).toMatchObject({ submissionType: 'PWA', concernType: 'BOTH', causalPartNumber: 'OEM-123' });
  });
});
