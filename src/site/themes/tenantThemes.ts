import { Oswald, Prata } from 'next/font/google'

import barbershop from './demo-barbershop.module.css'
import nails from './demo-nails.module.css'
import tireService from './demo-tire-service.module.css'

const oswald = Oswald({ subsets: ['latin', 'cyrillic'], variable: '--font-oswald', preload: false })
const prata = Prata({ subsets: ['latin', 'cyrillic'], weight: '400', variable: '--font-prata', preload: false })

// Only the resolved tenant's wrapper receives a theme class.
export const tenantThemes = new Map([
  ['demo-barbershop', `${barbershop.site} ${oswald.variable}`],
  ['demo-nails', `${nails.site} ${prata.variable}`],
  ['demo-tire-service', tireService.site],
])
