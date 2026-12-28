import React, { useState } from 'react';
import {
  Sparkles,
  Wand2,
  RefreshCw,
  X,
  Check,
  Ban,
  CameraOff,
  SlidersHorizontal,
} from 'lucide-react';
import type { ArFilterCategory, ArFilterItem } from '../types';
import { AR_FILTER_CATEGORIES, type BeautySettings } from '../data/arFilters';

interface ArFilterSheetProps {
  filters: ArFilterItem[];
  selectedFilter: ArFilterItem | null;
  previewFilter: ArFilterItem | null;
  beauty: BeautySettings;
  cameraOn: boolean;
  cameraPermDenied: boolean;
  initialTab?: 'filters' | 'beauty';
  onPreviewChange: (filter: ArFilterItem | null) => void;
  onApplyFilter: (filter: ArFilterItem | null) => void;
  onBeautyChange: (next: BeautySettings) => void;
  onFlipCamera: () => void;
  onClose: () => void;
}

const FILTER_GLYPHS: Record<string, string> = {
  funny_face: '😎',
  cartoon_face: '🎨',
  animal_ears: '🦊',
  puppy: '🐶',
  cat: '🐱',
  bunny: '🐰',
  butterfly: '🦋',
  royal_crown: '👑',
  angel_wings: '🪽',
  galaxy_glow: '🌌',
  magic_sparkles: '✨',
  fantasy_aura: '🔮',
  neon_energy: '⚡',
  soft_lighting: '☁️',
  natural_glow: '☀️',
  color_lighting: '🌈',
  studio_lighting: '💡',
  cinematic_lighting: '🎬',
  winter: '❄️',
  summer: '🌴',
  eid: '🌙',
  new_year: '🎆',
  birthday: '🎂',
  background_blur: '🫧',
  color_effects: '🎭',
  vintage: '📷',
  bw: '🖤',
  neon: '💎',
  cinematic: '🎞️',
};

