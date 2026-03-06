'use client';

interface ThemeLift {
  id: string;
  name: string;
  liftPp: number;
  avgScore: number;
  sharePct: number;
  sampleSize: number;
}

interface DecisionInsightsProps {
  baseline: number;
  highLiftThemes: ThemeLift[];
  lowLiftThemes: ThemeLift[];
}

function LiftBar({ lift, maxLift, isPositive }: { lift: number; maxLift: number; isPositive: boolean }) {
  const width = Math.min(Math.abs(lift) / maxLift * 100, 100);

  return (
    <div className="relative h-2 w-full bg-zinc-800 rounded-full overflow-hidden">
      <div
        className={`absolute top-0 h-full rounded-full transition-all duration-500 ${
          isPositive
            ? 'left-1/2 bg-gradient-to-r from-emerald-500 to-emerald-400'
            : 'right-1/2 bg-gradient-to-l from-red-500 to-red-400'
        }`}
        style={{ width: `${width / 2}%` }}
      />
      {/* Center line */}
      <div className="absolute left-1/2 top-0 w-0.5 h-full bg-zinc-600 -translate-x-1/2" />
    </div>
  );
}

function ThemeRow({ theme, maxLift, isPositive }: { theme: ThemeLift; maxLift: number; isPositive: boolean }) {
  const liftColor = isPositive ? 'text-emerald-400' : 'text-red-400';
  const liftSign = isPositive ? '+' : '';

  return (
    <div className="py-3 border-b border-zinc-800 last:border-b-0">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-bold ${liftColor}`}>
            {liftSign}{theme.liftPp.toFixed(1)}pp
          </span>
          <span className="text-sm text-white font-medium">{theme.name}</span>
        </div>
      </div>

      <LiftBar lift={theme.liftPp} maxLift={maxLift} isPositive={isPositive} />

      <div className="flex items-center gap-4 mt-2 text-xs text-zinc-500">
        <span>Avg: <span className="text-zinc-300">{theme.avgScore}</span></span>
        <span>Share: <span className="text-zinc-300">{theme.sharePct}%</span></span>
        <span>n=<span className="text-zinc-300">{theme.sampleSize.toLocaleString()}</span></span>
      </div>
    </div>
  );
}

export function DecisionInsights({ baseline, highLiftThemes, lowLiftThemes }: DecisionInsightsProps) {
  const maxLift = Math.max(
    ...highLiftThemes.map((t) => Math.abs(t.liftPp)),
    ...lowLiftThemes.map((t) => Math.abs(t.liftPp))
  );

  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-700 bg-gradient-to-r from-purple-500/10 to-pink-500/10">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-white flex items-center gap-2">
            <svg className="w-5 h-5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
            Decision Insights
          </h3>
          <span className="text-xs px-2 py-1 rounded bg-zinc-800 text-zinc-400">
            Baseline: {baseline}%
          </span>
        </div>
      </div>

      <div className="p-4 space-y-6">
        {/* High Lift Themes */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-3 h-3 rounded-full bg-emerald-500" />
            <h4 className="text-sm font-semibold text-emerald-400 uppercase tracking-wider">
              High Lift Themes
            </h4>
            <span className="text-xs text-zinc-500">({highLiftThemes.length})</span>
          </div>

          <div className="space-y-0">
            {highLiftThemes.map((theme) => (
              <ThemeRow key={theme.id} theme={theme} maxLift={maxLift} isPositive />
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-zinc-700" />
          </div>
          <div className="relative flex justify-center">
            <span className="px-3 bg-[#141428] text-xs text-zinc-500">vs baseline</span>
          </div>
        </div>

        {/* Low Lift Themes */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-3 h-3 rounded-full bg-red-500" />
            <h4 className="text-sm font-semibold text-red-400 uppercase tracking-wider">
              Low Lift Themes
            </h4>
            <span className="text-xs text-zinc-500">({lowLiftThemes.length})</span>
          </div>

          <div className="space-y-0">
            {lowLiftThemes.map((theme) => (
              <ThemeRow key={theme.id} theme={theme} maxLift={maxLift} isPositive={false} />
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-zinc-700 bg-zinc-800/50">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-500">
            Lift calculated vs category average CTR
          </span>
          <button className="text-purple-400 hover:text-purple-300 transition-colors flex items-center gap-1">
            View methodology
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

export type { ThemeLift, DecisionInsightsProps };
