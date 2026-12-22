import { describe, expect, test } from "bun:test";
import { TabTags } from "../src/tab-tags.ts";

const context = {
  isBlacklisted: (name: string) => name === "BadGuy",
  isPossibleNick: (name: string) => name === "MysteriousPlayer",
  cachedStats: (name: string) =>
    name === "Pro"
      ? { name, uuid: "x", bedwarsFkdr: 6.24, duelsWlr: 3.1 }
      : undefined,
};

describe("TabTags", () => {
  test("builds display-name packet with cheat/blacklist/nick/stats tags", () => {
    const tags = new TabTags();
    tags.setTag("BadGuy", "cheater");
    const packet = tags.buildPacket(
      [
        { uuid: "1", name: "BadGuy", joinedAt: 0 },
        { uuid: "2", name: "MysteriousPlayer", joinedAt: 0 },
        { uuid: "3", name: "Pro", joinedAt: 0 },
        { uuid: "4", name: "Normal", joinedAt: 0 },
      ],
      context,
    );
    expect(packet?.action).toBe("update_display_name");
    expect(packet?.data).toHaveLength(3);
    const texts = packet!.data.map((entry) => JSON.parse(entry.displayName).text);
    expect(texts[0]).toContain("[CHEATER]");
    expect(texts[0]).toContain("[BLACKLIST]");
    expect(texts[1]).toContain("[NICK?]");
    expect(texts[2]).toContain("[FKDR 6.2]");
    expect(texts[2]).toContain("[WLR 3.1]");
  });

  test("disabled returns nothing", () => {
    const tags = new TabTags();
    tags.enabled = false;
    tags.setTag("BadGuy", "sniper");
    expect(tags.buildPacket([{ uuid: "1", name: "BadGuy", joinedAt: 0 }], context)).toBeUndefined();
  });
});
