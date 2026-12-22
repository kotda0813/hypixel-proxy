import { describe, expect, test } from "bun:test";
import { LagMonitor } from "../src/lag.ts";

describe("LagMonitor", () => {
  test("estimates TPS from world age", () => {
    const lag = new LagMonitor();
    lag.observePacket("update_time", { age: [0, 1000] }, 0);
    lag.observePacket("update_time", { age: [0, 1020] }, 1000);
    expect(lag.snapshot().estimatedTps).toBeCloseTo(20);
    expect(lag.snapshot().status).toBe("good");
  });

  test("detects a low-TPS lag spike", () => {
    const lag = new LagMonitor({ spikeCooldownMs: 0 });
    lag.observePacket("update_time", { age: [0, 1000] }, 0);
    const spike = lag.observePacket("update_time", { age: [0, 1010] }, 2000);
    expect(spike?.reason).toBe("low_tps");
    expect(spike?.estimatedTps).toBeCloseTo(5);
    expect(lag.snapshot().status).toBe("lagging");
  });

  test("detects packet silence", () => {
    const lag = new LagMonitor({ packetGapThresholdMs: 900, spikeCooldownMs: 0 });
    lag.observePacket("keep_alive", {}, 0);
    const spike = lag.observePacket("keep_alive", {}, 1500);
    expect(spike?.reason).toBe("packet_gap");
    expect(spike?.gapMs).toBe(1500);
  });
});
