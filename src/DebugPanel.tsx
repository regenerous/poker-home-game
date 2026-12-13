import { useEffect, useState } from "react";
import { useDebug } from "./debug";

type Readout = {
  top: string;
  right: string;
  bottom: string;
  left: string;
  innerHeight: number;
  screenHeight: number;
  visualHeight: string;
  visualOffsetTop: string;
  bar: string;
  row: string;
  paddingBottom: string;
  displayMode: string;
  standalone: string;
};

export function DebugPanel() {
  const on = useDebug();
  const [info, setInfo] = useState<Readout | null>(null);

  useEffect(() => {
    if (!on) return;
    const read = () => {
      const probe = document.querySelector(".safe-probe");
      const style = probe ? getComputedStyle(probe) : null;
      const bar = document.querySelector("nav.tabbar")?.getBoundingClientRect();
      const row = document.querySelector(".tabbar-row")?.getBoundingClientRect();
      const barStyle = document.querySelector("nav.tabbar") ? getComputedStyle(document.querySelector("nav.tabbar")!) : null;
      const vv = window.visualViewport;
      const mode = ["standalone", "fullscreen", "minimal-ui", "browser"].find((name) => matchMedia(`(display-mode: ${name})`).matches) ?? "unknown";
      setInfo({
        top: style?.paddingTop ?? "?",
        right: style?.paddingRight ?? "?",
        bottom: style?.paddingBottom ?? "?",
        left: style?.paddingLeft ?? "?",
        innerHeight: window.innerHeight,
        screenHeight: window.screen.height,
        visualHeight: vv ? String(Math.round(vv.height)) : "none",
        visualOffsetTop: vv ? String(Math.round(vv.offsetTop)) : "none",
        bar: bar ? `${Math.round(bar.height)}h top ${Math.round(bar.top)} bot ${Math.round(bar.bottom)}` : "missing",
        row: row ? `${Math.round(row.height)}h` : "missing",
        paddingBottom: barStyle?.paddingBottom ?? "?",
        displayMode: mode,
        standalone: String((navigator as Navigator & { standalone?: boolean }).standalone ?? false),
      });
    };
    read();
    const timer = window.setInterval(read, 500);
    window.visualViewport?.addEventListener("resize", read);
    return () => {
      window.clearInterval(timer);
      window.visualViewport?.removeEventListener("resize", read);
    };
  }, [on]);

  return (
    <>
      <div className="safe-probe" aria-hidden />
      {on && info && (
        <pre className="debug-readout" data-testid="debug-readout">
          {`safe top ${info.top} right ${info.right}
safe bottom ${info.bottom} left ${info.left}
innerHeight ${info.innerHeight}
screen.height ${info.screenHeight}
visualViewport ${info.visualHeight} offsetTop ${info.visualOffsetTop}
tab bar ${info.bar}
tab row ${info.row}
tab padding-bottom ${info.paddingBottom}
display-mode ${info.displayMode}
navigator.standalone ${info.standalone}`}
        </pre>
      )}
    </>
  );
}
