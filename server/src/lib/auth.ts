import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from './prisma';

const JWT_SECRET = process.env.JWT_SECRET || 'haxarena-dev-secret-key';

export function getEnvAdminUsernames(): Set<string> {
  const raw = process.env.ADMIN_USERNAMES || 'burakgiriss';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isEnvAdminUsername(username: string): boolean {
  return getEnvAdminUsernames().has(username.trim().toLowerCase());
}

export interface JwtPayload {
  userId: string;
  username: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    return;
  }
  const token = authHeader.slice(7);
  const decoded = verifyToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Geçersiz veya süresi dolmuş oturum.' });
    return;
  }
  req.user = decoded;
  next();
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    return;
  }
  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { username: true, isAdmin: true, isBanned: true },
    });
    if (!dbUser || dbUser.isBanned) {
      res.status(403).json({ error: 'Yönetici erişimi reddedildi.' });
      return;
    }
    if (!dbUser.isAdmin && !isEnvAdminUsername(dbUser.username)) {
      res.status(403).json({ error: 'Bu işlem için yönetici yetkisi gerekir.' });
      return;
    }
    next();
  } catch (err) {
    console.error('Admin auth error:', err);
    res.status(500).json({ error: 'Yetki kontrolü başarısız.' });
  }
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const decoded = verifyToken(authHeader.slice(7));
    if (decoded) {
      req.user = decoded;
    }
  }
  next();
}
