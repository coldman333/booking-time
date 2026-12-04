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
  iat: number
  exp: number
}

export const hashAccessToken = async (token: string): Promise<string> => hash(token, TOKEN_HASH_ROUNDS)

export const verifyAccessTokenHash = async (token: string, hashed: string): Promise<boolean> =>
  compare(token, hashed)

export const issueCustomerRefreshToken = async (customerId: string): Promise<{ token: string; expiresAt: Date }> => {
  const expiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
  const token = await new SignJWT({ cid: customerId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(customerId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(getSecret())
  return { token, expiresAt }
}

export const verifyCustomerRefreshToken = async (token: string): Promise<CustomerTokenClaims | null> => {
  try {
    const { payload } = await jwtVerify(token, getSecret())
    if (typeof payload.cid !== 'string' || typeof payload.sub !== 'string') return null
    return payload as unknown as CustomerTokenClaims
  } catch {
    return null
  }
}

export const hashAccessCode = async (code: string): Promise<string> => hash(code, TOKEN_HASH_ROUNDS)

export const generateAccessCode = (): string => {
  const n = Math.floor(100000 + Math.random() * 900000)
  return String(n)
}

export const extractBearerToken = (authHeader: string | null | undefined): string | null => {
  if (!authHeader) return null
  const [scheme, token] = authHeader.split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null
  return token
}
