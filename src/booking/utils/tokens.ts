import { createHash, randomInt, randomUUID } from 'node:crypto'
import { hash, compare } from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'

const TOKEN_HASH_ROUNDS = 10
const ACCESS_TOKEN_TTL_DAYS = 90

const getSecret = (): Uint8Array => {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('PAYLOAD_SECRET is required to issue customer tokens')
  return new TextEncoder().encode(secret)
}

export interface CustomerTokenClaims {
  sub: string
  cid: string
  tid: string
  iat: number
  exp: number
}

// Hash the entire JWT before bcrypt, which only uses the first 72 bytes.
const tokenDigest = (token: string): string => createHash('sha256').update(token).digest('hex')

export const hashAccessToken = (token: string): Promise<string> =>
  hash(tokenDigest(token), TOKEN_HASH_ROUNDS)

export const verifyAccessTokenHash = async (token: string, hashed: string): Promise<boolean> =>
  compare(tokenDigest(token), hashed)

export const issueCustomerRefreshToken = async (customerId: string, tenantId: number): Promise<{ token: string; expiresAt: Date }> => {
  const expiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
  const token = await new SignJWT({ cid: customerId, tid: String(tenantId) })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(customerId)
    .setIssuedAt()
    .setJti(randomUUID())
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(getSecret())
  return { token, expiresAt }
}

export const verifyCustomerRefreshToken = async (token: string, tenantId: number): Promise<CustomerTokenClaims | null> => {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ['HS256'],
      requiredClaims: ['exp', 'iat', 'jti'],
    })
    if (typeof payload.cid !== 'string' || payload.sub !== payload.cid || payload.tid !== String(tenantId)) return null
    return payload as unknown as CustomerTokenClaims
  } catch {
    return null
  }
}

export const hashAccessCode = async (code: string): Promise<string> => hash(code, TOKEN_HASH_ROUNDS)

export const verifyAccessCode = (code: string, hashed: string): Promise<boolean> => compare(code, hashed)

export const generateAccessCode = (): string => String(randomInt(100000, 1000000))

export const extractBearerToken = (authHeader: string | null | undefined): string | null => {
  if (!authHeader) return null
  const [scheme, token] = authHeader.split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null
  return token
}
