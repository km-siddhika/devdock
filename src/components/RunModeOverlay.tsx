import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api';
import type { RunnerHudSnapshot, ScoreEntry, User } from '../types';

interface RunModeOverlayProps {
  hud: RunnerHudSnapshot;
  user: User | null;
  token: string | null;
  scores: ScoreEntry[];
  onRestart: () => void;
  onExitRunMode: () => void;
  onScoreSaved: () => void;
}

export function RunModeOverlay({
  hud,
  user,
  token,
  scores,
  onRestart,
  onExitRunMode,
  onScoreSaved,
}: RunModeOverlayProps) {
  const [playerName, setPlayerName] = useState(user?.fullName ?? '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSaveScore = async () => {
    setSaving(true);
    setErrorMsg('');
    setSavedMsg('');
    try {
      await api.postScore(
        {
          playerName: user ? user.fullName : playerName.trim() || 'Temple Explorer',
          distance: hud.distance,
          coins: hud.coins,
        },
        token,
      );
      setSavedMsg('Score saved to leaderboard.');
      onScoreSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save score.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Unobtrusive top-left HUD telemetry */}
      <div className="fixed top-20 left-5 md:left-10 pointer-events-auto px-4 py-3 rounded-xl bg-[#080d07]/90 border border-[#2a3a23]">
        <p className="text-xs text-[#9ca895] font-medium">Temple Run Sprint</p>
        <div className="mt-1 flex items-baseline gap-4 font-mono tabular-nums">
          <div>
            <span className="text-2xl font-bold text-[#a3ff12]">{hud.score}</span>
            <span className="text-xs text-[#8f9b88] ml-1">pts</span>
          </div>
          <span className="text-xs text-[#c5cebe]">{hud.distance}m</span>
          <span className="text-xs text-[#f7c548]">{hud.coins} relics</span>
        </div>
        <p className="text-[11px] text-[#8d9986] mt-1.5">
          Keys: A/D or Arrows to steer · W/Space to jump · S to slide
        </p>
      </div>

      {/* End-of-Run Summary & Score Submission */}
      {hud.gameOver && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 pointer-events-auto">
          <div className="w-full max-w-md rounded-xl bg-[#0a1009] border border-[#2e4026] p-6 shadow-2xl">
            <p className="text-xs font-medium text-[#f7c548]">Run Complete</p>
            <h2 className="font-display text-4xl font-bold text-[#f4f6ef] mt-1">
              {hud.score} Points
            </h2>
            <p className="text-sm text-[#a6b09f] font-mono tabular-nums mt-1">
              {hud.distance}m covered · {hud.coins} relics collected
            </p>

            {!savedMsg && (
              <div className="mt-5 space-y-3">
                {!user && (
                  <input
                    type="text"
                    maxLength={40}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Your runner name for the leaderboard"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                  />
                )}
                <button
                  type="button"
                  disabled={saving || hud.score < 20}
                  onClick={handleSaveScore}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#142011] border border-[#4c6b3a] text-[#a3ff12] text-sm font-semibold hover:bg-[#1c2c18] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {saving ? 'Saving Score...' : 'Save Score to Leaderboard'}
                </button>
              </div>
            )}

            {savedMsg && <p className="text-xs font-medium text-[#a3ff12] mt-3">{savedMsg}</p>}
            {errorMsg && <p className="text-xs font-medium text-[#ff8674] mt-3">{errorMsg}</p>}

            {scores.length > 0 && (
              <div className="mt-5 pt-4 border-t border-[#22301d]">
                <p className="text-xs font-semibold text-[#d4ddd0] mb-2">Top Runners</p>
                <div className="space-y-1.5 text-xs font-mono tabular-nums">
                  {scores.slice(0, 4).map((entry, idx) => (
                    <div key={entry.id} className="flex items-center justify-between text-[#b9c2b2]">
                      <span className="truncate">
                        {idx + 1}. {entry.playerName}
                      </span>
                      <span className="text-[#a3ff12]">{entry.score} pts</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => {
                  setSavedMsg('');
                  setErrorMsg('');
                  onRestart();
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b5ff3b] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Run Again</span>
              </button>
              <button
                type="button"
                onClick={onExitRunMode}
                className="px-4 py-2.5 rounded-lg bg-[#121c10] border border-[#2d3e26] text-[#d5ddd0] text-sm font-medium hover:border-[#a3ff12] transition-colors cursor-pointer"
              >
                Back to Site
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
