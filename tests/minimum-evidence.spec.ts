import { expect, test, type Page } from '@playwright/test';
import { minimumEvidenceRules } from '../src/services/minimumEvidence';

async function openWizard(page: Page, brandId: string, name: string) {
  const user = { id: 'evidence-tech', name: 'Evidence Tester', role: 'TECHNICIAN', defaultSiteId: 'evidence-site', authorizedSiteIds: ['evidence-site'] };
  const site = { id: 'evidence-site', name: `${name} Workshop`, isActive: true, authorizedBrandIds: [brandId] };
  await page.route('**/api/v1/**', async route => {
    const pathname = new URL(route.request().url()).pathname.replace('/api/v1', '');
    let json: unknown = [];
    if (pathname === '/auth/me') json = user;
    else if (pathname === '/sites') json = [site];
    else if (pathname === '/brands') json = [{ id: brandId, name }];
    else if (pathname.includes('/brand-packs/')) return route.fulfill({ status: 503, json: { message: 'Use the offline checklist' } });
    else if (pathname.includes('geofence')) json = { status: 'OFF_SITE', insideGeofence: false };
    await route.fulfill({ json });
  });
  await page.addInitScript(user => {
    sessionStorage.setItem('booran-user', JSON.stringify(user));
    sessionStorage.setItem('booran-token', 'evidence-fixture-token');
  }, user);
  await page.goto('/');
  await page.getByText('Warranty Capture', { exact: true }).click();
  await page.getByText('Start New Case', { exact: true }).click();
  await expect(page.getByText(`${name} Workshop`, { exact: true }).last()).toBeVisible();
  await page.getByText('Concern', { exact: true }).click();
  await expect(page.getByText('Submission & Evidence Requirements', { exact: true })).toBeVisible();
}

test('Chery PWA shows its odometer exception, stores the causal number and applies visual/operational rules', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openWizard(page, 'brand_chery', 'Chery');
  await page.getByRole('button', { name: 'PWA / Pre-approval', exact: true }).click();
  await page.getByLabel('Causal Part Number', { exact: true }).fill('CHERY-123');
  await page.getByRole('button', { name: 'Operational / Noise', exact: true }).click();
  await page.getByText('Review', { exact: true }).click();
  await expect(page.getByText('Causal Part Number: CHERY-123', { exact: true })).toBeVisible();
  await expect(page.getByText('Odometer Out', { exact: true }).locator('../..')).toContainText('Optional');
  await expect(page.getByText('Operational Defect Video', { exact: true }).locator('../..')).toContainText('Required');
  await expect(page.getByText('Technical Hotline PDF', { exact: true }).locator('../..')).toContainText('Required');
  await page.getByText('Concern', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Warranty Claim', exact: true }).click();
  await page.getByRole('button', { name: 'Visual', exact: true }).click();
  await expect(page.getByLabel('Causal Part Number')).toHaveValue('CHERY-123');
  await page.screenshot({ path: 'test-results/chery-evidence-details.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByText('Review', { exact: true }).click();
  await expect(page.getByText('Odometer Out', { exact: true }).locator('../..')).toContainText('Required');
  await expect(page.getByText('Operational Defect Video', { exact: true }).locator('../..')).toContainText('Optional');
  expect(errors).toEqual([]);
});

test('Kia EV accepts a technician Hotline PDF and updates review readiness', async ({ page }) => {
  await openWizard(page, 'brand_kia', 'Kia');
  await page.getByLabel('Causal Part Number').fill('KIA-123');
  await page.getByText('Evidence', { exact: true }).click();
  await expect(page.getByText('Kia EV: the technician must upload the Hotline PDF for the PWA/claim because access is restricted.', { exact: true })).toBeVisible();
  const fileChooser = page.waitForEvent('filechooser');
  await page.getByText('Upload Hotline PDF', { exact: true }).click();
  await (await fileChooser).setFiles({ name: 'hotline.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nScanned Hotline case\n%%EOF') });
  await expect(page.getByText('Open document', { exact: true })).toBeVisible();
  await page.getByText('Review', { exact: true }).click();
  await expect(page.getByText('Technical Hotline PDF', { exact: true }).locator('../..')).toContainText('Ready');
  await expect(page.getByText('Odometer Out', { exact: true }).locator('../..')).toContainText('Required');
});

test('a delayed PWA response cannot overwrite the checklist after switching to a claim', async ({ page }) => {
  await openWizard(page, 'brand_chery', 'Chery');
  let releasePwa!: () => void;
  const heldPwa = new Promise<void>(resolve => { releasePwa = resolve; });
  let pwaPending = false, pwaReturned = false, claimReturned = false;
  await page.route('**/brand-packs/evaluate-rules', async route => {
    const dto = route.request().postDataJSON();
    if (dto.submissionType === 'PWA') { pwaPending = true; await heldPwa; }
    const resolvedRules = minimumEvidenceRules([], dto);
    await route.fulfill({ json: { brandPackId: 'test-chery', brandPackVersion: 1, packName: 'Test Chery', resolvedRules } });
    if (dto.submissionType === 'PWA') pwaReturned = true;
    else claimReturned = true;
  });
  await page.getByRole('button', { name: 'PWA / Pre-approval', exact: true }).click();
  await expect.poll(() => pwaPending).toBe(true);
  await page.getByRole('button', { name: 'Warranty Claim', exact: true }).click();
  await expect.poll(() => claimReturned).toBe(true);
  releasePwa();
  await expect.poll(() => pwaReturned).toBe(true);
  await page.getByText('Review', { exact: true }).click();
  await expect(page.getByText('Odometer Out', { exact: true }).locator('../..')).toContainText('Required');
});