export const ArFilterSheet: React.FC<ArFilterSheetProps> = ({
  filters,
  selectedFilter,
  previewFilter,
  beauty,
  cameraOn,
  cameraPermDenied,
  initialTab = 'filters',
  onPreviewChange,
  onApplyFilter,
  onBeautyChange,
  onFlipCamera,
  onClose,
}) => {
  const [modeTab, setModeTab] = useState<'filters' | 'beauty'>(initialTab);
  const [activeCategory, setActiveCategory] = useState<ArFilterCategory>('Fun');
  const activeCandidate = previewFilter ?? selectedFilter;

  const visibleFilters = filters.filter((f) => f.enabled && f.category === activeCategory);

  return (
    <div className="absolute inset-x-0 bottom-0 z-50 flex flex-col justify-end pointer-events-auto">
      <div className="rounded-t-3xl bg-[#070716]/95 backdrop-blur-xl border-t border-cyan-400/40 shadow-[0_-12px_40px_rgba(56,189,248,0.22)] px-4 pt-3 pb-4 space-y-3">
        {/* Grab handle & header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
            <button
              type="button"
              onClick={() => setModeTab('filters')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                modeTab === 'filters'
                  ? 'bg-gradient-to-r from-blue-500 to-purple-600 text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AR Filters</span>
            </button>
            <button
              type="button"
              onClick={() => setModeTab('beauty')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                modeTab === 'beauty'
                  ? 'bg-gradient-to-r from-blue-500 to-purple-600 text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Beauty Effects</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onFlipCamera}
              aria-label="Flip Camera"
              className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-cyan-200 hover:bg-white/15"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Filters"
              className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white hover:bg-white/15"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Camera permission / off warning */}
        {(!cameraOn || cameraPermDenied) && (
          <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center gap-2 text-[11px] text-amber-200">
            <CameraOff className="w-4 h-4 shrink-0" />
            <span>
              {cameraPermDenied
                ? 'Camera permission denied. Allow camera access in browser/device settings to preview live AR filters.'
                : 'Turn your camera on to see AR filters live on your broadcast preview.'}
            </span>
          </div>
        )}

        {modeTab === 'filters' ? (
          <>
            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {AR_FILTER_CATEGORIES.map((cat) => {
                const active = cat === activeCategory;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                      active
                        ? 'bg-purple-600/35 border-cyan-400/70 text-white'
                        : 'bg-white/5 border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Horizontal scrollable live-preview filter thumbnails */}
            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar py-1">
              <button
                type="button"
                onClick={() => onPreviewChange(null)}
                className={`w-16 shrink-0 flex flex-col items-center gap-1.5 p-1 rounded-2xl border transition-all ${
                  !activeCandidate
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-white/10 bg-white/5 hover:border-white/25'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-white/15 flex items-center justify-center text-zinc-300">
                  <Ban className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-semibold text-zinc-200 truncate w-full text-center">
                  Original
                </span>
              </button>

              {visibleFilters.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-zinc-400 py-4 px-3">
                  No filters enabled in this category.
                </div>
              ) : (
                visibleFilters.map((f) => {
                  const isPreviewed = activeCandidate?.id === f.id;
                  const isApplied = selectedFilter?.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onPreviewChange(f)}
                      className={`w-[72px] shrink-0 flex flex-col items-center gap-1.5 p-1.5 rounded-2xl border transition-all ${
                        isPreviewed
                          ? 'border-cyan-400 bg-gradient-to-b from-blue-500/25 to-purple-600/25 scale-[1.03]'
                          : 'border-white/10 bg-white/5 hover:border-white/25'
                      }`}
                    >
                      <div
                        className="relative w-12 h-12 rounded-xl flex items-center justify-center text-2xl shadow-inner border border-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${f.accentFrom}, ${f.accentTo})`,
                        }}
                      >
                        <span aria-hidden="true">{FILTER_GLYPHS[f.overlayType] || '✨'}</span>
                        {isApplied && (
                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-cyan-400 text-[#050514] flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-semibold text-white leading-tight truncate w-full text-center">
                        {f.name}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Active preview description */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 px-0.5">
              <div className="min-w-0 truncate">
                {activeCandidate ? (
                  <>
                    <span className="font-bold text-cyan-300">{activeCandidate.name}</span>
                    <span className="mx-1.5 text-zinc-500">·</span>
                    <span className="text-zinc-300">{activeCandidate.description}</span>
                  </>
                ) : (
                  <span className="text-zinc-400">Natural camera view — no AR filter active.</span>
                )}
              </div>
            </div>

            {/* Apply / Remove controls */}
            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  onPreviewChange(null);
                  onApplyFilter(null);
                }}
                className="min-h-[42px] rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-zinc-200 hover:bg-white/15"
              >
                Remove Filter
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyFilter(activeCandidate || null);
                  onClose();
                }}
                className="min-h-[42px] rounded-xl bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-600 text-xs font-bold text-white shadow-[0_0_20px_rgba(99,102,241,0.45)] inline-flex items-center justify-center gap-1.5 hover:brightness-110"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{activeCandidate ? 'Apply Filter' : 'Use Original'}</span>
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-3 py-1">
            {[
              { key: 'smooth' as const, label: 'Skin Smoothness', value: beauty.smooth },
              { key: 'glow' as const, label: 'Natural Glow', value: beauty.glow },
              { key: 'warmth' as const, label: 'Warm Tone', value: beauty.warmth },
            ].map((row) => (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-200">{row.label}</span>
                  <span className="font-mono tabular-nums text-cyan-300 font-bold">{row.value}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={row.value}
                  onChange={(e) =>
                    onBeautyChange({ ...beauty, [row.key]: Number(e.target.value) })
                  }
                  className="w-full accent-purple-500 h-2 rounded-lg bg-white/10 cursor-pointer"
                />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onBeautyChange({ smooth: 0, glow: 0, warmth: 0 })}
                className="min-h-[42px] rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-zinc-200"
              >
                Reset Beauty
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-xl bg-gradient-to-r from-blue-500 to-purple-600 text-xs font-bold text-white"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
