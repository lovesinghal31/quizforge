import 'dotenv/config';
import prisma from '../lib/prisma';
import { seedUserData } from '../lib/seed-data';

async function main() {
  console.log('🌱 Starting QuizForge database seed...');

  // 1. Create or upsert a stable instructor / demo user
  const instructor = await prisma.user.upsert({
    where: { email: 'instructor@quizforge.com' },
    update: {
      name: 'Prof. Alex Mercer',
    },
    create: {
      email: 'instructor@quizforge.com',
      name: 'Prof. Alex Mercer',
      emailVerified: true,
      image: null,
    },
  });

  console.log(`👤 Seed creator user verified: ${instructor.email} (${instructor.id})`);

  // 2. Seed sample quizzes & attempts idempotently for the demo user
  const result = await seedUserData(instructor.id);

  console.log(
    `✨ Seed complete! Created ${result.quizzesCreated} quizzes (${result.quizzesSkipped} skipped) and ${result.attemptsCreated} attempts.`
  );
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
