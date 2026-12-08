import { useCallback, useEffect, useRef, useState } from 'react';
import { context, showLoginPrompt, showToast } from '@devvit/web/client';
import { Garage } from './components/Garage';
import type { ArchiveResponse, BoardStats, CommunityResponse, MyDay, RunResponse, StateResponse, Streak, TrackView, Unlock, Wallet } from '../shared/api';
import { api, store } from './lib/api';
import { Race } from './screens/Race';
import type { RivalPick } from './screens/Race';
import { Scores, Tracks, Week } from './screens/Lists';
import { Builder } from './screens/Builder';
import { IconBack, IconCalendar, IconFlag, IconHelp, IconRoad, IconSound, IconTrophy } from './components/Icons';
import { isMuted, setMuted } from './race/audio';

type Tab = 'race' | 'scores' | 'tracks' | 'week';

type Current = { track: TrackView; me: MyDay; stats: BoardStats; unlock: Unlock | null };

const safeUserId = (): string | undefined => {
  try {
    return context.userId;
  } catch {
    return undefined;
  }
};

const toast = (msg: string) => {
  try {
    showToast(msg);
  } catch {
    console.log(msg);
  }
};

const HOWTO_KEY = 'apex.howto.v1';

const HowTo = ({ onClose }: { onClose: () => void }) => (
  <div className="sheet-overlay" role="dialog" aria-modal="true" aria-label="How to play" onClick={onClose}>
    <div className="sheet" onClick={(e) => e.stopPropagation()}>
      <div className="wordmark text-3xl mb-1">
        <b>APEX</b>
        <small>Midnight Pass</small>
      </div>
      <p className="text-sm mt-2 mb-3" style={{ color: 'var(--muted)' }}>
        Draw a racing line. Real physics drives it. Beat the Engineer.
      </p>
      <ol className="flex flex-col gap-2.5 text-sm m-0 p-0" style={{ listStyle: 'none' }}>
        {[
          ['1', 'Draw', 'from the green START to the FINISH flag. Lift anytime, drag your line to bend it.'],
          ['2', 'Watch', 'the car take every corner as fast as its tyres allow. Cut across the grass and the run is refused.'],
          ['3', 'Chase medals', 'Bronze, Silver, Gold, then Apex: within 1.5% of the Engineer.'],
          ['4', 'Five tries a day', 'Your best counts. After try 5 the Engineer’s line and the top ghosts unlock.'],
        ].map(([n, h, b]) => (
          <li key={h} className="flex gap-3">
            <span className="mono font-black text-lg" style={{ color: 'var(--amber)', minWidth: 22 }}>
              {n}
            </span>
            <span>
              <b>{h}</b> <span style={{ color: 'var(--muted)' }}>{b}</span>
            </span>
          </li>
        ))}
      </ol>
      <details className="text-[13px] mt-3" style={{ color: 'var(--muted)' }}>
        <summary style={{ cursor: 'pointer', color: 'var(--text)' }}>More tips</summary>
        <p className="mt-2">
          Drift wide and your line rides the edge instead of crashing. The AHEAD window shows the road under your finger. Once you lift, the line is coloured by speed: blue fast, red slow.
        </p>
        <p className="mt-2">
          While you race: the <b>GRIP</b> circle shows your tyres at work (red = on the limit), the mini-map shows where you are, and the gap shows how you compare with the next medal.
        </p>
        <p className="mt-2">
          <b>🪙 Coins:</b> today&apos;s race pays for your first finish, your streak and each new medal. Spend them in the garage (tap the coin count) on 18 different cars. Looks only: every car drives like today's race car.
        </p>
        <p className="mt-2">Racing tip: wide on entry, clip the inside (the apex), wide on exit.</p>
      </details>
      <div className="sticky-cta">
        <button type="button" className="btn btn-go w-full" onClick={onClose}>
          Start your engine
        </button>
      </div>
    </div>
  </div>
);

