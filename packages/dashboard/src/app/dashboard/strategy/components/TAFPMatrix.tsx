'use client';

import { useState, useMemo } from 'react';

// Types
type RecommendationType = 'produce' | 'revise' | 'kill';
type FormatType = 'video' | 'static' | 'carousel' | 'story' | 'reel';
type SortKey = 'score' | 'theme' | 'format';

interface TAFPCell {
  id: string;
  theme: string;
  angle: string;
  format: FormatType;
  persona: {
    name: string;
    avatar: string;
    segment: string;
  };
  compositeScore: number;
  confidence: number;
  recommendation: RecommendationType;
  hook: string;
  keyMessages: string[];
  dos: string[];
  donts: string[];
  languageTips: string[];
  tone: string;
  visualDirection: string;
}

interface TAFPMatrixProps {
  cells: TAFPCell[];
  onCellClick: (cell: TAFPCell) => void;
  selectedCellId: string | null;
}

const FORMAT_ICONS: Record<FormatType, string> = {
  video: '🎬',
  static: '🖼️',
  carousel: '📑',
  story: '📱',
  reel: '🎞️',
};

const RECOMMENDATION_COLORS: Record<RecommendationType, { bg: string; border: string; text: string }> = {
  produce: { bg: 'bg-emerald-500/20', border: 'border-emerald-500/50', text: 'text-emerald-400' },
  revise: { bg: 'bg-amber-500/20', border: 'border-amber-500/50', text: 'text-amber-400' },
  kill: { bg: 'bg-red-500/20', border: 'border-red-500/50', text: 'text-red-400' },
};

function ScoreBadge({ score, size = 'md' }: { score: number; size?: 'sm' | 'md' }) {
  const getScoreColor = (s: number): string => {
    if (s >= 80) return 'text-emerald-400';
    if (s >= 60) return 'text-amber-400';
    return 'text-red-400';
  };

  const sizeClasses = size === 'sm' ? 'text-xs px-1.5 py-0.5' : 'text-sm px-2 py-1';

  return (
    <span className={`font-mono font-bold rounded ${sizeClasses} bg-[#0a0a1a] ${getScoreColor(score)}`}>
      {score}
    </span>
  );
}

function PersonaAvatar({ persona }: { persona: TAFPCell['persona'] }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-lg">{persona.avatar}</span>
      <span className="text-xs text-zinc-400 truncate max-w-[80px]">{persona.name}</span>
    </div>
  );
}

