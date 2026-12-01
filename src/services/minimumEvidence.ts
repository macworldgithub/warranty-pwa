/** Alex's minimum evidence policy. Keep identical to the backend copy. */
export interface EvidenceContext {
  brandId?: string;
  submissionType?: 'CLAIM' | 'PWA';
  concernType?: 'VISUAL' | 'OPERATIONAL' | 'BOTH';
  noiseFault?: boolean;
  powertrain?: string;
  causalPartNumber?: string;
}

interface EvidenceRule {
  id: string;
  ruleKey: string;
  name: string;
  description: string;
  mediaType: 'image' | 'video' | 'document' | 'audio';
  tier: 1 | 2;
  isMandatory: boolean;
  namingConvention: string;
  guidanceText?: string;
}

export const evidenceBrand = (brandId = '') => brandId.toLowerCase().replace(/^brandpack_/, '').replace(/^brand_/, '').replace(/_v\d+$/, '');
export const needsCausalPart = (context: EvidenceContext) => ['chery', 'kia', 'isuzu', 'isuzu_ute'].includes(evidenceBrand(context.brandId));
export const technicianHotlineRequired = (context: EvidenceContext) => evidenceBrand(context.brandId) === 'kia' && context.powertrain === 'EV';
export const canonicalEvidenceKey = (key: string) => key === 'vin_presentation' ? 'vin_photo' : ['odometer_presentation', 'odometer_in_photo'].includes(key) ? 'odometer_photo' : key;

export function minimumEvidenceRules(rules: EvidenceRule[], context: EvidenceContext): EvidenceRule[] {
  const chery = evidenceBrand(context.brandId) === 'chery';
  const scoped = needsCausalPart(context);
  const concern = context.concernType || (context.noiseFault ? 'OPERATIONAL' : 'VISUAL');
  const visual = concern !== 'OPERATIONAL';
  const operational = concern !== 'VISUAL';
  const resolved = rules.map(rule => ({ ...rule }));
  const requireRule = (key: string, name: string, mediaType: EvidenceRule['mediaType'], guidanceText: string, mandatory = true) => {
    const index = resolved.findIndex(rule => canonicalEvidenceKey(rule.ruleKey) === canonicalEvidenceKey(key));
    const rule: EvidenceRule = {
      id: `minimum_${key}`, ruleKey: key, name, description: guidanceText, guidanceText,
      mediaType, tier: 1, isMandatory: mandatory,
      namingConvention: `[DealerRONumber]${key}.${mediaType === 'video' ? 'mp4' : mediaType === 'document' ? 'pdf' : 'jpg'}`,
    };
    if (index >= 0) resolved[index] = { ...resolved[index], name, mediaType, isMandatory: mandatory, guidanceText };
    else resolved.push(rule);
  };
  requireRule('vin_photo', 'VIN Plate', 'image', 'Capture a clear, readable photo of the VIN plate.');
  requireRule('odometer_photo', 'Odometer In', 'image', 'Capture the odometer when the vehicle arrives.');
  requireRule('odometer_out_photo', 'Odometer Out', 'image', 'Capture the odometer on completion of repair. Not required for Chery PWA.', !(chery && context.submissionType === 'PWA'));
  if (scoped) {
    requireRule('technical_hotline_pdf', 'Technical Hotline PDF', 'document', technicianHotlineRequired(context)
      ? 'Kia EV: the technician must upload the Hotline PDF for the PWA/claim because access is restricted.'
      : evidenceBrand(context.brandId) === 'kia'
        ? 'Kia non-EV: the technician or warranty clerk can download and attach the Hotline PDF.'
        : 'Attach the Technical Hotline PDF. A PDF scan from the physical repair order is accepted.');
    requireRule(chery ? 'failure_images' : 'fault_closeup', 'Defect Photos', 'image', 'Clear photos showing the visual defect on the vehicle.', visual);
    requireRule(chery ? 'fault_video' : 'video_before', 'Operational Defect Video', 'video', 'Record the operational defect clearly, including audio where relevant.', operational);
    if (chery) requireRule('part_barcode', 'Part Identifier Stamp / Label', 'image', 'Capture the part identifier stamp, label or barcode clearly, even when no part replacement is needed.');
  }
  // Existing templates or custom brand pack rules may contain operational video or visual defect items.
  // Apply the selected concern type consistently so Visual-only cases do not require video uploads.
  for (const rule of resolved) {
    if (['fault_video', 'video_before', 'noise_video'].includes(rule.ruleKey)) rule.isMandatory = operational;
    else if (rule.mediaType === 'video' && !operational) rule.isMandatory = false;
    if (['fault_closeup', 'fault_location', 'failure_images', 'failure_location_images', 'failure_extent_images'].includes(rule.ruleKey)) rule.isMandatory = visual;
  }
  return resolved;
}
