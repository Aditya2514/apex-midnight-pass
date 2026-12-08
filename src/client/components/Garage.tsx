// Garage: spend coins on car bodies. Looks only: the physics never changes.
import { useEffect, useRef, useState } from 'react';
import type { CarId } from '../../shared/apex';
import type { Wallet } from '../../shared/api';
import { COINS, LIVERIES, type Livery } from '../../shared/garage';
import { liverySprite } from '../race/car';

const CarPreview = ({ car, livery }: { car: CarId; livery: string }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 132;
    const h = 64;
    cv.width = w * dpr;
    cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const spr = liverySprite(car, livery);
    const s = Math.min((w - 8) / spr.width, (h - 8) / spr.height);
    ctx.translate(w / 2, h / 2);
    ctx.drawImage(spr, (-spr.width * s) / 2, (-spr.height * s) / 2, spr.width * s, spr.height * s);
  }, [car, livery]);
  return <canvas ref={ref} style={{ width: 132, height: 64 }} aria-hidden="true" />;
};

type Props = {
  wallet: Wallet;
  car: CarId;
  onClose: () => void;
  onBuy: (id: string) => Promise<void>;
  onEquip: (id: string) => Promise<void>;
};

export const Garage = ({ wallet, car, onClose, onBuy, onEquip }: Props) => {
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const act = async (id: string, f: (id: string) => Promise<void>) => {
    setBusy(id);
    try {
      await f(id);
    } finally {
      setBusy(null);
    }
  };
  const status = (l: Livery) => {
    const owned = wallet.owned.includes(l.id);
    if (wallet.equipped === l.id) return { label: 'Equipped', kind: 'on' as const };
    if (owned) return { label: 'Equip', kind: 'equip' as const };
    if (l.needsApex && !wallet.apexEver) return { label: 'Earn an Apex', kind: 'locked' as const };
    if (wallet.coins < l.price) return { label: `🪙 ${l.price}`, kind: 'short' as const };
    return { label: `Buy · 🪙 ${l.price}`, kind: 'buy' as const };
  };
  return (
    <div className="sheet-overlay" role="dialog" aria-modal="true" aria-label="Garage" onClick={onClose}>
      <div className="sheet garage" onClick={(e) => e.stopPropagation()}>
        <div className="garage-head flex items-center gap-2 mb-1">
          <div className="wordmark text-2xl">
            <b>GARAGE</b>
          </div>
          <span className="pill ml-auto coin-pill" aria-label={`${wallet.coins} coins`}>
            🪙 <b className="mono">{wallet.coins}</b>
          </span>
          <button type="button" className="btn btn-quiet" onClick={onClose} aria-label="Close garage">
            ✕
          </button>
        </div>
        <p className="text-[13px] mt-1 mb-3" style={{ color: 'var(--muted)' }}>
          <b style={{ color: 'var(--text)' }}>
            {wallet.owned.length} of {LIVERIES.length} cars
          </b>{' '}
          · Looks only: every car drives exactly like today&apos;s race car, so medals stay fair.
        </p>
        <div className="garage-grid">
          {LIVERIES.map((l) => {
            const st = status(l);
            return (
              <div key={l.id} className={`garage-card ${st.kind === 'on' ? 'on' : ''}`}>
                <CarPreview car={car} livery={l.id} />
                <div className="text-[13px] font-bold mt-1">{l.name}</div>
                <div className="text-[11px] clamp-2" style={{ color: 'var(--muted)', minHeight: 28 }}>
                  {l.blurb}
                </div>
                <button
                  type="button"
                  className={`btn w-full mt-1.5 ${st.kind === 'buy' ? 'btn-go' : 'btn-quiet'}`}
                  disabled={busy !== null || st.kind === 'on' || st.kind === 'locked' || st.kind === 'short'}
                  onClick={() => void act(l.id, st.kind === 'equip' ? onEquip : onBuy)}
                  style={{ padding: '6px 8px', fontSize: 13 }}
                >
                  {busy === l.id ? '…' : st.label}
                </button>
              </div>
            );
          })}
        </div>
        <div className="panel p-3 mt-3 text-[12px]">
          <b>Earn coins</b> on today&apos;s race (paid once a day each):
          <div className="earn-grid mt-1.5">
            <span>Welcome (once)</span>
            <b className="mono">+{COINS.welcome}</b>
            <span>First race</span>
            <b className="mono">+{COINS.firstRace}</b>
            <span>Streak bonus</span>
            <b className="mono">
              +{COINS.perStreakDay}/day (max {COINS.streakCap})
            </b>
            <span>Bronze · Silver</span>
            <b className="mono">
              +{COINS.medal.bronze} · +{COINS.medal.silver}
            </b>
            <span>Gold · Apex</span>
            <b className="mono">
              +{COINS.medal.gold} · +{COINS.medal.apex}
            </b>
          </div>
        </div>
      </div>
    </div>
  );
};
