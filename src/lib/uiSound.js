let audioCtx = null;
let bound = false;
let soundEnabled = true;
let soundVolume = 1;

export function applySoundSettings(settings = {}) {
  soundEnabled = settings.enabled !== 0 && settings.enabled !== false;
  const volume = Number(settings.volume);
  soundVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
}

function ensureContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(ctx, start, frequency, endFrequency, peak, duration) {
  peak *= soundVolume;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, start);
  osc.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.006);
  gain.gain.setValueAtTime(peak * 0.7, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.01);
}

export function playUiClick() {
  if (!soundEnabled || soundVolume <= 0) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  tone(ctx, now, 520, 280, 0.12, 0.07);
  tone(ctx, now, 1400, 760, 0.06, 0.04);
}

const SOUND_TARGET = [
  'button',
  '#navbar a',
  '.hamburger',
  '.theme-btn',
  '.mobile-close-btn',
  '.mobile-menu a',
  '.btn',
  '.service-card',
  '.help-card',
  '.city-hub-card',
  '.portfolio-minimal-card',
  '.pricing-card',
  '.modern-blog-card',
  '.faq-item',
].join(', ');

export function bindUiSounds() {
  if (bound) return () => {};
  bound = true;
  const onClick = (event) => {
    if (event.target.closest('input, textarea, select')) return;
    if (!event.target.closest(SOUND_TARGET)) return;
    playUiClick();
  };
  document.addEventListener('click', onClick);
  return () => {
    document.removeEventListener('click', onClick);
    bound = false;
  };
}
