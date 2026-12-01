import { expect, test, type Page } from '@playwright/test';

const categories = ['Engine / Performance', 'Leaks / Fluids / Exhaust', 'Transmission / Driveline / 4WD', 'Brakes', 'Steering / Suspension / Wheels & Tyres', 'Body / Exterior / Interior', 'Electrical / Battery / Charging', 'A/C / Heating / Ventilation', 'Safety / Security / Lighting', 'Accessories / Controls / Other'];
async function setup(page: Page) {
  const user = { id: 'gwm-qa-user', name: 'GWM QA Technician', role: 'TECHNICIAN', defaultSiteId: 'site_dandenong_gwm', authorizedSiteIds: ['site_dandenong_gwm'] };
  const lookups: any[] = [];
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    let json: any = [];
    if (path === '/auth/me') json = user;
    else if (path === '/sites') json = [{ id: user.defaultSiteId, name: 'Dandenong GWM', isActive: true, authorizedBrandIds: ['brand_gwm'] }];
    else if (path === '/brands') json = [{ id: 'brand_gwm', name: 'GWM', isActive: true }];
    else if (path === '/brand-packs/evaluate-rules') json = { brandPackId: 'brandpack_gwm_v1', brandPackVersion: 1, resolvedRules: [], mandatoryCount: 0, optionalCount: 0 };
    else if (path.startsWith('/brand-packs/')) json = { id: 'brandpack_gwm_v1', brandId: 'brand_gwm', name: 'GWM', version: 1, rules: [] };
    else if (path === '/vehicle/decode-rego') {
      const input = route.request().postDataJSON(); lookups.push(input);
      json = { ...input, vin: 'LGWFF6A50RH000001', year: 2025, make: 'GWM', model: 'Haval H6' };
    } else if (path.includes('geofence')) json = { status: 'OFF_SITE', insideGeofence: false };
    await route.fulfill({ json });
  });
  await page.addInitScript(user => {
    sessionStorage.setItem('booran-user', JSON.stringify(user)); sessionStorage.setItem('booran-token', 'gwm-qa-token');
  }, user);
  await page.goto('/');
  return { lookups };
}

test('inspection defaults to VIC, accepts another state, and shows all seven photos in the requested order', async ({ page }) => {
  const state = await setup(page);
  await page.getByText('Vehicle Inspection', { exact: true }).click();
  await page.getByText('New Inspection', { exact: true }).click();
  await page.getByRole('button', { name: 'Rego', exact: true }).click();
  await expect(page.getByLabel('Registration state', { exact: true })).toHaveValue('VIC');
  await page.getByLabel('Registration state', { exact: true }).selectOption('NSW');
  await page.getByLabel('Rego', { exact: true }).fill('ABC123');
  await page.getByText('Look Up Rego', { exact: true }).click();
  await expect(page.getByText('2025 GWM Haval H6', { exact: true })).toBeVisible();
  expect(state.lookups).toEqual([{ rego: 'ABC123', state: 'NSW' }]);
  await page.getByText('Take Photos', { exact: true }).click();
  const zones = page.getByRole('tab');
  await expect(zones).toHaveText([
    /^1\s*FRONT$/, /^2\s*LEFT SIDE, INCLUDING WHEELS$/, /^3\s*REAR$/,
    /^4\s*RIGHT SIDE, INCLUDING WHEELS$/, /^5\s*BACK SEAT$/, /^6\s*FRONT SEAT$/,
    /^7\s*ODOMETER, CLUSTER & WARNING LIGHTS$/,
  ]);
  await expect(page.getByText('Save Draft', { exact: true })).toBeVisible();
  await expect(page.getByText('Complete Inspection', { exact: true })).toHaveCount(0);
});

test('GWM categories and Three Cs appear in the mobile wizard and survive a local draft save', async ({ page }) => {
  await setup(page);
  await page.getByText('Warranty Capture', { exact: true }).click();
  await page.getByText('Start New Case', { exact: true }).click();
  await expect(page.getByText('GWM Warranty Evidence Pack Active', { exact: true })).toBeVisible();
  await page.getByText('Concern', { exact: true }).click();
  for (const category of categories) await expect(page.getByText(category, { exact: true })).toBeVisible();
  await page.getByText('Brakes', { exact: true }).click();
  await page.getByText('Voice', { exact: true }).click();
  await page.getByLabel('Concern', { exact: true }).fill('Brake vibration');
  await page.getByLabel('Cause', { exact: true }).fill('Disc runout');
  await page.getByLabel('Correction', { exact: true }).fill('Replaced discs and verified');
  await page.getByText('Review', { exact: true }).click();
  await expect(page.getByText('Cause: Disc runout', { exact: true })).toBeVisible();
  await expect(page.getByText('Correction: Replaced discs and verified', { exact: true })).toBeVisible();
  await page.getByText('Save Local Draft', { exact: true }).click();
  const readNotes = () => page.evaluate(() => new Promise<any>((resolve, reject) => {
    const open = indexedDB.open('booran-warranty');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction('offline').objectStore('offline').get('state:gwm-qa-user');
      request.onsuccess = () => { resolve(request.result?.drafts?.[0]?.[1]?.technicianNotes); db.close(); };
      request.onerror = () => { reject(request.error); db.close(); };
    };
  }));
  await expect.poll(readNotes).toEqual({ concern: 'Brake vibration', cause: 'Disc runout', correction: 'Replaced discs and verified' });
});


test('a new GWM claim must not silently retain an invisible BYD fault category', async ({ page }) => {
  await setup(page);
  await page.getByText('Warranty Capture', { exact: true }).click();
  await page.getByText('Start New Case', { exact: true }).click();
  await expect(page.getByText('GWM Warranty Evidence Pack Active', { exact: true })).toBeVisible();
  await page.getByText('Concern', { exact: true }).click();
  await expect(page.getByText('Engine / Performance', { exact: true })).toBeVisible();
  await expect(page.getByText('Battery and high-voltage (HV) components', { exact: true })).toHaveCount(0);
  await page.getByPlaceholder('e.g. AC not blowing cold air or battery error').fill('Brake vibration');
  await page.getByText('Evidence Photos', { exact: true }).click();
  await page.getByText('Review', { exact: true }).click();
  await page.getByText('Save Local Draft', { exact: true }).click();
  const readDraft = () => page.evaluate(() => new Promise<any>((resolve, reject) => {
    const open = indexedDB.open('booran-warranty');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction('offline').objectStore('offline').get('state:gwm-qa-user');
      request.onsuccess = () => { resolve(request.result?.drafts?.[0]?.[1]); db.close(); };
      request.onerror = () => { reject(request.error); db.close(); };
    };
  }));
  await expect.poll(async () => (await readDraft())?.brandId).toBe('brand_gwm');
  expect(categories).toContain((await readDraft()).faultCategory);
});
