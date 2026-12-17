import type { DevEvent, EventCategory, EventMode, PlatformStats, ScoreEntry, User } from './types';

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      typeof payload.error === 'string' ? payload.error : 'Request failed. Please try again.',
      response.status,
    );
  }
  return payload as T;
}

export const api = {
  async signup(body: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ token: string; user: User; registeredEventIds: number[] }> {
    return requestJson('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async login(body: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: User; registeredEventIds: number[] }> {
    return requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async logout(token: string): Promise<{ ok: boolean }> {
    return requestJson('/api/auth/logout', { method: 'POST' }, token);
  },

  async getEvents(
    params: { search?: string; category?: string; mode?: string },
    token?: string | null,
  ): Promise<{ events: DevEvent[]; stats: PlatformStats }> {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.category && params.category !== 'all') query.set('category', params.category);
    if (params.mode && params.mode !== 'all') query.set('mode', params.mode);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return requestJson(`/api/events${suffix}`, { method: 'GET' }, token);
  },

  async createEvent(
    body: {
      title: string;
      category: EventCategory;
      mode: EventMode;
      location: string;
      eventDate: string;
      description: string;
      prizePool: string;
      capacity: number;
    },
    token: string,
  ): Promise<{ event: DevEvent }> {
    return requestJson(
      '/api/events',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      token,
    );
  },

  async registerEvent(
    eventId: number,
    teamName: string,
    token: string,
  ): Promise<{ message: string; event: DevEvent }> {
    return requestJson(
      `/api/events/${eventId}/register`,
      {
        method: 'POST',
        body: JSON.stringify({ teamName }),
      },
      token,
    );
  },

  async cancelRegistration(
    eventId: number,
    token: string,
  ): Promise<{ message: string; event: DevEvent | null }> {
    return requestJson(`/api/events/${eventId}/register`, { method: 'DELETE' }, token);
  },

  async getMyRegistrations(token: string): Promise<{ registrations: DevEvent[] }> {
    return requestJson('/api/registrations/mine', { method: 'GET' }, token);
  },

  async submitContact(body: {
    name: string;
    email: string;
    message: string;
  }): Promise<{ id: number; message: string }> {
    return requestJson('/api/contact', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getScores(): Promise<{ scores: ScoreEntry[] }> {
    return requestJson('/api/scores', { method: 'GET' });
  },

  async postScore(
    body: { playerName: string; distance: number; coins: number },
    token?: string | null,
  ): Promise<ScoreEntry> {
    return requestJson(
      '/api/scores',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      token,
    );
  },
};
