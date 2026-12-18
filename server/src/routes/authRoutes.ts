import { Router } from 'express';
import { z } from 'zod';
import { AVATAR_COLORS, DEFAULT_MMR } from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import {
  hashPassword,
  isEnvAdminUsername,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthenticatedRequest,
} from '../lib/auth';
import { buildFullUserProfile, serializeUserProfile } from '../lib/serializers';

export const authRouter = Router();

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Kullanıcı adı en az 3 karakter olmalıdır.')
    .max(18, 'Kullanıcı adı en fazla 18 karakter olabilir.')
    .regex(/^[a-zA-Z0-9_ğüşöçıİĞÜŞÖÇ]+$/, 'Kullanıcı adı yalnızca harf, rakam ve alt çizgi içerebilir.'),
  password: z
    .string()
    .min(4, 'Şifre en az 4 karakter olmalıdır.')
    .max(64, 'Şifre en fazla 64 karakter olabilir.'),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Kullanıcı adı gerekli.'),
  password: z.string().min(1, 'Şifre gerekli.'),
});

authRouter.post('/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz kayıt verisi.' });
      return;
    }

    const { username, password, avatarColor } = parsed.data;
    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      res.status(409).json({ error: 'Bu kullanıcı adı zaten alınmış.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const chosenColor =
      avatarColor ?? AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const user = await prisma.user.create({
      data: {
        username,
        passwordHash,
        avatarColor: chosenColor,
        mmr: DEFAULT_MMR,
        isAdmin: isEnvAdminUsername(username),
      },
      include: { club: true },
    });

    const token = signToken({ userId: user.id, username: user.username });
    const fullProfile = (await buildFullUserProfile(user.id)) ?? serializeUserProfile(user);
    res.status(201).json({
      token,
      user: fullProfile,
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Kayıt sırasında sunucu hatası oluştu.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz giriş verisi.' });
      return;
    }

    const { username, password } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { username },
      include: { club: true },
    });

    if (!user) {
      res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
      return;
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
      return;
    }

    if (user.isBanned) {
      res.status(403).json({
        error: user.banReason
          ? `Hesabınız yasaklandı: ${user.banReason}`
          : 'Hesabınız yönetici tarafından yasaklandı.',
      });
      return;
    }

    const token = signToken({ userId: user.id, username: user.username });
    const fullProfile = (await buildFullUserProfile(user.id)) ?? serializeUserProfile(user);
    res.json({
      token,
      user: fullProfile,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Giriş sırasında sunucu hatası oluştu.' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const dbCheck = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { isBanned: true, banReason: true },
    });
    if (dbCheck?.isBanned) {
      res.status(403).json({
        error: dbCheck.banReason
          ? `Hesabınız yasaklandı: ${dbCheck.banReason}`
          : 'Hesabınız yönetici tarafından yasaklandı.',
      });
      return;
    }

    const fullProfile = await buildFullUserProfile(req.user!.userId);
    if (!fullProfile) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    res.json({ user: fullProfile });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Kullanıcı bilgileri alınamadı.' });
  }
});
