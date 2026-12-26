import { ArrowRight, RotateCcw, ShoppingBag, Trophy, Users, Wrench } from 'lucide-react';
import { RaceConfig, RacerResult } from '../types/game.ts';

interface RaceResultsModalProps {
  config: RaceConfig;
  results: RacerResult[];
  earnedCredits: number;
  earnedXp: number;
  leveledUpTo: number | null;
  finesPaid?: number;
  fanCount?: number;
  fanBonus?: number;
  onGoToGarage: () => void;
  onGoToShowroom: () => void;
  onReplay: () => void;
  onContinue: () => void;
}

export function RaceResultsModal({
  config,
  results,
  earnedCredits,
  earnedXp,
  leveledUpTo,
  finesPaid = 0,
  fanCount = 0,
  fanBonus = 0,
  onGoToGarage,
  onGoToShowroom,
  onReplay,
  onContinue,
}: RaceResultsModalProps) {
  const playerResult = results.find((r) => r.isPlayer);
  const pos = playerResult?.position ?? results.length;

  const formatTime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#11151F] border border-white/15 rounded-2xl w-full max-w-2xl p-6 space-y-5 my-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="text-xs text-amber-400 font-medium">{config.title}</div>
            <h2 className="font-display text-3xl font-bold text-white mt-0.5">
              {config.mode === 'mountain'
                ? config.withCargo
                  ? "Yuk Cho'qqiga Yetkazildi!"
                  : "Tog' Cho'qqisiga Chiqdingiz!"
                : pos === 1
                  ? "1-O'rin! Marra G'alabasi!"
                  : `${pos}-O'rin bilan Marra!`}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-400">
                {config.mode === 'mountain' && config.withCargo ? 'Yuk Mukofoti' : 'Marra Mukofoti'}
              </div>
              <div className="font-mono-tech text-2xl font-bold text-emerald-400 tabular-nums">
                +${earnedCredits.toLocaleString()}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Tajriba</div>
              <div className="font-mono-tech text-xl font-bold text-amber-400 tabular-nums">
                +{earnedXp} XP
              </div>
            </div>
          </div>
        </div>

        {config.mode === 'mountain' && (
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between text-xs ${
              finesPaid > 0
                ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <span>
              {finesPaid > 0
                ? `Yo'l davomida to'langan GAI jarimalari: -$${finesPaid.toLocaleString()}`
                : "Ajoyib haydovchilik! 100 km/h limitini buzmasdan jarimasiz yetib keldingiz."}
            </span>
          </div>
        )}

        {fanBonus > 0 && (
          <div className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200">
            <span className="flex items-center gap-2 font-medium">
              <Users className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Barcha zonalardagi <strong>{fanCount.toLocaleString()} ta muxlis</strong> qo&apos;llab-quvvatlashi:
              </span>
            </span>
            <span className="font-mono-tech font-bold text-emerald-400">
              +${fanBonus.toLocaleString()}
            </span>
          </div>
        )}

        {leveledUpTo && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center gap-3 text-sm text-amber-200">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              Tabriklaymiz! Siz <strong>Level {leveledUpTo}</strong> darajasiga ko'tarildingiz!
            </span>
          </div>
        )}

        {/* Full Grid Results Table */}
        <div className="max-h-64 overflow-y-auto rounded-xl border border-white/10 bg-[#0B0E14]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#141926] text-slate-400 sticky top-0">
              <tr>
                <th className="py-2.5 px-3 font-medium">O'rin</th>
                <th className="py-2.5 px-3 font-medium">Poygachi</th>
                <th className="py-2.5 px-3 font-medium">Mashina</th>
                <th className="py-2.5 px-3 font-medium text-right">Vaqt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {results.map((r) => (
                <tr
                  key={r.id}
                  className={r.isPlayer ? 'bg-amber-500/15 text-amber-200 font-semibold' : 'text-slate-300'}
                >
                  <td className="py-2 px-3 font-mono-tech tabular-nums">#{r.position}</td>
                  <td className="py-2 px-3">
                    {r.name} {r.isPlayer ? '(Siz)' : r.isHuman ? '(Online)' : ''}
                  </td>
                  <td className="py-2 px-3 text-slate-400">{r.carName}</td>
                  <td className="py-2 px-3 text-right font-mono-tech tabular-nums">
                    {formatTime(r.totalTimeMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onGoToGarage}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold text-amber-300 cursor-pointer whitespace-nowrap"
            >
              <Wrench className="w-4 h-4" />
              <span>Tyuning Qilish</span>
            </button>
            <button
              onClick={onGoToShowroom}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Mashina Sotib Olish</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {config.mode !== 'multiplayer' && (
              <button
                onClick={onReplay}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Qayta poyga</span>
              </button>
            )}
            <button
              onClick={onContinue}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs cursor-pointer whitespace-nowrap"
            >
              <span>Davom etish</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
