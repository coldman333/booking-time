import type { NextRequest } from 'next/server'

import { handleManageRequest } from '@/booking/workspace/manage'
import { openWorkspaceRequest } from '@/booking/workspace/request'

type Context = { params: Promise<{ slug: string }> }

async function manageRequest(request: NextRequest, context: Context) {
  const access = await openWorkspaceRequest(request, (await context.params).slug)
  return access.error ?? handleManageRequest(access.session.req, access.tenant, request)
}

export const GET = manageRequest
export const POST = manageRequest
