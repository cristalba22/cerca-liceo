import { expect, test } from '@playwright/test'

test('production loads real businesses and offers from Supabase', async ({ page }) => {
  test.skip(!process.env.E2E_BASE_URL, 'This check requires the live site.')
  const businessesResponse = page.waitForResponse((response) => (
    response.request().method() === 'GET'
    && new URL(response.url()).pathname === '/rest/v1/businesses'
  ))
  const offersResponse = page.waitForResponse((response) => (
    response.request().method() === 'POST'
    && new URL(response.url()).pathname === '/rest/v1/rpc/public_list_offers'
  ))

  const [businesses, offers] = await Promise.all([businessesResponse, offersResponse, page.goto('/')])
  expect(businesses.ok(), 'Supabase businesses request').toBe(true)
  expect(offers.ok(), 'Supabase offers request').toBe(true)
  const catalog = await businesses.json()
  expect(Array.isArray(catalog)).toBe(true)
  expect(catalog.length).toBeGreaterThan(0)
  expect(Array.isArray(await offers.json())).toBe(true)
  await expect(page.getByRole('region', { name: /que hay hoy/i })).toBeVisible()
})
