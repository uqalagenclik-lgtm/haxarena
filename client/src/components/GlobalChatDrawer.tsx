import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import type { GlobalChatMessage } from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { ProfileAvatarFrame, StyledPlayerName } from './ProfileCosmetics';
import { ChampionCupBadge } from './ChampionCupBadge';

interface GlobalChatDrawerProps {
  open: boolean;
  socket: TypedSocket | null;
  messages: GlobalChatMessage[];
  onlineCount: number;
  onClose: () => void;
  onInspectPlayer: (username: string) => void;
}

export function GlobalChatDrawer({
  open,
  socket,
  messages,
  onlineCount,
  onClose,
  onInspectPlayer,
}: GlobalChatDrawerProps) {
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || sending) return;
    const clean = text.trim();
    if (!clean) return;
    setErr(null);
    setSending(true);
    socket.emit('globalChat:send', clean, (res) => {
      setSending(false);
      if (res?.ok) {
        setText('');
      } else {
        setErr(res?.error || 'Mesaj gönderilemedi.');
      }
    });
  };

  return (
    <div className="fixed bottom-12 right-3 sm:right-5 z-40 w-[370px] max-w-[calc(100vw-1.5rem)] h-[460px] max-h-[calc(100vh-7rem)] flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0a101e]/95 backdrop-blur-xl shadow-[0_18px_50px_rgba(0,0,0,0.7)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/75 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-amber-400" />
          <span className="text-xs font-black tracking-wide text-white">Genel Sohbet</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {Math.max(1, onlineCount)}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white transition"
          aria-label="Sohbeti kapat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500 gap-2">
            <MessageSquare className="h-6 w-6 opacity-40" />
            <span>Henüz mesaj yok. İlk selamı sen ver!</span>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="flex items-start gap-2.5 group">
              <button
                type="button"
                disabled={m.isGuest}
                onClick={() => !m.isGuest && onInspectPlayer(m.username)}
                className="shrink-0 mt-0.5 disabled:cursor-default"
                title={m.isGuest ? 'Misafir' : `${m.username} profilini gör`}
              >
                <ProfileAvatarFrame
                  frameKey={m.equippedFrameKey}
                  fallbackColor={m.equippedFrame}
                  emblem={m.avatarEmblem}
                  jerseyNumber={m.jerseyNumber}
                  jerseyBg={m.clubPrimaryColor || m.avatarColor || '#e5534b'}
                  size={34}
                />
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {m.clubTag && (
                      <span
                        className="rounded border px-1.5 py-0.2 text-[9px] font-black tracking-wide bg-slate-950/90 text-slate-100 shrink-0"
                        style={{ borderColor: `${m.clubPrimaryColor || '#64748b'}88` }}
                      >
                        {m.clubTag}
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={m.isGuest}
                      onClick={() => !m.isGuest && onInspectPlayer(m.username)}
                      className="text-left hover:underline decoration-amber-400/50 disabled:cursor-default disabled:no-underline truncate"
                    >
                      <StyledPlayerName
                        username={m.username}
                        nameKey={m.equippedNameKey}
                        fallbackColor={m.equippedNameColor}
                        className="text-xs font-black tracking-tight"
                      />
                    </button>

                    {m.championStreak > 0 && <ChampionCupBadge streak={m.championStreak} />}

                    {m.isGuest && (
                      <span className="rounded bg-slate-800 px-1 py-0.2 text-[9px] font-semibold text-slate-400">
                        Misafir
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 font-mono text-[10px] text-slate-600">
                    {new Date(m.createdAt).toLocaleTimeString('tr-TR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <p className="mt-0.5 text-xs text-slate-200 leading-relaxed break-words">
                  {m.content}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {/* Error Toast */}
      {err && (
        <div className="mx-3 mb-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300">
          {err}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-white/10 bg-slate-950/85 p-2.5"
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={240}
          placeholder="Genel sohbete yaz..."
          className="flex-1 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-400/70 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="rounded-xl bg-amber-400 p-2 text-slate-950 hover:bg-amber-300 disabled:opacity-40 transition"
          aria-label="Gönder"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
