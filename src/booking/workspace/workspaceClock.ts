import { civilDate } from '../utils/civilTime'

export function getWorkspaceClock(timeZone: string, now = new Date()) {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(now)
  const [hour, minute] = time.split(':').map(Number)
  return { today: civilDate(now, timeZone), nowMinute: hour * 60 + minute }
}
