import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import type { RoomChatMessage } from '@haxarena/shared';

interface RoomChatBoxProps {
  messages: RoomChatMessage[];
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  onSend: (text: string) => void;
  focusTrigger: number;
}

export function RoomChatBox({
  messages,
  isOpen,
  onToggleOpen,
  onSend,
  focusTrigger,
}: RoomChatBoxProps) {
  const [text, setText] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const lastSeenCountRef = useRef(messages.length);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
      lastSeenCountRef.current = messages.length;
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    } else if (messages.length > lastSeenCountRef.current) {
      setUnreadCount((prev) => prev + (messages.length - lastSeenCountRef.current));
      lastSeenCountRef.current = messages.length;
    }
  }, [messages.length, isOpen]);

  useEffect(() => {
    if (focusTrigger > 0 && isOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [focusTrigger, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      inputRef.current?.blur();
      onToggleOpen(false);
      return;
    }
    onSend(trimmed);
    setText('');
    inputRef.current?.blur();
    onToggleOpen(false);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => onToggleOpen(true)}
        className="fixed bottom-4 left-4 z-30 flex items-center justify-center h-11 w-11 rounded-full bg-slate-900/85 hover:bg-slate-800/95 border border-slate-700/80 text-slate-200 shadow-lg backdrop-blur transition"
        title="Sohbeti Aç (Enter)"
        aria-label="Sohbeti Aç"
      >
        <MessageSquare className="h-5 w-5 text-emerald-400" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-slate-950">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700/70 bg-slate-950/75 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-2 bg-slate-900/70">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
          <span>Oda Sohbeti</span>
        </div>
        <button
          type="button"
          onClick={() => onToggleOpen(false)}
          className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
          title="Sohbeti Gizle"
          aria-label="Sohbeti Gizle"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={scrollRef}
        className="h-40 overflow-y-auto px-3 py-2 space-y-1.5 text-xs"
      >
        {messages.length === 0 ? (
          <div className="text-slate-500 italic">Henüz mesaj yok...</div>
        ) : (
          messages.map((m) => {
            if (m.team === 'SYSTEM') {
              return (
                <div key={m.id} className="text-emerald-300/90 italic leading-snug">
                  • {m.content}
                </div>
              );
            }
            const nameColor =
              m.team === 'RED'
                ? 'text-red-400'
                : m.team === 'BLUE'
                  ? 'text-blue-400'
                  : 'text-slate-300';
            return (
              <div
                key={m.id}
                className={`leading-snug break-words ${
                  m.isTeamOnly
                    ? 'rounded-md bg-cyan-500/10 border border-cyan-400/25 px-2 py-0.5'
                    : ''
                }`}
              >
                {m.isTeamOnly && (
                  <span className="mr-1.5 rounded bg-cyan-400/20 px-1 py-0.2 text-[9px] font-black tracking-wider text-cyan-300">
                    TAKIM
                  </span>
                )}
                <span className={`font-semibold ${nameColor}`}>
                  {m.clubTag ? `[${m.clubTag}] ` : ''}
                  {m.senderName}:
                </span>{' '}
                <span className={m.isTeamOnly ? 'text-cyan-100 font-semibold' : 'text-slate-100'}>
                  {m.content}
                </span>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t border-slate-800/80 bg-slate-900/60 p-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.currentTarget.blur();
              onToggleOpen(false);
            }
          }}
          maxLength={220}
          placeholder="Mesaj yaz..."
          className="flex-1 rounded-lg bg-slate-950/80 border border-slate-700/70 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-lg bg-emerald-500 p-1.5 text-slate-950 hover:bg-emerald-400 transition"
          aria-label="Gönder"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
