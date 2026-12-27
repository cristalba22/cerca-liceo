const origins = ['https://cercaliceo.com.ar', 'https://www.cercaliceo.com.ar']
const assetTypes = {
  js: /^(?:application|text)\/(?:javascript|ecmascript)\b/i,
  css: /^text\/css\b/i,
}

const get = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000) })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response
}

const checkSite = async (origin) => {
  const home = await get(origin)
  const html = await home.text()
  const assets = [...new Set(Array.from(
    html.matchAll(/(?:src|href)=["'](\/assets\/[^"'\s]+\.(?:js|css))["']/g),
    (match) => match[1],
  ))]
  if (!html.includes('Cerca Liceo') || !assets.some((path) => path.endsWith('.js'))) {
    throw new Error(`${origin}: missing application HTML or JavaScript entry point`)
  }

  await Promise.all(assets.map(async (path) => {
    const url = new URL(path, home.url)
    const response = await get(url)
    const type = response.headers.get('content-type') || ''
    await response.body?.cancel()
    if (!assetTypes[path.split('.').at(-1)].test(type)) {
      throw new Error(`${origin}${path}: unexpected Content-Type ${type || '(missing)'}`)
    }
  }))
  console.log(`${origin}: checked ${assets.length} assets`)
}

for (let attempt = 1; attempt <= 2; attempt++) {
  const results = await Promise.allSettled(origins.map(checkSite))
  const failures = results.filter((result) => result.status === 'rejected')
  if (!failures.length) break
  for (const { reason } of failures) console.error(reason.message)
  if (attempt === 2) process.exitCode = 1
  else await new Promise((resolve) => setTimeout(resolve, 5_000))
}
