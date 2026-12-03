import { NextRequest, NextResponse } from 'next/server';
import { unstable_rethrow } from 'next/navigation';
import { getSession } from '@/lib/auth-server';
import { seedUserData } from '@/lib/seed-data';

async function handleSeed(request: NextRequest) {
  try {
    const session = await getSession(request.headers);
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const result = await seedUserData(session.user.id);

    return NextResponse.json({
      success: true,
      userId: session.user.id,
      ...result,
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error('/api/seed-data error:', error);
    return NextResponse.json(
      { error: 'Failed to seed data.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/seed-data
 * Seeds sample quizzes and attempts for the authenticated user.
 */
export async function POST(request: NextRequest) {
  return handleSeed(request);
}

/**
 * GET /api/seed-data
 * Convenience handler for seeding sample data from a logged-in browser session.
 */
export async function GET(request: NextRequest) {
  return handleSeed(request);
}
