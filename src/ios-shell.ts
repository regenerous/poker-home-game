/** How far the layout viewport stops short of the glass, when that shortfall is the top inset. */
export function standaloneBottomGap(input: {
  screenHeight: number;
  innerHeight: number;
  safeTopPx: number;
  barBottom: number;
}): number {
  const missing = input.screenHeight - input.innerHeight;
  if (missing < 8) return 0;
  if (Math.abs(missing - input.safeTopPx) > 2) return 0;
  if (input.barBottom >= input.screenHeight - 1) return 0;
  return Math.round(missing);
}

function standaloneDocument(): boolean {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function safeTopPx(): number {
  const probe = document.querySelector(".safe-probe");
  if (!probe) return 0;
  return parseFloat(getComputedStyle(probe).paddingTop) || 0;
}

/** Publish --ios-gap so the standalone document min-height can include the missing strip. */
export function applyIosGap(): number {
  const root = document.documentElement;
  if (!standaloneDocument()) {
    root.style.setProperty("--ios-gap", "0px");
    return 0;
  }
  const bar = document.querySelector("nav.tabbar")?.getBoundingClientRect();
  const gap = standaloneBottomGap({
    screenHeight: window.screen.height,
    innerHeight: window.innerHeight,
    safeTopPx: safeTopPx(),
    barBottom: bar?.bottom ?? window.innerHeight,
  });
  root.style.setProperty("--ios-gap", `${gap}px`);
  return gap;
}

export function installIosShell(): void {
  const stopGesture = (event: Event) => {
    event.preventDefault();
  };
  for (const name of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(name, stopGesture, { passive: false });
  }
  document.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length > 1) event.preventDefault();
    },
    { passive: false },
  );

  const tick = () => applyIosGap();
  tick();
  window.addEventListener("resize", tick);
  window.visualViewport?.addEventListener("resize", tick);
  const started = performance.now();
  const timer = window.setInterval(() => {
    tick();
    if (performance.now() - started > 1600) window.clearInterval(timer);
  }, 100);
}
