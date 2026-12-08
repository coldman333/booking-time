import { SignJWT, jwtVerify } from 'jose'

import type { Tenant } from '@/payload-types'
import { isReservedSiteSegment, isTenantLanguage, tenantPreviewPath, type TenantLanguage } from './sitePaths'
import { getTenantSiteOrigin } from './tenantSiteURL'

export const tenantPreviewCookie = 'booking-tenant-preview'
const previewAudience = 'booking-tenant-page-preview'
const key = (secret: string) => new TextEncoder().encode(secret)

type PreviewPage = {
  tenantId: number
  pageId: number
  language: TenantLanguage
  slug: string
}

export async function generateTenantPreviewPath({
  organization, pageId, language, slug, secret,
}: {
  organization: Pick<Tenant, 'id' | 'slug' | 'customDomain' | 'customDomainStatus'>
  pageId: number
  language: TenantLanguage
  slug: string
  secret: string
}): Promise<string | null> {
  const origin = getTenantSiteOrigin(organization)
  if (!origin || !pageId || !isTenantLanguage(language) || !validSlug(slug)) return null

  const token = await new SignJWT({ tenantId: organization.id, pageId, language, slug })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(previewAudience)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key(secret))

  const url = new URL(tenantPreviewPath, origin)
  url.searchParams.set('token', token)
  return url.href
}

function validSlug(slug: unknown): slug is string {
  return typeof slug === 'string' && /^[a-zA-Z0-9_-]+$/.test(slug) && !isReservedSiteSegment(slug)
}

export async function verifyTenantPreview(
  token: string,
  tenantId: number,
  secret: string,
): Promise<PreviewPage | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: ['HS256'],
      audience: previewAudience,
      maxTokenAge: '5m',
      requiredClaims: ['exp'],
    })
    const { pageId, language, slug } = payload
    if (payload.tenantId !== tenantId || typeof pageId !== 'number' || !Number.isSafeInteger(pageId) ||
      pageId < 1 || !isTenantLanguage(language) || !validSlug(slug)) return null
    return { tenantId, pageId, language, slug }
  } catch {
    return null
  }
}
