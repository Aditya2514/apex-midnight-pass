import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CARS,
  decodeLine,
  encodeLine,
  fitLine,
  fmtTime,
  medalFor,
  quantize,
  runLine,
} from '../../shared/apex';
import type { Pt, RunResult } from '../../shared/apex';
import type {
  BoardStats,
  MyDay,
  RunResponse,
  Streak,
  TrackView,
  Unlock,
} from '../../shared/api';
import { profileRun, trackFromView } from '../../shared/views';
import { RaceRenderer, TIERS, tierTarget } from '../race/renderer';
import type { Ghost, LineState, Target } from '../race/renderer';
import { buildScenery } from '../race/world';
import { unlockAudio } from '../race/audio';
import {
  ConditionsPills,
  MEDAL_NAME,
  MedalBadge,
  MedalLadder,
  Tries,
} from '../components/Bits';
import { IconForward, IconTrash, IconUndo } from '../components/Icons';
import { Telemetry, cornerLosses } from './Telemetry';
import { store } from '../lib/api';

export type RivalPick = {
  username: string;
  time: number;
  line: number[];
} | null;

type Props = {
  track: TrackView;
  me: MyDay;
  stats: BoardStats;
  streak: Streak;
  unlock: Unlock | null;
  loggedIn: boolean;
  canComment: boolean;
  rival: RivalPick;
  onRivalDone: () => void;
  submit: (line: number[]) => Promise<RunResponse | null>;
  /** Told when a race starts and ends playing (the tab bar locks meanwhile). */
  onRacing?: (racing: boolean) => void;
  /** Open the Scores tab (to pick a rival). */
  onScores?: () => void;
  onComment: () => void;
  onFlair: (on: boolean) => void;
  onLogin: () => void;
  onTracks: () => void;
  /** Equipped cosmetic livery for your car. */
  livery: string;
  /** Open the garage (coins and liveries). */
  onGarage?: (() => void) | undefined;
};

const GHOST_COLORS = ['#c9a7ff', '#7ef0c0', '#ff9ec7'];

