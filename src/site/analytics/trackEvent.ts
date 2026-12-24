type Tracker = { track?: (name: string, data?: Record<string, string>) => unknown }

/** Does nothing where the tracker is not loaded, and never throws into the form that calls it. */
export function trackEvent(name: 'lead_submitted' | 'demo_booking_submitted', data?: Record<string, string>) {
  try {
    const { umami } = window as Window & { umami?: Tracker }
    void Promise.resolve(umami?.track?.(name, data)).catch(() => {})
  } catch {
    // A broken tracker must not affect the visitor.
  }
}
