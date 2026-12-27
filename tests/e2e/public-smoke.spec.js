import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('home carga, busca y no desborda en movil', async ({ page }) => {
  const runtimeErrors = []
  page.on('pageerror', (error) => runtimeErrors.push(error.message))

  await page.goto('/')
  await expect(page.getByRole('region', { name: /que hay hoy/i })).toContainText(/promos cerca tuyo/i)
  const search = page.getByPlaceholder(/buscar oferta, local o rubro/i)
  await search.fill('comida')
  await expect(page.getByText(/resultados cerca/i)).toBeVisible()

  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1)
  expect(runtimeErrors).toEqual([])
})

test('acciones principales y acceso siguen disponibles', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Mi cuenta').first()).toBeVisible()
  await expect(page.getByRole('link', { name: /abrir maps/i })).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps/)
  await page.getByLabel('Mi cuenta').first().click()
  await expect(page.getByRole('heading', { name: /entrar es opcional/i })).toBeVisible()
})

test('el inicio muestra el resultado de la carga de promociones', async ({ page }) => {
  await page.goto('/')
  const panel = page.getByRole('region', { name: /que hay hoy/i })
  const empty = panel.getByText('Todavia no hay promos vigentes', { exact: true })
  const lead = panel.locator('.today-lead-offer')
  await expect(lead.or(empty)).toBeVisible()
})

test('las dos promociones de prueba se turnan como destacadas', async ({ page }) => {
  const offers = ['Oferta QA A', 'Oferta QA B'].map((title, index) => ({
    id: `qa-offer-${index}`,
    title,
    business: 'Comercio QA',
    category: 'Comida',
    section: 'Liceo Procrear',
  }))
  await page.addInitScript((fixtures) => {
    localStorage.setItem('cerca-liceo-offers', JSON.stringify(fixtures))
  }, offers)
  await page.route('**/rest/v1/rpc/public_list_offers', (route) => route.fulfill({
    json: offers.map(({ business, ...offer }) => ({ ...offer, business_name: business })),
  }))

  await page.goto('/')
  const lead = page.locator('.today-lead-offer strong')
  const titles = offers.map(({ title }) => title)
  await expect(lead).toHaveText(/^Oferta QA [AB]$/)
  const initialTitle = await lead.innerText()
  const nextTitle = titles.find((title) => title !== initialTitle)
  await expect(lead).toHaveText(nextTitle)
})

test('el alta de comercio muestra solo los datos iniciales necesarios', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /registrarme gratis/i }).click()

  await expect(page.getByRole('heading', { name: /crea tu comercio sin pagar nada|registrar comercio/i })).toBeVisible()
  await expect(page.getByLabel(/nombre del comercio/i)).toBeVisible()
  await expect(page.getByLabel(/rubro principal/i)).toBeVisible()
  const sectionSelect = page.getByLabel(/seccion/i)
  await sectionSelect.selectOption('Newbery')
  await expect(sectionSelect).toHaveValue('Newbery')
  await expect(page.getByText(/foto.*horarios.*direccion.*despues|foto.*direccion.*horarios.*cuando quieras/i)).toBeVisible()
  await expect(page.getByText(/ubicacion inicial/i)).toHaveCount(0)
  await expect(page.getByText(/como vendes hoy/i)).toHaveCount(0)

  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1)
})

test('home no tiene problemas serios o criticos de accesibilidad', async ({ page }) => {
  await page.goto('/')
  await page.waitForTimeout(1000)
  const results = await new AxeBuilder({ page })
    .analyze()
  const blocking = results.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact))
  expect(blocking, blocking.map((item) => `${item.id}: ${item.help}`).join('\n')).toEqual([])
})

test('cada comercio tiene pagina indexable y accesible', async ({ page, request }) => {
  const sitemapResponse = await request.get('/sitemap.xml')
  expect(sitemapResponse.ok()).toBeTruthy()
  const sitemap = await sitemapResponse.text()
  const match = sitemap.match(/<loc>[^<]+\/comercios\/([^/]+)\/<\/loc>/)
  expect(match?.[1]).toBeTruthy()

  const path = `/comercios/${match[1]}/`
  const htmlResponse = await request.get(path)
  const html = await htmlResponse.text()
  expect(html).toContain('<link rel="canonical"')
  expect(html).toContain('LocalBusiness')

  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.detail-content h1')).toBeVisible()
  await page.waitForTimeout(1000)
  const results = await new AxeBuilder({ page }).analyze()
  const blocking = results.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact))
  expect(blocking, blocking.map((item) => `${item.id}: ${item.help}`).join('\n')).toEqual([])
})
