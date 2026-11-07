import { describe, expect, it } from 'vitest'
import { isIgnoredClientErrorMessage } from '../src/lib/errorMonitoring.js'

describe('monitoreo de errores del cliente', () => {
  it('ignora rechazos generados por integraciones externas del navegador', () => {
    expect(isIgnoredClientErrorMessage('Object Not Found Matching Id:2, MethodName:update, ParamCount:4')).toBe(true)
  })

  it('conserva los errores reales de la aplicacion', () => {
    expect(isIgnoredClientErrorMessage('No se pudo guardar el comercio')).toBe(false)
  })
})
