import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Veritabanı başlangıç verileri yükleniyor...');

  const passwordHash = await bcrypt.hash('123456', 10);

  // Kulüpler
  const clubGS = await prisma.club.upsert({
    where: { tag: 'GS' },
    update: {},
    create: {
      name: 'Galata Esports',
      tag: 'GS',
      description: 'Hızlı pas oyunu ve dereceli 2v2 odaklı rekabetçi kulüp.',
      primaryColor: '#dc2626',
      secondaryColor: '#facc15',
      points: 420,
      wins: 14,
      losses: 4,
    },
  });

  const clubBJK = await prisma.club.upsert({
    where: { tag: 'BJK' },
    update: {},
    create: {
      name: 'Kartal Arena',
      tag: 'BJK',
      description: 'Sert savunma, kontra atak ve yüksek tempo CvC ekibi.',
      primaryColor: '#18181b',
      secondaryColor: '#f8fafc',
      points: 385,
      wins: 12,
      losses: 5,
    },
  });

  const clubFB = await prisma.club.upsert({
    where: { tag: 'FB' },
    update: {},
    create: {
      name: 'Kanarya FC',
      tag: 'FB',
      description: 'Akşam turnuvaları ve dereceli sıralama hedefleyen kulüp.',
      primaryColor: '#1d4ed8',
      secondaryColor: '#facc15',
      points: 310,
      wins: 10,
      losses: 6,
    },
  });

  // Test kullanıcıları
  const seedUsers = [
    {
      username: 'Kaan',
      avatarColor: '#ef4444',
      jerseyNumber: 10,
      kickEffect: 'flame',
      goalCelebration: 'fireworks',
      mmr: 1540,
      seasonMmrPeak: 1585,
      placementMatches: 5,
      trophies: 3,
      championStreak: 1,
      championUntil: new Date(Date.now() + 24 * 60 * 60 * 1000),
      wins: 28,
      losses: 11,
      goals: 74,
      assists: 29,
      saves: 31,
      clubId: clubGS.id,
      clubRole: 'LEADER',
    },
    {
      username: 'Mert',
      avatarColor: '#3b82f6',
      jerseyNumber: 7,
      kickEffect: 'electric',
      goalCelebration: 'shockwave',
      mmr: 1425,
      seasonMmrPeak: 1460,
      placementMatches: 5,
      trophies: 2,
      wins: 22,
      losses: 12,
      goals: 58,
      assists: 34,
      saves: 26,
      clubId: clubBJK.id,
      clubRole: 'LEADER',
    },
    {
      username: 'Emre',
      avatarColor: '#facc15',
      jerseyNumber: 9,
      kickEffect: 'gold',
      goalCelebration: 'crown',
      mmr: 1735,
      seasonMmrPeak: 1760,
      placementMatches: 5,
      trophies: 5,
      championStreak: 12,
      championUntil: new Date(Date.now() + 24 * 60 * 60 * 1000),
      wins: 41,
      losses: 9,
      goals: 112,
      assists: 48,
      saves: 39,
      clubId: clubFB.id,
      clubRole: 'LEADER',
    },
    {
      username: 'Deniz',
      avatarColor: '#10b981',
      jerseyNumber: 8,
      kickEffect: 'emerald',
      goalCelebration: 'confetti',
      mmr: 1210,
      seasonMmrPeak: 1245,
      placementMatches: 5,
      trophies: 1,
      wins: 15,
      losses: 10,
      goals: 39,
      assists: 21,
      saves: 19,
      clubId: clubGS.id,
      clubRole: 'CAPTAIN',
    },
    {
      username: 'Arda',
      avatarColor: '#a855f7',
      jerseyNumber: 11,
      kickEffect: 'classic',
      goalCelebration: 'confetti',
      mmr: 1065,
      seasonMmrPeak: 1105,
      placementMatches: 5,
      trophies: 0,
      wins: 9,
      losses: 8,
      goals: 23,
      assists: 14,
      saves: 11,
      clubId: clubBJK.id,
      clubRole: 'MEMBER',
    },
    {
      username: 'Selin',
      avatarColor: '#06b6d4',
      jerseyNumber: 1,
      kickEffect: 'electric',
      goalCelebration: 'fireworks',
      mmr: 1340,
      seasonMmrPeak: 1375,
      placementMatches: 5,
      trophies: 2,
      wins: 19,
      losses: 11,
      goals: 47,
      assists: 33,
      saves: 24,
      clubId: clubFB.id,
      clubRole: 'CAPTAIN',
    },
    {
      username: 'Burak',
      avatarColor: '#f97316',
      jerseyNumber: 99,
      kickEffect: 'classic',
      goalCelebration: 'confetti',
      mmr: 860,
      seasonMmrPeak: 1000,
      placementMatches: 2,
      trophies: 0,
      wins: 4,
      losses: 9,
      goals: 12,
      assists: 5,
      saves: 7,
      clubId: null,
      clubRole: null,
    },
  ];

  const createdUsers: Record<string, { id: string; mmr: number }> = {};

  for (const u of seedUsers) {
    const user = await prisma.user.upsert({
      where: { username: u.username },
      update: {
        jerseyNumber: u.jerseyNumber,
        kickEffect: u.kickEffect,
        goalCelebration: u.goalCelebration,
        seasonMmrPeak: u.seasonMmrPeak,
        placementMatches: u.placementMatches,
        trophies: u.trophies,
        championStreak: 'championStreak' in u ? u.championStreak : 0,
        championUntil: 'championUntil' in u ? u.championUntil : null,
      },
      create: {
        username: u.username,
        passwordHash,
        avatarColor: u.avatarColor,
        jerseyNumber: u.jerseyNumber,
        kickEffect: u.kickEffect,
        goalCelebration: u.goalCelebration,
        mmr: u.mmr,
        seasonMmrPeak: u.seasonMmrPeak,
        placementMatches: u.placementMatches,
        trophies: u.trophies,
        championStreak: 'championStreak' in u ? u.championStreak : 0,
        championUntil: 'championUntil' in u ? u.championUntil : null,
        wins: u.wins,
        losses: u.losses,
        goals: u.goals,
        assists: u.assists,
        saves: u.saves,
        clubId: u.clubId,
        clubRole: u.clubRole,
      },
    });
    createdUsers[u.username] = { id: user.id, mmr: user.mmr };
  }

  // Örnek maç geçmişi (sadece daha önce eklenmediyse)
  const existingMatches = await prisma.match.count();
  if (existingMatches === 0 && createdUsers.Kaan && createdUsers.Mert && createdUsers.Emre && createdUsers.Deniz) {
    await prisma.match.create({
      data: {
        mode: 'RANKED_1V1',
        stadiumSize: 'classic',
        redScore: 3,
        blueScore: 2,
        winnerTeam: 'RED',
        durationSec: 164,
        isOvertime: true,
        participants: {
          create: [
            {
              userId: createdUsers.Kaan.id,
              team: 'RED',
              goals: 3,
              assists: 0,
              saves: 2,
              mmrBefore: 1524,
              mmrAfter: 1540,
              mmrDelta: 16,
            },
            {
              userId: createdUsers.Mert.id,
              team: 'BLUE',
              goals: 2,
              assists: 0,
              saves: 3,
              mmrBefore: 1441,
              mmrAfter: 1425,
              mmrDelta: -16,
            },
          ],
        },
      },
    });

    await prisma.match.create({
      data: {
        mode: 'CVC',
        stadiumSize: 'classic',
        redScore: 3,
        blueScore: 1,
        winnerTeam: 'RED',
        durationSec: 148,
        isOvertime: false,
        redClubId: clubGS.id,
        blueClubId: clubBJK.id,
        participants: {
          create: [
            {
              userId: createdUsers.Kaan.id,
              team: 'RED',
              goals: 2,
              assists: 1,
              saves: 1,
              mmrBefore: 1510,
              mmrAfter: 1524,
              mmrDelta: 14,
            },
            {
              userId: createdUsers.Deniz.id,
              team: 'RED',
              goals: 1,
              assists: 2,
              saves: 2,
              mmrBefore: 1196,
              mmrAfter: 1210,
              mmrDelta: 14,
            },
            {
              userId: createdUsers.Mert.id,
              team: 'BLUE',
              goals: 1,
              assists: 0,
              saves: 2,
              mmrBefore: 1455,
              mmrAfter: 1441,
              mmrDelta: -14,
            },
            {
              userId: createdUsers.Arda.id,
              team: 'BLUE',
              goals: 0,
              assists: 1,
              saves: 1,
              mmrBefore: 1079,
              mmrAfter: 1065,
              mmrDelta: -14,
            },
          ],
        },
      },
    });

    // Örnek kulüp sohbet mesajları
    await prisma.clubMessage.createMany({
      data: [
        {
          clubId: clubGS.id,
          userId: createdUsers.Kaan.id,
          content: 'Selam ekip, akşam 21:00 gibi CvC maçına hazır mıyız?',
        },
        {
          clubId: clubGS.id,
          userId: createdUsers.Deniz.id,
          content: 'Hazırım! Öncesinde 2v2 dereceli ısınma yapalım.',
        },
        {
          clubId: clubBJK.id,
          userId: createdUsers.Mert.id,
          content: 'Kartal Arena sohbetine hoş geldiniz, bu hafta ilk sırayı hedefliyoruz!',
        },
      ],
    });
  }

  console.log('Seed tamamlandı! Test kullanıcıları: Kaan, Mert, Emre, Deniz, Arda, Selin, Burak (şifre: 123456)');
}

main()
  .catch((e) => {
    console.error('Seed hatası:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
