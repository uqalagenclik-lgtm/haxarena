import { useEffect, useState } from 'react';
import {
  X,
  UserPlus,
  Users,
  Check,
  Trash2,
  Crown,
  Copy,
  Send,
  LogOut,
  UserX,
  KeyRound,
  MessageSquare,
} from 'lucide-react';
import type {
  FriendDTO,
  FriendRequestDTO,
  PartyState,
  UserProfile,
} from '@haxarena/shared';
import { api } from '../services/api';
import type { TypedSocket } from '../services/socket';

interface FriendsPartyModalProps {
  open: boolean;
  initialTab: 'friends' | 'party';
  socket: TypedSocket;
  user: UserProfile;
  party: PartyState | null;
  onClose: () => void;
  onPartyChanged: (party: PartyState | null) => void;
  onFriendsCountChange?: (onlineCount: number, incomingCount: number) => void;
  onMessageFriend?: (username: string) => void;
}

export function FriendsPartyModal({
  open,
  initialTab,
  socket,
  user,
  party,
  onClose,
  onPartyChanged,
  onFriendsCountChange,
  onMessageFriend,
}: FriendsPartyModalProps) {
  const [tab, setTab] = useState<'friends' | 'party'>(initialTab);
  const [friends, setFriends] = useState<FriendDTO[]>([]);
  const [requests, setRequests] = useState<FriendRequestDTO[]>([]);
  const [addUsername, setAddUsername] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  const loadFriends = async () => {
    if (user.isGuest) return;
    try {
      const res = await api.getFriends();
      setFriends(res.friends);
      setRequests(res.requests);
      const online = res.friends.filter((f) => f.status !== 'OFFLINE').length;
      const incoming = res.requests.filter((r) => r.direction === 'INCOMING').length;
      onFriendsCountChange?.(online, incoming);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (open) {
      setError(null);
      void loadFriends();
    }
  }, [open, user.id, user.isGuest]);

  if (!open) return null;

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2800);
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!addUsername.trim()) return;
    try {
      const res = await api.sendFriendRequest(addUsername.trim());
      setAddUsername('');
      void loadFriends();
      flashNotice(
        res.acceptedImmediately ? 'Arkadaşlık onaylandı!' : 'Arkadaşlık isteği gönderildi.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İstek gönderilemedi.');
    }
  };

  const handleRespondFriend = async (id: string, action: 'ACCEPT' | 'REJECT') => {
    setError(null);
    try {
      await api.respondFriendRequest(id, action);
      void loadFriends();
      flashNotice(action === 'ACCEPT' ? 'Arkadaş eklendi.' : 'İstek reddedildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem başarısız.');
    }
  };

  const handleRemoveFriend = async (friendUserId: string) => {
    setError(null);
    try {
      await api.removeFriend(friendUserId);
      void loadFriends();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Arkadaş silinemedi.');
    }
  };

  const handleInviteToParty = (username: string) => {
    setError(null);
    socket.emit('party:invite', username, (res) => {
      if (res.ok) {
        setInviteUsername('');
        flashNotice(`${username} partiye davet edildi.`);
      } else {
        setError(res.error || 'Davet gönderilemedi.');
      }
    });
  };

  const handleCreateParty = () => {
    setError(null);
    socket.emit('party:create', (res) => {
      if (res.ok && res.party) {
        onPartyChanged(res.party);
      } else {
        setError(res.error || 'Parti kurulamadı.');
      }
    });
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!joinCode.trim()) return;
    socket.emit('party:joinCode', joinCode.trim(), (res) => {
      if (res.ok && res.party) {
        onPartyChanged(res.party);
        setJoinCode('');
        flashNotice('Partiye katıldın!');
      } else {
        setError(res.error || 'Partiye katılınamadı.');
      }
    });
  };

  const handleLeaveParty = () => {
    socket.emit('party:leave', () => {
      onPartyChanged(null);
    });
  };

  const handleKickParty = (targetUserId: string) => {
    socket.emit('party:kick', targetUserId, (res) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const incomingRequests = requests.filter((r) => r.direction === 'INCOMING');
  const isLeader = Boolean(party && party.leaderUserId === user.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[86vh] flex flex-col rounded-2xl border border-slate-700 bg-[#0d1424] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setTab('friends')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                tab === 'friends'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Arkadaşlar
              {incomingRequests.length > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 text-[10px] text-white">
                  {incomingRequests.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('party')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                tab === 'party'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              Parti {party ? `(${party.members.length}/5)` : ''}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {user.isGuest ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-center text-amber-200">
              Arkadaş eklemek ve parti kurmak için hesapla giriş yapmalısın.
            </div>
          ) : (
            <>
              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-red-300">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-emerald-300">
                  {notice}
                </div>
              )}

              {/* FRIENDS TAB */}
              {tab === 'friends' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddFriend} className="flex gap-2">
                    <input
                      type="text"
                      value={addUsername}
                      onChange={(e) => setAddUsername(e.target.value)}
                      placeholder="Kullanıcı adı ile arkadaş ekle (örn: Mert)"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 font-black text-slate-950 hover:bg-amber-300"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Ekle
                    </button>
                  </form>

                  {/* Incoming Requests */}
                  {incomingRequests.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-bold uppercase tracking-wider text-amber-400 text-[11px]">
                        Gelen İstekler ({incomingRequests.length})
                      </div>
                      {incomingRequests.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: r.avatarColor }}
                            />
                            <span className="font-bold text-white">{r.username}</span>
                            <span className="font-mono text-slate-400">{r.mmr} MMR</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRespondFriend(r.id, 'ACCEPT')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 font-bold text-slate-950 hover:bg-emerald-400"
                            >
                              <Check className="h-3 w-3" /> Kabul
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRespondFriend(r.id, 'REJECT')}
                              className="rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300 hover:bg-slate-700"
                            >
                              Reddet
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Friends List */}
                  <div className="space-y-2">
                    <div className="font-bold uppercase tracking-wider text-slate-400 text-[11px]">
                      Arkadaşlarım ({friends.length})
                    </div>
                    {friends.length === 0 ? (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-6 text-center text-slate-500">
                        Henüz arkadaşın yok. Yukarıdan kullanıcı adıyla ekleyebilirsin.
                      </div>
                    ) : (
                      friends.map((f) => (
                        <div
                          key={f.friendshipId}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                f.status === 'ONLINE'
                                  ? 'bg-emerald-400'
                                  : f.status === 'IN_MATCH'
                                    ? 'bg-amber-400'
                                    : 'bg-slate-600'
                              }`}
                            />
                            <span
                              className="flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-black text-white bg-slate-900 shrink-0"
                              style={{ borderColor: f.avatarColor }}
                            >
                              {f.jerseyNumber}
                            </span>
                            <div className="truncate">
                              <div className="font-bold text-white truncate">
                                {f.clubTag ? `[${f.clubTag}] ` : ''}
                                {f.username}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {f.status === 'ONLINE'
                                  ? 'Çevrimiçi'
                                  : f.status === 'IN_MATCH'
                                    ? 'Maçta'
                                    : 'Çevrimdışı'}{' '}
                                • {f.mmr} MMR
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {onMessageFriend && (
                              <button
                                type="button"
                                onClick={() => onMessageFriend(f.username)}
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 border border-sky-500/40 px-2.5 py-1 font-bold text-sky-300 hover:bg-sky-500 hover:text-slate-950 transition"
                                title="Özel Mesaj Gönder"
                              >
                                <MessageSquare className="h-3 w-3" />
                                Mesaj
                              </button>
                            )}
                            {f.status === 'ONLINE' && (
                              <button
                                type="button"
                                onClick={() => handleInviteToParty(f.username)}
                                className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 font-bold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition"
                              >
                                Partiye Davet
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleRemoveFriend(f.userId)}
                              className="rounded-lg p-1.5 text-slate-500 hover:text-red-400 hover:bg-slate-800"
                              title="Arkadaşlıktan Çıkar"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* PARTY TAB */}
              {tab === 'party' && (
                <div className="space-y-4">
                  {party ? (
                    <>
                      <div className="flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                            Parti Kodu
                          </div>
                          <div className="font-mono text-base font-black text-white">
                            #{party.code}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(party.code);
                              setCopiedCode(true);
                              setTimeout(() => setCopiedCode(false), 1500);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 font-bold text-slate-200 hover:bg-slate-800"
                          >
                            {copiedCode ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Kopyala
                          </button>
                          <button
                            type="button"
                            onClick={handleLeaveParty}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 font-bold text-red-300 hover:bg-red-500/20"
                          >
                            <LogOut className="h-3.5 w-3.5" /> Ayrıl
                          </button>
                        </div>
                      </div>

                      {isLeader && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (inviteUsername.trim()) handleInviteToParty(inviteUsername.trim());
                          }}
                          className="flex gap-2"
                        >
                          <input
                            type="text"
                            value={inviteUsername}
                            onChange={(e) => setInviteUsername(e.target.value)}
                            placeholder="Kullanıcı adı ile davet et..."
                            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2 font-black text-slate-950 hover:bg-emerald-400"
                          >
                            <Send className="h-3.5 w-3.5" /> Davet Et
                          </button>
                        </form>
                      )}

                      <div className="space-y-2">
                        <div className="font-bold uppercase tracking-wider text-slate-400 text-[11px]">
                          Parti Üyeleri ({party.members.length}/{party.maxSize})
                        </div>
                        {party.members.map((m) => (
                          <div
                            key={m.userId}
                            className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-black text-white bg-slate-900"
                                style={{ borderColor: m.avatarColor }}
                              >
                                {m.jerseyNumber}
                              </span>
                              <div>
                                <div className="flex items-center gap-1.5 font-bold text-white">
                                  <span>
                                    {m.clubTag ? `[${m.clubTag}] ` : ''}
                                    {m.username}
                                  </span>
                                  {m.isLeader && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  {m.mmr} MMR
                                </div>
                              </div>
                            </div>
                            {isLeader && m.userId !== user.id && (
                              <button
                                type="button"
                                onClick={() => handleKickParty(m.userId)}
                                className="rounded-lg p-1.5 text-red-400 hover:bg-red-500/10"
                                title="Partiden Çıkar"
                              >
                                <UserX className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center space-y-3">
                        <div className="text-slate-300 font-semibold">
                          Arkadaşlarınla aynı takımda 2v2 / 3v3 / 5v5 girmek için parti kur veya koda katıl.
                        </div>
                        <button
                          type="button"
                          onClick={handleCreateParty}
                          className="rounded-xl bg-amber-400 px-5 py-2.5 font-black text-slate-950 hover:bg-amber-300"
                        >
                          Parti Kur (5 Kişiye Kadar)
                        </button>
                      </div>

                      <form onSubmit={handleJoinCode} className="flex gap-2">
                        <div className="relative flex-1">
                          <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                          <input
                            type="text"
                            value={joinCode}
                            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                            maxLength={6}
                            placeholder="Parti Kodu (Örn: P4K9X)"
                            className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 font-mono uppercase text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          className="rounded-xl bg-emerald-500 px-4 py-2 font-black text-slate-950 hover:bg-emerald-400"
                        >
                          Katıl
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
