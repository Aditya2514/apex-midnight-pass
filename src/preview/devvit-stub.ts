// Stand-in for '@devvit/web/client' so the real game UI runs as a standalone preview.

export const context = {
  userId: 't2_preview',
  username: 'you',
  postId: 't3_preview',
  subredditName: 'CreaseDaily',
};

export const showToast = (msg: string | { text: string }) => {
  const text = typeof msg === 'string' ? msg : msg.text;
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('on');
  window.clearTimeout(Number(el.dataset.t ?? 0));
  el.dataset.t = String(window.setTimeout(() => el.classList.remove('on'), 2600));
};

export const showLoginPrompt = () => showToast('On Reddit this opens the login prompt');

export const showShareSheet = async (opts: { text?: string }) => {
  try {
    await navigator.clipboard.writeText(opts.text ?? '');
    showToast('Result copied');
  } catch {
    showToast(opts.text ?? '');
  }
};

export const requestExpandedMode = (_e: unknown, _entry: string) => {
  window.dispatchEvent(new CustomEvent('crease:expand'));
};

export const navigateTo = (_url: string) => undefined;
