import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { CommandRouter } from "./commands.ts";
import type { ProxyConfig } from "./config.ts";
import { formatLagSnapshot } from "./lag.ts";
import { setEventSink } from "./events.ts";

export interface TuiSettings {
  tabTags: boolean;
  nickChecker: boolean;
  lagAlerts: boolean;
}

export const defaultSettings: TuiSettings = {
  tabTags: true,
  nickChecker: true,
  lagAlerts: true,
};

export function loadSettings(path = "data/settings.json"): TuiSettings {
  try {
    if (existsSync(path)) {
      return { ...defaultSettings, ...JSON.parse(readFileSync(path, "utf8")) };
    }
  } catch {}
  return { ...defaultSettings };
}

export function saveSettings(settings: TuiSettings, path = "data/settings.json"): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(settings, null, 2));
}

const ESC = "\x1b[";
const reset = `${ESC}0m`;
const bold = `${ESC}1m`;
const dim = `${ESC}2m`;
const cyan = `${ESC}36m`;
const green = `${ESC}32m`;
const yellow = `${ESC}33m`;
const magenta = `${ESC}35m`;
const inverse = `${ESC}7m`;

export type TuiTab = "dashboard" | "settings" | "modules" | "players" | "logs";
export const tabs: TuiTab[] = ["dashboard", "settings", "modules", "players", "logs"];

export interface TuiState {
  tab: TuiTab;
  selected: number;
  settings: TuiSettings;
  logs: string[];
}

export function createTuiState(settings: TuiSettings): TuiState {
  return { tab: "dashboard", selected: 0, settings, logs: [] };
}

const settingKeys: (keyof TuiSettings)[] = ["tabTags", "nickChecker", "lagAlerts"];
const settingLabels: Record<keyof TuiSettings, string> = {
  tabTags: "Tab list tags",
  nickChecker: "Possible-nick detection",
  lagAlerts: "Lag spike alerts",
};

function box(title: string, lines: string[], width: number): string[] {
  const inner = width - 2;
  const head = `┌─ ${title} ${"─".repeat(Math.max(0, inner - title.length - 3))}┐`;
  const body = lines.map((line) => {
    const plain = stripAnsi(line);
    const pad = Math.max(0, inner - plain.length);
    return `│${line}${" ".repeat(pad)}│`;
  });
  return [head, ...body, `└${"─".repeat(inner)}┘`];
}

