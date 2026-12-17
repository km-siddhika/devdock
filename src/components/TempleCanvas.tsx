import { useEffect, useRef, useState } from 'react';
import { TempleRunEngine } from '../scene/TempleRunEngine';
import type { RunnerHudSnapshot, SceneMode } from '../types';

interface TempleCanvasProps {
  mode: SceneMode;
  onEngineReady: (engine: TempleRunEngine | null) => void;
  onHudUpdate: (snapshot: RunnerHudSnapshot) => void;
}

export function TempleCanvas({ mode, onEngineReady, onHudUpdate }: TempleCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TempleRunEngine | null>(null);
  const hudCallbackRef = useRef(onHudUpdate);
  const readyCallbackRef = useRef(onEngineReady);
  const [webglError, setWebglError] = useState(false);

  hudCallbackRef.current = onHudUpdate;
  readyCallbackRef.current = onEngineReady;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: TempleRunEngine | null = null;
    try {
      engine = new TempleRunEngine(container, (snapshot) => {
        hudCallbackRef.current(snapshot);
      });
      engineRef.current = engine;
      readyCallbackRef.current(engine);
    } catch {
      setWebglError(true);
      readyCallbackRef.current(null);
      return;
    }

    const syncScroll = () => {
      const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / scrollable));
      engine?.setScrollProgress(progress);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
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

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        engine?.moveLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        engine?.moveLane(1);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        engine?.jump();
      } else if (e.key === ' ') {
        // Space jumps only in Run Mode so normal scroll browsing keeps Spacebar scrolling
        if (document.body.dataset.sceneMode === 'run') {
          e.preventDefault();
          engine?.jump();
        }
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        if (document.body.dataset.sceneMode === 'run') {
          e.preventDefault();
        }
        engine?.slide();
      }
    };

    let touchStartX = 0;
    let touchStartY = 0;
    const handleTouchStart = (e: TouchEvent) => {
      if (document.body.dataset.sceneMode !== 'run') return;
      const touch = e.touches[0];
      if (!touch) return;
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (document.body.dataset.sceneMode !== 'run') return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        engine?.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        engine?.jump();
      } else {
        engine?.slide();
      }
    };

    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('scroll', syncScroll);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      engine?.dispose();
      engineRef.current = null;
      readyCallbackRef.current(null);
    };
  }, []);

  useEffect(() => {
    document.body.dataset.sceneMode = mode;
    engineRef.current?.setMode(mode);
  }, [mode]);

  if (webglError) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-gradient-to-b from-[#0b140b] via-[#070b07] to-[#050805]"
      />
    );
  }

  return (
    <>
      <div ref={mountRef} className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true" />
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-[1] pointer-events-none transition-opacity duration-300 ${
          mode === 'run'
            ? 'bg-gradient-to-b from-[#050805]/35 via-transparent to-[#050805]/55'
            : 'bg-gradient-to-b from-[#050805]/70 via-[#050805]/45 to-[#050805]/85'
        }`}
      />
    </>
  );
}
