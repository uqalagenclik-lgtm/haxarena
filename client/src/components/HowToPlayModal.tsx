import { X, Keyboard, Shield, Trophy, Users } from 'lucide-react';
import { LEAGUES } from '@haxarena/shared';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#0e1524] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-[#0e1524]/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Keyboard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Nasıl Oynanır?</h2>
              <p className="text-xs text-slate-400">Kontroller, saha kuralları, rank ve kulüp sistemi</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="Kapat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6 text-sm text-slate-300">
          {/* Controls */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-emerald-400">
              <Keyboard className="h-4 w-4" /> Klavye Kontrolleri
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg bg-slate-950/60 p-3 border border-slate-800/80">
                <div className="text-xs text-slate-400 mb-1.5">Hareket Etme</div>
                <div className="flex flex-wrap gap-1.5">
                  <kbd className="rounded bg-slate-800 px-2 py-1 text-xs font-mono text-white border border-slate-700">↑ ↓ ← →</kbd>
                  <span className="text-slate-500 self-center">veya</span>
                  <kbd className="rounded bg-slate-800 px-2 py-1 text-xs font-mono text-white border border-slate-700">W A S D</kbd>
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 p-3 border border-slate-800/80">
                <div className="text-xs text-slate-400 mb-1.5">Normal Pas / Şut</div>
                <div className="flex flex-wrap gap-1.5">
                  <kbd className="rounded bg-slate-800 px-2 py-1 text-xs font-mono text-white border border-slate-700">Space</kbd>
                  <span className="text-slate-500 self-center">veya</span>
                  <kbd className="rounded bg-slate-800 px-2 py-1 text-xs font-mono text-white border border-slate-700">X</kbd>
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 p-3 border border-amber-500/30">
                <div className="text-xs text-amber-300 mb-1.5 font-semibold">Power Şut (Alevli Vuruş)</div>
                <div className="flex flex-wrap items-center gap-2">
                  <kbd className="rounded bg-amber-500/20 px-2 py-1 text-xs font-mono font-bold text-amber-200 border border-amber-400/40">F</kbd>
                  <span className="text-xs text-slate-400">Çok sert alevli roket şut</span>
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 p-3 border border-cyan-500/30">
                <div className="text-xs text-cyan-300 mb-1.5 font-semibold">Falso Pas & Şut (Kavisli)</div>
                <div className="space-y-1 text-xs text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-cyan-300 border border-slate-700">Z</kbd>
                    <span>+</span>
                    <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-white border border-slate-700">Space / X</kbd>
                    <span className="text-slate-400">Sol Falso</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-cyan-300 border border-slate-700">C</kbd>
                    <span>+</span>
                    <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-white border border-slate-700">Space / X</kbd>
                    <span className="text-slate-400">Sağ Falso</span>
                  </div>
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 p-3 border border-slate-800/80">
                <div className="text-xs text-slate-400 mb-1.5">Ana Menü Serbest Saha</div>
                <div className="flex flex-wrap items-center gap-2">
                  <kbd className="rounded bg-slate-800 px-2 py-1 text-xs font-mono text-white border border-slate-700">Esc</kbd>
                  <span className="text-xs text-slate-400">Ana menüde menüyü gizleyip hemen sahada top sürmeye başla.</span>
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 p-3 border border-slate-800/80">
                <div className="text-xs text-slate-400 mb-1.5">Maç İçi Sohbet</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <kbd className="rounded bg-slate-800 px-2 py-1 text-xs font-mono text-white border border-slate-700">T</kbd>
                  <span className="text-slate-500">/</span>
                  <kbd className="rounded bg-slate-800 px-2 py-1 text-xs font-mono text-white border border-slate-700">Enter</kbd>
                  <span className="text-xs text-slate-400">sohbeti açar (<kbd className="rounded bg-slate-800 px-1 py-0.5 text-[10px] text-white">Esc</kbd> çık).</span>
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 p-3 border border-slate-800/80 sm:col-span-2">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-slate-400">Kamera Yakınlığı (1–4)</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    Anında Kamera Açısı Değiştir
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { key: '1', label: 'En Yakın' },
                    { key: '2', label: 'Yakın' },
                    { key: '3', label: 'Orta' },
                    { key: '4', label: 'Geniş' },
                  ].map((z) => (
                    <div
                      key={z.key}
                      className="flex items-center gap-2 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs"
                    >
                      <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300 border border-slate-700">
                        {z.key}
                      </kbd>
                      <span className="font-semibold text-white">{z.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Core Rules */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="mb-2.5 flex items-center gap-2 font-semibold text-emerald-400">
              <Shield className="h-4 w-4" /> Oyun Kuralları & Fizik
            </h3>
            <ul className="space-y-2 list-disc list-inside text-slate-300">
              <li>
                <strong className="text-white">Şut Halkası:</strong> Şut tuşuna bastığınızda oyuncunuzun etrafında beyaz bir halka belirir. Top menzildeyken yönlü ve sert vuruş yaparsınız. Yeni bir vuruş için tuşu bırakıp tekrar basın.
              </li>
              <li>
                <strong className="text-white">Santra Kilidi:</strong> Başlama vuruşunda topa ilk dokunulana kadar rakip takım orta çizgiyi geçemez ve orta daireye giremez.
              </li>
              <li>
                <strong className="text-white">Kale Direkleri:</strong> Yuvarlak beyaz kale direkleri gerçekçi sekme fiziğine sahiptir; sert şutlar direkten dönebilir.
              </li>
              <li>
                <strong className="text-white">Gol Tekrarı & Efektler:</strong> Her golden sonra konfeti/havai fişek kutlaması ve hemen ardından otomatik ağır çekim <strong>Gol Tekrarı</strong> oynatılır. Profilinden şut efektini ve gol sevincini özelleştirebilirsin.
              </li>
              <li>
                <strong className="text-white">Altın Gol (Uzatma):</strong> Süre dolduğunda skor eşitse maç <span className="text-amber-400 font-semibold">Altın Gol</span> uzatmasına gider ve ilk golü atan takım kazanır.
              </li>
            </ul>
          </section>

          {/* Rank & Season */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="mb-2.5 flex items-center gap-2 font-semibold text-emerald-400">
              <Trophy className="h-4 w-4" /> Dereceli (3v3 & 5v5) ve Sezon Sistemi
            </h3>
            <p className="mb-3 text-slate-300">
              <strong className="text-white">3v3</strong> ve <strong className="text-white">5v5</strong> dereceli modlarının ligi, gizli MMR puanı ve sıralaması tamamen ayrıdır. Her alt kademe <strong className="text-white">100 RP</strong> sürer ve terfi sonrası <strong className="text-white">2 maç düşme koruması</strong> verir. Sezonlar 3 ay sürer; sezon bitiminde üst ligler Platin bandına yumuşak sıfırlanır ve sezon ödülleri Başarı Vitrini&apos;ne kalıcı eklenir.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LEAGUES.map((league) => (
                <div
                  key={league.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white text-xs">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: league.color }}
                    />
                    {league.name}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {league.hasDivisions ? 'III–I' : 'MMR'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Club */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-emerald-400">
              <Users className="h-4 w-4" /> Kulüpler & 21:00 Kulüpler Kupası
            </h3>
            <p className="text-slate-300">
              Kendi kulübünü kurabilir veya bir kulübe katılabilirsin. Oyun içinde isminin yanında <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">[TAG]</code> etiketi görünür. Her akşam <strong className="text-white">21:00 Kulüpler Kupası</strong> ve Kulüp Maçları ile kulübüne puan, kupa ve seviye ödülleri kazandırabilirsin.
            </p>
          </section>
        </div>

        <div className="flex justify-end border-t border-slate-800 px-6 py-3.5">
          <button
            onClick={onClose}
            className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
          >
            Anladım, Sahaya Dön
          </button>
        </div>
      </div>
    </div>
  );
}
