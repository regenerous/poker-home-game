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

/** Short click. Does not wait, so the button action is not delayed. */
export function playTapSound() {
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1800, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.03);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.08, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.05);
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
