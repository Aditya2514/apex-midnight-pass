import '../client/lib/polyfills';
import './mock-server';
import '../client/index.css';
import './preview.css';

import { StrictMode, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Splash } from '../client/SplashApp';
import { App } from '../client/GameApp';

const Preview = () => {
  const phone = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onExpand = () => {
      const el = phone.current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
    };
    window.addEventListener('crease:expand', onExpand);
    return () => window.removeEventListener('crease:expand', onExpand);
  }, []);
  return (
    <div className="pv">
      <div className="pv-head">
        <h1 className="wordmark">
          <b>APEX</b>
          <small>Midnight Pass</small>
        </h1>
        <span className="eyebrow">Playable preview</span>
      </div>
      <p className="pv-note">
        The real game code, physics and game logic running in your browser. The other racers on the leaderboards are
        simulated for this preview; on Reddit they are real players. Sound is on: use the speaker icon to mute.
      </p>
      <div className="pv-grid">
        <section>
          <p className="pv-label">In the feed: the inline post</p>
          <div className="post">
            <div className="post-top">
              <span className="dot" aria-hidden="true" />
              <span>r/ApexMidnightPass · posted by the Apex app</span>
            </div>
            <div className="post-embed">
              <Splash />
            </div>
            <div className="post-foot">
              <span>Upvote</span>
              <span>Comments</span>
              <span>Share</span>
            </div>
          </div>
          <div className="how panel p-4">
            <p className="pv-label">Try this</p>
            <ol className="m-0 pl-5">
              <li>Draw from the green START to the FINISH flag. Drift wide and the line rides the edge; the AHEAD window shows the road under your finger. Drag your line to bend it.</li>
              <li>Hit GO and watch the chase cam. The gap shows how you compare with the next medal, and a pace car shows where it is.</li>
              <li>Read the coaching: which corner cost you time, and why. Touch your line to fix that bit.</li>
              <li>Use all 5 tries to unlock the Engineer&apos;s line and the top-3 ghosts, then race a rival from Scores.</li>
              <li>Open Tracks and build your own road for tomorrow&apos;s Community Grand Prix.</li>
            </ol>
          </div>
        </section>
        <section>
          <p className="pv-label">Tapped: the full-screen game</p>
          <div className="phone" ref={phone}>
            <App />
          </div>
        </section>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>
);
