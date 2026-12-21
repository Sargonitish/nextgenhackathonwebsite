import { auth } from '@/lib/betterAuth';
import { toNextJsHandler } from 'better-auth/next-js';

export const dynamic = 'force-dynamic';

export const { GET, POST } = toNextJsHandler(auth);
