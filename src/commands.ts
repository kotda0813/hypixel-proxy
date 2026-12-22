import {
  CastleTracker,
  parseBedState,
  parseCastleBed,
  parseCastleTeam,
} from "./castle.ts";
import { Blacklist } from "./blacklist.ts";
import { LagMonitor, formatLagGraph, formatLagSnapshot } from "./lag.ts";
import { NickChecker, type PossibleNick } from "./nick-checker.ts";
import { SessionTracker } from "./session.ts";
import { StatsService, formatPlayerStats } from "./stats.ts";
import { TimerManager } from "./timers.ts";

export interface CommandResult {
  handled: boolean;
  lines: string[];
}

const pass: CommandResult = { handled: false, lines: [] };

export class CommandRouter {
  lagAlerts = true;

  readonly timers: TimerManager;
  readonly nickChecker: NickChecker;

  constructor(
    readonly lag = new LagMonitor(),
    readonly castle = new CastleTracker(),
    readonly session = new SessionTracker(),
    readonly blacklist = new Blacklist(),
    readonly stats = new StatsService(),
    onTimerExpire: (name: string) => void = () => {},
    onPossibleNick: (nick: PossibleNick) => void = () => {},
  ) {
    this.timers = new TimerManager((timer) => onTimerExpire(timer.name));
    this.nickChecker = new NickChecker(onPossibleNick);
  }

  async handleChat(message: string): Promise<CommandResult> {
    const trimmed = message.trim();
    if (!trimmed.startsWith("/")) return pass;

    const [rawCommand, ...args] = trimmed.slice(1).split(/\s+/);
    const command = rawCommand.toLowerCase();

    if (command === "proxy" || command === "px") {
      return this.handleProxy(args);
    }
    if (command === "lag") return this.handleLag(args);
    if (command === "castle") return this.handleCastle(args);
    if (command === "ptimer") return this.handleTimer(args);
    if (command === "pblacklist" || command === "pbl") return this.handleBlacklist(args);
    if (command === "pwho") return { handled: true, lines: this.session.rosterLines() };
    if (command === "psession") return { handled: true, lines: this.session.summaryLines() };
    if (command === "pping") return this.handlePing(args);
    if (command === "pstats") return this.handleStats(args);
    if (command === "pnick") return this.handleNick(args);
    return pass;
  }

  private async handleProxy(args: string[]): Promise<CommandResult> {
    const [subcommand, ...rest] = args;
    if (!subcommand || subcommand === "help") {
      return {
        handled: true,
        lines: [
          "§6[Proxy] §fcommands",
          "§e/lag §7- TPS estimate, jitter, packet gaps",
          "§e/lag history §7- recent lag spikes",
          "§e/lag alerts on|off §7- spike alerts",
          "§e/castle §7- BedWars Castle bed/team status",
          "§e/castle bed own|enemy heart|star|square alive|broken",
          "§e/castle alive own|enemy <0-40>",
          "§e/castle streak <points>",
          "§e/castle reset",
          "§e/ptimer start <name> <seconds> §7- countdown timer",
          "§e/ptimer list|cancel <name>",
          "§e/pblacklist add|remove|list <player> [note]",
          "§e/pwho §7- roster and ping",
          "§e/pping [player]",
          "§e/psession §7- uptime and packet counters",
          "§e/pstats <player> §7- Hypixel stats (API key required)",
          "§e/pnick §7- possible nicks detected in this lobby",
          "§e/pnick on|off|reset|check <player>",
        ],
      };
    }
    if (subcommand === "lag") return this.handleLag(rest);
    if (subcommand === "castle") return this.handleCastle(rest);
    if (subcommand === "ptimer") return this.handleTimer(rest);
    if (subcommand === "blacklist" || subcommand === "bl") return this.handleBlacklist(rest);
    if (subcommand === "pstats") return this.handleStats(rest);
    if (subcommand === "psession") return { handled: true, lines: this.session.summaryLines() };
    if (subcommand === "pwho") return { handled: true, lines: this.session.rosterLines() };
    return { handled: true, lines: [`§c[Proxy] unknown command: ${subcommand}`] };
  }

