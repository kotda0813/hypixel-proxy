import { describe, expect, test } from "bun:test";
import { ReplayTracker } from "../src/replay.ts";
import { reviewReport } from "../src/review.ts";

describe("ReplayTracker", () => {
  test("captures replay from clickEvent component and plain text", () => {
    const tracker = new ReplayTracker();
    const component = {
      text: "Click to watch the replay",
      clickEvent: {
        action: "run_command",
        value: "/replay 4da37cd9-b85e-4a53-97af-c00836a83b39 #a1124a87",
      },
    };
    const replay = tracker.observeComponent(component);
    expect(replay?.command).toBe(
      "/replay 4da37cd9-b85e-4a53-97af-c00836a83b39 #a1124a87",
    );
    // duplicate is ignored
    tracker.observeText("/replay 4da37cd9-b85e-4a53-97af-c00836a83b39 #a1124a87");
    expect(tracker.history).toHaveLength(1);
    expect(tracker.latest()?.code).toBe("a1124a87");
  });
});

describe("reviewReport", () => {
  test("replay + extreme stats auto-approves", () => {
    const result = reviewReport({
      tag: "cheater",
      hasReplay: true,
      hasEvidenceLink: false,
      possibleNick: true,
      stats: {
        name: "X",
        uuid: "x",
        networkLevel: 12,
        bedwarsFkdr: 18.5,
        duelsWlr: 12,
      },
    });
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.verdict).toBe("auto-approve");
  });

  test("bare report stays manual, veteran normal stats likely-reject", () => {
    const bare = reviewReport({ tag: "sus", hasReplay: false, hasEvidenceLink: false });
    expect(bare.verdict).toBe("manual-review");
    const veteran = reviewReport({
      tag: "cheater",
      hasReplay: false,
      hasEvidenceLink: false,
      stats: { name: "Y", uuid: "y", networkLevel: 300, bedwarsFkdr: 1.2 },
    });
    expect(veteran.verdict).toBe("likely-reject");
  });
});