export const Race = (p: Props) => {
  const { track } = p;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendRef = useRef<RaceRenderer | null>(null);
  const liveryRef = useRef(p.livery);
  useEffect(() => {
    liveryRef.current = p.livery;
    if (rendRef.current) rendRef.current.livery = p.livery;
  }, [p.livery]);
  const trackObj = useMemo(() => trackFromView(track), [track]);
  const scenery = useMemo(
    () => buildScenery(trackObj, track.conditions.wet, track.key),
    [trackObj, track]
  );
  const reference = useMemo(() => profileRun(track.engineer), [track]);
  const engineerRun = useMemo(() => {
    if (!p.unlock) return null;
    const pts = decodeLine(p.unlock.engineerLine);
    return pts ? runLine(trackObj, pts, track.conditions) : null;
  }, [p.unlock, trackObj, track]);
  const ghosts = useMemo<Ghost[]>(() => {
    if (!p.unlock) return [];
    const out: Ghost[] = [];
    if (engineerRun)
      out.push({ name: 'Engineer', run: engineerRun, color: '#ffd75a' });
    p.unlock.ghosts.slice(0, 3).forEach((g, i) => {
      const pts = decodeLine(g.line);
      const r = pts ? runLine(trackObj, pts, track.conditions) : null;
      if (r?.ok)
        out.push({
          name: `u/${g.username}`,
          run: r,
          color: GHOST_COLORS[i] ?? '#ccc',
        });
    });
    return out;
  }, [p.unlock, engineerRun, trackObj, track]);

  // The header shows the player as they were before this race, so the result is not spoiled
  // by the server answering while the start lights are still red.
  const [shownMe, setShownMe] = useState(p.me);
  const [line, setLine] = useState<LineState>({
    points: 0,
    complete: false,
    offAt: -1,
    hint: null,
    canUndo: false,
  });
  const [phase, setPhase] = useState<'plan' | 'running' | 'result'>('plan');
  const [speed, setSpeedState] = useState(1);
  const [skipping, setSkipping] = useState(false);
  const pickSpeed = (n: number) => {
    rendRef.current?.setSpeed(n);
    setSpeedState(n);
    setSkipping(false);
  };
  /** One race at a time: a double tap on GO / Replay / a duel must not start two runs (or spend two tries). */
  const runLock = useRef(false);
  useEffect(() => {
    if (phase !== 'running') runLock.current = false;
  }, [phase]);
  if (phase !== 'running' && shownMe !== p.me) setShownMe(p.me);
  useEffect(() => {
    p.onRacing?.(phase === 'running');
    return () => p.onRacing?.(false);
  }, [phase, p]);
  const [last, setLast] = useState<{
    run: RunResult;
    resp: RunResponse | null;
    practice: boolean;
    /** Set for a rival duel: who you raced and their run. */
    vs?: { name: string; run: RunResult };
    /** This run was the 5th try: the Engineer's line and ghosts just unlocked. */
    justUnlocked?: boolean;
  } | null>(null);
  const [bestRun, setBestRun] = useState<RunResult | null>(null);
  const [pending, setPending] = useState<Promise<RunResponse | null> | null>(
    null
  );
  const [resp, setResp] = useState<RunResponse | null>(null);
  const lineKey = `apex.line.${track.key}`;

  // Renderer lifecycle
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const r = new RaceRenderer(cv, scenery, track.conditions.car);
    r.livery = liveryRef.current;
    r.onLine = setLine;
    rendRef.current = r;
    // Restore the line you were working on.
    const saved = store.get(lineKey);
    if (saved) {
      try {
        const pts = decodeLine(JSON.parse(saved));
        if (pts) r.setLine(pts);
      } catch {
        /* ignore */
      }
    }
    return () => {
      r.destroy();
      rendRef.current = null;
    };
  }, [scenery, track.conditions.car, lineKey]);

  // Remember the line as you draw it.
  useEffect(() => {
    const r = rendRef.current;
    if (!r || phase !== 'plan') return;
    const pts = r.getLine();
    if (pts.length > 1)
      store.set(lineKey, JSON.stringify(encodeLine(quantize(pts))));
  }, [line, phase, lineKey]);

  const tryingOut = p.me.practice || p.me.tries >= p.me.maxTries;

  /**
   * Who the live gap races against: the next medal you have not won yet (so
   * the number is close enough to fight for), then your own best.
   */
  const pickTarget = useCallback((): Target => {
    const eng = track.engineer.time;
    const bestTime = Math.min(p.me.best ?? Infinity, bestRun?.ok ? bestRun.time : Infinity);
    const cur = Number.isFinite(bestTime) ? medalFor(bestTime, eng) : null;
    const idx = cur && cur !== 'finish' ? TIERS.indexOf(cur) : -1;
    const next = TIERS[idx + 1];
    if (next) return tierTarget(next, eng);
    return bestRun?.ok ? { label: 'your best', color: '#9fb4c8', run: bestRun, engineer: eng } : tierTarget('apex', eng);
  }, [p.me.best, bestRun, track]);

  /** Your best line on this track: this session's best run, else the best line saved on this device. */
  const bestKey = `apex.bestline.${track.key}`;
  const savedBest = useCallback((): RunResult | null => {
    if (bestRun?.ok) return bestRun;
    try {
      const saved = JSON.parse(store.get(bestKey) ?? 'null') as { line: number[] } | null;
      const pts = saved ? decodeLine(saved.line) : null;
      const run = pts ? runLine(trackObj, pts, track.conditions) : null;
      return run?.ok ? run : null;
    } catch {
      return null;
    }
  }, [bestRun, bestKey, trackObj, track]);

  const go = useCallback(() => {
    const r = rendRef.current;
    if (!r || runLock.current) return;
    runLock.current = true;
    unlockAudio();
    const raw = fitLine(r.getLine());
    const run = runLine(trackObj, raw, track.conditions);
    const practice = tryingOut;
    const promise = practice
      ? Promise.resolve(null)
      : p.submit(encodeLine(raw));
    setPending(promise);
    setResp(null);
    promise.then(setResp).catch(() => setResp(null));
    const runGhosts: Ghost[] = [...ghosts];
    if (bestRun && bestRun.ok)
      runGhosts.unshift({ name: 'Your best', run: bestRun, color: '#9fb4c8' });
    setPhase('running');
    setSkipping(false);
    const wasLocked = !p.unlock;
    r.startRun(
      run,
      runGhosts,
      engineerRun ?? reference,
      () => {
        setLast({ run, resp: null, practice, justUnlocked: wasLocked && !practice });
        if (run.ok && (!bestRun || run.time < bestRun.time)) setBestRun(run);
        // Keep the best line on this device too, for rival races later
        try {
          const prev = JSON.parse(store.get(bestKey) ?? 'null') as { time: number } | null;
          if (run.ok && (!prev || run.time < prev.time)) store.set(bestKey, JSON.stringify({ time: run.time, line: encodeLine(raw) }));
        } catch {
          /* storage unavailable */
        }
        setPhase('result');
      },
      pickTarget()
    );
  }, [
    trackObj,
    track,
    tryingOut,
    p,
    ghosts,
    bestRun,
    engineerRun,
    reference,
    pickTarget,
  ]);

  // Rival race: replay your best line against a chosen player's best.
  useEffect(() => {
    if (!p.rival) return;
    const r = rendRef.current;
    if (!r) return;
    const pts = decodeLine(p.rival.line);
    const rivalRun = pts ? runLine(trackObj, pts, track.conditions) : null;
    // Your best line races theirs (falling back to the line on screen)
    const mine =
      savedBest() ??
      (() => {
        const cur = r.getLine();
        return cur.length > 1
          ? runLine(trackObj, quantize(cur), track.conditions)
          : null;
      })();
    const name = `u/${p.rival.username}`;
    p.onRivalDone();
    if (!rivalRun || !mine || runLock.current) return;
    runLock.current = true;
    setPhase('running');
    setSkipping(false);
    const duel: Target = { label: name, color: '#ff9ec7', run: rivalRun, duel: true, engineer: track.engineer.time };
    r.startRun(
      mine,
      [{ name, run: rivalRun, color: '#ff9ec7' }],
      rivalRun,
      () => {
        setLast({ run: mine, resp: null, practice: true, vs: { name, run: rivalRun } });
        setPhase('result');
      },
      duel
    );
  }, [p, trackObj, track, savedBest]);

  const backToPlan = (clear: boolean) => {
    const r = rendRef.current;
    if (!r) return;
    if (clear) {
      r.clearLine();
      store.set(lineKey, '');
    }
    r.showPlan();
    setPhase('plan');
  };

  const replay = () => {
    const r = rendRef.current;
    if (!r || !last || runLock.current) return;
    runLock.current = true;
    setPhase('running');
    setSkipping(false);
    const vs = last.vs;
    r.startRun(
      last.run,
      vs ? [{ name: vs.name, run: vs.run, color: '#ff9ec7' }] : ghosts,
      vs ? vs.run : engineerRun ?? reference,
      () => setPhase('result'),
      vs ? { label: vs.name, color: '#ff9ec7', run: vs.run, duel: true, engineer: track.engineer.time } : pickTarget()
    );
    r.startNow(); // a replay needs no countdown
  };

  const engTime = track.engineer.time;
  const hint = (() => {
    if (line.hint === 'start')
      return { text: 'Start your line at the green START light', tone: 'warn' };
    if (line.hint === 'edit')
      return { text: 'Drag your line to bend it, or touch its end', tone: '' };
    if (line.points < 2)
      return { text: 'Draw from START to the FINISH flag', tone: '' };
    if (line.offAt >= 0)
      return {
        text: 'Off the road at the pink mark: drag it back on',
        tone: 'warn',
      };
    if (!line.complete)
      return { text: 'Touch the glowing end to carry on', tone: '' };
    return {
      text: tryingOut
        ? 'Practice run: not recorded'
        : 'Blue fast, red slow · drag to bend, or GO',
      tone: 'ok',
    };
  })();

  return (
    <div className="h-full flex flex-col" style={{ position: 'relative' }}>
      {/* Header strip */}
      <div className="flex items-center gap-2 px-3 pt-2 pb-1.5 flex-wrap">
        <span className="font-black italic text-[15px] truncate">
          {track.kind === 'daily' ? `No. ${track.number} · ` : ''}
          {track.name}
        </span>
        <ConditionsPills c={track.conditions} />
        <span className="ml-auto flex items-center gap-2">
          {shownMe.practice ? (
            <span className="pill">Practice</span>
          ) : (
            <Tries used={shownMe.tries} max={shownMe.maxTries} />
          )}
        </span>
      </div>
      <div
        className="flex items-center gap-3 px-3 pb-2 text-[12px] whitespace-nowrap overflow-hidden h-[26px]" /* fixed height: the map must not move between tries */
        style={{ color: 'var(--muted)' }}
      >
        <span className="whitespace-nowrap">
          Engineer{' '}
          <b className="mono" style={{ color: 'var(--gold)' }}>
            {fmtTime(engTime)}
          </b>
        </span>
        {shownMe.best !== null && (
          <span className="flex items-center gap-1 whitespace-nowrap">
            Best <MedalBadge medal={shownMe.bestMedal} size={14} />
            <b className="mono" style={{ color: 'var(--text)' }}>
              {fmtTime(shownMe.best)}
            </b>
          </span>
        )}
        {shownMe.best === null && (
          <span className="ml-auto truncate">
            {CARS[track.conditions.car].blurb.split('.')[0]}.
          </span>
        )}
      </div>

      {/* Canvas */}
      <div className="flex-1 relative min-h-0">
        <canvas
          ref={canvasRef}
          className="race"
          aria-label="Race track. Draw your racing line from start to finish."
        />
        {phase === 'plan' && (
          <div className={`hint-bar ${hint.tone}`}>{hint.text}</div>
        )}
      </div>

      {/* Controls */}
      <div
        className="flex items-center gap-2 px-3 py-2.5"
        style={{ borderTop: '1px solid var(--line)' }}
      >
        {phase === 'running' ? (
          <div className="speed-bar" role="group" aria-label="Playback speed">
            {[1, 2, 4].map((n) => (
              <button
                key={n}
                type="button"
                className={`speed-btn${speed === n && !skipping ? ' on' : ''}`}
                aria-pressed={speed === n && !skipping}
                onClick={() => pickSpeed(n)}
              >
                {n}×
              </button>
            ))}
            <button
              type="button"
              className={`speed-btn speed-skip${skipping ? ' on' : ''}`}
              aria-pressed={skipping}
              aria-label="Skip to the finish"
              onClick={() => {
                rendRef.current?.skipRun();
                setSkipping(true);
              }}
            >
              <IconForward /> Skip
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => backToPlan(true)}
              disabled={line.points < 2 || phase !== 'plan'}
              aria-label="Clear line"
            >
              <IconTrash />
            </button>
            {phase === 'plan' && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => rendRef.current?.undo()}
                disabled={!line.canUndo}
                aria-label="Undo"
              >
                <IconUndo />
              </button>
            )}
            {phase === 'result' && (
              <button
                type="button"
                className="btn btn-ghost flex-1"
                onClick={() => backToPlan(false)}
              >
                Edit line
              </button>
            )}
            {phase === 'plan' && (
              <button
                type="button"
                className={`btn btn-go flex-1${!tryingOut && p.me.tries + 1 === p.me.maxTries ? ' btn-final' : ''}`}
                onClick={go}
                disabled={!line.complete}
              >
                {tryingOut
                  ? 'PRACTICE RUN'
                  : p.me.tries + 1 === p.me.maxTries
                    ? 'FINAL TRY · make it count'
                    : `GO · try ${Math.min(p.me.tries + 1, p.me.maxTries)} of ${p.me.maxTries}`}
              </button>
            )}
          </>
        )}
      </div>

      {phase === 'result' && last && (
        <ResultSheet
          {...p}
          run={last.run}
          practice={last.practice}
          vs={last.vs ?? null}
          justUnlocked={Boolean(last.justUnlocked)}
          resp={resp}
          waiting={pending !== null && resp === null && !last.practice}
          scenery={scenery}
          engineerTime={engTime}
          bestRun={bestRun && bestRun !== last.run ? bestRun : null}
          onEdit={() => backToPlan(false)}
          onNew={() => backToPlan(true)}
          onReplay={replay}
        />
      )}
    </div>
  );
};

