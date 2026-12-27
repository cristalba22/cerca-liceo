import { hasSupabaseConfig, siteUrl, supabase } from './supabaseClient'

const ERROR_SENT_KEY = 'cerca-liceo-error-reported'
const quietMessages = /ResizeObserver loop|Loading chunk .* failed|NetworkError when attempting to fetch/i
const browserUpdateRejection = /^Object Not Found Matching Id:\d+, MethodName:update, ParamCount:\d+$/i
let emailAttempted = false

const reserveEmailAlert = () => {
  if (emailAttempted) return false
  emailAttempted = true
  try {
    if (window.sessionStorage.getItem(ERROR_SENT_KEY)) return false
    window.sessionStorage.setItem(ERROR_SENT_KEY, '1')
  } catch {
    // The in-memory limit still applies when browser storage is blocked.
  }
  return true
}

const cleanText = (value, max = 500) => String(value || '')
  .replace(/https?:\/\/[^\s]+/g, '[url]')
  .slice(0, max)

const deviceSummary = () => ({
  viewport: `${window.innerWidth}x${window.innerHeight}`,
  online: navigator.onLine,
  language: navigator.language,
  memory: navigator.deviceMemory || null,
  cores: navigator.hardwareConcurrency || null,
  motion: [...document.documentElement.classList].filter((name) => name.startsWith('motion-') || name === 'android-compat'),
})

const reportClientError = async (error, context = {}) => {
  if (!hasSupabaseConfig || !error) return
  const message = cleanText(error.message || error.reason || error)
  if (!message) return
  const emailSuppressed = quietMessages.test(message) || (
    context.source === 'unhandledrejection' && !error.stack && browserUpdateRejection.test(message)
  )

  const payload = {
    message,
    stack: cleanText(error.stack, 1200),
    page: window.location.pathname,
    source: cleanText(context.source),
    line: context.line || null,
    column: context.column || null,
    release: import.meta.env.VITE_RELEASE || 'web',
    ...deviceSummary(),
  }

  const saveEvent = async () => {
    try {
      const { error: insertError } = await supabase.from('app_events').insert({
        event_type: 'client_error',
        metadata: { ...payload, emailSuppressed },
      })
      if (insertError) console.warn('Client error event not saved:', insertError.code)
    } catch {
      console.warn('Client error event not saved.')
    }
  }

  const sendEmail = async () => {
    if (emailSuppressed || !reserveEmailAlert()) return
    try {
      await supabase.functions.invoke('admin-alert', {
        body: {
          eventType: 'frontend_error',
          payload: { ...payload, siteUrl },
        },
      })
    } catch {
      // Email delivery is independent of recording the event.
    }
  }

  await Promise.all([saveEvent(), sendEmail()])
}

const installErrorMonitoring = () => {
  window.addEventListener('error', (event) => {
    reportClientError(event.error || event.message, {
      source: event.filename,
      line: event.lineno,
      column: event.colno,
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, { source: 'unhandledrejection' })
  })
}

export { installErrorMonitoring, reportClientError }
