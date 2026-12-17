export interface User {
  id: number;
  fullName: string;
  email: string;
  createdAt: string;
}

export type EventCategory = 'hackathon' | 'coding' | 'workshop';
export type EventMode = 'online' | 'offline';

export interface DevEvent {
  id: number;
  slug: string;
  title: string;
  category: EventCategory;
  mode: EventMode;
  location: string;
  eventDate: string;
  description: string;
  highlights: string[];
  prizePool: string;
  organizer: string;
  capacity: number;
  registeredCount: number;
  featured: boolean;
  isRegistered?: boolean;
  teamName?: string;
  registeredAt?: string;
}

export interface PlatformStats {
  totalEvents: number;
  totalRegistrations: number;
  totalBuilders: number;
}

export interface ScoreEntry {
  id: number;
  playerName: string;
  distance: number;
  coins: number;
  score: number;
  createdAt: string;
}

export type SceneMode = 'scroll' | 'run';

export interface RunnerHudSnapshot {
  mode: SceneMode;
  lane: number; // -1 | 0 | 1
  coins: number;
  distance: number;
  score: number;
  speed: number;
  gameOver: boolean;
  activeZone: string;
}
