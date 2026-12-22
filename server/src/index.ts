import 'dotenv/config';
import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@haxarena/shared';
import { authRouter } from './routes/authRoutes';
import { profileRouter } from './routes/profileRoutes';
import { leaderboardRouter } from './routes/leaderboardRoutes';
import { clubRouter } from './routes/clubRoutes';
import { friendRouter } from './routes/friendRoutes';
import { questRouter } from './routes/questRoutes';
import { createAdminRouter } from './routes/adminRoutes';
import { setupSocketServer } from './socket/socketHandler';
import { seasonService } from './game/SeasonService';

const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'haxarena-server', timestamp: Date.now() });
});

app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/clubs', clubRouter);
app.use('/api/friends', friendRouter);
app.use('/api/quests', questRouter);

const httpServer = http.createServer(app);
httpServer.keepAliveTimeout = 65000;
httpServer.on('connection', (sock) => {
  sock.setNoDelay(true);
  sock.setKeepAlive(true, 10000);
});

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  perMessageDeflate: false,
  httpCompression: false,
  pingInterval: 10000,
  pingTimeout: 15000,
  cors: {
    origin: true,
    credentials: true,
  },
});

const socketCtx = setupSocketServer(io);
app.use('/api/admin', createAdminRouter(socketCtx));

// Serve built client bundle if available (ideal for LAN & public tunnel sharing)
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

async function bootstrap() {
  await seasonService.initialize();
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[HaxArena] Sunucu http://localhost:${PORT} adresinde çalışıyor.`);
  });
}

bootstrap().catch((err) => {
  console.error('[HaxArena] Sunucu başlatma hatası:', err);
  process.exit(1);
});