/**
 * One concrete tip for the corner that cost the most. Several phrasings per
 * situation, rotated by corner and try, so each result teaches something new.
 */
const coachLine = (w: { label: string; dips: number; engMin: number; yourMin: number }, tries: number): string => {
  const pick = (opts: string[]) => opts[(tries + w.label.charCodeAt(w.label.length - 1)) % opts.length] as string;
  if (w.dips >= 3)
    return `Your line weaves through it: the car braked ${w.dips} times. One smooth sweep is faster; drag the line to straighten it.`;
  const more = Math.round(w.engMin - w.yourMin);
  if (more > 3)
    return pick([
      `The Engineer carried ${more} km/h more through it: go in wider and open the corner up.`,
      `${more} km/h slower than the Engineer at the apex: start the turn from the outside edge so the arc is gentler.`,
      `Too tight: you scrubbed ${more} km/h. Use the full width: outside, inside, outside.`,
      `A rounder line keeps ${more} km/h more speed here. Turn in a car-length earlier and later apex.`,
    ]);
  const less = Math.round(w.yourMin - w.engMin);
  if (less > 3)
    return pick([
      `You were ${less} km/h faster mid-corner but lost the exit: apex later so you can accelerate sooner.`,
      `Too hot in: ${less} km/h over the Engineer at the apex, then a slow exit. Brake a touch earlier and straighten the exit.`,
      `Carrying ${less} km/h too much into it costs you on the way out. Aim the apex past the corner's middle.`,
    ]);
  return pick([
    'Similar corner speed: your line through it is longer. Clip the inside closer.',
    'Same speed as the Engineer, more distance: cut closer to the inside kerb.',
    'You lose it on distance, not speed: shave the inside of this corner.',
  ]);
};

