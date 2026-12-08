import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { requestExpandedMode } from '@devvit/web/client';
import { fmtTime } from '../shared/apex';
import type { SplashResponse } from '../shared/api';
import { ConditionsPills, MEDAL_NAME, MedalBadge } from './components/Bits';
import { PassPreview } from './components/PassPreview';
import { api } from './lib/api';

export const Splash = () => {
  const [d, setD] = useState<SplashResponse | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.splash().then(setD).catch(() => setFailed(true));
  }, []);
  const open = (e: MouseEvent) => {
    try {
      requestExpandedMode(e.nativeEvent, 'game');
    } catch (err) {
      console.error(err);
    }
  };
  return (
    <div className="splash-bg h-full flex items-stretch gap-4 px-4 py-3">
      <div className="flex items-center justify-center shrink-0" style={{ width: '38%' }}>
        {d ? <PassPreview pts={d.center} width={d.width} size={210} /> : <span style={{ color: 'var(--muted)' }}>{failed ? '' : '…'}</span>}
      </div>
      <div className="flex flex-col justify-center gap-2 min-w-0 flex-1">
        <div className="eyebrow-tag">{d?.kind === 'community' ? 'Community Grand Prix' : "Tonight's Grand Prix"}</div>
        <div className="wordmark text-[27px]" style={{ whiteSpace: 'nowrap' }}>
          <b>APEX</b>
          <small>Midnight Pass</small>
        </div>
        {d && (
          <>
            <div className="font-black italic text-[17px] leading-tight clamp-2">
              {d.kind === 'daily' ? `No. ${d.number} · ` : 'Community GP · '}
              {d.name}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              <ConditionsPills c={d.conditions} />
              <span className="pill">{d.difficulty}</span>
            </div>
            <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
              {d.author ? `Built by u/${d.author}. ` : ''}Draw the racing line. Real physics decides.
            </div>
          </>
        )}
        <button type="button" className="btn btn-go mt-1" style={{ alignSelf: 'flex-start', minWidth: 150 }} onClick={open}>
          {d?.best ? 'IMPROVE YOUR LINE' : 'RACE'}
        </button>
        {d && (
          <div className="flex items-center gap-3 text-[12px] flex-wrap" style={{ color: 'var(--muted)' }}>
            <span>{d.racers === 0 ? 'Be the first to race' : `${d.racers} raced`}</span>
            <span>
              Engineer <b className="mono" style={{ color: 'var(--gold)' }}>{fmtTime(d.engineerTime)}</b>
            </span>
            {d.best !== null && (
              <span className="flex items-center gap-1">
                <MedalBadge medal={d.medal} size={14} />
                <b className="mono" style={{ color: 'var(--text)' }}>{fmtTime(d.best)}</b>
                {d.medal && <span>{MEDAL_NAME[d.medal]}</span>}
              </span>
            )}
            {d.streak > 0 && <span style={{ color: 'var(--amber)' }}>▲ {d.streak}-day streak</span>}
          </div>
        )}
      </div>
    </div>
  );
};
