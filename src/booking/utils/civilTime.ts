export function civilDate(instant: Date, timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(instant)
}

export function parseCivilDate(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const result = new Date(`${date}T00:00:00.000Z`)
  return Number.isFinite(+result) && result.toISOString().slice(0, 10) === date ? result : null
}

export function civilClock(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  const minute = 60_000
  const day = 1440 * minute
  const offsets = new Set([-day, 0, day].map((shift) => {
    const instant = +date + shift
    return Date.parse(formatter.format(instant).replace(' ', 'T') + ':00Z') - instant
  }))

  const resolve = (minutes: number) => {
    const local = +date + minutes * minute
    const label = new Date(local).toISOString().slice(0, 16).replace('T', ' ')
    return [...offsets]
      .map((offset) => new Date(local - offset))
      .filter((instant) => formatter.format(instant) === label)
      .sort((first, second) => +first - +second)
  }

  return {
    resolve,
    boundary(minutes: number, end = false) {
      // A boundary inside a DST gap starts at the next existing wall-clock minute.
      for (let shift = 0; shift <= 1440; shift++) {
        const instants = resolve(minutes + shift)
        const boundary = end ? instants.at(-1) : instants[0]
        if (boundary) return boundary
      }
      return null
    },
  }
}
