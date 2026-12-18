import { useState } from 'react';
import { AVATAR_COLORS, type UserProfile } from '@haxarena/shared';
import { api, setAuthToken } from '../services/api';
import { LogIn, UserPlus, UserCheck } from 'lucide-react';

interface AuthViewProps {
  onAuthenticated: (user: UserProfile, token: string) => void;
  onContinueGuest: (guestName: string) => void;
}

export function AuthView({ onAuthenticated, onContinueGuest }: AuthViewProps) {
  const [tab, setTab] = useState<'login' | 'register' | 'guest'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>(AVATAR_COLORS[4]);
  const [guestName, setGuestName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (tab === 'guest') {
      onContinueGuest(guestName.trim() || `Misafir_${Math.floor(100 + Math.random() * 900)}`);
      return;
    }

    setLoading(true);
    try {
      if (tab === 'login') {
        const res = await api.login({ username, password });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token);
      } else {
        const res = await api.register({ username, password, avatarColor });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#090d16] px-4 py-10 relative overflow-hidden">
      {/* Subtle Stadium Pitch Glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-96 w-[44rem] rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0e1524]/90 p-7 shadow-2xl backdrop-blur">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-black tracking-wider text-white">
            HAX<span className="text-amber-400">ARENA</span>
          </h1>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/90 p-1 mb-6 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'login' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" /> Giriş Yap
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'register' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> Kayıt Ol
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('guest');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'guest' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" /> Misafir
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'guest' ? (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Takma Ad (Özel Odalar & Pratik)
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={16}
                placeholder="Örn: Forvet99"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <p className="mt-2 text-xs text-slate-400">
                Misafir hesaplar özel odalarda ve pratik modunda oynayabilir. Dereceli lig ve kulüp sistemi için hesap oluşturun.
              </p>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Kullanıcı Adı
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={18}
                  placeholder="Kullanıcı adınız"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Şifre
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Avatar Rengi
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatarColor(c)}
                        className={`h-7 w-7 rounded-full border-2 transition ${
                          avatarColor === c ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Renk ${c}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition shadow-lg shadow-emerald-500/20"
          >
            {loading
              ? 'Lütfen bekleyin...'
              : tab === 'login'
                ? 'Giriş Yap'
                : tab === 'register'
                  ? 'Hesap Oluştur (1000 MMR)'
                  : 'Misafir Olarak Devam Et'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-800/80 text-center text-[11px] text-slate-500">
          Hazır test hesapları: <span className="text-slate-300 font-mono">Kaan</span> / <span className="text-slate-300 font-mono">Mert</span> / <span className="text-slate-300 font-mono">Emre</span> (Şifre: <span className="text-slate-300 font-mono">123456</span>)
        </div>
      </div>
    </div>
  );
}
