import { DebugPanel } from "./DebugPanel";
import { HistoryScreen } from "./screens/Standings";
import { ChipsScreen } from "./screens/Chips";
import { DecisionsScreen } from "./screens/Decisions";
import { PotsScreen } from "./screens/Pots";
import { GameScreen } from "./screens/Game";
import { SettingsScreen } from "./screens/Settings";
import { StandingsScreen } from "./screens/Standings";
import { setTab, useApp } from "./store";
import { TabBar } from "./ui";

export function App() {
  const app = useApp();
  return (
    <>
    <div className="rotate-lock" role="dialog" aria-label="Rotate to portrait">
      Turn the phone upright to keep using Home Game.
    </div>
    <div className="app">
      <main className="scroll">
        <div className="page">
          {app.tab === "game" && <GameScreen />}
          {app.tab === "chips" && <ChipsScreen />}
          {app.tab === "standings" && <StandingsScreen />}
          {app.tab === "pots" && <PotsScreen />}
          {app.tab === "decisions" && <DecisionsScreen />}
        </div>
      </main>
      <TabBar tab={app.tab} onChange={setTab} />
      <DebugPanel />
      {app.flash && (
        <div className="toast" role="status">
          {app.flash}
        </div>
      )}
      {app.settingsOpen && <SettingsScreen />}
      {app.historyId && <HistoryScreen id={app.historyId} />}
    </div>
    </>
  );
}
