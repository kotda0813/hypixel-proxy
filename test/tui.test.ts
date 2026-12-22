import { describe, expect, test } from "bun:test";
import { CommandRouter } from "../src/commands.ts";
import { defaultConfig } from "../src/config.ts";
import { createTuiState, defaultSettings, handleKey, renderTui } from "../src/tui.ts";

describe("TUI", () => {
  test("renders dashboard and settings, keys toggle", () => {
    const state = createTuiState({ ...defaultSettings });
    const router = new CommandRouter();
    const dash = renderTui(state, router, defaultConfig);
    expect(dash).toContain("hypixel-proxy");
    expect(dash).toContain("Connection");
    handleKey(state, "\t");
    expect(state.tab).toBe("settings");
    const before = state.settings.tabTags;
    handleKey(state, " ");
    expect(state.settings.tabTags).toBe(!before);
    handleKey(state, "\x1b[B");
    expect(state.selected).toBe(1);
    expect(handleKey(state, "q")).toBe(true);
  });
});
