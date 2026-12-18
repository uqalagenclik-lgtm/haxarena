import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Lock, MessageSquare, Send, Shield, X } from 'lucide-react';
import type {
  ClubChatMessage,
  GlobalChatMessage,
  UserProfile,
  WhisperMessage,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { api } from '../services/api';
import { ProfileAvatarFrame, StyledPlayerName } from './ProfileCosmetics';
import { ChampionCupBadge } from './ChampionCupBadge';

type ChatTab = 'world' | 'club' | 'whisper';

interface MenuChatPanelProps {
  socket: TypedSocket;
  user: UserProfile;
  globalMessages: GlobalChatMessage[];
  whisperMessages: WhisperMessage[];
  onlineCount: number;
  onInspectPlayer: (username: string) => void;
  whisperTargetRequest?: { username: string; nonce: number } | null;
}

export function MenuChatPanel({
  socket,
  user,
  globalMessages,
  whisperMessages,
  onlineCount,
  onInspectPlayer,
  whisperTargetRequest,
}: MenuChatPanelProps) {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<ChatTab>('world');
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Club chat state
  const [clubMessages, setClubMessages] = useState<ClubChatMessage[]>([]);

  // Whisper partner state
  const [whisperTarget, setWhisperTarget] = useState('');
  const [newPartnerInput, setNewPartnerInput] = useState('');

  // Unread counters
  const [unreadWorld, setUnreadWorld] = useState(0);
  const [unreadClub, setUnreadClub] = useState(0);
  const [unreadWhisper, setUnreadWhisper] = useState(0);

  const openRef = useRef(open);
  const tabRef = useRef(tab);
  const prevWorldLen = useRef(globalMessages.length);
  const prevWhisperLen = useRef(whisperMessages.length);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // External open-DM request (e.g., from Friends modal "Mesaj" button)
  useEffect(() => {
    if (!whisperTargetRequest?.username) return;
    setOpen(true);
    setTab('whisper');
    setWhisperTarget(whisperTargetRequest.username);
    setErr(null);
    setTimeout(() => inputRef.current?.focus(), 40);
  }, [whisperTargetRequest?.username, whisperTargetRequest?.nonce]);

  useEffect(() => {
    openRef.current = open;
    tabRef.current = tab;
    if (open) {
      if (tab === 'world') setUnreadWorld(0);
      if (tab === 'club') setUnreadClub(0);
      if (tab === 'whisper') setUnreadWhisper(0);
    }
  }, [open, tab]);

  // Track new world messages for unread badge
  useEffect(() => {
    if (globalMessages.length > prevWorldLen.current) {
      if (!openRef.current || tabRef.current !== 'world') {
        setUnreadWorld((n) => Math.min(99, n + (globalMessages.length - prevWorldLen.current)));
      }
    }
    prevWorldLen.current = globalMessages.length;
  }, [globalMessages.length]);

  // Track new incoming whispers for unread badge + auto-select first partner
  useEffect(() => {
    if (whisperMessages.length > prevWhisperLen.current) {
      const latest = whisperMessages[whisperMessages.length - 1];
      if (latest && latest.fromUserId !== user.id) {
        if (!openRef.current || tabRef.current !== 'whisper') {
          setUnreadWhisper((n) => Math.min(99, n + 1));
        }
        if (!whisperTarget) {
          setWhisperTarget(latest.fromUsername);
        }
      }
    }
    prevWhisperLen.current = whisperMessages.length;
  }, [whisperMessages, user.id, whisperTarget]);

  // Subscribe to real-time Club Chat when user belongs to a club
  useEffect(() => {
    const clubId = user.club?.id;
    if (!clubId || user.isGuest) {
      setClubMessages([]);
      return;
    }

    let alive = true;
    void api
      .getClubMessages(clubId)
      .then((res) => {
        if (alive) setClubMessages(res.messages);
      })
      .catch(() => {});

    socket.emit('club:joinChannel', clubId);

    const onClubMsg = (msg: ClubChatMessage) => {
      if (msg.clubId !== clubId) return;
      setClubMessages((prev) => [...prev.slice(-79), msg]);
      if (!openRef.current || tabRef.current !== 'club') {
        setUnreadClub((n) => Math.min(99, n + 1));
      }
    };

    socket.on('club:message', onClubMsg);
    return () => {
      alive = false;
      socket.off('club:message', onClubMsg);
      socket.emit('club:leaveChannel', clubId);
    };
  }, [socket, user.club?.id, user.isGuest]);

  // Extract unique whisper conversation partners
  const whisperPartners = useMemo(() => {
    const set = new Set<string>();
    for (let i = whisperMessages.length - 1; i >= 0; i--) {
      const m = whisperMessages[i];
      const other = m.fromUserId === user.id ? m.toUsername : m.fromUsername;
      if (other) set.add(other);
    }
    if (whisperTarget && !set.has(whisperTarget)) {
      return [whisperTarget, ...Array.from(set)];
    }
    return Array.from(set);
  }, [whisperMessages, user.id, whisperTarget]);

  const activePartner = whisperTarget || whisperPartners[0] || '';

  const filteredWhispers = useMemo(() => {
    if (!activePartner) return whisperMessages;
    const lower = activePartner.toLowerCase();
    return whisperMessages.filter(
      (m) =>
        m.fromUsername.toLowerCase() === lower || m.toUsername.toLowerCase() === lower
    );
  }, [whisperMessages, activePartner]);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, tab, globalMessages.length, clubMessages.length, filteredWhispers.length]);

  const openWhisperWith = (username: string) => {
    if (user.isGuest || username === user.username) return;
    setWhisperTarget(username);
    setTab('whisper');
    setOpen(true);
    setErr(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setErr(null);

    if (tab === 'world') {
      setSending(true);
      socket.emit('globalChat:send', clean, (res) => {
        setSending(false);
        if (res?.ok) setText('');
        else setErr(res?.error || 'Mesaj gönderilemedi.');
      });
      return;
    }

    if (tab === 'club') {
      if (!user.club) {
        setErr('Kulüp sohbeti için bir kulübe katılmalısın.');
        return;
      }
      setSending(true);
      socket.emit('club:sendMessage', { clubId: user.club.id, content: clean }, (res) => {
        setSending(false);
        if (res?.ok) setText('');
        else setErr(res?.error || 'Mesaj gönderilemedi.');
      });
      return;
    }

    // Whisper tab
    const target = (activePartner || newPartnerInput).trim();
    if (!target) {
      setErr('Önce mesaj göndereceğin oyuncunun adını yaz.');
      return;
    }
    setSending(true);
    socket.emit('whisper:send', { toUsername: target, content: clean }, (res) => {
      setSending(false);
      if (res?.ok) {
        setWhisperTarget(res.message?.toUsername || target);
        setNewPartnerInput('');
        setText('');
      } else {
        setErr(res?.error || 'Özel mesaj gönderilemedi.');
      }
    });
  };

  const totalUnread = unreadWorld + unreadClub + unreadWhisper;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pointer-events-auto inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-[#0c1322]/90 px-4 py-2.5 text-xs font-black text-white hover:border-amber-400/50 backdrop-blur-md shadow-2xl transition"
      >
        <MessageSquare className="h-4 w-4 text-amber-400" />
        <span>Sohbeti Aç</span>
        {totalUnread > 0 && (
          <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-black text-slate-950">
            {totalUnread}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="pointer-events-auto w-[340px] max-w-full flex flex-col flex-1 min-h-[260px] max-h-[440px] overflow-hidden rounded-2xl border border-white/12 bg-[#0a101d]/90 backdrop-blur-xl shadow-2xl">
      {/* Top Tabs + Collapse Button */}
      <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/70 px-2.5 py-1.5 gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setTab('world');
              setErr(null);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
              tab === 'world'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Globe className="h-3 w-3" />
            <span>Dünya</span>
            <span
              className={`font-mono text-[9px] ${
                tab === 'world' ? 'text-slate-900/80' : 'text-emerald-400'
              }`}
            >
              {Math.max(1, onlineCount)}
            </span>
            {unreadWorld > 0 && tab !== 'world' && (
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('club');
              setErr(null);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
              tab === 'club'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Shield className="h-3 w-3" />
            <span>Kulüp</span>
            {unreadClub > 0 && tab !== 'club' && (
              <span className="rounded-full bg-emerald-400 px-1 text-[9px] font-black text-slate-950">
                {unreadClub}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('whisper');
              setErr(null);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
              tab === 'whisper'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Lock className="h-3 w-3" />
            <span>Özel</span>
            {unreadWhisper > 0 && tab !== 'whisper' && (
              <span className="rounded-full bg-rose-400 px-1 text-[9px] font-black text-slate-950">
                {unreadWhisper}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white transition"
          title="Sohbeti Gizle"
          aria-label="Sohbeti Gizle"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Whisper Recipient Selector Bar */}
      {tab === 'whisper' && !user.isGuest && (
        <div className="border-b border-white/10 bg-slate-950/50 px-3 py-2 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPartnerInput}
              onChange={(e) => setNewPartnerInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newPartnerInput.trim()) {
                  e.preventDefault();
                  setWhisperTarget(newPartnerInput.trim());
                  setNewPartnerInput('');
                }
              }}
              placeholder="Oyuncu adı yaz (Enter)..."
              className="flex-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-[11px] text-white placeholder-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
            {newPartnerInput.trim() && (
              <button
                type="button"
                onClick={() => {
                  setWhisperTarget(newPartnerInput.trim());
                  setNewPartnerInput('');
                }}
                className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-slate-700"
              >
                Seç
              </button>
            )}
          </div>
          {whisperPartners.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {whisperPartners.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setWhisperTarget(p)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold whitespace-nowrap border transition ${
                    activePartner.toLowerCase() === p.toLowerCase()
                      ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5 text-xs">
        {tab === 'world' && (
          <>
            {globalMessages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-slate-500 text-[11px]">
                Henüz mesaj yok.
              </div>
            ) : (
              globalMessages.map((m) => (
                <div key={m.id} className="flex items-start gap-2 group">
                  <button
                    type="button"
                    disabled={m.isGuest || !m.userId}
                    onClick={() => !m.isGuest && m.userId && onInspectPlayer(m.username)}
                    className="shrink-0 mt-0.5 disabled:cursor-default"
                  >
                    <ProfileAvatarFrame
                      frameKey={m.equippedFrameKey}
                      fallbackColor={m.equippedFrame}
                      emblem={m.avatarEmblem}
                      jerseyNumber={m.jerseyNumber}
                      jerseyBg={m.clubPrimaryColor || m.avatarColor || '#e5534b'}
                      size={30}
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1 min-w-0">
                        {m.clubTag && (
                          <span
                            className="rounded border px-1 py-0.2 text-[9px] font-black bg-slate-950/90 text-slate-100 shrink-0"
                            style={{ borderColor: `${m.clubPrimaryColor || '#64748b'}88` }}
                          >
                            {m.clubTag}
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={m.isGuest || !m.userId}
                          onClick={() => !m.isGuest && m.userId && onInspectPlayer(m.username)}
                          className="truncate hover:underline disabled:cursor-default disabled:no-underline"
                        >
                          <StyledPlayerName
                            username={m.username}
                            nameKey={m.equippedNameKey}
                            fallbackColor={m.equippedNameColor}
                            className="text-xs font-black tracking-tight"
                          />
                        </button>
                        {m.championStreak > 0 && <ChampionCupBadge streak={m.championStreak} />}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!user.isGuest && !m.isGuest && m.userId && m.username !== user.username && (
                          <button
                            type="button"
                            onClick={() => openWhisperWith(m.username)}
                            className="opacity-0 group-hover:opacity-100 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 hover:bg-slate-700 transition"
                            title={`${m.username} ile özel mesaj`}
                          >
                            Özel
                          </button>
                        )}
                        <span className="font-mono text-[9px] text-slate-600">
                          {new Date(m.createdAt).toLocaleTimeString('tr-TR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-slate-200 leading-snug break-words">
                      {m.content}
                    </p>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {tab === 'club' && (
          <>
            {!user.club ? (
              <div className="flex h-full items-center justify-center text-center text-slate-500 text-[11px] px-4">
                Bir kulübe katıldığında kulüp sohbeti burada görünür.
              </div>
            ) : clubMessages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-slate-500 text-[11px]">
                [{user.club.tag}] kulüp sohbetinde henüz mesaj yok.
              </div>
            ) : (
              clubMessages.map((m) => (
                <div key={m.id} className="flex items-start gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full mt-1.5 shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-bold text-white truncate">{m.username}</span>
                        {m.role === 'LEADER' && (
                          <span className="text-[9px] font-bold text-amber-400">Başkan</span>
                        )}
                        {m.role === 'CAPTAIN' && (
                          <span className="text-[9px] font-bold text-sky-400">Kaptan</span>
                        )}
                      </div>
                      <span className="font-mono text-[9px] text-slate-600 shrink-0">
                        {new Date(m.createdAt).toLocaleTimeString('tr-TR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-200 break-words mt-0.5">{m.content}</p>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {tab === 'whisper' && (
          <>
            {user.isGuest ? (
              <div className="flex h-full items-center justify-center text-center text-slate-500 text-[11px] px-4">
                Özel mesajlaşma için kayıtlı hesabınla giriş yapmalısın.
              </div>
            ) : filteredWhispers.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-slate-500 text-[11px] px-4">
                {activePartner
                  ? `${activePartner} ile henüz özel mesajın yok.`
                  : 'Yukarıdan bir oyuncu adı yaz veya Dünya sohbetinden Özel butonuna tıkla.'}
              </div>
            ) : (
              filteredWhispers.map((m) => {
                const isMine = m.fromUserId === user.id;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] mb-0.5">
                      <span className={isMine ? 'text-amber-300 font-bold' : 'text-cyan-300 font-bold'}>
                        {isMine ? `Sen → ${m.toUsername}` : m.fromUsername}
                      </span>
                      <span className="font-mono text-[9px] text-slate-600">
                        {new Date(m.createdAt).toLocaleTimeString('tr-TR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[85%] rounded-xl px-2.5 py-1.5 text-[11.5px] break-words ${
                        isMine
                          ? 'bg-amber-400/15 border border-amber-400/30 text-amber-50'
                          : 'bg-slate-900/90 border border-slate-800 text-slate-100'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        <div ref={endRef} />
      </div>

      {err && (
        <div className="mx-2.5 mb-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-[10px] text-red-300">
          {err}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t border-white/10 bg-slate-950/80 p-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={(tab === 'club' && !user.club) || (tab === 'whisper' && user.isGuest)}
          maxLength={240}
          placeholder={
            tab === 'world'
              ? 'Dünya sohbetine yaz...'
              : tab === 'club'
                ? user.club
                  ? `[${user.club.tag}] kulübüne yaz...`
                  : 'Kulüp yok'
                : activePartner
                  ? `${activePartner} kişisine yaz...`
                  : 'Önce oyuncu seç...'
          }
          className="flex-1 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-400/70 focus:outline-none disabled:opacity-40"
        />
        <button
          type="submit"
          disabled={
            !text.trim() ||
            sending ||
            (tab === 'club' && !user.club) ||
            (tab === 'whisper' && user.isGuest)
          }
          className="rounded-xl bg-amber-400 p-1.5 text-slate-950 hover:bg-amber-300 disabled:opacity-40 transition"
          aria-label="Gönder"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