  private handleLag(args: string[]): CommandResult {
    const [subcommand, value] = args;
    if (!subcommand) {
      return { handled: true, lines: formatLagSnapshot(this.lag.snapshot()) };
    }
    if (subcommand === "graph") {
      return { handled: true, lines: formatLagGraph(this.lag.snapshot().tpsSamples) };
    }
    if (subcommand === "history") {
      const spikes = this.lag.snapshot().spikes.slice(-8);
      if (spikes.length === 0) return { handled: true, lines: ["§6[Lag] §fno spikes recorded"] };
      return {
        handled: true,
        lines: spikes.map((spike) => {
          const time = new Date(spike.at).toLocaleTimeString("en-GB");
          const tps =
            spike.estimatedTps === undefined ? "?" : spike.estimatedTps.toFixed(1);
          return `§6[Lag] §7${time} §e${spike.severity} §fgap=${spike.gapMs}ms TPS≈${tps} (${spike.reason})`;
        }),
      };
    }
    if (subcommand === "alerts") {
      if (value === "on" || value === "off") {
        this.lagAlerts = value === "on";
        return { handled: true, lines: [`§6[Lag] §falerts §e${value}`] };
      }
      return { handled: true, lines: ["§c[Lag] usage: /lag alerts on|off"] };
    }
    if (subcommand === "reset") {
      this.lag.reset();
      return { handled: true, lines: ["§6[Lag] §freset"] };
    }
    return { handled: true, lines: ["§c[Lag] usage: /lag [history|graph|alerts on|off|reset]"] };
  }

  private handleCastle(args: string[]): CommandResult {
    const [subcommand, ...rest] = args;
    if (!subcommand || subcommand === "status") {
      return { handled: true, lines: this.castle.summaryLines() };
    }
    if (subcommand === "reset") {
      this.castle.reset();
      return { handled: true, lines: ["§6[Castle] §freset"] };
    }
    if (subcommand === "bed") {
      const team = parseCastleTeam(rest[0]);
      const bed = parseCastleBed(rest[1]);
      const state = parseBedState(rest[2]);
      if (!team || !bed || !state) {
        return {
          handled: true,
          lines: ["§c[Castle] usage: /castle bed own|enemy heart|star|square alive|broken"],
        };
      }
      const message = this.castle.setBed(team, bed, state);
      return { handled: true, lines: [`§6[Castle] §f${message}`, ...this.castle.summaryLines()] };
    }
    if (subcommand === "alive") {
      const team = parseCastleTeam(rest[0]);
      const count = Number(rest[1]);
      if (!team || !Number.isFinite(count)) {
        return { handled: true, lines: ["§c[Castle] usage: /castle alive own|enemy <0-40>"] };
      }
      this.castle.setAlive(team, count);
      return { handled: true, lines: this.castle.summaryLines() };
    }
    if (subcommand === "streak") {
      const points = Number(rest[0]);
      if (!Number.isFinite(points)) {
        return { handled: true, lines: ["§c[Castle] usage: /castle streak <points>"] };
      }
      this.castle.setStreakPoints(points);
      return { handled: true, lines: this.castle.summaryLines() };
    }
    if (subcommand === "ptimer") {
      const kind = rest[0];
      const seconds = Number(rest[1] ?? (kind === "emerald" ? 60 : 30));
      if ((kind !== "diamond" && kind !== "emerald") || !Number.isFinite(seconds) || seconds <= 0) {
        return { handled: true, lines: ["§c[Castle] usage: /castle timer diamond|emerald [seconds]"] };
      }
      this.timers.start(`castle-${kind}`, seconds);
      return { handled: true, lines: [`§6[Castle] §f${kind} timer §e${seconds}s`, ...this.timers.lines()] };
    }
    if (subcommand === "events") {
      const events = this.castle.recentEvents(8);
      return {
        handled: true,
        lines:
          events.length === 0
            ? ["§6[Castle] §fno events recorded"]
            : events.map(
                (event) =>
                  `§6[Castle] §7${new Date(event.at).toLocaleTimeString("en-GB")} §f${event.message}`,
              ),
      };
    }
    return {
      handled: true,
      lines: ["§c[Castle] usage: /castle [status|bed|alive|streak|timer|events|reset]"],
    };
  }

  private handleTimer(args: string[]): CommandResult {
    const [subcommand, name, secondsRaw] = args;
    if (!subcommand || subcommand === "list") return { handled: true, lines: this.timers.lines() };
    if (subcommand === "start") {
      const seconds = Number(secondsRaw);
      if (!name || !Number.isFinite(seconds) || seconds <= 0) {
        return { handled: true, lines: ["§c[Timer] usage: /ptimer start <name> <seconds>"] };
      }
      this.timers.start(name, seconds);
      return { handled: true, lines: [`§6[Timer] §e${name} §fstarted (${seconds}s)`] };
    }
    if (subcommand === "cancel") {
      if (!name) return { handled: true, lines: ["§c[Timer] usage: /ptimer cancel <name>"] };
      return {
        handled: true,
        lines: [this.timers.cancel(name) ? `§6[Timer] §e${name} §fcancelled` : `§c[Timer] no timer named ${name}`],
      };
    }
    return { handled: true, lines: ["§c[Timer] usage: /ptimer [list|start|cancel]"] };
  }

