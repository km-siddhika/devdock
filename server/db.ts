import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface DbUser {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  password_salt: string;
  created_at: string;
}

export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface DbEvent {
  id: number;
  slug: string;
  title: string;
  category: 'hackathon' | 'coding' | 'workshop';
  mode: 'online' | 'offline';
  location: string;
  event_date: string;
  description: string;
  highlights: string;
  prize_pool: string;
  organizer: string;
  capacity: number;
  featured: number;
  created_by: number | null;
  created_at: string;
  registered_count?: number;
}

export interface PublicEvent {
  id: number;
  slug: string;
  title: string;
  category: 'hackathon' | 'coding' | 'workshop';
  mode: 'online' | 'offline';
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
}

export interface ScoreEntry {
  id: number;
  playerName: string;
  distance: number;
  coins: number;
  score: number;
  createdAt: string;
}

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'devdock.sqlite');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('hackathon', 'coding', 'workshop')),
      mode TEXT NOT NULL CHECK(mode IN ('online', 'offline')),
      location TEXT NOT NULL,
      event_date TEXT NOT NULL,
      description TEXT NOT NULL,
      highlights TEXT NOT NULL,
      prize_pool TEXT NOT NULL,
      organizer TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 120,
      featured INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      team_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, event_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS runner_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      player_name TEXT NOT NULL,
      distance INTEGER NOT NULL,
      coins INTEGER NOT NULL,
      score INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  const eventCountRow = db.prepare('SELECT COUNT(*) as count FROM events').get() as { count: number };
  if (eventCountRow.count === 0) {
    const insertEvent = db.prepare(`
      INSERT INTO events (
        slug, title, category, mode, location, event_date, description,
        highlights, prize_pool, organizer, capacity, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedEvents = [
      {
        slug: 'codestorm-2026',
        title: 'CodeStorm 2026',
        category: 'hackathon',
        mode: 'offline',
        location: 'Bengaluru',
        eventDate: '20 December 2026',
        description:
          'Build innovative solutions across 36 hours of rapid prototyping and compete with talented student developers.',
        highlights: JSON.stringify([
          '36-hour on-campus hackathon sprint',
          'Live engineering mentorship and code reviews',
          'Hardware lab & cloud credits included',
        ]),
        prizePool: '₹2,50,000',
        organizer: 'DevDock Guild Bengaluru',
        capacity: 180,
        featured: 1,
      },
      {
        slug: 'codesprint-challenge',
        title: 'CodeSprint Challenge',
        category: 'coding',
        mode: 'online',
        location: 'Online',
        eventDate: '25 December 2026',
        description:
          'Test your algorithms, data structures, and speed through five timed competitive programming rounds.',
        highlights: JSON.stringify([
          '5 progressive algorithmic problem tiers',
          'Instant automated judge & live rank table',
          'Verified skill certificate for top 25%',
        ]),
        prizePool: '₹75,000',
        organizer: 'DevDock Competitive Wing',
        capacity: 500,
        featured: 1,
      },
      {
        slug: 'ai-innovation-lab',
        title: 'AI Innovation Lab',
        category: 'workshop',
        mode: 'offline',
        location: 'Bengaluru',
        eventDate: '28 December 2026',
        description:
          'Hands-on applied AI lab where you architect, evaluate, and ship your first working intelligent prototype.',
        highlights: JSON.stringify([
          'Guided end-to-end model integration session',
          'Evaluation benchmarks and latency tuning',
          'Deployable starter template to take home',
        ]),
        prizePool: 'Lab Certification',
        organizer: 'DevDock Applied AI Studio',
        capacity: 90,
        featured: 1,
      },
      {
        slug: 'web3-buildathon',
        title: 'Web3 Buildathon',
        category: 'hackathon',
        mode: 'online',
        location: 'Online',
        eventDate: '5 January 2027',
        description:
          'Explore decentralized systems, smart contract security, and creative full-stack web protocols with global peers.',
        highlights: JSON.stringify([
          '48-hour remote team buildathon',
          'Smart contract audit clinic with senior engineers',
          'Demo day showcase to ecosystem mentors',
        ]),
        prizePool: '₹1,80,000',
        organizer: 'OpenProtocol Student Network',
        capacity: 250,
        featured: 0,
      },
      {
        slug: 'code-quest',
        title: 'Code Quest',
        category: 'coding',
        mode: 'offline',
        location: 'Bengaluru',
        eventDate: '10 January 2027',
        description:
          'Solve logic puzzles, graph gauntlets, and debugging relays in a high-energy campus coding showdown.',
        highlights: JSON.stringify([
          'Solo & duo relay rounds',
          'Real-world debugging & systems optimization round',
          'Post-contest editorial walkthroughs',
        ]),
        prizePool: '₹60,000',
        organizer: 'DevDock Campus Chapter',
        capacity: 140,
        featured: 0,
      },
      {
        slug: 'frontend-masterclass',
        title: 'Frontend Masterclass',
        category: 'workshop',
        mode: 'online',
        location: 'Online',
        eventDate: '15 January 2027',
        description:
          'Master responsive layout engineering, WebGL motion fundamentals, and accessible component design from scratch.',
        highlights: JSON.stringify([
          'Interactive Tailwind CSS & Three.js studio workshop',
          'Performance profiling and 60 FPS motion craft',
          'Live portfolio review Q&A',
        ]),
        prizePool: 'Workshop Certificate',
        organizer: 'DevDock Design Engineering',
        capacity: 300,
        featured: 0,
      },
    ];

    const seedTx = db.transaction(() => {
      for (const item of seedEvents) {
        insertEvent.run(
          item.slug,
          item.title,
          item.category,
          item.mode,
          item.location,
          item.eventDate,
          item.description,
          item.highlights,
          item.prizePool,
          item.organizer,
          item.capacity,
          item.featured,
        );
      }
    });
    seedTx();
  }

  const scoreCountRow = db.prepare('SELECT COUNT(*) as count FROM runner_scores').get() as { count: number };
  if (scoreCountRow.count === 0) {
    const insertScore = db.prepare(`
      INSERT INTO runner_scores (player_name, distance, coins, score)
      VALUES (?, ?, ?, ?)
    `);
    const seedScores = [
      ['Aarav K.', 640, 38, 1400],
      ['Meera S.', 510, 29, 1090],
      ['Rohan D.', 420, 24, 900],
    ];
    for (const [name, dist, coins, score] of seedScores) {
      insertScore.run(name, dist, coins, score);
    }
  }
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const { hash } = hashPassword(password, storedSalt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: number): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    tokenHash,
    userId,
    expiresAt,
  );
  return rawToken;
}

export function getUserByToken(token: string | undefined): PublicUser | null {
  if (!token || token.length < 20) return null;
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `
      SELECT u.id, u.full_name, u.email, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `,
    )
    .get(tokenHash) as
    | { id: number; full_name: string; email: string; created_at: string; expires_at: string }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    createdAt: row.created_at,
  };
}

export function formatEvent(row: DbEvent, registeredIds?: Set<number>): PublicEvent {
  let parsedHighlights: string[] = [];
  try {
    const raw = JSON.parse(row.highlights);
    if (Array.isArray(raw)) {
      parsedHighlights = raw.map((item) => String(item));
    }
  } catch {
    parsedHighlights = [];
  }

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    mode: row.mode,
    location: row.location,
    eventDate: row.event_date,
    description: row.description,
    highlights: parsedHighlights,
    prizePool: row.prize_pool,
    organizer: row.organizer,
    capacity: row.capacity,
    registeredCount: Number(row.registered_count ?? 0),
    featured: row.featured === 1,
    isRegistered: registeredIds ? registeredIds.has(row.id) : false,
  };
}
