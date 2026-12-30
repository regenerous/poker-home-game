/** Missing means tap sounds are on. */
export function tapSoundsOn(value: boolean | undefined): boolean {
  return value !== false;
}

let context: AudioContext | null = null;
let installed = false;

function audio(): AudioContext | null {
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!context) context = new Ctor();
  return context;
}

/** iOS keeps audio locked until a touch. Call this from the first tap. */
export function unlockTapSound() {
  const ctx = audio();
  if (ctx?.state === "suspended") void ctx.resume();
}

/** Short mechanical key clack. Does not wait, so the button action is not delayed. */
export function playTapSound() {
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  const now = ctx.currentTime;

  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.04), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const snap = ctx.createBufferSource();
  snap.buffer = noise;
  const snapFilter = ctx.createBiquadFilter();
  snapFilter.type = "bandpass";
  snapFilter.frequency.value = 2400;
  snapFilter.Q.value = 1.1;
  const snapGain = ctx.createGain();
  snapGain.gain.setValueAtTime(0.22, now);
  snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
  snap.connect(snapFilter);
  snapFilter.connect(snapGain);
  snapGain.connect(ctx.destination);
  snap.start(now);
  snap.stop(now + 0.04);

  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = "triangle";
  body.frequency.setValueAtTime(190, now);
  body.frequency.exponentialRampToValueAtTime(90, now + 0.04);
  bodyGain.gain.setValueAtTime(0.0001, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.07, now + 0.003);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
  body.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  body.start(now);
  body.stop(now + 0.055);
}

function tapTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const control = target.closest("button, [role='button'], [role='switch'], [role='tab']");
  if (!control) return false;
  if (control instanceof HTMLButtonElement && control.disabled) return false;
  return control.getAttribute("aria-disabled") !== "true";
}

export function installTapSounds(enabled: () => boolean) {
  if (installed) return;
  installed = true;
  document.addEventListener(
    "pointerdown",
    (event) => {
      unlockTapSound();
      if (!enabled() || !tapTarget(event.target)) return;
      playTapSound();
    },
    { passive: true },
  );
}
