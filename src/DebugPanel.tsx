import { useEffect, useState } from "react";
import { APP_VERSION, buildHash, useDebug } from "./debug";

type Readout = {
  top: string;
  right: string;
  bottom: string;
  left: string;
  innerHeight: number;
  screenHeight: number;
  clientHeight: number;
  visualHeight: string;
  visualOffsetTop: string;
  vh: string;
  lvh: string;
  svh: string;
  dvh: string;
  bar: string;
  row: string;
  paddingBottom: string;
  iosGap: string;
  displayMode: string;
  standalone: string;
  statusBar: string;
  viewport: string;
  build: string;
};

function unitHeight(name: string): string {
  const node = document.querySelector(`.unit-probe[data-unit="${name}"]`);
  if (!node) return "?";
  return `${Math.round(node.getBoundingClientRect().height)}`;
}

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
      const status = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.getAttribute("content") ?? "none";
      const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "none";
      setInfo({
        top: style?.paddingTop ?? "?",
        right: style?.paddingRight ?? "?",
        bottom: style?.paddingBottom ?? "?",
        left: style?.paddingLeft ?? "?",
        innerHeight: window.innerHeight,
        screenHeight: window.screen.height,
        clientHeight: document.documentElement.clientHeight,
        visualHeight: vv ? String(Math.round(vv.height)) : "none",
        visualOffsetTop: vv ? String(Math.round(vv.offsetTop)) : "none",
        vh: unitHeight("vh"),
        lvh: unitHeight("lvh"),
        svh: unitHeight("svh"),
        dvh: unitHeight("dvh"),
        bar: bar ? `${Math.round(bar.height)}h top ${Math.round(bar.top)} bot ${Math.round(bar.bottom)}` : "missing",
        row: row ? `${Math.round(row.height)}h` : "missing",
        paddingBottom: barStyle?.paddingBottom ?? "?",
        iosGap: getComputedStyle(document.documentElement).getPropertyValue("--ios-gap").trim() || "0px",
        displayMode: mode,
        standalone: String((navigator as Navigator & { standalone?: boolean }).standalone ?? false),
        statusBar: status,
        viewport,
        build: `${APP_VERSION} ${buildHash()}`,
      });
    };
    read();
    const timer = window.setInterval(read, 500);
    window.addEventListener("resize", read);
    window.visualViewport?.addEventListener("resize", read);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", read);
      window.visualViewport?.removeEventListener("resize", read);
    };
  }, [on]);

  return (
    <>
      <div className="safe-probe" aria-hidden />
      <div className="unit-probes" aria-hidden>
        <div className="unit-probe" data-unit="vh" />
        <div className="unit-probe" data-unit="lvh" />
        <div className="unit-probe" data-unit="svh" />
        <div className="unit-probe" data-unit="dvh" />
      </div>
      {on && info && (
        <pre className="debug-readout" data-testid="debug-readout">
          {`safe top ${info.top} right ${info.right}
safe bottom ${info.bottom} left ${info.left}
innerHeight ${info.innerHeight}
screen.height ${info.screenHeight}
clientHeight ${info.clientHeight}
visualViewport ${info.visualHeight} offsetTop ${info.visualOffsetTop}
100vh ${info.vh}
100lvh ${info.lvh}
100svh ${info.svh}
100dvh ${info.dvh}
tab bar ${info.bar}
tab row ${info.row}
tab padding-bottom ${info.paddingBottom}
--ios-gap ${info.iosGap}
display-mode ${info.displayMode}
navigator.standalone ${info.standalone}
status-bar meta ${info.statusBar}
viewport ${info.viewport}
build ${info.build}`}
        </pre>
      )}
    </>
  );
}
