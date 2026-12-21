import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../lib/auth';
import { buildFullUserProfile } from '../lib/serializers';
import { progressionService } from '../game/ProgressionService';

export const questRouter = Router();

questRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const progression = await progressionService.getUserProgression(req.user!.userId);
    if (!progression) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    res.json({ progression });
  } catch (err) {
    console.error('Quests get error:', err);
    res.status(500).json({ error: 'Görev ve başarım bilgileri yüklenemedi.' });
  }
});

questRouter.post('/daily/:questKey/claim', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const questKey = String(req.params.questKey || '').trim();
    const result = await progressionService.claimDailyQuest(req.user!.userId, questKey);
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Ödül alınamadı.' });
      return;
    }
    const profile = await buildFullUserProfile(req.user!.userId);
    res.json({
      xpAwarded: result.xpAwarded ?? 0,
      bonusAwarded: result.bonusAwarded ?? 0,
      progression: result.progression,
      profile,
    });
  } catch (err) {
    console.error('Quest claim error:', err);
    res.status(500).json({ error: 'Görev ödülü alınırken hata oluştu.' });
  }
});

const equipTitleSchema = z.object({
  rewardId: z.string().nullable(),
});

questRouter.patch('/title', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = equipTitleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Geçersiz unvan isteği.' });
      return;
    }
    const result = await progressionService.equipTitle(req.user!.userId, parsed.data.rewardId);
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Unvan güncellenemedi.' });
      return;
    }
    const profile = await buildFullUserProfile(req.user!.userId);
    res.json({
      progression: result.progression,
      profile,
    });
  } catch (err) {
    console.error('Equip title error:', err);
    res.status(500).json({ error: 'Unvan değiştirilirken hata oluştu.' });
  }
});
