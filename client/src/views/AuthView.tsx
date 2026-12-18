import { useState } from 'react';
import { AVATAR_COLORS, type UserProfile } from '@haxarena/shared';
import { api, setAuthToken } from '../services/api';
import { LogIn, UserPlus, UserCheck } from 'lucide-react';
import authStadiumBg from '../assets/auth-stadium-bg.jpg';

interface AuthViewProps {
  onAuthenticated: (user: UserProfile, token: string) => void;
  onContinueGuest: (guestName: string) => void;
}

export function AuthView({ onAuthenticated, onContinueGuest }: AuthViewProps) {
  const [tab, setTab] = useState<'login' | 'register' | 'guest'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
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
        const res = await api.register({
          username,
          password,
          avatarColor: AVATAR_COLORS[4],
        });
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
    <div
      className="min-h-screen w-full flex items-center justify-center bg-[#090d16] px-4 py-8 relative overflow-hidden bg-cover bg-center bg-no-repeat"
      style={{
        backgroundImage: `url(${authStadiumBg})`,
      }}
    >
      {/* Subtle atmospheric dark vignette so the stadium pops while keeping focus crisp */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/25 via-slate-950/10 to-slate-950/45" />

      <div className="relative z-10 w-full max-w-[430px] rounded-2xl border border-slate-800/90 bg-[#0b1120]/95 p-7 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.85)] backdrop-blur-sm">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-black tracking-wider text-white">
            HAX<span className="text-amber-400">ARENA</span>
          </h1>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0e1627] p-1 mb-6 border border-slate-800/90">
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
                Kullanıcı Adı
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={16}
                placeholder="Kullanıcı adınız"
                className="w-full rounded-xl border border-slate-700/80 bg-[#080d1a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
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
                  className="w-full rounded-xl border border-slate-700/80 bg-[#080d1a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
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
                  className="w-full rounded-xl border border-slate-700/80 bg-[#080d1a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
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
                  ? 'Hesap Oluştur'
                  : 'Misafir Olarak Gir'}
          </button>
        </form>
      </div>
    </div>
  );
}
