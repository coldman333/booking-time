import type { NextRequest } from 'next/server'

import { openWorkspaceRequest } from '@/booking/workspace/request'
import { handleWorkspaceRequest } from '@/booking/workspace/server'
import { defaultTenantLanguage, isTenantLanguage } from '@/site/sitePaths'

type Context = { params: Promise<{ slug: string }> }

async function workspaceRequest(request: NextRequest, context: Context) {
  const access = await openWorkspaceRequest(request, (await context.params).slug)
  if (access.error) return access.error

  const lang = request.nextUrl.searchParams.get('lang')
  const response = await handleWorkspaceRequest(
    access.session.req, access.tenant, isTenantLanguage(lang) ? lang : defaultTenantLanguage, request,
  )
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const GET = workspaceRequest
export const POST = workspaceRequest
