import { useApp } from "../store";
import { CountScreen } from "./Count";
import { LiveScreen } from "./Live";
import { SettleScreen } from "./Settle";
import { SetupScreen } from "./Setup";
import { StacksScreen } from "./Stacks";

export function GameScreen() {
  const { game } = useApp();
  if (game.step === "stacks") return <StacksScreen />;
  if (game.step === "live") return <LiveScreen />;
  if (game.step === "count") return <CountScreen />;
  if (game.step === "settle") return <SettleScreen />;
  return <SetupScreen />;
}