function MatrixCell({
  cell,
  isSelected,
  onClick,
}: {
  cell: TAFPCell;
  isSelected: boolean;
  onClick: () => void;
}) {
  const colors = RECOMMENDATION_COLORS[cell.recommendation];

  return (
    <button
      onClick={onClick}
      className={`
        relative p-3 rounded-lg border transition-all duration-200
        ${colors.bg} ${colors.border}
        ${isSelected ? 'ring-2 ring-purple-500 scale-[1.02]' : 'hover:scale-[1.01]'}
        text-left w-full
      `}
    >
      {/* Format icon badge */}
      <div className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#141428] border border-zinc-700 flex items-center justify-center text-xs">
        {FORMAT_ICONS[cell.format]}
      </div>

      {/* Theme */}
      <p className="text-xs text-zinc-500 mb-1 truncate">{cell.theme}</p>

      {/* Angle name */}
      <p className="font-medium text-sm text-white mb-2 line-clamp-2">{cell.angle}</p>

      {/* Bottom row: persona + score */}
      <div className="flex items-center justify-between">
        <PersonaAvatar persona={cell.persona} />
        <ScoreBadge score={cell.compositeScore} size="sm" />
      </div>

      {/* Recommendation badge */}
      <div className="absolute -bottom-2 left-3">
        <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${colors.bg} ${colors.text} border ${colors.border}`}>
          {cell.recommendation}
        </span>
      </div>
    </button>
  );
}

export function TAFPMatrix({ cells, onCellClick, selectedCellId }: TAFPMatrixProps) {
  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [filterRec, setFilterRec] = useState<RecommendationType | 'all'>('all');
  const [filterFormat, setFilterFormat] = useState<FormatType | 'all'>('all');

  const filteredAndSortedCells = useMemo(() => {
    let result = [...cells];

    // Filter by recommendation
    if (filterRec !== 'all') {
      result = result.filter((c) => c.recommendation === filterRec);
    }

    // Filter by format
    if (filterFormat !== 'all') {
      result = result.filter((c) => c.format === filterFormat);
    }

    // Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case 'score':
          return b.compositeScore - a.compositeScore;
        case 'theme':
          return a.theme.localeCompare(b.theme);
        case 'format':
          return a.format.localeCompare(b.format);
        default:
          return 0;
      }
    });

    return result;
  }, [cells, sortBy, filterRec, filterFormat]);

  // Group cells by theme for matrix view
  const themes = useMemo(() => {
    return [...new Set(filteredAndSortedCells.map((c) => c.theme))];
  }, [filteredAndSortedCells]);

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap gap-3 items-center">
        {/* Sort */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="bg-[#141428] border border-zinc-700 rounded px-2 py-1 text-sm text-white focus:border-purple-500 focus:outline-none"
          >
            <option value="score">Score</option>
            <option value="theme">Theme</option>
            <option value="format">Format</option>
          </select>
        </div>

        {/* Filter recommendation */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">Rec:</span>
          <div className="flex gap-1">
            {(['all', 'produce', 'revise', 'kill'] as const).map((rec) => {
              const isSelected = filterRec === rec;
              const isAll = rec === 'all';
              const colorKey = isAll ? 'produce' : rec;

              return (
                <button
                  key={rec}
                  onClick={() => setFilterRec(rec)}
                  className={`px-2 py-1 text-xs rounded transition-colors ${
                    isSelected
                      ? isAll
                        ? 'bg-purple-500 text-white'
                        : `${RECOMMENDATION_COLORS[colorKey].bg} ${RECOMMENDATION_COLORS[colorKey].text}`
                      : 'bg-[#141428] text-zinc-400 hover:bg-zinc-800'
                  }`}
                >
                  {isAll ? 'All' : rec.charAt(0).toUpperCase() + rec.slice(1)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter format */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">Format:</span>
          <div className="flex gap-1">
            <button
              onClick={() => setFilterFormat('all')}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                filterFormat === 'all' ? 'bg-purple-500 text-white' : 'bg-[#141428] text-zinc-400 hover:bg-zinc-800'
              }`}
            >
              All
            </button>
            {(Object.keys(FORMAT_ICONS) as FormatType[]).map((format) => (
              <button
                key={format}
                onClick={() => setFilterFormat(format)}
                className={`px-2 py-1 text-xs rounded transition-colors ${
                  filterFormat === format ? 'bg-pink-500 text-white' : 'bg-[#141428] text-zinc-400 hover:bg-zinc-800'
                }`}
              >
                {FORMAT_ICONS[format]}
              </button>
            ))}
          </div>
        </div>

        {/* Stats */}
        <div className="ml-auto flex gap-4 text-xs text-zinc-500">
          <span>
            <span className="text-emerald-400 font-bold">{cells.filter((c) => c.recommendation === 'produce').length}</span> produce
          </span>
          <span>
            <span className="text-amber-400 font-bold">{cells.filter((c) => c.recommendation === 'revise').length}</span> revise
          </span>
          <span>
            <span className="text-red-400 font-bold">{cells.filter((c) => c.recommendation === 'kill').length}</span> kill
          </span>
        </div>
      </div>

      {/* Matrix Grid */}
      <div className="space-y-6">
        {themes.map((theme) => (
          <div key={theme}>
            <h4 className="text-sm font-medium text-zinc-400 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-gradient-to-r from-purple-500 to-pink-500" />
              {theme}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredAndSortedCells
                .filter((c) => c.theme === theme)
                .map((cell) => (
                  <MatrixCell
                    key={cell.id}
                    cell={cell}
                    isSelected={selectedCellId === cell.id}
                    onClick={() => onCellClick(cell)}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>

      {filteredAndSortedCells.length === 0 && (
        <div className="text-center py-12 text-zinc-500">
          No cells match the current filters
        </div>
      )}
    </div>
  );
}

export type { TAFPCell, RecommendationType, FormatType };
