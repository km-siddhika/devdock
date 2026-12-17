import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../api';
import type { DevEvent, User } from '../types';
import { BrandLogo } from './BrandLogo';

interface AuthModalProps {
  open: boolean;
  initialTab?: 'login' | 'signup';
  user: User | null;
  token: string | null;
  onClose: () => void;
  onAuthSuccess: (token: string, user: User, registeredEventIds: number[]) => void;
  onLogout: () => void;
  onOpenCreateEvent: () => void;
  onSelectEvent: (event: DevEvent) => void;
  onRegistrationChanged: () => void;
}

export function AuthModal({
  open,
  initialTab = 'login',
  user,
  token,
  onClose,
  onAuthSuccess,
  onLogout,
  onOpenCreateEvent,
  onSelectEvent,
  onRegistrationChanged,
}: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'signup'>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [myRegistrations, setMyRegistrations] = useState<DevEvent[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setError('');
  }, [initialTab, open]);

  useEffect(() => {
    if (!open || !user || !token) return;
    let active = true;
    setLoadingRegs(true);
    api
      .getMyRegistrations(token)
      .then((res) => {
        if (active) setMyRegistrations(res.registrations);
      })
      .catch(() => {
        if (active) setMyRegistrations([]);
      })
      .finally(() => {
        if (active) setLoadingRegs(false);
      });
    return () => {
      active = false;
    };
  }, [open, user, token]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (tab === 'signup') {
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          setSubmitting(false);
          return;
        }
        const res = await api.signup({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        });
        onAuthSuccess(res.token, res.user, res.registeredEventIds);
        setFullName('');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        onClose();
      } else {
        const res = await api.login({
          email: email.trim(),
          password,
        });
        onAuthSuccess(res.token, res.user, res.registeredEventIds);
        setEmail('');
        setPassword('');
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSeat = async (eventId: number) => {
    if (!token) return;
    try {
      await api.cancelRegistration(eventId, token);
      setMyRegistrations((prev) => prev.filter((item) => item.id !== eventId));
      onRegistrationChanged();
    } catch {
      // Keep UI stable if already cancelled
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={user ? 'Account Dashboard' : tab === 'login' ? 'Sign In' : 'Create Account'}
    >
      <div className="w-full max-w-md rounded-xl bg-[#0a1009] border border-[#2d3e26] p-6 md:p-8 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 w-9 h-9 rounded-lg text-[#9ca895] hover:text-[#f4f6ef] hover:bg-[#131d11] flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {user ? (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-medium text-[#a3ff12]">DevDock Account</p>
              <h2 className="font-display text-3xl font-bold text-[#f4f6ef] mt-1">{user.fullName}</h2>
              <p className="text-sm text-[#a6b09f] mt-0.5">{user.email}</p>
            </div>

            <div className="border-t border-[#22301d] pt-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[#f4f6ef]">Your Registered Events</h3>
                <span className="text-xs font-mono tabular-nums text-[#a6b09f]">
                  {myRegistrations.length} active
                </span>
              </div>

              {loadingRegs ? (
                <p className="text-sm text-[#9ea897] py-4">Loading your seats...</p>
              ) : myRegistrations.length === 0 ? (
                <p className="text-sm text-[#9ea897] py-3">
                  You have not registered for any events yet. Explore upcoming hackathons and workshops to claim a seat.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {myRegistrations.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-lg bg-[#0f170e] border border-[#22301d] flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectEvent(ev);
                        }}
                        className="text-left min-w-0 cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-[#f4f6ef] truncate hover:text-[#a3ff12]">
                          {ev.title}
                        </p>
                        <p className="text-xs text-[#9ea897]">
                          {ev.location} · {ev.eventDate}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelSeat(ev.id)}
                        className="text-xs text-[#e08a7a] hover:text-[#ff9c8a] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCreateEvent();
                }}
                className="flex-1 px-4 py-2.5 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b6ff40] transition-colors cursor-pointer"
              >
                Host New Event
              </button>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-lg bg-[#131d11] border border-[#32442a] text-[#e7ece2] text-sm font-medium hover:border-[#a3ff12] transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-4">
              <BrandLogo size="md" showWordmark />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0f180e] border border-[#22301d] mb-5 w-fit">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError('');
                }}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'login' ? 'bg-[#a3ff12] text-[#050805]' : 'text-[#b5bfb0] hover:text-[#f4f6ef]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('signup');
                  setError('');
                }}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'signup' ? 'bg-[#a3ff12] text-[#050805]' : 'text-[#b5bfb0] hover:text-[#f4f6ef]'
                }`}
              >
                Create Account
              </button>
            </div>

            <h2 className="font-display text-3xl font-bold text-[#f4f6ef]">
              {tab === 'login' ? 'Welcome Back' : 'Join DevDock'}
            </h2>
            <p className="text-sm text-[#a6b09f] mt-1 mb-6">
              {tab === 'login'
                ? 'Sign in to register for events, host competitions, and save Temple Run scores.'
                : 'Create your student developer account to join hackathons and workshops.'}
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                />
              </div>

              {tab === 'signup' && (
                <div>
                  <label htmlFor="auth-confirm" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
                    Confirm password
                  </label>
                  <input
                    id="auth-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                  />
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-[#ff8674]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b5ff3b] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting
                  ? tab === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : tab === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