function stripAnsi(text: string): string {
  return text.replace(/\x1b\[[0-9;]*m/g, "");
}

export function renderTui(
  state: TuiState,
  router: CommandRouter,
  config: ProxyConfig,
  width = 78,
): string {
  const tabBar = tabs
    .map((tab) =>
      tab === state.tab ? `${inverse}${bold} ${tab} ${reset}` : `${dim} ${tab} ${reset}`,
    )
    .join(" ");
  const header = [
    `${bold}${cyan}hypixel-proxy${reset} ${dim}terminal GUI${reset}   ${tabBar}`,
    `${dim}←/→ or Tab: switch   ↑/↓: select   Space/Enter: toggle   q: quit${reset}`,
    "",
  ];

  let body: string[] = [];
  if (state.tab === "dashboard") {
    const lagLines = formatLagSnapshot(router.lag.snapshot()).map(stripMc);
    const sessionLines = router.session.summaryLines().map(stripMc);
    const castleLines = router.castle.summaryLines().map(stripMc);
    body = [
      ...box("Connection", [
        ` listen   ${green}${config.listenHost}:${config.listenPort}${reset}`,
        ` upstream ${config.upstreamHost}:${config.upstreamPort} (${config.minecraftVersion})`,
        ` players  ${router.session.roster.size} in roster`,
      ], width),
      ...box("Lag", lagLines.map((line) => ` ${line}`), width),
      ...box("Session", sessionLines.map((line) => ` ${line}`), width),
      ...box("Castle", castleLines.slice(0, 6).map((line) => ` ${line}`), width),
      ...box("Win/Loss (match log)", router.sessionStats.summaryLines(router.startedAt).map(stripMc).map((line) => ` ${line}`), width),
    ];
  } else if (state.tab === "settings") {
    const lines = settingKeys.map((key, index) => {
      const cursor = index === state.selected ? `${cyan}▶${reset}` : " ";
      const value = state.settings[key] ? `${green}ON ${reset}` : `${yellow}OFF${reset}`;
      return ` ${cursor} ${settingLabels[key].padEnd(28)} [${value}]`;
    });
    body = [
      ...box("Settings (saved to data/settings.json)", lines, width),
      "",
      `${dim}Space/Enter toggles the selected setting. Changes apply immediately.${reset}`,
    ];
  } else if (state.tab === "modules") {
    const modules = router.scripts.loaded;
    const lines = modules.length
      ? modules.map((mod, index) => {
          const cursor = index === state.selected ? `${cyan}▶${reset}` : " ";
          const value = mod.enabled ? `${green}ON ${reset}` : `${yellow}OFF${reset}`;
          const label = mod.name ?? mod.file;
          const detail = mod.error
            ? `${yellow}error: ${mod.error}${reset}`
            : `${dim}${mod.description ?? mod.commands.map((c) => `/${c}`).join(" ")}${reset}`;
          return ` ${cursor} ${label.padEnd(24)} [${value}] ${detail}`;
        })
      : [` ${dim}no modules yet - drop .ts/.js files into scripts/${reset}`];
    body = [
      ...box("Modules (scripts/ - Space toggles, saved to data/modules.json)", lines, width),
      "",
      `${dim}Add a file to scripts/ and restart or /pscript reload. See docs/MODULES.md${reset}`,
    ];
  } else if (state.tab === "players") {
    const players = [...router.session.roster.values()]
      .filter((player) => player.name)
      .slice(0, 20)
      .map((player) => {
        const denicked = router.denicker.lookup(player.name!);
        const db = router.cheatDb.get(player.name!);
        const extra = [
          denicked ? `${magenta}= ${denicked.realName}${reset}` : "",
          db ? `${yellow}[${db.tag} ${db.confidence}%]${reset}` : "",
        ].filter(Boolean).join(" ");
        return ` ${player.name!.padEnd(20)} ping ${String(player.ping ?? "-").padStart(4)} ${extra}`;
      });
    body = box("Players", players.length ? players : [` ${dim}no players yet${reset}`], width);
  } else {
    const lines = state.logs.slice(-18).map((line) => ` ${line.slice(0, width - 4)}`);
    body = box("Logs", lines.length ? lines : [` ${dim}no logs yet${reset}`], width);
  }

  return [...header, ...body].join("\n");
}

function stripMc(line: string): string {
  return line.replace(/§[0-9a-fk-or]/gi, "");
}

/** Handle one keypress. Returns true if the TUI should quit. */
export function handleKey(state: TuiState, key: string): boolean {
  if (key === "q" || key === "\x03") return true;
  const tabIndex = tabs.indexOf(state.tab);
  if (key === "\t" || key === "\x1b[C") {
    state.tab = tabs[(tabIndex + 1) % tabs.length];
    state.selected = 0;
  } else if (key === "\x1b[D") {
    state.tab = tabs[(tabIndex - 1 + tabs.length) % tabs.length];
    state.selected = 0;
  } else if (["1","2","3","4","5"].includes(key)) {
    state.tab = tabs[Number(key) - 1];
    state.selected = 0;
  } else if (key === "\x1b[B" || key === "j") {
    state.selected = Math.min(24, state.selected + 1);
  } else if (key === "\x1b[A" || key === "k") {
    state.selected = Math.max(0, state.selected - 1);
  } else if ((key === " " || key === "\r" || key === "\n") && state.tab === "settings") {
    const setting = settingKeys[state.selected];
    state.settings[setting] = !state.settings[setting];
  }
  return false;
}

export function applySettings(router: CommandRouter, settings: TuiSettings): void {
  router.tabTags.enabled = settings.tabTags;
  router.nickChecker.enabled = settings.nickChecker;
  router.lagAlerts = settings.lagAlerts;
}

/** Interactive terminal GUI. Requires a TTY; falls back gracefully. */
export function startTui(
  getRouter: () => CommandRouter,
  config: ProxyConfig,
  onQuit: () => void,
): void {
  const settings = loadSettings();
  applySettings(getRouter(), settings);
  const state = createTuiState(settings);
  const stdin = process.stdin;
  const stdout = process.stdout;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.log("TUI needs an interactive terminal; running without it.");
    return;
  }
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  stdout.write(`${ESC}?1049h${ESC}?25l`); // alternate screen, hide cursor

  setEventSink((line, event) => {
    state.logs.push(line);
    if (state.logs.length > 200) state.logs.shift();
    if (event.type === "msa_code") {
      state.tab = "logs";
      state.logs.push(">>> " + event.message);
    }
  });
  const draw = () => {
    const width = Math.min(100, Math.max(60, stdout.columns ?? 80));
    stdout.write(`${ESC}H${ESC}2J${renderTui(state, getRouter(), config, width)}\n`);
  };
  draw();
  const timer = setInterval(draw, 1000);

  stdin.on("data", (key: string) => {
    if ((key === " " || key === "\r" || key === "\n") && state.tab === "modules") {
      const mod = getRouter().scripts.loaded[state.selected];
      if (mod) {
        void getRouter().scripts.setEnabled(mod.file, !mod.enabled).then(() => {
          state.logs.push(`module ${mod.file} ${mod.enabled ? "disabled" : "enabled"}`);
          draw();
        });
      }
      return;
    }
    const before = JSON.stringify(state.settings);
    if (handleKey(state, key)) {
      clearInterval(timer);
      stdout.write(`${ESC}?25h${ESC}?1049l`);
      stdin.setRawMode(false);
      onQuit();
      return;
    }
    if (JSON.stringify(state.settings) !== before) {
      applySettings(getRouter(), state.settings);
      saveSettings(state.settings);
      state.logs.push(`settings saved: ${JSON.stringify(state.settings)}`);
    }
    draw();
  });
}
