import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { insert, invoke } = vi.hoisted(() => ({ insert: vi.fn(), invoke: vi.fn() }))

vi.mock('../src/lib/supabaseClient', () => ({
  hasSupabaseConfig: true,
  siteUrl: 'https://example.test',
  supabase: { from: () => ({ insert }), functions: { invoke } },
}))

let reportClientError
const browserMessage = 'Object Not Found Matching Id:2, MethodName:update, ParamCount:4'

beforeEach(async () => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.stubGlobal('window', {
    location: { pathname: '/', search: '?code=private' },
    sessionStorage: { getItem: vi.fn(), setItem: vi.fn() },
  })
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('document', { documentElement: { classList: [] } })
  insert.mockResolvedValue({ error: null })
  const monitoring = await import('../src/lib/errorMonitoring.js')
  reportClientError = monitoring.reportClientError
})

afterEach(() => vi.unstubAllGlobals())

describe('monitoreo de errores del cliente', () => {
  it('guarda el rechazo observado sin enviar correo ni consultar datos de la URL', async () => {
    await reportClientError(browserMessage, { source: 'unhandledrejection' })

    expect(insert).toHaveBeenCalledWith({
      event_type: 'client_error',
      metadata: expect.objectContaining({ message: browserMessage, page: '/', emailSuppressed: true }),
    })
    expect(invoke).not.toHaveBeenCalled()
    await reportClientError(new Error('No se pudo guardar el comercio'))
    expect(invoke).toHaveBeenCalledOnce()
  })

  it('intenta un solo correo concurrente aunque el navegador bloquee sessionStorage', async () => {
    window.sessionStorage.getItem.mockImplementation(() => { throw new Error('Storage blocked') })
    const error = new Error(browserMessage)
    await Promise.all([
      reportClientError(error, { source: 'unhandledrejection' }),
      reportClientError(new Error('Otro error')),
    ])

    expect(insert).toHaveBeenCalledTimes(2)
    expect(invoke).toHaveBeenCalledOnce()
    expect(invoke.mock.calls[0][1].body.payload.message).toBe(browserMessage)
  })
})
