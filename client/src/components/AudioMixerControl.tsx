import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Volume1, Volume2, VolumeX, Radio, Sparkles, Sliders } from 'lucide-react';
import { soundEngine, type AudioSettings } from '../audio/SoundEngine';

interface AudioMixerControlProps {
  /** Popover drop direction: 'down' for top HUD bar, 'up' for bottom footer bar. */
  placement?: 'down' | 'up';
  /** Compact mode for lobby footer. */
  compact?: boolean;
}

export function AudioMixerControl({
  placement = 'down',
  compact = false,
}: AudioMixerControlProps) {
  const [settings, setSettings] = useState<AudioSettings>(() => soundEngine.getSettings());
  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return soundEngine.subscribe(setSettings);
  }, []);

  const updatePopoverPosition = () => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelW = 288; // w-72
    const panelH = 290;
    const margin = 10;

    let left = rect.right - panelW;
    if (left < margin) left = margin;
    if (left + panelW > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - panelW - margin);
    }

    let top = placement === 'up' ? rect.top - panelH - 10 : rect.bottom + 8;
    if (top < margin) top = rect.bottom + 8;
    if (top + panelH > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - panelH - 10);
    }

    setPopoverPos({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePopoverPosition();
    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    return () => {
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
    };
  }, [open, placement]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const effectiveMuted = settings.muted || settings.masterVolume <= 0.001;
  const masterPct = Math.round(settings.masterVolume * 100);
  const sfxPct = Math.round(settings.sfxVolume * 100);
  const ambPct = Math.round(settings.ambienceVolume * 100);

  const VolumeIcon = effectiveMuted ? VolumeX : settings.masterVolume < 0.45 ? Volume1 : Volume2;

  const popoverNode =
    open && popoverPos && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            className="fixed z-[9999] w-72 rounded-2xl border border-white/15 bg-gradient-to-b from-[#111a2e]/98 to-[#090f1d]/98 p-4 shadow-2xl backdrop-blur-xl"
            style={{
              top: popoverPos.top,
              left: popoverPos.left,
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.12), 0 18px 42px rgba(0,0,0,0.82)',
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
              <div className="flex items-center gap-1.5 text-xs font-black tracking-wide text-white">
                <Sliders className="h-3.5 w-3.5 text-amber-400" />
                STADYUM SES MİKSERİ
              </div>
              <button
                type="button"
                onClick={() => soundEngine.setMuted(!effectiveMuted)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                  effectiveMuted
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                    : 'bg-red-500/15 text-red-300 border border-red-500/35 hover:bg-red-500/25'
                }`}
              >
                {effectiveMuted ? 'Sesi Aç' : 'Sustur'}
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Master Volume */}
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                    Ana Ses
                  </span>
                  <span className="font-mono font-bold text-amber-300">
                    {effectiveMuted ? 'Kapalı' : `${masterPct}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={effectiveMuted ? 0 : masterPct}
                  onChange={(e) => soundEngine.setMasterVolume(Number(e.target.value) / 100)}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-amber-400"
                />
              </div>

              {/* Match SFX Volume */}
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                    Maç Efektleri
                  </span>
                  <span className="font-mono text-cyan-300">{sfxPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sfxPct}
                  onChange={(e) => soundEngine.setSfxVolume(Number(e.target.value) / 100)}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-cyan-400"
                />
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Şut, direk, kurtarış, düdük, son 10 sn
                </div>
              </div>

              {/* Stadium Crowd Ambience Volume */}
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <Radio className="h-3.5 w-3.5 text-emerald-400" />
                    Tribün & Atmosfer
                  </span>
                  <span className="font-mono text-emerald-300">{ambPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ambPct}
                  onChange={(e) => soundEngine.setAmbienceVolume(Number(e.target.value) / 100)}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-emerald-400"
                />
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Yalnızca gol anında tribün tezahüratı
                </div>
              </div>

              {/* Quick Sound Preview Buttons */}
              <div className="pt-2.5 border-t border-white/10">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Ses Önizleme
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => soundEngine.play('goal')}
                    className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-1.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-400/20 transition"
                  >
                    Gol
                  </button>
                  <button
                    type="button"
                    onClick={() => soundEngine.play('save')}
                    className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-400/20 transition"
                  >
                    Kurtarış
                  </button>
                  <button
                    type="button"
                    onClick={() => soundEngine.play('countdown_final')}
                    className="rounded-lg border border-rose-400/30 bg-rose-400/10 px-1.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-400/20 transition"
                  >
                    Son 3s
                  </button>
                  <button
                    type="button"
                    onClick={() => soundEngine.play('golden_goal')}
                    className="rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-1.5 py-1 text-[10px] font-bold text-yellow-200 hover:bg-yellow-400/20 transition"
                  >
                    Altın
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-lg border transition ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-2 py-1.5 text-xs'
        } ${
          open
            ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
            : effectiveMuted
              ? 'border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20'
              : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:bg-slate-800 hover:text-white'
        }`}
        title="Stadyum Ses & Atmosfer Ayarları"
        aria-label="Ses Ayarları"
      >
        <VolumeIcon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        {!compact && (
          <span className="hidden xl:inline font-mono text-[11px]">
            {effectiveMuted ? '0%' : `${masterPct}%`}
          </span>
        )}
      </button>

      {popoverNode}
    </div>
  );
}
