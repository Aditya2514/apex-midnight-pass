import type { GarageResponse,
  ArchiveResponse,
  BuildRequest,
  BuildResponse,
  CommunityResponse,
  LikeResponse,
  RivalResponse,
  RunResponse,
  SimpleResponse,
  SplashResponse,
  StateResponse,
  TrackResponse,
} from '../../shared/api';

const get = async <T,>(path: string): Promise<T> => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const data: T = await res.json();
  return data;
};

const post = async <T,>(path: string, body: unknown): Promise<T> => {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data: T = await res.json();
  return data;
};

export const api = {
  splash: () => get<SplashResponse>('/api/splash'),
  state: () => get<StateResponse>('/api/state'),
  track: (key: string) => get<TrackResponse>(`/api/track?key=${encodeURIComponent(key)}`),
  run: (key: string, line: number[]) => post<RunResponse>('/api/run', { key, line }),
  archive: () => get<ArchiveResponse>('/api/archive'),
  community: () => get<CommunityResponse>('/api/community'),
  build: (req: BuildRequest) => post<BuildResponse>('/api/community/build', req),
  like: (id: string) => post<LikeResponse>('/api/community/like', { id }),
  buy: (id: string) => post<GarageResponse>('/api/garage/buy', { id }),
  equip: (id: string) => post<GarageResponse>('/api/garage/equip', { id }),
  rival: (key: string, username: string) =>
    get<RivalResponse>(`/api/rival?key=${encodeURIComponent(key)}&user=${encodeURIComponent(username)}`),
  flair: (on: boolean) => post<SimpleResponse>('/api/flair', { on }),
  comment: (key: string) => post<SimpleResponse>('/api/comment', { key }),
};

export const prettyDay = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** localStorage can be missing or throw inside some web views. */
export const store = {
  get: (k: string): string | null => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
};
