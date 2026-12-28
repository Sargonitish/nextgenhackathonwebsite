import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, eq } from 'drizzle-orm';
import { db, events, organizers } from '@/db';
import { hashPassword } from '@/lib/auth';
import { organizerSignupSchema } from '@/lib/validators';
import { checkRateLimit } from '@/lib/rateLimit';
import { sendOrganizerSignupAlert } from '@/lib/mailer';
import { unwrapPgError } from '@/lib/dbHelpers';
import { getTrustedClientIp } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);

    const rateCheck = await checkRateLimit(`org-signup:${ip}`, 5, 60 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many application attempts. Please wait an hour.' },
        { status: 429 }
      );
    }

    const body = await request.json();

    if (body.hpField) {
      return NextResponse.json({ error: 'Spam detected' }, { status: 400 });
    }

    const validation = organizerSignupSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || 'Invalid form input' },
        { status: 400 }
      );
    }

    const data = validation.data;

    const activeRows = await db
      .select({ id: events.id, settings: events.settings })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);
    const activeEvent = activeRows[0];

    if (!activeEvent?.settings?.organizerSignupOpen) {
      return NextResponse.json(
        { error: 'Organizer applications are currently closed.' },
        { status: 403 }
      );
    }

    if (activeEvent.settings?.organizerSignupCode) {
      const expectedCode = activeEvent.settings.organizerSignupCode.trim();
      const submittedCode = (data.signupCode || '').trim();

      const expectedBuf = Buffer.from(expectedCode);
      const submittedBuf = Buffer.from(submittedCode);

      if (
        expectedBuf.length !== submittedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, submittedBuf)
      ) {
        return NextResponse.json(
          { error: 'Invalid organizer sign-up access passcode.' },
          { status: 403 }
        );
      }
    }

    const cleanUsername = data.username.toLowerCase().trim();
    const cleanEmail = data.email.toLowerCase().trim();

    const [existingUsername, existingEmail] = await Promise.all([
      db.select({ id: organizers.id }).from(organizers).where(eq(organizers.username, cleanUsername)).limit(1),
      db.select({ id: organizers.id }).from(organizers).where(eq(organizers.email, cleanEmail)).limit(1),
    ]);

    if (existingUsername[0]) {
      return NextResponse.json(
        { error: `Username "${data.username}" is already taken.` },
        { status: 409 }
      );
    }

    if (existingEmail[0]) {
      return NextResponse.json(
        { error: `Email address "${data.email}" is already registered.` },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(data.password);

    const inserted = await db
      .insert(organizers)
      .values({
        name: data.name.trim(),
        email: cleanEmail,
        phone: data.phone.trim(),
        college: data.college.trim(),
        department: data.department.trim(),
        yearOrDesignation: data.yearOrDesignation.trim(),
        type: data.type,
        duty: data.duty,
        note: data.note?.trim() || '',
        photoUrl: null,
        username: cleanUsername,
        passwordHash,
        status: 'pending',
        permissions: {
          checkin: true,
          viewTeams: true,
          viewContacts: false,
          managePayments: false,
        },
        showOnWebsite: false,
        sessionVersion: 0,
        failedAttempts: 0,
        submittedIp: ip,
        checkinsDone: 0,
      })
      .returning();

    const newOrganizer = inserted[0];

    await sendOrganizerSignupAlert(
      {
        name: newOrganizer.name,
        email: newOrganizer.email,
        phone: newOrganizer.phone,
        duty: newOrganizer.duty,
        college: newOrganizer.college,
        department: newOrganizer.department,
        note: newOrganizer.note || '',
      },
      activeEvent?.id || null
    );

    return NextResponse.json({
      success: true,
      message: 'Request submitted! You can log in once the admin approves your request.',
    });
  } catch (error: unknown) {
    const pgErr = unwrapPgError(error);
    if (pgErr.code === '23505') {
      return NextResponse.json(
        { error: 'An organizer account with this username or email already exists.' },
        { status: 409 }
      );
    }
    console.error('Organizer signup error:', error);
    return NextResponse.json(
      { error: 'Failed to submit organizer application' },
      { status: 500 }
    );
  }
}
