import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, sql } from 'drizzle-orm';
import { admins, db, loginLogs, session, user } from '@/db';
import { getAuthErrorStatus, requireRole, signSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '50', 10)));

    const rows = await db
      .select({
        id: session.id,
        userId: session.userId,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        userName: user.name,
        userEmail: user.email,
      })
      .from(session)
      .leftJoin(user, eq(session.userId, user.id))
      .orderBy(desc(session.createdAt))
      .limit(limit);

    return NextResponse.json({ sessions: rows });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    const message = error instanceof Error ? error.message : 'Failed to fetch OAuth sessions';
    return NextResponse.json(
      { error: message || 'Failed to fetch OAuth sessions' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const adminUser = await requireRole('admin');

    const updatedRows = await db
      .update(admins)
      .set({
        sessionVersion: sql`${admins.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(admins.id, adminUser.id))
      .returning();

    const updatedAdmin = updatedRows[0];
    if (!updatedAdmin) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    const userAgent = request.headers.get('user-agent') || 'Unknown';
    await db
      .insert(loginLogs)
      .values({
        username: updatedAdmin.username,
        role: 'admin',
        ip,
        userAgent,
        success: true,
        reason: 'ADMIN_SESSIONS_REVOKED',
      })
      .catch((err) => console.error('Failed to log admin session revocation:', err));

    const sessionToken = await signSession(
      {
        sub: updatedAdmin.id,
        role: 'admin',
        name: updatedAdmin.username,
        ver: updatedAdmin.sessionVersion,
      },
      '8h'
    );

    const response = NextResponse.json({
      ok: true,
      success: true,
      message: 'All other admin sessions have been revoked.',
    });

    const isHttps = request.url.startsWith('https://');
    response.cookies.set('session', sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60,
    });

    return response;
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    const message = error instanceof Error ? error.message : 'Failed to revoke admin sessions';
    return NextResponse.json(
      { error: message || 'Failed to revoke admin sessions' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole('admin');
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Session ID is required' }, { status: 400 });
    }
    await db.delete(session).where(eq(session.id, id));
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    const message = error instanceof Error ? error.message : 'Failed to revoke session';
    return NextResponse.json(
      { error: message || 'Failed to revoke session' },
      { status: 500 }
    );
  }
}
