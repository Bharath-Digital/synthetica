'use client';

import type { TAFPCell, FormatType } from './TAFPMatrix';

interface BriefCardProps {
  cell: TAFPCell;
  onClose: () => void;
  onSendToCreative: () => void;
  onDownloadPDF: () => void;
  onRevise: () => void;
}

const FORMAT_LABELS: Record<FormatType, string> = {
  video: 'Video Ad',
  static: 'Static Image',
  carousel: 'Carousel',
  story: 'Story',
  reel: 'Reel',
};

function ConfidenceMeter({ confidence }: { confidence: number }) {
  const segments = 5;
  const filledSegments = Math.round((confidence / 100) * segments);

  return (
    <div className="flex items-center gap-1">
      <span className="text-xs text-zinc-500 mr-2">Confidence:</span>
      <div className="flex gap-0.5">
        {Array.from({ length: segments }).map((_, i) => (
          <div
            key={i}
            className={`w-3 h-3 rounded-sm ${
              i < filledSegments
                ? 'bg-gradient-to-r from-purple-500 to-pink-500'
                : 'bg-zinc-700'
            }`}
          />
        ))}
      </div>
      <span className="text-xs text-zinc-400 ml-2">{confidence}%</span>
    </div>
  );
}

function ScoreBadgeLarge({ score }: { score: number }) {
  const getScoreColor = (s: number): string => {
    if (s >= 80) return 'from-emerald-500 to-emerald-400';
    if (s >= 60) return 'from-amber-500 to-amber-400';
    return 'from-red-500 to-red-400';
  };

  return (
    <div className={`inline-flex items-center justify-center w-16 h-16 rounded-xl bg-gradient-to-br ${getScoreColor(score)}`}>
      <span className="text-2xl font-bold text-white">{score}</span>
    </div>
  );
}

export function BriefCard({
  cell,
  onClose,
  onSendToCreative,
  onDownloadPDF,
  onRevise,
}: BriefCardProps) {
  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 overflow-hidden animate-in slide-in-from-right duration-300">
      {/* Header */}
      <div className="p-4 border-b border-zinc-700 bg-gradient-to-r from-purple-500/10 to-pink-500/10">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-xs text-zinc-400 mb-2 flex-wrap">
              <span className="px-2 py-0.5 bg-purple-500/20 rounded text-purple-300">{cell.theme}</span>
              <span className="text-zinc-600">→</span>
              <span className="px-2 py-0.5 bg-pink-500/20 rounded text-pink-300">{cell.angle}</span>
              <span className="text-zinc-600">→</span>
              <span className="px-2 py-0.5 bg-cyan-500/20 rounded text-cyan-300">{FORMAT_LABELS[cell.format]}</span>
              <span className="text-zinc-600">→</span>
              <span className="px-2 py-0.5 bg-amber-500/20 rounded text-amber-300">{cell.persona.name}</span>
            </div>

            {/* Title */}
            <h3 className="text-lg font-bold text-white">{cell.angle}</h3>
          </div>

          {/* Close button */}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors"
          >
            <svg className="w-4 h-4 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Score & Confidence */}
        <div className="flex items-center gap-4 mt-4">
          <ScoreBadgeLarge score={cell.compositeScore} />
          <div className="flex-1">
            <ConfidenceMeter confidence={cell.confidence} />
            <p className="text-xs text-zinc-500 mt-1">
              Based on {cell.persona.segment} segment analysis
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-5 max-h-[60vh] overflow-y-auto">
        {/* Hook */}
        <div>
          <h4 className="text-xs uppercase tracking-wider text-zinc-500 mb-2">Opening Hook</h4>
          <blockquote className="border-l-4 border-purple-500 pl-4 py-2 bg-purple-500/5 rounded-r-lg">
            <p className="text-lg font-medium text-white italic">&ldquo;{cell.hook}&rdquo;</p>
          </blockquote>
        </div>

        {/* Key Messages */}
        <div>
          <h4 className="text-xs uppercase tracking-wider text-zinc-500 mb-2">Key Messages</h4>
          <ul className="space-y-2">
            {cell.keyMessages.map((msg, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold text-white flex-shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span className="text-sm text-zinc-300">{msg}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Do/Don't Grid */}
        <div className="grid grid-cols-2 gap-4">
          {/* Do's */}
          <div className="bg-emerald-500/10 rounded-lg p-3 border border-emerald-500/20">
            <h4 className="text-xs uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Do
            </h4>
            <ul className="space-y-1.5">
              {cell.dos.map((item, i) => (
                <li key={i} className="text-xs text-emerald-300 flex items-start gap-1.5">
                  <span className="text-emerald-500 mt-0.5">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Don'ts */}
          <div className="bg-red-500/10 rounded-lg p-3 border border-red-500/20">
            <h4 className="text-xs uppercase tracking-wider text-red-400 mb-2 flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              Don&apos;t
            </h4>
            <ul className="space-y-1.5">
              {cell.donts.map((item, i) => (
                <li key={i} className="text-xs text-red-300 flex items-start gap-1.5">
                  <span className="text-red-500 mt-0.5">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Language Tips */}
        <div>
          <h4 className="text-xs uppercase tracking-wider text-zinc-500 mb-2">Language Tips (Verbatim from CISE)</h4>
          <div className="space-y-2">
            {cell.languageTips.map((tip, i) => (
              <div key={i} className="bg-cyan-500/10 rounded px-3 py-2 border border-cyan-500/20">
                <p className="text-sm text-cyan-300 font-mono">&quot;{tip}&quot;</p>
              </div>
            ))}
          </div>
        </div>

        {/* Tone & Visual Direction */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h4 className="text-xs uppercase tracking-wider text-zinc-500 mb-2">Tone</h4>
            <p className="text-sm text-zinc-300 bg-zinc-800 rounded px-3 py-2">{cell.tone}</p>
          </div>
          <div>
            <h4 className="text-xs uppercase tracking-wider text-zinc-500 mb-2">Visual Direction</h4>
            <p className="text-sm text-zinc-300 bg-zinc-800 rounded px-3 py-2">{cell.visualDirection}</p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="p-4 border-t border-zinc-700 flex gap-2">
        <button
          onClick={onSendToCreative}
          className="flex-1 px-4 py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-lg font-medium text-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
          </svg>
          Send to Creative Team
        </button>
        <button
          onClick={onDownloadPDF}
          className="px-4 py-2.5 bg-zinc-800 text-zinc-300 rounded-lg font-medium text-sm hover:bg-zinc-700 transition-colors flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          PDF
        </button>
        <button
          onClick={onRevise}
          className="px-4 py-2.5 bg-amber-500/20 text-amber-300 rounded-lg font-medium text-sm hover:bg-amber-500/30 transition-colors flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Revise
        </button>
      </div>
    </div>
  );
}
