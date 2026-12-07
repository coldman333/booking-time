import type { Access } from 'payload'

import { isSuperAdmin } from '@/booking/tenantAccess'

export const authenticatedOrPublished: Access = ({ req: { user } }) => {
  if (isSuperAdmin(user)) {
    return true
  }

  return {
    _status: {
      equals: 'published',
    },
  }
}
