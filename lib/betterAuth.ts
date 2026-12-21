import { headers } from 'next/headers';
import { betterAuth } from 'better-auth';
import { dash } from '@better-auth/infra';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { db, user, session, account, verification, rateLimit } from '@/db';
import { getSiteUrl } from './siteUrl';
import {
  getGoogleClientId,
  GoogleTokenError,
  verifyGoogleIdToken,
  type VerifiedGoogleUser,
} from './googleAuth';

export function isBetterAuthGoogleConfigured(): boolean {
  return Boolean(
    getGoogleClientId()?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

function getBetterAuthSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (secret && secret.length >= 32) {
    return secret;
  }
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PHASE !== 'phase-production-build'
  ) {
    throw new Error(
      'FATAL: BETTER_AUTH_SECRET environment variable must be set (minimum 32 characters) in production.'
    );
  }
  return (
    secret ||
    process.env.JWT_SECRET?.trim() ||
    'better-auth-dev-secret-minimum-32-characters-long'
  );
}

const betterAuthSecret = getBetterAuthSecret();

const googleClientId = getGoogleClientId();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';

export const auth = betterAuth({
  appName: 'HackX 2026',
  baseURL: process.env.BETTER_AUTH_URL?.trim() || getSiteUrl(),
  secret: betterAuthSecret,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification, rateLimit },
  }),
  rateLimit: {
    storage: 'database',
  },
  onAPIError: {
    errorURL: '/auth/error',
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ['x-vercel-forwarded-for', 'x-forwarded-for'],
    },
    database: {
      joins: true,
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24,
  },
  ...(googleClientId && googleClientSecret
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        },
      }
    : {}),
  plugins: [dash(), nextCookies()],
});

export interface ResolvedStudentAuth extends VerifiedGoogleUser {
  source: 'better_auth' | 'google_id_token';
}

/**
 * Resolves the authenticated student from Better Auth's HTTP-only session first,
 * falling back to a verified Google ID token when GSI client auth is used.
 */
export async function resolveVerifiedStudent(
  fallbackGoogleToken?: string | null
): Promise<ResolvedStudentAuth> {
  try {
    const baSession = await auth.api.getSession({
      headers: headers(),
    });
    if (baSession?.user?.email) {
      return {
        googleId: baSession.user.id,
        email: baSession.user.email.trim().toLowerCase(),
        name: baSession.user.name || '',
        avatar: baSession.user.image || '',
        emailVerified: Boolean(baSession.user.emailVerified),
        source: 'better_auth',
      };
    }
  } catch {
    // Fall through to fallbackGoogleToken
  }

  if (fallbackGoogleToken) {
    const gUser = await verifyGoogleIdToken(fallbackGoogleToken);
    return {
      ...gUser,
      source: 'google_id_token',
    };
  }

  throw new GoogleTokenError('Missing or expired student authentication', 'INVALID_TOKEN', 401);
}
