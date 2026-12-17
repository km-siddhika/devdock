import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  createSession,
  db,
  formatEvent,
  getUserByToken,
  hashPassword,
  hashToken,
  initDatabase,
  verifyPassword,
} from './server/db.ts';
import type { DbEvent, DbUser, PublicUser } from './server/db.ts';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALID_CATEGORIES = new Set(['hackathon', 'coding', 'workshop']);
const VALID_MODES = new Set(['online', 'offline']);

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function getAuthenticatedUser(req: Request): PublicUser | null {
  return getUserByToken(extractBearerToken(req));
}

function getRegisteredEventIds(userId: number): Set<number> {
  const rows = db
    .prepare('SELECT event_id FROM registrations WHERE user_id = ?')
    .all(userId) as Array<{ event_id: number }>;
  return new Set(rows.map((r) => r.event_id));
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'event'}-${Date.now().toString(36)}`;
}

async function startServer(): Promise<void> {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'devdock-api' });
  });

  // ============================================
  // AUTH ROUTES (Replaces broken client-only flow)
  // ============================================
  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const fullName = String(req.body?.fullName ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const confirmPassword = String(req.body?.confirmPassword ?? password);

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2 to 80 characters).' });
      return;
    }
    if (!EMAIL_REGEX.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const result = db
      .prepare('INSERT INTO users (full_name, email, password_hash, password_salt) VALUES (?, ?, ?, ?)')
      .run(fullName, email, hash, salt);

    const userId = Number(result.lastInsertRowid);
    const token = createSession(userId);
    const userRow = db
      .prepare('SELECT id, full_name, email, created_at FROM users WHERE id = ?')
      .get(userId) as { id: number; full_name: string; email: string; created_at: string };

    res.status(201).json({
      token,
      user: {
        id: userRow.id,
        fullName: userRow.full_name,
        email: userRow.email,
        createdAt: userRow.created_at,
      },
      registeredEventIds: [],
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!EMAIL_REGEX.test(email) || !password) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as DbUser | undefined;
    if (!user || !verifyPassword(password, user.password_hash, user.password_salt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(user.id);
    const registeredIds = Array.from(getRegisteredEventIds(user.id));

    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        createdAt: user.created_at,
      },
      registeredEventIds: registeredIds,
    });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    const registeredIds = Array.from(getRegisteredEventIds(user.id));
    res.json({ user, registeredEventIds: registeredIds });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    }
    res.json({ ok: true });
  });

  // ============================================
  // EVENTS & REGISTRATIONS ROUTES
  // ============================================
  app.get('/api/events', (req: Request, res: Response) => {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const category = String(req.query.category ?? 'all').trim().toLowerCase();
    const mode = String(req.query.mode ?? 'all').trim().toLowerCase();

    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (search) {
      clauses.push('(LOWER(e.title) LIKE ? OR LOWER(e.description) LIKE ? OR LOWER(e.location) LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }
    if (category !== 'all' && VALID_CATEGORIES.has(category)) {
      clauses.push('e.category = ?');
      params.push(category);
    }
    if (mode !== 'all' && VALID_MODES.has(mode)) {
      clauses.push('e.mode = ?');
      params.push(mode);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `
        SELECT e.*,
          (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
        FROM events e
        ${whereSql}
        ORDER BY e.featured DESC, e.id ASC
      `,
      )
      .all(...params) as DbEvent[];

    const user = getAuthenticatedUser(req);
    const registeredIds = user ? getRegisteredEventIds(user.id) : undefined;
    const events = rows.map((row) => formatEvent(row, registeredIds));

    const stats = db
      .prepare(
        `
        SELECT
          (SELECT COUNT(*) FROM events) as totalEvents,
          (SELECT COUNT(*) FROM registrations) as totalRegistrations,
          (SELECT COUNT(*) FROM users) as totalBuilders
      `,
      )
      .get() as { totalEvents: number; totalRegistrations: number; totalBuilders: number };

    res.json({ events, stats });
  });

  app.post('/api/events', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to host a new event.' });
      return;
    }

    const title = String(req.body?.title ?? '').trim();
    const category = String(req.body?.category ?? '').trim().toLowerCase();
    const mode = String(req.body?.mode ?? '').trim().toLowerCase();
    const location = String(req.body?.location ?? '').trim();
    const eventDate = String(req.body?.eventDate ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const prizePool = String(req.body?.prizePool ?? 'Community Recognition').trim();
    const capacity = Math.max(10, Math.min(2000, Number(req.body?.capacity ?? 120) || 120));

    if (title.length < 3 || title.length > 90) {
      res.status(400).json({ error: 'Event title must be between 3 and 90 characters.' });
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Category must be hackathon, coding, or workshop.' });
      return;
    }
    if (!VALID_MODES.has(mode)) {
      res.status(400).json({ error: 'Mode must be online or offline.' });
      return;
    }
    if (location.length < 2 || location.length > 80) {
      res.status(400).json({ error: 'Please provide a valid location or "Online".' });
      return;
    }
    if (eventDate.length < 4 || eventDate.length > 40) {
      res.status(400).json({ error: 'Please provide an event date.' });
      return;
    }
    if (description.length < 12 || description.length > 500) {
      res.status(400).json({ error: 'Description must be between 12 and 500 characters.' });
      return;
    }

    const highlights = JSON.stringify([
      `Hosted by ${user.fullName}`,
      `${mode === 'online' ? 'Remote-friendly global access' : `In-person venue at ${location}`}`,
      'Open to student developers and builders',
    ]);

    const slug = slugify(title);
    const result = db
      .prepare(
        `
        INSERT INTO events (
          slug, title, category, mode, location, event_date, description,
          highlights, prize_pool, organizer, capacity, featured, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      `,
      )
      .run(
        slug,
        title,
        category,
        mode,
        location,
        eventDate,
        description,
        highlights,
        prizePool.slice(0, 60),
        user.fullName,
        capacity,
        user.id,
      );

    const created = db
      .prepare(
        `
        SELECT e.*, 0 as registered_count
        FROM events e WHERE e.id = ?
      `,
      )
      .get(Number(result.lastInsertRowid)) as DbEvent;

    res.status(201).json({ event: formatEvent(created, getRegisteredEventIds(user.id)) });
  });

  app.post('/api/events/:id/register', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to register for events.' });
      return;
    }

    const eventId = Number(req.params.id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      res.status(400).json({ error: 'Invalid event ID.' });
      return;
    }

    const teamName = String(req.body?.teamName ?? '').trim().slice(0, 60);
    const event = db
      .prepare(
        `
        SELECT e.*,
          (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
        FROM events e WHERE e.id = ?
      `,
      )
      .get(eventId) as DbEvent | undefined;

    if (!event) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM registrations WHERE user_id = ? AND event_id = ?')
      .get(user.id, eventId) as { id: number } | undefined;

    if (existing) {
      res.status(409).json({ error: 'You are already registered for this event.' });
      return;
    }

    if ((event.registered_count ?? 0) >= event.capacity) {
      res.status(409).json({ error: 'This event has reached full capacity.' });
      return;
    }

    db.prepare('INSERT INTO registrations (user_id, event_id, team_name) VALUES (?, ?, ?)').run(
      user.id,
      eventId,
      teamName,
    );

    const updated = db
      .prepare(
        `
        SELECT e.*,
          (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
        FROM events e WHERE e.id = ?
      `,
      )
      .get(eventId) as DbEvent;

    res.status(201).json({
      message: `Seat confirmed for ${updated.title}!`,
      event: formatEvent(updated, getRegisteredEventIds(user.id)),
    });
  });

  app.delete('/api/events/:id/register', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to manage your registrations.' });
      return;
    }

    const eventId = Number(req.params.id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      res.status(400).json({ error: 'Invalid event ID.' });
      return;
    }

    const info = db
      .prepare('DELETE FROM registrations WHERE user_id = ? AND event_id = ?')
      .run(user.id, eventId);

    if (info.changes === 0) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const updated = db
      .prepare(
        `
        SELECT e.*,
          (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
        FROM events e WHERE e.id = ?
      `,
      )
      .get(eventId) as DbEvent | undefined;

    res.json({
      message: 'Registration cancelled.',
      event: updated ? formatEvent(updated, getRegisteredEventIds(user.id)) : null,
    });
  });

  app.get('/api/registrations/mine', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to view your registrations.' });
      return;
    }

    const rows = db
      .prepare(
        `
        SELECT e.*,
          r.team_name,
          r.created_at AS registered_at,
          (SELECT COUNT(*) FROM registrations r2 WHERE r2.event_id = e.id) AS registered_count
        FROM registrations r
        JOIN events e ON e.id = r.event_id
        WHERE r.user_id = ?
        ORDER BY r.created_at DESC
      `,
      )
      .all(user.id) as Array<DbEvent & { team_name: string; registered_at: string }>;

    const registeredIds = new Set(rows.map((r) => r.id));
    res.json({
      registrations: rows.map((row) => ({
        ...formatEvent(row, registeredIds),
        teamName: row.team_name,
        registeredAt: row.registered_at,
      })),
    });
  });

  // ============================================
  // CONTACT ROUTE (Real DB persistence)
  // ============================================
  app.post('/api/contact', (req: Request, res: Response) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const message = String(req.body?.message ?? '').trim();

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2 to 80 characters).' });
      return;
    }
    if (!EMAIL_REGEX.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (message.length < 5 || message.length > 1500) {
      res.status(400).json({ error: 'Please write a message between 5 and 1500 characters.' });
      return;
    }

    const info = db
      .prepare('INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)')
      .run(name, email, message);

    res.status(201).json({
      id: Number(info.lastInsertRowid),
      message: `Thanks, ${name}! Your message (#${info.lastInsertRowid}) has been saved to DevDock.`,
    });
  });

  // ============================================
  // TEMPLE RUN LEADERBOARD ROUTES
  // ============================================
  app.get('/api/scores', (_req: Request, res: Response) => {
    const rows = db
      .prepare(
        `
        SELECT id, player_name, distance, coins, score, created_at
        FROM runner_scores
        ORDER BY score DESC, created_at ASC
        LIMIT 8
      `,
      )
      .all() as Array<{
      id: number;
      player_name: string;
      distance: number;
      coins: number;
      score: number;
      created_at: string;
    }>;

    res.json({
      scores: rows.map((r) => ({
        id: r.id,
        playerName: r.player_name,
        distance: r.distance,
        coins: r.coins,
        score: r.score,
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/scores', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    const rawName = user ? user.fullName : String(req.body?.playerName ?? '').trim();
    const playerName = rawName.slice(0, 40) || 'Temple Explorer';
    const distance = Math.max(0, Math.min(100000, Math.round(Number(req.body?.distance ?? 0))));
    const coins = Math.max(0, Math.min(5000, Math.round(Number(req.body?.coins ?? 0))));
    const computedScore = distance + coins * 20;

    if (computedScore < 20) {
      res.status(400).json({ error: 'Run a little farther to post a score.' });
      return;
    }

    const info = db
      .prepare('INSERT INTO runner_scores (user_id, player_name, distance, coins, score) VALUES (?, ?, ?, ?, ?)')
      .run(user?.id ?? null, playerName, distance, coins, computedScore);

    res.status(201).json({
      id: Number(info.lastInsertRowid),
      playerName,
      distance,
      coins,
      score: computedScore,
    });
  });

  // Clean JSON 404 & error handler for /api/*
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    res.status(500).json({ error: 'Internal server error.' });
  });

  // ============================================
  // VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD)
  // ============================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT ?? 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DevDock Temple Run server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DevDock server:', err);
  process.exit(1);
});
