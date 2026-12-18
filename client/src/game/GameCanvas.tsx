import { useEffect, useRef } from 'react';
import type {
  ClubBadge,
  GameSnapshot,
  InputState,
  QuickChatId,
  RoomChatMessage,
  StadiumSize,
  StadiumThemeId,
  TeamQuickChatEvent,
} from '@haxarena/shared';
import { CanvasRenderer, type CameraZoomMode } from './CanvasRenderer';
import type { TypedSocket } from '../services/socket';
import { soundEngine } from '../audio/SoundEngine';

interface GameCanvasProps {
  socket: TypedSocket | null;
  stadiumSize: StadiumSize;
  stadiumTheme: StadiumThemeId;
  localPlayerId: string | null;
  cameraZoom?: CameraZoomMode;
  redClub?: ClubBadge | null;
  blueClub?: ClubBadge | null;
  canControl: boolean;
  onOpenChatHotkey?: () => void;
  onFpsUpdate?: (fps: number) => void;
}

const GAME_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
  'KeyX',
  'KeyZ',
]);

const QUICK_CHAT_KEY_MAP: Record<string, QuickChatId> = {
  Digit1: 1,
  Numpad1: 1,
  Digit2: 2,
  Numpad2: 2,
  Digit3: 3,
  Numpad3: 3,
  Digit4: 4,
  Numpad4: 4,
  Digit5: 5,
  Numpad5: 5,
  Digit6: 6,
  Numpad6: 6,
};

function isTextInputFocused(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    (el as HTMLElement).isContentEditable
  );
}

export function GameCanvas({
  socket,
  stadiumSize,
  stadiumTheme,
  localPlayerId,
  cameraZoom = 'close',
  redClub,
  blueClub,
  canControl,
  onOpenChatHotkey,
  onFpsUpdate,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<CanvasRenderer>(new CanvasRenderer());
  const keysRef = useRef<Set<string>>(new Set());
  const lastInputRef = useRef<InputState>({
    up: false,
    down: false,
    left: false,
    right: false,
    kick: false,
    sprint: false,
  });

  useEffect(() => {
    if (!socket) return;
    const renderer = rendererRef.current;
    renderer.clear();

    const handleSnapshot = (snap: GameSnapshot) => {
      renderer.pushSnapshot(snap);
    };

    const handleQuickChat = (ev: TeamQuickChatEvent) => {
      renderer.pushQuickChat(ev);
      soundEngine.playQuickChat();
    };

    const handleRoomChatBubble = (msg: RoomChatMessage) => {
      if (msg.isTeamOnly) return; // quickChat already draws the cyan TAKIM bubble
      if (!msg.senderId || (msg.team !== 'RED' && msg.team !== 'BLUE')) return;
      renderer.pushChatBubble(msg.senderId, msg.content, msg.team, false, 2000);
    };

    socket.on('game:snapshot', handleSnapshot);
    socket.on('game:quickChat', handleQuickChat);
    socket.on('chat:message', handleRoomChatBubble);
    return () => {
      socket.off('game:snapshot', handleSnapshot);
      socket.off('game:quickChat', handleQuickChat);
      socket.off('chat:message', handleRoomChatBubble);
    };
  }, [socket]);

  useEffect(() => {
    if (!socket) return;

    const computeInput = (): InputState => {
      const k = keysRef.current;
      return {
        up: k.has('ArrowUp') || k.has('KeyW'),
        down: k.has('ArrowDown') || k.has('KeyS'),
        left: k.has('ArrowLeft') || k.has('KeyA'),
        right: k.has('ArrowRight') || k.has('KeyD'),
        kick: k.has('Space') || k.has('KeyX') || k.has('KeyZ'),
        sprint: false,
      };
    };

    const emitIfChanged = (force = false) => {
      if (!canControl) {
        rendererRef.current.setLocalInput(
          { up: false, down: false, left: false, right: false, kick: false, sprint: false },
          false
        );
        return;
      }
      const next = computeInput();
      rendererRef.current.setLocalInput(next, true);
      const prev = lastInputRef.current;
      if (
        force ||
        next.up !== prev.up ||
        next.down !== prev.down ||
        next.left !== prev.left ||
        next.right !== prev.right ||
        next.kick !== prev.kick ||
        next.sprint !== prev.sprint
      ) {
        lastInputRef.current = next;
        socket.emit('game:input', next);
      }
    };

    emitIfChanged(false);

    const releaseAll = () => {
      if (keysRef.current.size > 0) {
        keysRef.current.clear();
        emitIfChanged(true);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputFocused()) {
        releaseAll();
        return;
      }

      if ((e.code === 'KeyT' || e.code === 'Enter') && onOpenChatHotkey) {
        e.preventDefault();
        releaseAll();
        onOpenChatHotkey();
        return;
      }

      // Team-only tactical quick comms (keys 1-6)
      const quickId = QUICK_CHAT_KEY_MAP[e.code];
      if (quickId && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat) {
        e.preventDefault();
        if (canControl) {
          socket.emit('game:quickChat', quickId);
        }
        return;
      }

      if (GAME_KEYS.has(e.code)) {
        e.preventDefault();
        if (!canControl) return;
        keysRef.current.add(e.code);
        emitIfChanged();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (GAME_KEYS.has(e.code)) {
        if (!isTextInputFocused()) {
          e.preventDefault();
        }
        keysRef.current.delete(e.code);
        emitIfChanged();
      }
    };

    const onBlur = () => {
      releaseAll();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp, { passive: false });
    window.addEventListener('blur', onBlur);

    return () => {
      releaseAll();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [socket, canControl, onOpenChatHotkey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = parent.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    let frames = 0;
    let fpsWindowStart = performance.now();

    const draw = (now: number) => {
      frames++;
      if (now - fpsWindowStart >= 500) {
        const measured = Math.round((frames * 1000) / (now - fpsWindowStart));
        onFpsUpdate?.(measured);
        frames = 0;
        fpsWindowStart = now;
      }

      const parent = canvas.parentElement;
      if (parent) {
        const rect = parent.getBoundingClientRect();
        rendererRef.current.render(
          ctx,
          rect.width,
          rect.height,
          stadiumSize,
          stadiumTheme,
          localPlayerId,
          cameraZoom,
          redClub,
          blueClub
        );
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [stadiumSize, stadiumTheme, localPlayerId, cameraZoom, redClub, blueClub, onFpsUpdate]);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
