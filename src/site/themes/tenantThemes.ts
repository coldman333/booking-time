import { Oswald } from 'next/font/google'

import barbershop from './demo-barbershop.module.css'
import tireService from './demo-tire-service.module.css'

const oswald = Oswald({ subsets: ['latin', 'cyrillic'], variable: '--font-oswald', preload: false })

// Only the resolved tenant's wrapper receives a theme class.
export const tenantThemes = new Map([
  ['demo-barbershop', `${barbershop.site} ${oswald.variable}`],
  ['demo-tire-service', tireService.site],
])