  private handleBlacklist(args: string[]): CommandResult {
    const [subcommand, name, ...noteParts] = args;
    if (!subcommand || subcommand === "list") return { handled: true, lines: this.blacklist.lines() };
    if (subcommand === "add") {
      if (!name) return { handled: true, lines: ["§c[Blacklist] usage: /pblacklist add <player> [note]"] };
      const entry = this.blacklist.add(name, noteParts.join(" ") || undefined);
      return { handled: true, lines: [`§6[Blacklist] §c${entry.name} §fadded`] };
    }
    if (subcommand === "remove") {
      if (!name) return { handled: true, lines: ["§c[Blacklist] usage: /pblacklist remove <player>"] };
      return {
        handled: true,
        lines: [this.blacklist.remove(name) ? `§6[Blacklist] §c${name} §fremoved` : `§c[Blacklist] ${name} is not listed`],
      };
    }
    return { handled: true, lines: ["§c[Blacklist] usage: /pblacklist [list|add|remove]"] };
  }

  private handlePing(args: string[]): CommandResult {
    const [name] = args;
    if (!name) {
      const players = [...this.session.roster.values()].filter((player) => player.ping !== undefined);
      if (players.length === 0) return { handled: true, lines: ["§6[Ping] §fno ping data yet"] };
      const average = Math.round(players.reduce((sum, player) => sum + (player.ping ?? 0), 0) / players.length);
      return { handled: true, lines: [`§6[Ping] §faverage roster ping §e${average}ms §7(${players.length} players)`] };
    }
    const player = this.session.findPlayer(name);
    if (!player) return { handled: true, lines: [`§c[Ping] ${name} is not in the roster`] };
    return { handled: true, lines: [`§6[Ping] §f${player.name} §e${player.ping ?? "?"}ms`] };
  }

  private handleNick(args: string[]): CommandResult {
    const [subcommand, name] = args;
    if (!subcommand || subcommand === "list") {
      return { handled: true, lines: this.nickChecker.lines() };
    }
    if (subcommand === "on" || subcommand === "off") {
      this.nickChecker.enabled = subcommand === "on";
      return { handled: true, lines: [`§6[Nick] §fdetection §e${subcommand}`] };
    }
    if (subcommand === "reset") {
      this.nickChecker.reset();
      return { handled: true, lines: ["§6[Nick] §freset"] };
    }
    if (subcommand === "check") {
      if (!name) return { handled: true, lines: ["§c[Nick] usage: /pnick check <player>"] };
      const rosterNames = [...this.session.roster.values()]
        .map((player) => player.name)
        .filter((playerName): playerName is string => Boolean(playerName));
      const present = this.nickChecker.isInRoster(name, rosterNames);
      return {
        handled: true,
        lines: [
          present
            ? `§6[Nick] §f${name} §ais in the tablist`
            : `§d[Nick] §f${name} §cis not in the tablist (possible nick)`,
        ],
      };
    }
    return { handled: true, lines: ["§c[Nick] usage: /pnick [list|on|off|reset|check <player>]"] };
  }

  private async handleStats(args: string[]): Promise<CommandResult> {
    const [name] = args;
    if (!name) return { handled: true, lines: ["§c[Stats] usage: /pstats <player>"] };
    if (!this.stats.configured) {
      return { handled: true, lines: ["§c[Stats] HYPIXEL_API_KEY is not set on the proxy process"] };
    }
    try {
      const stats = await this.stats.lookup(name);
      const blacklistEntry = this.blacklist.get(stats.name);
      const lines = formatPlayerStats(stats);
      if (blacklistEntry) lines.push(`§c[Blacklist] §f${stats.name} is blacklisted${blacklistEntry.note ? `: ${blacklistEntry.note}` : ""}`);
      return { handled: true, lines };
    } catch (error) {
      return { handled: true, lines: [`§c[Stats] ${error instanceof Error ? error.message : String(error)}`] };
    }
  }
}
