import { fmtTime } from '../../shared/apex';
import type { Medal } from '../../shared/apex';
import type { ArchiveResponse, BoardStats, CommunityEntry, CommunityResponse, Streak, TrackView } from '../../shared/api';
import { ConditionsPills, MEDAL_NAME, MedalBadge, MedalLadder, TrackThumb } from '../components/Bits';
import { IconHeart } from '../components/Icons';
import { prettyDay } from '../lib/api';

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------
export const Scores = ({
  track,
  stats,
  streak,
  loggedIn,
  unlocked,
  onRival,
}: {
  track: TrackView;
  stats: BoardStats;
  streak: Streak;
  loggedIn: boolean;
  unlocked: boolean;
  onRival: (username: string) => void;
}) => (
  <div className="flex flex-col gap-4 px-4 py-4 mx-auto w-full" style={{ maxWidth: 520 }}>
    {loggedIn && (
      <div className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            [streak.current, 'day streak'],
            [streak.best, 'best streak'],
            [streak.days, 'days raced'],
          ] as const
        ).map(([v, l]) => (
          <div key={l} className="panel py-3">
            <div className="mono text-2xl font-black">{v}</div>
            <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
              {l}
            </div>
          </div>
        ))}
      </div>
    )}
    <div>
      <div className="eyebrow mb-2">Medals today · {stats.racers} racers</div>
      <div className="grid grid-cols-4 gap-2">
        {(['apex', 'gold', 'silver', 'bronze'] as Medal[]).map((m) => (
          <div key={m} className="panel py-2 flex flex-col items-center gap-1">
            <MedalBadge medal={m} size={20} />
            <span className="mono font-black">{stats.medals[m] ?? 0}</span>
            <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
              {MEDAL_NAME[m]}
            </span>
          </div>
        ))}
      </div>
    </div>
    <div>
      <div className="eyebrow mb-2">Medal targets (vs the Engineer {fmtTime(track.engineer.time)})</div>
      <MedalLadder engineer={track.engineer.time} />
    </div>
    <div>
      <div className="flex items-baseline mb-2">
        <span className="eyebrow">Fastest lines</span>
        {unlocked ? (
          <span className="ml-auto text-[11px]" style={{ color: 'var(--muted)' }}>
            Tap a racer to race their line
          </span>
        ) : (
          <span className="ml-auto text-[11px]" style={{ color: 'var(--muted)' }}>
            Use your tries to unlock rival races
          </span>
        )}
      </div>
      <div className="panel">
        {stats.top.length === 0 ? (
          <p className="p-4 text-sm m-0" style={{ color: 'var(--muted)' }}>
            No times yet. The top spot is open.
          </p>
        ) : (
          stats.top.map((r) => (
            <button
              type="button"
              key={r.rank}
              className="row w-full text-left"
              disabled={!unlocked || r.me}
              onClick={() => onRival(r.username)}
              style={{ background: r.me ? 'rgba(255,181,71,0.08)' : 'transparent', border: 0, color: 'inherit', cursor: unlocked && !r.me ? 'pointer' : 'default' }}
            >
              <span className="mono w-6 font-black">{r.rank}</span>
              <MedalBadge medal={r.medal} size={16} />
              <span className="flex-1 truncate">u/{r.username}</span>
              <span className="mono font-bold">{fmtTime(r.time)}</span>
              {unlocked && !r.me && (
                <span className="text-[11px]" style={{ color: 'var(--amber)' }}>
                  Race →
                </span>
              )}
            </button>
          ))
        )}
      </div>
      {stats.myRank && stats.myRank > stats.top.length && (
        <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>
          You&apos;re #{stats.myRank} of {stats.racers}.
        </p>
      )}
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// This week (archive)
// ---------------------------------------------------------------------------
export const Week = ({ data, currentKey, onPlay }: { data: ArchiveResponse | null; currentKey: string; onPlay: (key: string) => void }) => (
  <div className="flex flex-col gap-3 px-4 py-4 mx-auto w-full" style={{ maxWidth: 520 }}>
    <div className="eyebrow">This week · past days are practice, today counts</div>
    <div className="panel">
      {!data ? (
        <p className="p-4 text-sm m-0" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      ) : (
        data.days.map((d) => (
          <button
            type="button"
            key={d.key}
            className="row w-full text-left"
            style={{ background: d.key === currentKey ? 'rgba(255,181,71,0.07)' : 'transparent', border: 0, color: 'inherit', cursor: 'pointer' }}
            onClick={() => onPlay(d.key)}
          >
            <span className="mono font-black w-12">No.{d.number}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold leading-snug clamp-2">
                {d.day === data.today ? 'Today' : prettyDay(d.day)} · {d.name}
              </span>
              <span className="flex flex-wrap gap-x-1.5 gap-y-1 mt-1 items-center">
                <ConditionsPills c={{ car: d.car, wet: d.wet }} />
                <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  {d.difficulty} · {d.racers} raced
                </span>
              </span>
            </span>
            {d.medal ? (
              <span className="flex items-center gap-1">
                <MedalBadge medal={d.medal} size={16} />
                <span className="mono text-[12px]">{d.best ? fmtTime(d.best) : ''}</span>
              </span>
            ) : (
              <span className="text-[12px] font-bold" style={{ color: 'var(--amber)' }}>
                Race
              </span>
            )}
          </button>
        ))
      )}
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Community tracks
// ---------------------------------------------------------------------------
const EntryRow = ({ e, today, onPlay, onLike }: { e: CommunityEntry; today: string; onPlay: (key: string) => void; onLike: (id: string) => void }) => (
  <div className="row">
    <button
      type="button"
      className="flex items-center gap-3 flex-1 min-w-0 text-left"
      style={{ background: 'none', border: 0, padding: 0, color: 'inherit', cursor: 'pointer' }}
      onClick={() => onPlay(`t:${e.id}`)}
    >
      <span className="flex items-center justify-center shrink-0" style={{ width: 52, height: 64 }}>
        <TrackThumb pts={e.preview} width={e.width} size={60} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold truncate">{e.name}</span>
        <span className="block text-[12px] truncate" style={{ color: 'var(--muted)' }}>
          {e.mine ? 'Your track' : `by u/${e.author}`} · {e.racers} raced{e.day !== today ? ' · yesterday' : ''}
        </span>
        <span className="flex flex-wrap gap-x-1.5 gap-y-1 mt-1 items-center">
          <ConditionsPills c={e.conditions} />
          {e.myMedal && <MedalBadge medal={e.myMedal} size={15} />}
        </span>
      </span>
    </button>
    <button
      type="button"
      className="btn btn-quiet"
      aria-pressed={e.likedByMe}
      aria-label={e.likedByMe ? 'Unlike track' : 'Like track'}
      disabled={e.mine || e.day !== today}
      onClick={() => onLike(e.id)}
      style={{ color: e.likedByMe ? 'var(--red)' : undefined }}
    >
      <IconHeart filled={e.likedByMe} /> {e.likes}
    </button>
  </div>
);

export const Tracks = ({
  data,
  onPlay,
  onLike,
  onBuild,
}: {
  data: CommunityResponse | null;
  onPlay: (key: string) => void;
  onLike: (id: string) => void;
  onBuild: () => void;
}) => (
  <div className="flex flex-col gap-4 px-4 py-4 mx-auto w-full" style={{ maxWidth: 520 }}>
    <div className="panel p-4 flex items-center gap-3">
      <div className="flex-1">
        <div className="font-black italic text-lg">Build tomorrow&apos;s Grand Prix</div>
        <p className="text-sm m-0 mt-1" style={{ color: 'var(--muted)' }}>
          Draw a road, pick the car and the weather. The Engineer sets the medal times. The most-liked track today becomes tomorrow&apos;s Community Grand Prix, with your name on it.
        </p>
      </div>
      <button type="button" className="btn btn-go shrink-0" onClick={onBuild} disabled={data?.remaining === 0}>
        Build
      </button>
    </div>
    {data?.featured && (
      <div>
        <div className="eyebrow mb-2">Today&apos;s Community Grand Prix</div>
        <div className="panel">
          <EntryRow e={data.featured} today={data.today} onPlay={onPlay} onLike={onLike} />
        </div>
      </div>
    )}
    <div>
      <div className="eyebrow mb-2">New tracks · like your favourites</div>
      <div className="panel">
        {!data ? (
          <p className="p-4 text-sm m-0" style={{ color: 'var(--muted)' }}>
            Loading…
          </p>
        ) : data.entries.length === 0 ? (
          <p className="p-4 text-sm m-0" style={{ color: 'var(--muted)' }}>
            No tracks yet today. Build the first one.
          </p>
        ) : (
          data.entries.map((e) => <EntryRow key={e.id} e={e} today={data.today} onPlay={onPlay} onLike={onLike} />)
        )}
      </div>
    </div>
  </div>
);
