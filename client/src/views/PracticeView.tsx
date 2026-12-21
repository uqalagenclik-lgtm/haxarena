import { useState } from 'react';
import { Bot, Dumbbell, Play, Users } from 'lucide-react';
import {
  STADIUM_THEMES,
  STADIUMS,
  type RoomState,
  type StadiumSize,
  type StadiumThemeId,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { getArtworkMapUrl } from '../game/stadiumVisuals';

interface PracticeViewProps {
  socket: TypedSocket;
  onEnteredRoom: (room: RoomState) => void;
}

export function PracticeView({ socket, onEnteredRoom }: PracticeViewProps) {
  const [stadiumSize, setStadiumSize] = useState<StadiumSize>('classic');
  const [stadiumTheme, setStadiumTheme] = useState<StadiumThemeId>('street_cage');
  const [starting, setStarting] = useState<string | null>(null);

  const launch = (practiceType: 'FREE' | 'BOT_1V1' | 'BOT_2V2' | 'BOT_3V3' | 'BOT_5V5') => {
    setStarting(practiceType);
    socket.emit('room:practice', { practiceType, stadiumSize, stadiumTheme }, (res) => {
      setStarting(null);
      if (res.ok && res.room) {
        onEnteredRoom(res.room);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-white">Antrenman</h2>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-1.5">
          {(['small', 'classic', 'big', 'stadium'] as StadiumSize[]).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setStadiumSize(sz)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                stadiumSize === sz
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {STADIUMS[sz].label}
            </button>
          ))}
        </div>
      </div>

      {/* Visual Stadium Theme Selector */}
      <div className="rounded-2xl border border-slate-800 bg-[#0e1524] p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          Stadyum Teması Seç
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(Object.keys(STADIUM_THEMES) as StadiumThemeId[]).map((tid) => {
            const theme = STADIUM_THEMES[tid];
            const thumbUrl = getArtworkMapUrl(tid);
            const selected = stadiumTheme === tid;
            return (
              <button
                key={tid}
                type="button"
                onClick={() => setStadiumTheme(tid)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  selected
                    ? 'border-emerald-400 ring-2 ring-emerald-500/25 bg-slate-900'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
              >
                <div
                  className="h-16 w-full rounded-lg mb-2 border border-white/10 bg-cover bg-center overflow-hidden"
                  style={
                    thumbUrl
                      ? { backgroundImage: `url(${thumbUrl})` }
                      : { background: theme.previewBg }
                  }
                />
                <div className="text-xs font-bold text-white">{theme.name}</div>
                <div className="text-[11px] text-slate-400 truncate">{theme.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            id: 'FREE' as const,
            title: 'Serbest Saha',
            btn: 'Başla',
            color: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400',
          },
          {
            id: 'BOT_1V1' as const,
            title: '1v1 Bot',
            btn: 'Başla',
            color: 'bg-blue-500 text-white hover:bg-blue-400',
          },
          {
            id: 'BOT_2V2' as const,
            title: '2v2 Bot',
            btn: 'Başla',
            color: 'bg-indigo-500 text-white hover:bg-indigo-400',
          },
          {
            id: 'BOT_3V3' as const,
            title: '3v3 Bot',
            btn: 'Başla',
            color: 'bg-cyan-500 text-slate-950 hover:bg-cyan-400',
          },
          {
            id: 'BOT_5V5' as const,
            title: '5v5 Stadyum Bot',
            btn: 'Başla',
            color: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
          },
        ].map((card) => (
          <div
            key={card.id}
            className="rounded-2xl border border-slate-800 bg-[#0d1424] p-5 flex flex-col justify-between hover:border-slate-700 transition"
          >
            <div className="flex items-center gap-2.5 mb-4">
              {card.id === 'FREE' ? (
                <Dumbbell className="h-5 w-5 text-emerald-400" />
              ) : card.id === 'BOT_1V1' ? (
                <Bot className="h-5 w-5 text-blue-400" />
              ) : (
                <Users className="h-5 w-5 text-amber-400" />
              )}
              <h3 className="text-base font-bold text-white">{card.title}</h3>
            </div>
            <button
              type="button"
              disabled={starting !== null}
              onClick={() => launch(card.id)}
              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black transition ${card.color}`}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {starting === card.id ? 'Açılıyor...' : card.btn}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
