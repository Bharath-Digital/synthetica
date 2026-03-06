'use client';

import { useState } from 'react';

type RecommendationType = 'keep' | 'cut';

interface ResonatingAd {
  id: string;
  name: string;
  reachPct: number;
}

interface Segment {
  id: string;
  name: string;
  engagementPct: number;
  recommendation: RecommendationType;
  resonatingAds: ResonatingAd[];
  icon: string;
}

interface PortfolioStats {
  totalSegments: number;
  campaignsAnalyzed: number;
  recommendedAds: number;
  engagedPeople: number;
}

interface BehavioralPortfolioProps {
  stats: PortfolioStats;
  segments: Segment[];
}

function StatBlock({ value, label, icon }: { value: string | number; label: string; icon: string }) {
  return (
    <div className="text-center p-3">
      <div className="text-lg mb-1">{icon}</div>
      <p className="text-xl font-bold text-white">{typeof value === 'number' ? value.toLocaleString() : value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function RecommendationBadge({ type }: { type: RecommendationType }) {
  const styles = {
    keep: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    cut: 'bg-red-500/20 text-red-400 border-red-500/30',
  };

  return (
    <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${styles[type]}`}>
      {type}
    </span>
  );
}

function EngagementBar({ percentage }: { percentage: number }) {
  return (
    <div className="relative h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
      <div
        className="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500"
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}

function SegmentCard({ segment, isExpanded, onToggle }: { segment: Segment; isExpanded: boolean; onToggle: () => void }) {
  return (
    <div className="border border-zinc-700 rounded-lg overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full p-3 flex items-center gap-3 hover:bg-zinc-800/50 transition-colors text-left"
      >
        <span className="text-xl">{segment.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-medium text-white truncate">{segment.name}</span>
            <RecommendationBadge type={segment.recommendation} />
          </div>
          <EngagementBar percentage={segment.engagementPct} />
        </div>
        <div className="text-right">
          <span className="text-sm font-bold text-purple-400">{segment.engagementPct}%</span>
          <p className="text-xs text-zinc-500">engaged</p>
        </div>
        <svg
          className={`w-4 h-4 text-zinc-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-0 border-t border-zinc-800">
          <p className="text-xs text-zinc-500 mb-2 mt-2">Top resonating ads:</p>
          <div className="space-y-2">
            {segment.resonatingAds.map((ad) => (
              <div key={ad.id} className="flex items-center justify-between bg-zinc-800/50 rounded px-2 py-1.5">
                <span className="text-xs text-zinc-300 truncate flex-1 mr-2">{ad.name}</span>
                <span className="text-xs font-mono text-cyan-400">{ad.reachPct}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function BehavioralPortfolio({ stats, segments }: BehavioralPortfolioProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const keepCount = segments.filter((s) => s.recommendation === 'keep').length;
  const cutCount = segments.filter((s) => s.recommendation === 'cut').length;

  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-700 bg-gradient-to-r from-cyan-500/10 to-purple-500/10">
        <h3 className="font-bold text-white flex items-center gap-2">
          <svg className="w-5 h-5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          Behavioral Portfolio
        </h3>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-px bg-zinc-700">
        <div className="bg-[#141428]">
          <StatBlock value={stats.totalSegments} label="Total Segments" icon="📊" />
        </div>
        <div className="bg-[#141428]">
          <StatBlock value={stats.campaignsAnalyzed} label="Campaigns" icon="📈" />
        </div>
        <div className="bg-[#141428]">
          <StatBlock value={stats.recommendedAds} label="Recommended Ads" icon="🎯" />
        </div>
        <div className="bg-[#141428]">
          <StatBlock value={stats.engagedPeople} label="Engaged People" icon="👥" />
        </div>
      </div>

      {/* Summary badges */}
      <div className="px-4 py-3 border-t border-zinc-700 flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-emerald-400 font-bold">{keepCount}</span>
          <span className="text-zinc-500">keep</span>
        </span>
        <span className="flex items-center gap-1.5 text-xs">
          <span className="w-2 h-2 rounded-full bg-red-500" />
          <span className="text-red-400 font-bold">{cutCount}</span>
          <span className="text-zinc-500">cut</span>
        </span>
        <span className="ml-auto text-xs text-zinc-500">
          {segments.length} segments
        </span>
      </div>

      {/* Segments List */}
      <div className="p-4 pt-0 space-y-2 max-h-[400px] overflow-y-auto">
        {segments.map((segment) => (
          <SegmentCard
            key={segment.id}
            segment={segment}
            isExpanded={expandedId === segment.id}
            onToggle={() => setExpandedId(expandedId === segment.id ? null : segment.id)}
          />
        ))}
      </div>
    </div>
  );
}

export type { Segment, PortfolioStats, BehavioralPortfolioProps };
