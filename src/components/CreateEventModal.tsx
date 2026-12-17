import { X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../api';
import type { DevEvent, EventCategory, EventMode } from '../types';

interface CreateEventModalProps {
  open: boolean;
  token: string | null;
  onClose: () => void;
  onCreated: (event: DevEvent) => void;
}

export function CreateEventModal({ open, token, onClose, onCreated }: CreateEventModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('hackathon');
  const [mode, setMode] = useState<EventMode>('online');
  const [location, setLocation] = useState('Online');
  const [eventDate, setEventDate] = useState('24 January 2027');
  const [prizePool, setPrizePool] = useState('₹50,000');
  const [capacity, setCapacity] = useState(120);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open || !token) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await api.createEvent(
        {
          title: title.trim(),
          category,
          mode,
          location: location.trim(),
          eventDate: eventDate.trim(),
          description: description.trim(),
          prizePool: prizePool.trim() || 'Community Recognition',
          capacity,
        },
        token,
      );
      onCreated(res.event);
      setTitle('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Host New Event"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#0a1009] border border-[#2d3e26] p-6 md:p-8 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 w-9 h-9 rounded-lg text-[#9ca895] hover:text-[#f4f6ef] hover:bg-[#131d11] flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="font-display text-3xl font-bold text-[#f4f6ef]">Host a DevDock Event</h2>
        <p className="text-sm text-[#a6b09f] mt-1 mb-5">
          Publish your hackathon, coding competition, or workshop directly to the community database.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="ev-title" className="block text-xs font-medium text-[#d4ddd0] mb-1">
              Event title
            </label>
            <input
              id="ev-title"
              type="text"
              required
              minLength={3}
              maxLength={90}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Temple Hacks 2027"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-category" className="block text-xs font-medium text-[#d4ddd0] mb-1">
                Category
              </label>
              <select
                id="ev-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] focus:outline-none focus:border-[#a3ff12]"
              >
                <option value="hackathon">Hackathon</option>
                <option value="coding">Coding</option>
                <option value="workshop">Workshop</option>
              </select>
            </div>
            <div>
              <label htmlFor="ev-mode" className="block text-xs font-medium text-[#d4ddd0] mb-1">
                Mode
              </label>
              <select
                id="ev-mode"
                value={mode}
                onChange={(e) => {
                  const next = e.target.value as EventMode;
                  setMode(next);
                  if (next === 'online' && location !== 'Online') setLocation('Online');
                  if (next === 'offline' && location === 'Online') setLocation('Bengaluru');
                }}
                className="w-full px-3 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] focus:outline-none focus:border-[#a3ff12]"
              >
                <option value="online">Online</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-location" className="block text-xs font-medium text-[#d4ddd0] mb-1">
                Location
              </label>
              <input
                id="ev-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] focus:outline-none focus:border-[#a3ff12]"
              />
            </div>
            <div>
              <label htmlFor="ev-date" className="block text-xs font-medium text-[#d4ddd0] mb-1">
                Event date
              </label>
              <input
                id="ev-date"
                type="text"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] focus:outline-none focus:border-[#a3ff12]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-prize" className="block text-xs font-medium text-[#d4ddd0] mb-1">
                Prize pool / award
              </label>
              <input
                id="ev-prize"
                type="text"
                value={prizePool}
                onChange={(e) => setPrizePool(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] focus:outline-none focus:border-[#a3ff12]"
              />
            </div>
            <div>
              <label htmlFor="ev-capacity" className="block text-xs font-medium text-[#d4ddd0] mb-1">
                Seat capacity
              </label>
              <input
                id="ev-capacity"
                type="number"
                min={10}
                max={2000}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm font-mono tabular-nums text-[#f4f6ef] focus:outline-none focus:border-[#a3ff12]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ev-desc" className="block text-xs font-medium text-[#d4ddd0] mb-1">
              Description
            </label>
            <textarea
              id="ev-desc"
              rows={3}
              required
              minLength={12}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the challenge, format, and who should join..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#ff8674]">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b5ff3b] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Event'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-[#121c10] border border-[#2d3e26] text-[#d5ddd0] text-sm font-medium hover:border-[#a3ff12] transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
