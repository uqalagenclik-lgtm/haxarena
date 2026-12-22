import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@haxarena/shared';

export type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let activeSocket: TypedSocket | null = null;

export function connectSocket(auth: {
  token?: string | null;
  guestName?: string;
  guestId?: string;
}): TypedSocket {
  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
  }

  const serverUrl = ((import.meta.env.VITE_SERVER_URL as string | undefined) || '').replace(
    /\/+$/,
    ''
  );

  // Direct pure WebSocket transport eliminates HTTP polling handshake overhead & minimizes ms!
  activeSocket = io(serverUrl || '/', {
    transports: ['websocket'],
    upgrade: false,
    reconnection: true,
    reconnectionDelay: 400,
    reconnectionDelayMax: 2000,
    timeout: 10000,
    auth: {
      token: auth.token || undefined,
      guestName: auth.guestName || undefined,
      guestId: auth.guestId || undefined,
    },
  });

  return activeSocket;
}

export function getSocket(): TypedSocket | null {
  return activeSocket;
}

export function disconnectSocket(): void {
  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
  }
}
