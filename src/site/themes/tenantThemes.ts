import barbershop from './demo-barbershop.module.css'
import tireService from './demo-tire-service.module.css'

// Only the resolved tenant's wrapper receives a theme class.
export const tenantThemes = new Map([
  ['demo-barbershop', barbershop.site],
  ['demo-tire-service', tireService.site],
])