const ResultSheet = (
  p: Props & {
    run: RunResult;
    practice: boolean;
    justUnlocked: boolean;
    vs: { name: string; run: RunResult } | null;
    resp: RunResponse | null;
    waiting: boolean;
    scenery: ReturnType<typeof buildScenery>;
    engineerTime: number;
    bestRun: RunResult | null;
    onEdit: () => void;
    onNew: () => void;
    onReplay: () => void;
  }
) => {
  const [open, setOpen] = useState(true);
  const { run } = p;
  const losses = useMemo(
    () => cornerLosses(run, p.track.engineer, p.scenery.corners),
    [run, p.track, p.scenery]
  );
  const worst = losses.reduce<(typeof losses)[number] | null>(
    (w, c) => (!w || c.loss > w.loss ? c : w),
    null
  );
  const crashCorner = !run.ok
    ? p.scenery.corners.find((c) => {
        const s = run.progress[run.progress.length - 1] ?? 0;
        return s >= c.from - 30 && s <= c.to + 30;
      })
    : undefined;
  const medal = run.ok ? medalFor(run.time, p.engineerTime) : null;
  const me = p.resp?.me ?? p.me;
  const left = me.maxTries - me.tries;
  const unlockedNow = Boolean(p.resp?.unlock) && p.justUnlocked;
  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-go"
        style={{ position: 'absolute', right: 12, bottom: 70, zIndex: 30 }}
        onClick={() => setOpen(true)}
      >
        Result
      </button>
    );
  }
  return (
    <div
      className="sheet-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Run result"
    >
      <div className="sheet">
        {p.vs && (() => {
          const mine = p.run.ok ? p.run.time : Infinity;
          const theirs = p.vs.run.ok ? p.vs.run.time : Infinity;
          const win = mine < theirs;
          const margin = Number.isFinite(mine) && Number.isFinite(theirs) ? Math.abs(mine - theirs).toFixed(3) : null;
          return (
            <div className={`duel-verdict ${win ? 'win' : 'lose'}`}>
              {win ? 'YOU WIN' : `${p.vs.name} WINS`}
              {margin && <small> by {margin}s</small>}
            </div>
          );
        })()}
        <div className="flex items-start gap-3">
          <div
            className={`medal-reveal reveal-${run.ok ? (medal ?? 'finish') : 'crash'}`}
          >
            <MedalBadge medal={medal ?? 'finish'} size={44} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {run.ok && medal && medal !== 'finish' && (
                <span className={`medal-tag tag-${medal}`}>
                  {MEDAL_NAME[medal]}!
                </span>
              )}
              <span className="eyebrow">
                {p.practice
                  ? 'Practice run · not recorded'
                  : run.ok
                    ? medal === 'finish'
                      ? 'Finished'
                      : 'medal run'
                    : 'Crashed'}
              </span>
            </div>
            {run.ok ? (
              <>
                <div className="mono text-[34px] font-black leading-none mt-1 slam">
                  {fmtTime(run.time)}
                </div>
                <div
                  className="mono text-[13px] mt-1"
                  style={{
                    color:
                      run.time <= p.engineerTime
                        ? 'var(--green)'
                        : 'var(--muted)',
                  }}
                >
                  {run.time <= p.engineerTime ? '−' : '+'}
                  {Math.abs(run.time - p.engineerTime).toFixed(3)} vs Engineer
                  {run.time < p.engineerTime && ' · you beat the Engineer!'}
                </div>
              </>
            ) : (
              <div
                className="text-[22px] font-black mt-1"
                style={{ color: 'var(--red)' }}
              >
                Off the road{crashCorner ? ` at ${crashCorner.label}` : ''}
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setOpen(false)}
            aria-label="Hide result"
          >
            Hide
          </button>
        </div>

        {/* Server confirmation */}
        {!p.practice && (
          <div className="flex items-center gap-2 mt-3 text-[13px]">
            {p.waiting ? (
              <span style={{ color: 'var(--muted)' }}>Saving your run…</span>
            ) : p.resp?.accepted ? (
              <>
                {p.resp.improved && (
                  <span className="pill" style={{ color: 'var(--green)' }}>
                    New best
                  </span>
                )}
                {p.resp.stats.myRank && (
                  <span>
                    your best: <b>#{p.resp.stats.myRank}</b> of {p.resp.stats.racers}
                  </span>
                )}
                <span className="ml-auto flex items-center gap-2">
                  <Tries used={me.tries} max={me.maxTries} />
                </span>
              </>
            ) : p.resp ? (
              <span style={{ color: 'var(--red)' }}>
                {p.resp.reason ?? 'Not saved'}
              </span>
            ) : !p.loggedIn ? (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={p.onLogin}
              >
                Log in to save your times
              </button>
            ) : null}
          </div>
        )}

        {p.resp?.reward && !p.practice && (
          <div className="coin-reward panel p-3 mt-3" role="status">
            <div className="flex items-center gap-2">
              <span className="coin-pop mono">+{p.resp.reward.total}</span>
              <span className="coin-icon" aria-hidden="true">🪙</span>
              <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                {p.resp.reward.items.map((i) => `${i.label} +${i.coins}`).join(' · ')}
              </span>
            </div>
            {p.onGarage && p.resp.wallet && (
              <button type="button" className="btn btn-quiet w-full mt-2" onClick={p.onGarage}>
                Spend it in the garage →
              </button>
            )}
          </div>
        )}

        {unlockedNow && (
          <div
            className="panel p-3 mt-3 text-[13px]"
            style={{ borderColor: 'rgba(255,215,90,0.5)' }}
          >
            <div className="duel-verdict win" style={{ background: 'var(--gold)', fontSize: 18 }}>
              DAY DONE · {p.resp?.stats.myRank ? `#${p.resp.stats.myRank} of ${p.resp.stats.racers}` : 'all 5 tries used'}
            </div>
            <b style={{ color: 'var(--gold)' }}>Unlocked:</b> the Engineer&apos;s line (gold dashes on the map) and the top 3 ghosts. Every run from now on is
            practice, so experiment freely, or race a rival&apos;s line head to head.
            {p.onScores && (
              <button type="button" className="btn btn-go w-full mt-2" onClick={p.onScores}>
                Race a rival →
              </button>
            )}
          </div>
        )}

        {/* Coaching */}
        {worst && worst.loss > 0.05 && (
          <div className="panel p-3 mt-3 text-[13px]">
            <b>{worst.label}</b> cost you{' '}
            <b className="mono" style={{ color: 'var(--red)' }}>
              {worst.loss.toFixed(2)}s
            </b>
            .{' '}
            {coachLine(worst, p.me.tries)}
          </div>
        )}
        <div className="mt-3">
          <Telemetry
            you={run}
            eng={p.track.engineer}
            best={p.bestRun}
            corners={p.scenery.corners}
            length={p.scenery.track.length}
            focus={worst?.label ?? null}
          />
        </div>
        <div className="mt-3">
          <div className="eyebrow mb-1.5">Medal targets</div>
          <MedalLadder engineer={p.engineerTime} />
        </div>

        <div className="flex flex-col gap-2 mt-4">
          <button
            type="button"
            className="btn btn-go w-full"
            onClick={p.onEdit}
          >
            {p.practice || left <= 0
              ? 'Edit line · practice'
              : `Edit line · ${left} ${left === 1 ? 'try' : 'tries'} left`}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-ghost" onClick={p.onNew}>
              New line
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={p.onReplay}
            >
              Replay
            </button>
          </div>
          {!p.practice && p.resp?.accepted && p.loggedIn && (
            <div className="grid grid-cols-2 gap-2">
              {p.canComment && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={p.onComment}
                >
                  Post to comments
                </button>
              )}
              {p.track.kind === 'daily' && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => p.onFlair(!p.streak.flairOn)}
                >
                  {p.streak.flairOn
                    ? 'Remove streak badge'
                    : `Show my ${p.resp.streak.current}-day streak by my name`}
                </button>
              )}
            </div>
          )}
          <button type="button" className="btn btn-quiet" onClick={p.onTracks}>
            Build a track for tomorrow →
          </button>
        </div>
      </div>
    </div>
  );
};

export const lineFromStore = (key: string): Pt[] | null => {
  const saved = store.get(`apex.line.${key}`);
  if (!saved) return null;
  try {
    return decodeLine(JSON.parse(saved));
  } catch {
    return null;
  }
};