export const App = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [homeKey, setHomeKey] = useState('');
  const [current, setCurrent] = useState<Current | null>(null);
  const [streak, setStreak] = useState<Streak>({ current: 0, best: 0, days: 0, flairOn: false });
  const [tab, setTab] = useState<Tab>('race');
  /** True while a race is playing: switching tabs then would unmount it and lose the result. */
  const [racing, setRacing] = useState(false);
  const [building, setBuilding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [archive, setArchive] = useState<ArchiveResponse | null>(null);
  const [community, setCommunity] = useState<CommunityResponse | null>(null);
  const [howTo, setHowTo] = useState(() => store.get(HOWTO_KEY) !== '1');
  const [muted, setMutedState] = useState(isMuted);
  const [rival, setRival] = useState<RivalPick>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [garage, setGarage] = useState(false);
  /**
   * A run's new coins and streak wait until the race has finished playing, so the
   * header can't spoil the result. The server may answer before the race ends or,
   * on a slow connection with fast-forward, after it: both cases are handled.
   */
  const racingRef = useRef(false);
  const pending = useRef<{ wallet?: Wallet; streak?: Streak } | null>(null);
  const applyPending = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    if (p.wallet) setWallet(p.wallet);
    if (p.streak) setStreak(p.streak);
  }, []);
  useEffect(() => {
    racingRef.current = racing;
    if (!racing) applyPending();
  }, [racing, applyPending]);
  const loggedIn = Boolean(safeUserId());

  /**
   * Load today's race. A Reddit post has no pull-to-refresh, and a cold server can
   * fail the very first request, so retry once on our own, then offer a button.
   */
  const loadState = useCallback(() => {
    const attempt = (n: number) => {
      api
        .state()
        .then((s: StateResponse) => {
          setHomeKey(s.track.key);
          setCurrent({ track: s.track, me: s.me, stats: s.stats, unlock: s.unlock });
          setStreak(s.streak);
          setWallet(s.wallet ?? null);
          setLoading(false);
        })
        .catch((e) => {
          console.error(e);
          if (n === 0) {
            window.setTimeout(() => attempt(1), 1500);
            return;
          }
          setError('Could not load today’s race. Check your connection and try again.');
          setLoading(false);
        });
    };
    attempt(0);
  }, []);
  useEffect(() => {
    loadState();
  }, [loadState]);

  const loadCommunity = useCallback(() => {
    api.community().then(setCommunity).catch(() => toast('Could not load tracks'));
  }, []);

  useEffect(() => {
    if (tab === 'week') api.archive().then(setArchive).catch(() => undefined);
    if (tab === 'tracks') loadCommunity();
  }, [tab, loadCommunity]);

  /**
   * Run a network action once at a time: extra taps while it is in flight are
   * ignored. If it takes longer than a moment, a loading layer with `msg` covers
   * the screen (and swallows stray taps) until it finishes.
   */
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const inFlight = useRef(new Set<string>());
  const once = useCallback(async (key: string, msg: string | null, fn: () => Promise<void>) => {
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    const timer = msg ? window.setTimeout(() => setBusyMsg(msg), 200) : 0;
    try {
      await fn();
    } finally {
      window.clearTimeout(timer);
      inFlight.current.delete(key);
      if (msg) setBusyMsg(null);
    }
  }, []);

  const open = (key: string) =>
    once('open', 'Loading the race…', async () => {
      try {
        const r = await api.track(key);
        setCurrent({ track: r.track, me: r.me, stats: r.stats, unlock: r.unlock });
        setBuilding(false);
        setTab('race');
      } catch {
        toast('Could not open that race');
      }
    });

  const submit = useCallback(
    async (line: number[]): Promise<RunResponse | null> => {
      if (!current) return null;
      if (!loggedIn) return null;
      // GO pressed: the race starts playing now, even if React hasn't rendered it yet.
      racingRef.current = true;
      try {
        const r = await api.run(current.track.key, line);
        // A server error comes back as { type: 'error', message } rather than a run result.
        if (!r || typeof (r as { accepted?: unknown }).accepted !== 'boolean') {
          const msg = (r as { message?: unknown } | null)?.message;
          toast(`Run not saved: ${typeof msg === 'string' && msg ? msg : 'the server had a problem'}`);
          return null;
        }
        if (r.accepted) {
          setCurrent((c) => (c ? { ...c, me: r.me, stats: r.stats, unlock: r.unlock ?? c.unlock } : c));
        }
        pending.current = { ...(r.accepted ? { streak: r.streak } : {}), ...(r.wallet ? { wallet: r.wallet } : {}) };
        if (!racingRef.current) applyPending();
        return r;
      } catch {
        toast('Could not reach the server: run not saved');
        return null;
      }
    },
    [current, loggedIn, applyPending]
  );

  if (loading) return <LoadingScreen />;
  if (error || !current) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="wordmark text-4xl">
          <b>APEX</b>
        </div>
        <p style={{ color: 'var(--muted)' }}>{error}</p>
        {error && (
          <button type="button" className="btn btn-go" onClick={() => {
              setError(null);
              setLoading(true);
              loadState();
            }}>
            Try again
          </button>
        )}
      </div>
    );
  }

  const onHome = current.track.key === homeKey;

  return (
    <div className="h-full flex flex-col" style={{ position: 'relative' }}>
      <header className="flex items-center gap-2 px-3 pt-2.5 pb-1 min-w-0 overflow-hidden">
        {!onHome && tab === 'race' && !building ? (
          <button type="button" className="btn btn-quiet" style={{ padding: '4px 6px' }} onClick={() => void open(homeKey)} aria-label="Back to today's race">
            <IconBack />
          </button>
        ) : null}
        <div className="wordmark text-[22px] min-w-0 overflow-hidden whitespace-nowrap">
          <b>APEX</b>
          <small>Midnight Pass</small>
        </div>
        <div className="ml-auto flex items-center shrink-0">
          {loggedIn && streak.current > 0 && (
            <span className="pill mr-1 whitespace-nowrap" aria-label={`${streak.current}-day streak`} title={`${streak.current}-day streak`}>
              <span aria-hidden="true">🔥</span> {streak.current}
            </span>
          )}
          {wallet && (
            <button
              type="button"
              className="pill mr-1 whitespace-nowrap coin-pill"
              aria-label={`${wallet.coins} coins: open the garage`}
              disabled={racing}
              onClick={() => setGarage(true)}
            >
              <span aria-hidden="true">🪙</span> <span className="mono">{wallet.coins}</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-quiet"
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
          >
            <IconSound on={!muted} />
          </button>
          <button type="button" className="btn btn-quiet" aria-label="How to play" onClick={() => setHowTo(true)}>
            <IconHelp />
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex flex-col relative">
        {building ? (
          <Builder
            remaining={community?.remaining ?? 3}
            busy={busy}
            onCancel={() => setBuilding(false)}
            onPublish={async (req) => {
              setBusy(true);
              try {
                const r = await api.build(req);
                if (r.type === 'built') {
                  toast(`Published! The Engineer ran it in ${r.engineerTime.toFixed(2)}s`);
                  setBuilding(false);
                  setTab('tracks');
                  loadCommunity();
                } else toast(r.reason);
              } catch {
                toast('Could not publish right now');
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : tab === 'race' ? (
          <Race
            key={current.track.key}
            track={current.track}
            me={current.me}
            stats={current.stats}
            streak={streak}
            unlock={current.unlock}
            loggedIn={loggedIn}
            canComment={loggedIn && onHome}
            rival={rival}
            onRivalDone={() => setRival(null)}
            submit={submit}
            onRacing={setRacing}
            onScores={() => setTab('scores')}
            livery={wallet?.equipped ?? 'stock'}
            onGarage={wallet ? () => setGarage(true) : undefined}
            onLogin={() => showLoginPrompt()}
            onTracks={() => {
              setTab('tracks');
              if (loggedIn) setBuilding(true);
            }}
            onComment={() =>
              void once('comment', 'Posting your comment…', async () => {
                try {
                  const r = await api.comment(current.track.key);
                  toast(r.message);
                } catch {
                  toast('Could not post the comment');
                }
              })
            }
            onFlair={(on) =>
              void once('flair', 'Updating your flair…', async () => {
                try {
                  const r = await api.flair(on);
                  toast(r.message);
                  if (r.type === 'ok') setStreak((s) => ({ ...s, flairOn: on }));
                } catch {
                  toast('Could not change flair');
                }
              })
            }
          />
        ) : (
          <div className="flex-1 scroll">
            {tab === 'scores' && (
              <Scores
                track={current.track}
                stats={current.stats}
                streak={streak}
                loggedIn={loggedIn}
                unlocked={current.unlock !== null}
                onRival={(username) =>
                  void once('rival', 'Loading their line…', async () => {
                    try {
                      const r = await api.rival(current.track.key, username);
                      if (!r.ghost) {
                        toast('That line is not available');
                        return;
                      }
                      setRival(r.ghost);
                      setTab('race');
                    } catch {
                      toast('Could not load that line');
                    }
                  })
                }
              />
            )}
            {tab === 'week' && <Week data={archive} currentKey={current.track.key} onPlay={(k) => void open(k)} />}
            {tab === 'tracks' && (
              <Tracks
                data={community}
                onPlay={(k) => void open(k)}
                onBuild={() => (loggedIn ? setBuilding(true) : showLoginPrompt())}
                onLike={(id) => {
                  if (!loggedIn) {
                    showLoginPrompt();
                    return;
                  }
                  void once(`like:${id}`, null, async () => {
                  try {
                    const r = await api.like(id);
                    setCommunity((c) =>
                      c
                        ? {
                            ...c,
                            entries: c.entries.map((e) => (e.id === id ? { ...e, likes: r.likes, likedByMe: r.likedByMe } : e)),
                          }
                        : c
                    );
                  } catch {
                    toast('Could not like that');
                  }
                  });
                }}
              />
            )}
          </div>
        )}
        {busyMsg && (
          <div className="busy-overlay" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>{busyMsg}</span>
          </div>
        )}
      </main>

      {!building && (
        <nav className="tabbar" role="tablist" aria-label="Sections">
          {(
            [
              ['race', 'Race', IconFlag],
              ['scores', 'Scores', IconTrophy],
              ['tracks', 'Tracks', IconRoad],
              ['week', 'This week', IconCalendar],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              className="tab"
              aria-selected={tab === id}
              aria-disabled={racing && id !== tab}
              disabled={racing && id !== tab}
              title={racing && id !== tab ? 'Finish the race first (or fast-forward)' : undefined}
              onClick={() => setTab(id)}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </nav>
      )}

      {garage && wallet && current && (
        <Garage
          wallet={wallet}
          car={current.track.conditions.car}
          onClose={() => setGarage(false)}
          onBuy={async (id) => {
            try {
              const r = await api.buy(id);
              if (r.wallet) setWallet(r.wallet);
              toast(r.message);
            } catch {
              toast('Could not reach the garage');
            }
          }}
          onEquip={async (id) => {
            try {
              const r = await api.equip(id);
              if (r.wallet) setWallet(r.wallet);
              toast(r.message);
            } catch {
              toast('Could not reach the garage');
            }
          }}
        />
      )}
      {howTo && (
        <HowTo
          onClose={() => {
            store.set(HOWTO_KEY, '1');
            setHowTo(false);
          }}
        />
      )}
    </div>
  );
};

/** First load: the logo, a spinner, and a note if the connection is slow. */
const LoadingScreen = () => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="h-full flex flex-col items-center justify-center gap-4 p-6 text-center" role="status" aria-live="polite">
      <div className="wordmark text-5xl">
        <b>APEX</b>
      </div>
      <span className="spinner spinner-lg" aria-hidden="true" />
      <p style={{ color: 'var(--muted)' }}>{slow ? 'Slow connection, still loading tonight’s race…' : 'Loading tonight’s race…'}</p>
    </div>
  );
};
