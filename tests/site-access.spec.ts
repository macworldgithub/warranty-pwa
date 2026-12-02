import { expect, test, type Page } from '@playwright/test';

async function setup(page: Page) {
  const state = { user: { id: 'site-tech', name: 'Site Technician', role: 'TECHNICIAN', defaultSiteId: 'site-a', authorizedSiteIds: ['site-a', 'site-b'] }, calls: [] as { path: string; siteId: string | null }[] };
  const sites = ['a', 'b', 'c'].map(id => ({ id: 'site-' + id, name: 'Site ' + id.toUpperCase(), isActive: true }));
  const tickets = sites.map(site => ({ id: 'ticket-' + site.id, siteId: site.id, roNumber: 'RO ' + site.name, technicianId: state.user.id, status: 'Submitted', evidenceItems: [], createdAt: '2026-12-02T00:00:00Z' }));
  tickets.push({ ...tickets[1], id: 'ticket-site-b-second', roNumber: 'RO Site B Second' });
  const hoists = sites.map((site, index) => ({ id: 'hoist-' + site.id, siteId: site.id, name: 'Bay ' + site.name, brand: 'Maker ' + site.name, facility: 'southland', facilityName: 'Workshop', hoistNumber: index + 1, status: 'OPERATIONAL', type: 'Two post', isActive: true }));
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/v1', '');
    state.calls.push({ path, siteId: url.searchParams.get('siteId') });
    let json: unknown = [];
    if (path === '/auth/me') json = state.user;
    else if (path === '/sites') json = sites; // defensive picker filtering, even with a stale directory
    else if (path === '/warranty-cases') json = { data: tickets };
    else if (path === '/hoists') json = hoists; // includes cached/unassigned rows to exercise client filtering
    else if (path === '/hoists/summary') json = { totalHoists: 1, inspectedToday: 0, pendingToday: 1, operational: 1, outOfService: 0, faultIdentified: 0 };
    else if (path.includes('geofence')) json = { status: 'OFF_SITE', insideGeofence: false };
    await route.fulfill({ json });
  });
  await page.addInitScript(user => {
    sessionStorage.setItem('booran-user', JSON.stringify(user)); sessionStorage.setItem('booran-token', 'site-test');
  }, state.user);
  await page.goto('/');
  await expect(page.getByText('APP MENU', { exact: true })).toBeVisible();
  return state;
}

test('PWA site picker and hoists follow authorized sites and active site selection', async ({ page }) => {
  const state = await setup(page);
  expect(await page.getByLabel('Current rooftop').locator('option').allTextContents()).not.toContain('Site C');
  await page.getByText('Hoist Inspections', { exact: true }).click();
  await expect(page.getByText('Maker Site A', { exact: true })).toBeVisible();
  await expect(page.getByText('Maker Site B', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Maker Site C', { exact: true })).toHaveCount(0);
  expect(state.calls.some(call => call.path === '/hoists/inspections' && call.siteId === 'site-a')).toBe(true);
  expect(state.calls.some(call => call.path === '/hoists/summary' && call.siteId === 'site-a')).toBe(true);
  await page.getByRole('button', { name: 'Back from hoist inspections' }).click();
  await page.getByLabel('Current rooftop').selectOption('site-b');
  await page.getByText('Hoist Inspections', { exact: true }).click();
  await expect(page.getByText('Maker Site B', { exact: true })).toBeVisible();
  await expect(page.getByText('Maker Site A', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Back from hoist inspections' }).click();
  state.user.authorizedSiteIds = [];
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByLabel('Current rooftop')).toHaveCount(0);
  await expect(page.getByText('No active rooftops assigned.')).toBeVisible();
});

test('PWA refreshes permissions on focus and removes a revoked default site', async ({ page }) => {
  const state = await setup(page);
  state.user.authorizedSiteIds = ['site-b']; // default remains stale to test that it is not a grant
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByLabel('Current rooftop')).toHaveValue('site-b');
  expect(await page.getByLabel('Current rooftop').locator('option').allTextContents()).toEqual(['Site B']);
  await page.getByText('Hoist Inspections', { exact: true }).click();
  await expect(page.getByText('Maker Site B', { exact: true })).toBeVisible();
  await expect(page.getByText('Maker Site A', { exact: true })).toHaveCount(0);
});

test('PWA loaner rooftop choices update when an assignment is revoked while the screen is open', async ({ page }) => {
  const state = await setup(page);
  await page.getByText('Loaners', { exact: true }).click();
  const rooftopOptions = page.getByTestId('loaners-assigned-rooftops').getByLabel('Current rooftop').locator('option');
  await expect(rooftopOptions).toHaveText(['Site A', 'Site B']);
  state.user.authorizedSiteIds = ['site-b'];
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(rooftopOptions).toHaveText(['Site B']);
});

test('PWA Tickets switches the ticket list between assigned rooftops', async ({ page }) => {
  await setup(page);
  await page.getByText('Tickets', { exact: true }).click();
  const rooftop = page.getByLabel('Current rooftop');
  await expect(rooftop.locator('option')).toHaveText(['Site A', 'Site B']);
  await expect(rooftop).toHaveValue('site-a');
  await expect(page.getByText('RO Site A', { exact: true })).toBeVisible();
  await expect(page.getByText('RO Site B', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('total-cases-count')).toHaveText('1');

  await rooftop.selectOption('site-b');
  await expect(page.getByText('RO Site B', { exact: true })).toBeVisible();
  await expect(page.getByText('RO Site A', { exact: true })).toHaveCount(0);
  await expect(page.getByText('RO Site C', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('total-cases-count')).toHaveText('2');
});
