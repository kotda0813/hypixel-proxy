import { describe, expect, test } from "bun:test";
import { DuelsTracker } from "../src/duels.ts";

describe("DuelsTracker", () => {
  test("mode, opponent, live, winner", () => {
    const duels = new DuelsTracker();
    duels.observeText("§6UHC Duels", "Me");
    expect(duels.state.mode).toBe("UHC");
    duels.observeText("Opponent1 has joined (2/2)!", "Me");
    expect(duels.state.opponent).toBe("Opponent1");
    expect(duels.state.phase).toBe("pregame");
    duels.observeText("The game has started!", "Me");
    expect(duels.state.phase).toBe("live");
    duels.observeText("Winner: Me", "Me");
    expect(duels.sessionWins).toBe(1);
    expect(duels.state.phase).toBe("ended");
  });
});
