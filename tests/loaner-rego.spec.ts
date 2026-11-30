import { expect, test, type Page } from '@playwright/test';

const site = { id: 'rego-site', name: 'Booran Cranbourne', isActive: true };
const user = { id: 'rego-tech', name: 'Rego Tester', role: 'TECHNICIAN', defaultSiteId: site.id, authorizedSiteIds: [site.id] };
const vehicle = { rego: 'CCU533', state: 'VIC', make: 'BYD', model: 'Dolphin Premium', year: 2024, vin: '1HGCM82633A004352', requiresManualConfirm: false };

async function openLoan(page: Page) {
  const state = { lookups: [] as any[], failStatus: 0, vehicle: { ...vehicle } };
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    let result: unknown = [];
    if (path === '/auth/me') result = user;
    else if (path === '/sites') result = [site];
    else if (path === '/vehicle/decode-rego') {
      state.lookups.push(request.postDataJSON());
      expect(request.headers().authorization).toBe('Bearer loan-rego-token');
      if (state.failStatus) return route.fulfill({ status: state.failStatus, json: { message: 'Lookup unavailable' } });
      result = state.vehicle;
    } else if (path.includes('geofence')) result = { status: 'OFF_SITE', insideGeofence: false };
    await route.fulfill({ json: result });
  });
  await page.addInitScript(user => {
    sessionStorage.setItem('booran-user', JSON.stringify(user));
    sessionStorage.setItem('booran-token', 'loan-rego-token');
  }, user);
  await page.goto('/');
  await page.getByText('Loaners', { exact: true }).click();
  await page.getByText('New Agreement', { exact: true }).click();
  await page.getByRole('button', { name: 'Service Loan Vehicle', exact: true }).click();
  await expect(page.getByLabel('Loan vehicle registration', { exact: true })).toBeVisible();
  return state;
}

test('normalizes the plate, debounces lookup and fills loan vehicle details', async ({ page }) => {
  const state = await openLoan(page);
  await page.clock.install();
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('c');
  await page.clock.runFor(300);
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('ccu-533');
  await page.clock.runFor(600);
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('BYD');
  await expect(page.getByLabel('Loan vehicle model', { exact: true })).toHaveValue('Dolphin Premium');
  await expect(page.getByLabel('Loan vehicle year', { exact: true })).toHaveValue('2024');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue(vehicle.vin);
  expect(state.lookups).toEqual([{ rego: 'CCU533', state: 'VIC' }]);
  await page.getByLabel('Loan vehicle make', { exact: true }).fill('Verified make');
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Loan vehicle registration', { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/loaner-rego-mobile.png' });
});

test('clears stale details on state changes and supports manual entry and retry after failure', async ({ page }) => {
  const state = await openLoan(page);
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('CCU533');
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('BYD');
  state.failStatus = 404;
  await page.getByLabel('Loan vehicle registration state', { exact: true }).selectOption('NSW');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue('');
  await expect(page.getByRole('alert')).toContainText('No vehicle found');
  await page.getByLabel('Loan vehicle make', { exact: true }).fill('Manual make');
  state.failStatus = 0;
  state.vehicle.state = 'NSW';
  await page.getByRole('button', { name: 'Retry loan vehicle lookup' }).click();
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue(vehicle.vin);
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('Manual make');
  expect(state.lookups).toEqual([{ rego: 'CCU533', state: 'VIC' }, { rego: 'CCU533', state: 'NSW' }, { rego: 'CCU533', state: 'NSW' }]);
});

test('ignores delayed results from a previous plate and preserves manual edits during lookup', async ({ page }) => {
  await openLoan(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/vehicle/decode-rego', async route => {
    const { rego, state } = route.request().postDataJSON();
    if (rego === 'CCU533') await gate;
    await route.fulfill({ json: { ...vehicle, rego, state, make: rego === 'CCU533' ? 'STALE' : 'Toyota' } });
  });
  const started = page.waitForRequest('**/vehicle/decode-rego');
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('CCU533');
  await started;
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('NEW123');
  await page.getByLabel('Loan vehicle model', { exact: true }).fill('Verified model');
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('Toyota');
  const completed = page.waitForResponse(response => response.url().endsWith('/vehicle/decode-rego') && response.request().postDataJSON().rego === 'CCU533');
  release();
  await completed;
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('Toyota');
  await expect(page.getByLabel('Loan vehicle model', { exact: true })).toHaveValue('Verified model');
});

test('rejects mismatched results, handles provider outages and skips invalid plates', async ({ page }) => {
  const state = await openLoan(page);
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('OTHER123');
  await expect(page.getByRole('alert')).toContainText('Unable to look up');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue('');
  state.failStatus = 503;
  await page.getByRole('button', { name: 'Retry loan vehicle lookup' }).click();
  await expect.poll(() => state.lookups.length).toBe(2);
  await expect(page.getByRole('alert')).toContainText('Unable to look up');
  await page.clock.install();
  for (const rego of ['ABC$123', 'ABCDEFGHIJ', '', 'TBA']) {
    await page.getByLabel('Loan vehicle registration', { exact: true }).fill(rego);
    await page.clock.runFor(1000);
  }
  expect(state.lookups).toHaveLength(2);
});

test('incomplete reports leave missing details editable without inventing a VIN or year', async ({ page }) => {
  await openLoan(page);
  await page.route('**/vehicle/decode-rego', route => route.fulfill({ json: { ...vehicle, year: null, vin: 'MASKED', requiresManualConfirm: true } }));
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('CCU533');
  await expect(page.getByText('Vehicle details found. Check and complete any missing details below.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('BYD');
  await expect(page.getByLabel('Loan vehicle year', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue('');
  await page.getByLabel('Loan vehicle VIN', { exact: true }).fill(vehicle.vin);
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue(vehicle.vin);
});
