import { expect, test, type Page } from '@playwright/test';

async function setup(page: Page) {
  const user = { id: 'rego-tech', name: 'Rego Technician', role: 'TECHNICIAN', defaultSiteId: 'rego-site', authorizedSiteIds: ['rego-site'] };
  const state = { calls: [] as any[], vinCalls: 0, fail: false, mismatch: false, invalidVin: false, hold: false, release: undefined as (() => void) | undefined };
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    let json: unknown = [];
    if (path === '/auth/me') json = user;
    else if (path === '/sites') json = [{ id: 'rego-site', name: 'Rego Workshop', isActive: true, authorizedBrandIds: ['brand_kia'] }];
    else if (path === '/brands') json = [{ id: 'brand_kia', name: 'Kia' }];
    else if (path === '/vehicle/decode-rego') {
      const input = route.request().postDataJSON(); state.calls.push(input);
      expect(route.request().headers().authorization).toBe('Bearer rego-test-token');
      if (state.hold) await new Promise<void>(resolve => { state.release = resolve; });
      if (state.fail) return route.fulfill({ status: 503, json: { message: 'Provider unavailable. Please retry.' } });
      json = { ...input, rego: state.mismatch ? 'OTHER' : input.rego, vin: state.invalidVin ? 'INVALID' : '1HGCM82633A004352', make: 'Honda', model: 'Accord', year: 2003, provider: 'InfoAgent NEVDIS', requiresManualConfirm: false };
    } else if (path === '/vehicle/decode-vin') state.vinCalls++;
    else if (path.includes('geofence')) json = { status: 'OFF_SITE', insideGeofence: false };
    try { await route.fulfill({ json }); } catch { /* Request may be deliberately cancelled. */ }
  });
  await page.addInitScript(user => {
    sessionStorage.setItem('booran-user', JSON.stringify(user)); sessionStorage.setItem('booran-token', 'rego-test-token');
  }, user);
  await page.goto('/');
  await page.getByText('Warranty Capture', { exact: true }).click();
  await page.getByText('Start New Case', { exact: true }).click();
  await page.getByText('Vehicle', { exact: true }).click();
  return state;
}

test('warranty Rego lookup populates VIN and details using one request without an extra VIN decode', async ({ page }) => {
  const state = await setup(page);
  await expect(page.getByText('Look Up Rego', { exact: true }).locator('../..')).toHaveAttribute('aria-disabled', 'true');
  await page.getByLabel('Australian Rego').fill('abc-123');
  await page.getByLabel('Registration state').selectOption('VIC');
  await page.getByText('Look Up Rego', { exact: true }).click();
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('1HGCM82633A004352');
  await expect(page.getByText('2003 Honda Accord', { exact: true })).toBeVisible();
  expect(state.calls).toEqual([{ rego: 'ABC123', state: 'VIC' }]); expect(state.vinCalls).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/warranty-rego-mobile.png' });
});

test('failed lookups show the provider error and can be retried', async ({ page }) => {
  const state = await setup(page); state.fail = true;
  await page.getByLabel('Australian Rego').fill('ABC123'); await page.getByLabel('Registration state').selectOption('NSW');
  await page.getByText('Look Up Rego', { exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Provider unavailable');
  state.fail = false;
  await page.getByText('Retry Rego Lookup', { exact: true }).click();
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('1HGCM82633A004352');
  expect(state.calls).toHaveLength(2);
});

test('editing the Rego cancels stale results and repeated clicks do not duplicate requests', async ({ page }) => {
  const state = await setup(page); state.hold = true;
  await page.getByLabel('Australian Rego').fill('ABC123'); await page.getByLabel('Registration state').selectOption('VIC');
  await page.getByText('Look Up Rego', { exact: true }).click();
  await expect.poll(() => state.calls.length).toBe(1);
  await expect(page.getByText('Looking up…', { exact: true }).locator('../..')).toHaveAttribute('aria-disabled', 'true');
  await page.getByLabel('Australian Rego').fill('NEW123');
  state.release?.();
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('');
  expect(state.calls).toHaveLength(1);
});

test('lookup deadline releases the loading state and allows retry', async ({ page }) => {
  const state = await setup(page); state.hold = true;
  await page.clock.install();
  await page.getByLabel('Australian Rego').fill('ABC123'); await page.getByLabel('Registration state').selectOption('VIC');
  await page.getByText('Look Up Rego', { exact: true }).click();
  await expect.poll(() => state.calls.length).toBe(1);
  await page.clock.fastForward(12001);
  await expect(page.getByRole('alert')).toContainText('timed out');
  await expect(page.getByText('Retry Rego Lookup', { exact: true }).locator('../..')).not.toHaveAttribute('aria-disabled', 'true');
  state.release?.();
});


test('mismatched registrations and missing VIN results never populate the warranty vehicle', async ({ page }) => {
  const state = await setup(page); state.mismatch = true;
  await page.getByLabel('Australian Rego').fill('ABC123');
  await page.getByLabel('Registration state').selectOption('VIC');
  await page.getByText('Look Up Rego', { exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('does not match');
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('');
  state.mismatch = false; state.invalidVin = true;
  await page.getByText('Retry Rego Lookup', { exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('No valid VIN');
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('');
  state.invalidVin = false;
  await page.getByText('Retry Rego Lookup', { exact: true }).click();
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('1HGCM82633A004352');
  expect(state.calls).toHaveLength(3);
});

test('changing registration state clears a previously matched VIN and vehicle details', async ({ page }) => {
  const state = await setup(page);
  await page.getByLabel('Australian Rego').fill('ABC123');
  await page.getByLabel('Registration state').selectOption('VIC');
  await page.getByText('Look Up Rego', { exact: true }).click();
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('1HGCM82633A004352');
  await page.getByLabel('Registration state').selectOption('NSW');
  await expect(page.getByPlaceholder('e.g. 1C4HJXDG4MW482702')).toHaveValue('');
  await expect(page.getByPlaceholder('Enter vehicle make')).toHaveValue('');
  await expect(page.getByPlaceholder('Enter vehicle model')).toHaveValue('');
  expect(state.calls).toHaveLength(1);
});
