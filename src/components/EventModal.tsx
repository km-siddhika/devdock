import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { DevEvent, User } from '../types';

interface EventModalProps {
  event: DevEvent | null;
  user: User | null;
  token: string | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onEventUpdated: (updated: DevEvent) => void;
}

export function EventModal({
  event,
  user,
  token,
  onClose,
  onRequireAuth,
  onEventUpdated,
}: EventModalProps) {
  const [teamName, setTeamName] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setTeamName('');
    setStatusMessage('');
    setErrorMessage('');
  }, [event?.id]);

  if (!event) return null;

  const seatsLeft = Math.max(0, event.capacity - event.registeredCount);
  const categoryLabel =
    event.category === 'hackathon'
      ? 'Hackathon'
      : event.category === 'coding'
        ? 'Coding'
        : 'Workshop';
  const modeLabel = event.mode === 'online' ? 'Online' : 'Offline';

  const handleRegister = async () => {
    if (!user || !token) {
      onClose();
      onRequireAuth();
      return;
    }
    setBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await api.registerEvent(event.id, teamName.trim(), token);
      onEventUpdated(res.event);
      setStatusMessage(res.message);
      setTeamName('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!user || !token) return;
    setBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await api.cancelRegistration(event.id, token);
      if (res.event) onEventUpdated(res.event);
      setStatusMessage(res.message);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to cancel registration.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={event.title}
    >
      <div className="w-full max-w-xl rounded-xl bg-[#0a1009] border border-[#2d3e26] p-6 md:p-8 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close event details"
          className="absolute top-4 right-4 w-9 h-9 rounded-lg text-[#9ca895] hover:text-[#f4f6ef] hover:bg-[#131d11] flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#a3ff12] font-medium">
          <span>{categoryLabel}</span>
          <span aria-hidden="true" className="text-[#4a5c42]">·</span>
          <span>{modeLabel}</span>
          <span aria-hidden="true" className="text-[#4a5c42]">·</span>
          <span className="text-[#c5cebe]">{event.location}</span>
          <span aria-hidden="true" className="text-[#4a5c42]">·</span>
          <span className="text-[#c5cebe]">{event.eventDate}</span>
        </div>

        <h2 className="font-display text-4xl font-bold text-[#f4f6ef] mt-2">{event.title}</h2>
        <p className="text-sm text-[#b2bcab] leading-relaxed mt-3">{event.description}</p>

        <div className="grid grid-cols-3 gap-4 border-y border-[#22301d] py-4 my-5 text-sm">
          <div>
            <p className="text-xs text-[#8f9b88]">Prize / Award</p>
            <p className="font-semibold text-[#f4f6ef] mt-0.5">{event.prizePool}</p>
          </div>
          <div>
            <p className="text-xs text-[#8f9b88]">Organizer</p>
            <p className="font-semibold text-[#f4f6ef] mt-0.5 truncate">{event.organizer}</p>
          </div>
          <div>
            <p className="text-xs text-[#8f9b88]">Seats Available</p>
            <p className="font-mono tabular-nums font-semibold text-[#a3ff12] mt-0.5">
              {seatsLeft} / {event.capacity}
            </p>
          </div>
        </div>

        {event.highlights.length > 0 && (
          <div className="mb-6">
            <h3 className="text-xs font-semibold text-[#d4ddd0] mb-2.5">What to Expect</h3>
            <ul className="space-y-2 text-sm text-[#b7c0b0]">
              {event.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#a3ff12] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!event.isRegistered && user && (
          <div className="mb-4">
            <label htmlFor="team-name" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
              Team name (optional)
            </label>
            <input
              id="team-name"
              type="text"
              maxLength={60}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Solo builder or enter your team name"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
            />
          </div>
        )}

        {statusMessage && (
          <p role="status" className="text-xs font-medium text-[#a3ff12] mb-3">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p role="alert" className="text-xs font-medium text-[#ff8674] mb-3">
            {errorMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {event.isRegistered ? (
            <>
              <div className="flex-1 text-sm font-medium text-[#a3ff12]">
                Registered for this event
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="px-4 py-2.5 rounded-lg bg-[#1c1311] border border-[#5e312b] text-[#ff9c8a] text-sm font-semibold hover:bg-[#2a1916] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy ? 'Cancelling...' : 'Cancel Registration'}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy || seatsLeft === 0}
              onClick={handleRegister}
              className="flex-1 px-5 py-2.5 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b5ff3b] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {seatsLeft === 0
                ? 'Event Full'
                : busy
                  ? 'Confirming Seat...'
                  : user
                    ? 'Register Seat'
                    : 'Sign In to Register'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg bg-[#121c10] border border-[#2d3e26] text-[#d5ddd0] text-sm font-medium hover:border-[#a3ff12] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
