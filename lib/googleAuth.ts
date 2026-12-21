import { createRemoteJWKSet, jwtVerify, errors as joseErrors } from 'jose';

const GOOGLE_JWKS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');
const GOOGLE_JWKS = createRemoteJWKSet(GOOGLE_JWKS_URL);

export interface VerifiedGoogleUser {
  googleId: string;
  email: string;
  name: string;
  avatar: string;
  emailVerified: boolean;
}

export class GoogleTokenError extends Error {
  status: number;
  code: 'TOKEN_EXPIRED' | 'INVALID_TOKEN';

  constructor(
    message: string,
    code: 'TOKEN_EXPIRED' | 'INVALID_TOKEN' = 'INVALID_TOKEN',
    status = 401
  ) {
    super(message);
    this.name = 'GoogleTokenError';
    this.code = code;
    this.status = status;
  }
}

export function getGoogleClientId(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || '';
}

export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedGoogleUser> {
  if (!idToken || typeof idToken !== 'string') {
    throw new GoogleTokenError('Missing Google ID token', 'INVALID_TOKEN', 401);
  }

  // Isolated load-test hook: strictly disabled unless ALLOW_LOADTEST_MOCK_GOOGLE=1 is explicitly set in test env
  if (
    process.env.ALLOW_LOADTEST_MOCK_GOOGLE === '1' &&
    idToken.startsWith('mock_loadtest_')
  ) {
    try {
      const encoded = idToken.slice('mock_loadtest_'.length);
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      if (parsed?.sub && parsed?.email) {
        return {
          googleId: String(parsed.sub),
          email: String(parsed.email).toLowerCase().trim(),
          name: String(parsed.name || ''),
          avatar: '',
          emailVerified: true,
        };
      }
    } catch {
      throw new GoogleTokenError('Invalid mock load-test token', 'INVALID_TOKEN', 401);
    }
  }

  const expectedClientId = getGoogleClientId();
  if (!expectedClientId) {
    throw new GoogleTokenError(
      'Google Sign-In is not configured on this server.',
      'INVALID_TOKEN',
      503
    );
  }

  try {
    const { payload } = await jwtVerify(idToken.trim(), GOOGLE_JWKS, {
      issuer: ['accounts.google.com', 'https://accounts.google.com'],
      audience: expectedClientId,
    });

    const emailVerified =
      payload.email_verified === true || payload.email_verified === 'true';
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
    const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';

    if (!sub || !email) {
      throw new GoogleTokenError(
        'Google token is missing required identity claims.',
        'INVALID_TOKEN',
        401
      );
    }

    if (!emailVerified) {
      throw new GoogleTokenError(
        'Your Google account email is not verified.',
        'INVALID_TOKEN',
        401
      );
    }

    return {
      googleId: sub,
      email,
      name: typeof payload.name === 'string' ? payload.name : '',
      avatar: typeof payload.picture === 'string' ? payload.picture : '',
      emailVerified: true,
    };
  } catch (err: any) {
    if (err instanceof GoogleTokenError) {
      throw err;
    }
    if (err instanceof joseErrors.JWTExpired) {
      throw new GoogleTokenError(
        'Your Google sign-in session has expired (~1 hour). Please sign in with Google again.',
        'TOKEN_EXPIRED',
        401
      );
    }
    throw new GoogleTokenError(
      'Invalid Google ID token. Please sign in with Google again.',
      'INVALID_TOKEN',
      401
    );
  }
}
