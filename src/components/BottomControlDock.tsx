import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { templeAudio } from '../scene/audio';
import type { RunnerHudSnapshot, SceneMode } from '../types';

interface BottomControlDockProps {
  hud: RunnerHudSnapshot;
  mode: SceneMode;
  onModeChange: (mode: SceneMode) => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onJump: () => void;
  onSlide: () => void;
}

export function BottomControlDock({
  hud,
  mode,
  onModeChange,
  onMoveLeft,
  onMoveRight,
  onJump,
  onSlide,
}: BottomControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [soundOn, setSoundOn] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    templeAudio.setEnabled(next);
  };

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[min(920px,94vw)] flex flex-col items-center pointer-events-none">
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#090f08]/92 border border-[#293823] text-xs font-medium text-[#c5cebe] hover:text-[#a3ff12] hover:border-[#4b673c] transition-colors cursor-pointer"
        aria-expanded={!collapsed}
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show 3D Controls' : 'Hide Controls'}</span>
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full px-3.5 py-2.5 rounded-xl bg-[#080e07]/94 border border-[#2a3a23] shadow-[0_12px_40px_rgba(0,0,0,0.65)] flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Mode Control */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d160c] border border-[#22301d]">
            <button
              type="button"
              onClick={() => onModeChange('scroll')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mode === 'scroll'
                  ? 'bg-[#a3ff12] text-[#050805]'
                  : 'text-[#b4bdb0] hover:text-[#f4f6ef]'
              }`}
            >
              Scroll World
            </button>
            <button
              type="button"
              onClick={() => onModeChange('run')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mode === 'run'
                  ? 'bg-[#a3ff12] text-[#050805]'
                  : 'text-[#b4bdb0] hover:text-[#f4f6ef]'
              }`}
            >
              Temple Run
            </button>
          </div>

          {/* Responsive 3D Runner Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onMoveLeft}
              aria-label="Move left lane"
              title="Left lane (A / Left Arrow)"
              className="w-10 h-10 rounded-lg bg-[#10190f] border border-[#2b3b24] text-[#e7ece2] hover:border-[#a3ff12] hover:text-[#a3ff12] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onJump}
              aria-label="Jump"
              title="Jump (W / Up Arrow)"
              className="w-10 h-10 rounded-lg bg-[#10190f] border border-[#2b3b24] text-[#e7ece2] hover:border-[#a3ff12] hover:text-[#a3ff12] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onSlide}
              aria-label="Slide"
              title="Slide (S / Down Arrow)"
              className="w-10 h-10 rounded-lg bg-[#10190f] border border-[#2b3b24] text-[#e7ece2] hover:border-[#a3ff12] hover:text-[#a3ff12] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onMoveRight}
              aria-label="Move right lane"
              title="Right lane (D / Right Arrow)"
              className="w-10 h-10 rounded-lg bg-[#10190f] border border-[#2b3b24] text-[#e7ece2] hover:border-[#a3ff12] hover:text-[#a3ff12] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Compact Readout + Audio Toggle */}
          <div className="flex items-center gap-4 text-xs text-[#b7c0b0]">
            <div className="hidden sm:flex items-center gap-2.5 font-mono tabular-nums">
              <span className="text-[#f4f6ef] font-semibold">{hud.activeZone}</span>
              <span aria-hidden="true" className="text-[#4c5d45]">·</span>
              <span>{hud.distance}m</span>
              <span aria-hidden="true" className="text-[#4c5d45]">·</span>
              <span className="text-[#f7c548]">{hud.coins} relics</span>
            </div>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
              title={soundOn ? 'Sound on' : 'Sound off'}
              className="w-10 h-10 rounded-lg bg-[#10190f] border border-[#2b3b24] text-[#c7d0c0] hover:border-[#a3ff12] hover:text-[#a3ff12] flex items-center justify-center transition-colors cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-[#a3ff12]" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
