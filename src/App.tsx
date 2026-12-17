import { ArrowUpRight, Plus, Search, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from './api';
import { AuthModal } from './components/AuthModal';
import { BottomControlDock } from './components/BottomControlDock';
import { BrandLogo } from './components/BrandLogo';
import { CreateEventModal } from './components/CreateEventModal';
import { EventModal } from './components/EventModal';
import { Navbar } from './components/Navbar';
import { RunModeOverlay } from './components/RunModeOverlay';
import { TempleCanvas } from './components/TempleCanvas';
import type { TempleRunEngine } from './scene/TempleRunEngine';
import type { DevEvent, PlatformStats, RunnerHudSnapshot, SceneMode, ScoreEntry, User } from './types';

const INITIAL_HUD: RunnerHudSnapshot = {
  mode: 'scroll',
  lane: 0,
  coins: 0,
  distance: 0,
  score: 0,
  speed: 16,
  gameOver: false,
  activeZone: 'Temple Gate',
};

export default function App() {
  const engineRef = useRef<TempleRunEngine | null>(null);
  const [sceneMode, setSceneMode] = useState<SceneMode>('scroll');
  const [hud, setHud] = useState<RunnerHudSnapshot>(INITIAL_HUD);

  // Auth state (Bearer token kept strictly in React memory)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');

  // Events & Filters state
  const [events, setEvents] = useState<DevEvent[]>([]);
  const [stats, setStats] = useState<PlatformStats>({
    totalEvents: 6,
    totalRegistrations: 0,
    totalBuilders: 0,
  });
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'hackathon' | 'coding' | 'workshop'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [selectedEvent, setSelectedEvent] = useState<DevEvent | null>(null);
  const [createEventOpen, setCreateEventOpen] = useState(false);

  // Leaderboard state
  const [scores, setScores] = useState<ScoreEntry[]>([]);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactStatus, setContactStatus] = useState('');
  const [contactError, setContactError] = useState('');

  const loadEvents = useCallback(async () => {
    setLoadingEvents(true);
    setEventsError('');
    try {
      const res = await api.getEvents(
        {
          search: searchQuery,
          category: categoryFilter,
          mode: modeFilter,
        },
        token,
      );
      setEvents(res.events);
      setStats(res.stats);
    } catch (err) {
      setEventsError(err instanceof Error ? err.message : 'Unable to load events from server.');
    } finally {
      setLoadingEvents(false);
    }
  }, [searchQuery, categoryFilter, modeFilter, token]);

  const loadScores = useCallback(async () => {
    try {
      const res = await api.getScores();
      setScores(res.scores);
    } catch {
      // Non-blocking leaderboard refresh
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadEvents();
    }, 140);
    return () => window.clearTimeout(timer);
  }, [loadEvents]);

  useEffect(() => {
    loadScores();
  }, [loadScores]);

  const handleEngineReady = useCallback((engine: TempleRunEngine | null) => {
    engineRef.current = engine;
  }, []);

  const handleNavigateSection = (sectionId: string) => {
    if (sceneMode === 'run') {
      setSceneMode('scroll');
    }
    window.setTimeout(() => {
      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  };

  const handleAuthSuccess = (nextToken: string, nextUser: User, _registeredIds: number[]) => {
    setToken(nextToken);
    setUser(nextUser);
  };

  const handleLogout = () => {
    if (token) {
      api.logout(token).catch(() => {});
    }
    setToken(null);
    setUser(null);
  };

  const handleEventUpdated = (updated: DevEvent) => {
    setEvents((prev) => prev.map((ev) => (ev.id === updated.id ? updated : ev)));
    setSelectedEvent(updated);
    loadEvents();
  };

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setContactError('');
    setContactStatus('');
    setContactSubmitting(true);
    try {
      const res = await api.submitContact({
        name: contactName.trim(),
        email: contactEmail.trim(),
        message: contactMessage.trim(),
      });
      setContactStatus(res.message);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setContactSubmitting(false);
    }
  };

  const featuredEvents = events.filter((e) => e.featured).slice(0, 3);
  const displayFeatured = featuredEvents.length > 0 ? featuredEvents : events.slice(0, 3);

  return (
    <div className="min-h-screen relative text-[#f4f6ef]">
      {/* Persistent Full-Viewport Three.js Temple Run World */}
      <TempleCanvas
        mode={sceneMode}
        onEngineReady={handleEngineReady}
        onHudUpdate={setHud}
      />

      {/* Strict 3-Zone Top Bar */}
      <Navbar
        user={user}
        sceneMode={sceneMode}
        onNavigateSection={handleNavigateSection}
        onOpenAuth={() => {
          setAuthTab('login');
          setAuthOpen(true);
        }}
      />

      {/* Run Mode Unobstructed HUD */}
      {sceneMode === 'run' && (
        <RunModeOverlay
          hud={hud}
          user={user}
          token={token}
          scores={scores}
          onRestart={() => engineRef.current?.restartRun()}
          onExitRunMode={() => setSceneMode('scroll')}
          onScoreSaved={loadScores}
        />
      )}

      {/* 3D Scrolling Website Sections (hidden cleanly during Temple Run Arcade Mode) */}
      <main
        className={`relative z-10 pt-16 pb-28 transition-opacity duration-300 ${
          sceneMode === 'run' ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
        }`}
      >
        {/* STATION 1: TEMPLE GATE — HERO */}
        <section
          id="top"
          className="min-h-[88vh] max-w-6xl mx-auto px-6 md:px-10 py-16 md:py-24 flex flex-col justify-between gap-12"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center my-auto">
            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-[#a3ff12] mb-4">
                Student Hackathons, Coding Contests &amp; Builder Labs
              </p>

              <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold leading-[0.96] tracking-tight text-[#f4f6ef] [text-wrap:balance]">
                Discover. Compete. <span className="text-[#a3ff12]">Create.</span>
              </h1>

              <p className="mt-6 max-w-xl text-base md:text-lg text-[#c5cebe] leading-relaxed">
                Scroll forward through the ancient DevDock causeway to uncover hackathons, competitive
                coding challenges, and hands-on workshops—or switch into live Temple Run mode to collect
                relics and climb the builder leaderboard.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => handleNavigateSection('events')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b5ff3b] transition-colors cursor-pointer"
                >
                  <span>Explore Events</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSceneMode('run')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#0d160c]/90 border border-[#3a4f30] text-[#f4f6ef] text-sm font-semibold hover:border-[#a3ff12] hover:text-[#a3ff12] transition-colors cursor-pointer"
                >
                  <span>Play Temple Run</span>
                </button>
              </div>
            </div>

            {/* Right visual frame stays airy so the 3D Temple Runner & Archway shine directly through */}
            <div className="lg:col-span-5 flex lg:justify-end">
              <div className="w-full max-w-sm rounded-xl bg-[#090f08]/88 border border-[#2c3d24] p-6">
                <div className="flex items-center gap-3.5">
                  <BrandLogo size="md" showWordmark={false} />
                  <div>
                    <p className="text-xs font-medium text-[#a3ff12]">Temple Causeway Guide</p>
                    <p className="text-xs text-[#9ea897]">DevDock Relic Crest</p>
                  </div>
                </div>
                <h2 className="font-display text-3xl font-bold text-[#f4f6ef] mt-4 leading-tight">
                  Your ideas. Your next breakthrough.
                </h2>
                <p className="text-sm text-[#aeb8a7] mt-3 leading-relaxed">
                  Scroll down to advance the runner through five temple stations, or use A / D, W, and S
                  to steer lanes and gather golden relics along the way.
                </p>
                <div className="mt-5 pt-4 border-t border-[#22301d] flex items-center justify-between text-xs font-mono tabular-nums text-[#9ea897]">
                  <span>Lane {hud.lane === -1 ? 'Left' : hud.lane === 1 ? 'Right' : 'Center'}</span>
                  <span>{hud.coins} Relics</span>
                  <span>{hud.distance}m</span>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column live backend metrics strip below hero split */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 rounded-xl bg-[#080d07]/90 border border-[#23321e] p-5">
            <div className="md:border-r md:border-[#23321e] md:pr-4">
              <p className="font-display text-3xl font-bold tabular-nums text-[#f4f6ef]">
                {String(stats.totalEvents).padStart(2, '0')}
                <span className="text-[#a3ff12]">+</span>
              </p>
              <p className="text-xs text-[#9ea897] mt-1">Live opportunities</p>
            </div>
            <div className="md:border-r md:border-[#23321e] md:pr-4">
              <p className="font-display text-3xl font-bold tabular-nums text-[#f4f6ef]">
                {stats.totalRegistrations}
              </p>
              <p className="text-xs text-[#9ea897] mt-1">Confirmed event seats</p>
            </div>
            <div className="md:border-r md:border-[#23321e] md:pr-4">
              <p className="font-display text-3xl font-bold tabular-nums text-[#f4f6ef]">
                24<span className="text-[#a3ff12]">/7</span>
              </p>
              <p className="text-xs text-[#9ea897] mt-1">Explore and create</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold tabular-nums text-[#f4f6ef]">
                100<span className="text-[#a3ff12]">%</span>
              </p>
              <p className="text-xs text-[#9ea897] mt-1">Student-first access</p>
            </div>
          </div>
        </section>

        {/* STATION 2: HALL OF RELICS — FEATURED OPPORTUNITIES */}
        <section className="max-w-6xl mx-auto px-6 md:px-10 py-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium text-[#a3ff12] mb-2">Hall of Relics</p>
              <h2 className="font-display text-4xl md:text-5xl font-bold text-[#f4f6ef]">
                Featured <span className="text-[#a3ff12]">Opportunities.</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleNavigateSection('events')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#a3ff12] hover:underline cursor-pointer"
            >
              <span>View all events</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {displayFeatured.map((ev, index) => (
              <article
                key={ev.id}
                className="rounded-xl bg-[#090f08]/92 border border-[#263620] hover:border-[#a3ff12] p-6 flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#9ea897]">
                    <span className="text-[#a3ff12] font-medium capitalize">
                      {ev.category} · {ev.mode}
                    </span>
                    <span className="font-mono tabular-nums">0{index + 1}</span>
                  </div>

                  <h3 className="font-display text-3xl font-bold text-[#f4f6ef] mt-4">{ev.title}</h3>
                  <p className="text-sm text-[#aeb8a7] leading-relaxed mt-3">{ev.description}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-[#202d1b] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#9ea897]">
                    {ev.location} · {ev.eventDate}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#a3ff12] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Explore</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* STATION 3: EVENT VAULT — FULL BACKEND EVENTS EXPLORER */}
        <section id="events" className="max-w-6xl mx-auto px-6 md:px-10 py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-medium text-[#a3ff12] mb-2">The Event Vault</p>
              <h2 className="font-display text-4xl md:text-5xl font-bold text-[#f4f6ef]">
                Explore <span className="text-[#a3ff12]">Events.</span>
              </h2>
              <p className="text-sm text-[#aeb8a7] mt-2 max-w-xl">
                Search hackathons, coding competitions, and hands-on workshops backed by live seat tracking
                and instant registration.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  setAuthTab('signup');
                  setAuthOpen(true);
                } else {
                  setCreateEventOpen(true);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#10190f]/95 border border-[#3a4f30] text-sm font-semibold text-[#f4f6ef] hover:border-[#a3ff12] hover:text-[#a3ff12] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Host an Event</span>
            </button>
          </div>

          {/* Search & Interactive Filter Controls */}
          <div className="rounded-xl bg-[#080d07]/92 border border-[#263620] p-4 mb-8 flex flex-col lg:flex-row lg:items-center gap-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7c8a75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search hackathons, workshops, cities..."
                aria-label="Search events"
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#050805] border border-[#2d3e26] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Category Segmented Filter */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d150c] border border-[#22301d]">
                {(['all', 'hackathon', 'coding', 'workshop'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[#a3ff12] text-[#050805]'
                        : 'text-[#aeb8a7] hover:text-[#f4f6ef]'
                    }`}
                  >
                    {cat === 'all' ? 'All' : cat}
                  </button>
                ))}
              </div>

              {/* Mode Segmented Filter */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d150c] border border-[#22301d]">
                {(['all', 'online', 'offline'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      modeFilter === m
                        ? 'bg-[#a3ff12] text-[#050805]'
                        : 'text-[#aeb8a7] hover:text-[#f4f6ef]'
                    }`}
                  >
                    {m === 'all' ? 'All Modes' : m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Events Grid with Loading, Error, and Empty States */}
          {eventsError ? (
            <div className="rounded-xl bg-[#180d0b]/90 border border-[#5c2c24] p-8 text-center">
              <p className="text-sm text-[#ff9c8a]">{eventsError}</p>
              <button
                type="button"
                onClick={loadEvents}
                className="mt-4 px-4 py-2 rounded-lg bg-[#a3ff12] text-[#050805] text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : loadingEvents && events.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="h-64 rounded-xl bg-[#090f08]/80 border border-[#22301d] p-6 animate-pulse"
                />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-xl bg-[#090f08]/90 border border-[#263620] p-12 text-center">
              <p className="text-base font-medium text-[#d5ddd0]">No events match your current filters.</p>
              <p className="text-sm text-[#95a18f] mt-1">Try clearing your search or selecting All Categories.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setModeFilter('all');
                }}
                className="mt-5 px-4 py-2 rounded-lg bg-[#121c10] border border-[#32442a] text-xs font-semibold text-[#a3ff12] hover:border-[#a3ff12] cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {events.map((ev) => {
                const seatsLeft = Math.max(0, ev.capacity - ev.registeredCount);
                return (
                  <article
                    key={ev.id}
                    className="rounded-xl bg-[#090f08]/92 border border-[#263620] hover:border-[#a3ff12] p-6 flex flex-col justify-between transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#9ea897]">
                        <span className="text-[#a3ff12] font-medium capitalize">
                          {ev.category} · {ev.mode}
                        </span>
                        {ev.isRegistered && (
                          <span className="text-[#a3ff12] font-semibold">Registered</span>
                        )}
                      </div>

                      <h3 className="font-display text-3xl font-bold text-[#f4f6ef] mt-3">{ev.title}</h3>
                      <p className="text-sm text-[#aeb8a7] leading-relaxed mt-2.5">{ev.description}</p>

                      <div className="mt-5 space-y-1 text-xs text-[#b7c0b0] font-mono tabular-nums">
                        <p>
                          {ev.location} · {ev.eventDate}
                        </p>
                        <p className="text-[#92a08c]">
                          {ev.prizePool} · {seatsLeft} seats left
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[#202d1b]">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b5ff3b] transition-colors cursor-pointer"
                      >
                        {ev.isRegistered ? 'Manage Registration' : 'Explore Event'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* STATION 4: SANCTUM OF CRAFT — ABOUT, THREE STEPS & RUNNER LEADERBOARD */}
        <section id="journey" className="max-w-6xl mx-auto px-6 md:px-10 py-24 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 rounded-xl bg-[#090f08]/92 border border-[#2a3b23] p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-[#a3ff12]">Sanctum of Craft</p>
                <h2 className="font-display text-4xl md:text-5xl font-bold text-[#f4f6ef] mt-2 leading-tight">
                  A space for <span className="text-[#a3ff12]">curious minds.</span>
                </h2>
                <p className="text-sm md:text-base text-[#b5bfb0] leading-relaxed mt-5">
                  DevDock is a student-focused platform built to help you discover technology events,
                  join high-energy coding competitions, and learn by shipping working software.
                </p>
                <p className="text-sm md:text-base text-[#b5bfb0] leading-relaxed mt-3">
                  Whether you are entering your first weekend hackathon or organizing a campus workshop,
                  every opportunity is open, structured, and backed by live community tracking.
                </p>
              </div>

              <div className="mt-8 pt-5 border-t border-[#202d1b] flex flex-wrap items-center justify-between gap-4">
                <p className="font-display text-2xl font-bold text-[#f4f6ef]">
                  Think. Build. <span className="text-[#a3ff12]">Repeat.</span>
                </p>
                <button
                  type="button"
                  onClick={() => handleNavigateSection('events')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#a3ff12] hover:underline cursor-pointer"
                >
                  <span>Find your next opportunity</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Live Temple Run Leaderboard backed by SQLite */}
            <div className="lg:col-span-6 rounded-xl bg-[#090f08]/92 border border-[#2a3b23] p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-[#f7c548]">Temple Run Hall of Fame</p>
                    <h3 className="font-display text-3xl font-bold text-[#f4f6ef] mt-1">
                      Top Causeway Runners
                    </h3>
                  </div>
                  <Trophy className="w-6 h-6 text-[#f7c548] shrink-0" />
                </div>

                <div className="mt-6 divide-y divide-[#1e2a19]">
                  {scores.length === 0 ? (
                    <p className="text-sm text-[#9ea897] py-4">No scores recorded yet. Be the first runner!</p>
                  ) : (
                    scores.slice(0, 5).map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="py-3 flex items-center justify-between gap-4 text-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono tabular-nums text-xs text-[#8f9b88] w-5">
                            0{idx + 1}
                          </span>
                          <span className="font-medium text-[#f4f6ef] truncate">{entry.playerName}</span>
                        </div>
                        <div className="flex items-center gap-4 font-mono tabular-nums text-xs shrink-0">
                          <span className="text-[#9ea897]">{entry.distance}m</span>
                          <span className="text-[#f7c548]">{entry.coins} relics</span>
                          <span className="text-[#a3ff12] font-semibold">{entry.score} pts</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#202d1b] flex items-center justify-between gap-4">
                <p className="text-xs text-[#9ea897]">
                  Switch to Temple Run mode to sprint and save your high score.
                </p>
                <button
                  type="button"
                  onClick={() => setSceneMode('run')}
                  className="px-4 py-2 rounded-lg bg-[#a3ff12] text-[#050805] text-xs font-semibold hover:bg-[#b5ff3b] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  Start Run
                </button>
              </div>
            </div>
          </div>

          {/* Three Steps */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                num: '01.',
                title: 'Discover',
                copy: 'Find upcoming hackathons, hands-on technical workshops, and coding competitions filtered by format and city.',
              },
              {
                num: '02.',
                title: 'Participate',
                copy: 'Reserve your seat in one click, form a team, and put your algorithmic and engineering craft to the test.',
              },
              {
                num: '03.',
                title: 'Create',
                copy: 'Turn prototypes into working products, publish your own campus events, and grow with fellow student builders.',
              },
            ].map((step) => (
              <article
                key={step.num}
                className="rounded-xl bg-[#090f08]/90 border border-[#263620] p-6"
              >
                <h3 className="font-display text-2xl font-bold text-[#f4f6ef]">
                  <span className="text-[#a3ff12] mr-2 font-mono text-base">{step.num}</span>
                  {step.title}
                </h3>
                <p className="text-sm text-[#aeb8a7] leading-relaxed mt-3">{step.copy}</p>
              </article>
            ))}
          </div>
        </section>

        {/* STATION 5: SUMMONING ALTAR — WORKING CONTACT FORM */}
        <section id="contact" className="max-w-6xl mx-auto px-6 md:px-10 py-24">
          <div className="rounded-xl bg-[#090f08]/94 border border-[#2a3b23] p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#a3ff12] mb-2">Summoning Altar</p>
              <h2 className="font-display text-4xl md:text-5xl font-bold text-[#f4f6ef] leading-tight">
                Let&apos;s build <span className="text-[#a3ff12]">something great.</span>
              </h2>
              <p className="text-sm md:text-base text-[#b2bcab] leading-relaxed mt-4">
                Have a question, partnership idea, or student tech event to share? Send a message directly
                to the DevDock team—every submission is stored securely on our backend.
              </p>
            </div>

            <form onSubmit={handleContactSubmit} className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
                    Your name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                  />
                </div>

                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
                    Email address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-medium text-[#d4ddd0] mb-1.5">
                  Your message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  minLength={5}
                  maxLength={1500}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050805] border border-[#31422a] text-sm text-[#f4f6ef] placeholder:text-[#6f7b68] focus:outline-none focus:border-[#a3ff12]"
                />
              </div>

              {contactStatus && (
                <p role="status" className="text-xs font-medium text-[#a3ff12]">
                  {contactStatus}
                </p>
              )}
              {contactError && (
                <p role="alert" className="text-xs font-medium text-[#ff8674]">
                  {contactError}
                </p>
              )}

              <button
                type="submit"
                disabled={contactSubmitting}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#a3ff12] text-[#050805] text-sm font-semibold hover:bg-[#b5ff3b] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span>{contactSubmitting ? 'Sending...' : 'Send Message'}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>

        {/* QUIET FOOTER */}
        <footer className="max-w-6xl mx-auto px-6 md:px-10 pt-8 pb-6 border-t border-[#1e2b19] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8f9b88]">
          <BrandLogo size="sm" showWordmark />
          <span>Discover. Compete. Create.</span>
          <span>© {new Date().getFullYear()} DevDock. All rights reserved.</span>
        </footer>
      </main>

      {/* Unified Collapsible Bottom 3D Control Dock */}
      <BottomControlDock
        hud={hud}
        mode={sceneMode}
        onModeChange={setSceneMode}
        onMoveLeft={() => engineRef.current?.moveLane(-1)}
        onMoveRight={() => engineRef.current?.moveLane(1)}
        onJump={() => engineRef.current?.jump()}
        onSlide={() => engineRef.current?.slide()}
      />

      {/* Modals */}
      <AuthModal
        open={authOpen}
        initialTab={authTab}
        user={user}
        token={token}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
        onOpenCreateEvent={() => setCreateEventOpen(true)}
        onSelectEvent={(ev) => setSelectedEvent(ev)}
        onRegistrationChanged={loadEvents}
      />

      <EventModal
        event={selectedEvent}
        user={user}
        token={token}
        onClose={() => setSelectedEvent(null)}
        onRequireAuth={() => {
          setAuthTab('login');
          setAuthOpen(true);
        }}
        onEventUpdated={handleEventUpdated}
      />

      <CreateEventModal
        open={createEventOpen}
        token={token}
        onClose={() => setCreateEventOpen(false)}
        onCreated={() => {
          loadEvents();
        }}
      />
    </div>
  );
}
