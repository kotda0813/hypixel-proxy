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
import { TabTags, type ManualTag } from "./tab-tags.ts";
import { StatsService, formatPlayerStats } from "./stats.ts";
import { TimerManager } from "./timers.ts";
import { ScriptEngine } from "./scripts.ts";
import { CheatDb, type CheatTag } from "./cheat-db.ts";
import { ReplayTracker } from "./replay.ts";
import { Denicker } from "./denick.ts";
import { DuelsTracker } from "./duels.ts";
import { SessionStatsStore } from "./session-stats.ts";
import { reviewReport } from "./review.ts";

export interface CommandResult {
  handled: boolean;
  lines: string[];
}

const pass: CommandResult = { handled: false, lines: [] };

export class CommandRouter {
  lagAlerts = true;

  readonly timers: TimerManager;
  readonly nickChecker: NickChecker;
  readonly tabTags = new TabTags();
  readonly scripts: ScriptEngine;
  readonly cheatDb = new CheatDb();
  readonly replays = new ReplayTracker();
  readonly denicker = new Denicker();
  readonly duels = new DuelsTracker();
  readonly sessionStats = new SessionStatsStore();
  readonly startedAt = Date.now();

  constructor(
    readonly lag = new LagMonitor(),
    readonly castle = new CastleTracker(),
    readonly session = new SessionTracker(),
    readonly blacklist = new Blacklist(),
    readonly stats = new StatsService(),
    onTimerExpire: (name: string) => void = () => {},
    onPossibleNick: (nick: PossibleNick) => void = () => {},
    onScriptMessage: (text: string) => void = () => {},
    onScriptLog: (message: string) => void = () => {},
  ) {
    this.timers = new TimerManager((timer) => onTimerExpire(timer.name));
    this.nickChecker = new NickChecker(onPossibleNick);
    this.scripts = new ScriptEngine(undefined, onScriptMessage, onScriptLog);
    this.duels.onResult = (result, mode, opponent) => {
      try {
        this.sessionStats.record({ game: "Duels", mode, opponent, result });
      } catch {}
    };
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
    if (command === "psession") {
      return {
        handled: true,
        lines: [
          ...this.session.summaryLines(),
          ...this.sessionStats.summaryLines(this.startedAt),
        ],
      };
    }
    if (command === "pwin" || command === "pwins") {
      return {
        handled: true,
        lines: [
          "§6[Stats] §fthis session",
          ...this.sessionStats.summaryLines(this.startedAt),
          "§6[Stats] §fall time (from match log)",
          ...this.sessionStats.summaryLines(),
        ],
      };
    }
    if (command === "pping") return this.handlePing(args);
    if (command === "pstats") return this.handleStats(args);
    if (command === "pnick") return this.handleNick(args);
    if (command === "ptab") return this.handleTab(args);
    if (command === "ptag") return this.handleTag(args);
    if (command === "pscript") return this.handleScript(args);
    if (command === "pdb") return this.handleCheatDb(args);
    if (command === "preplay") return { handled: true, lines: this.replays.lines() };
    if (command === "preport") return this.handleReport(args);
    if (command === "pduels") {
      if (args[0] === "reset") {
        this.duels.reset();
        return { handled: true, lines: ["§6[Duels] §freset"] };
      }
      this.duels.inferOpponent(
        [...this.session.roster.values()].map((player) => player.name ?? ""),
      );
      const lines = this.duels.summaryLines();
      const opponent = this.duels.state.opponent;
      if (opponent && this.stats.configured) {
        try {
          const stats = await this.stats.lookup(opponent);
          lines.push(
            `§6[Duels] §f${opponent} §7level=${stats.networkLevel ?? "?"} WLR=${stats.duelsWlr?.toFixed(2) ?? "?"}`,
          );
        } catch {}
      }
      return { handled: true, lines };
    }
    if (command === "pdenick") {
      if (args[0] && args[1]) {
        this.denicker.setManual(args[0], args[1]);
        return { handled: true, lines: [`§6[Denick] §e${args[0]} §7→ §f${args[1]} §7(manual)`] };
      }
      return { handled: true, lines: this.denicker.lines() };
    }
    const scriptLines = await this.scripts.runCommand(command, args);
    if (scriptLines !== undefined) return { handled: true, lines: scriptLines };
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
          "§e/ptab on|off §7- cheat/blacklist/nick/stats tags in tab list",
          "§e/ptag <player> cheater|sniper|sus|legit|friend|clear",
          "§e/pscript list|reload §7- user scripts from ./scripts",
          "§e/pdb add <player> cheater|sniper|sus|legit|friend [reason]",
          "§e/pdb list|check <player>|remove <player>|stats|export|import <url>",
          "§e/preplay §7- captured replay IDs (auto at game end)",
          "§e/preport <player> cheater|sniper|sus [reason] §7- report with latest replay",
          "§e/pdenick [nick realname] §7- denicked players / manual mapping",
          "§e/pduels [reset] §7- duels mode/phase/opponent/session",
          "§e/pwin §7- win/loss session stats from match log",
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

  private handleTab(args: string[]): CommandResult {
    const [subcommand] = args;
    if (subcommand === "on" || subcommand === "off") {
      this.tabTags.enabled = subcommand === "on";
      return { handled: true, lines: [`§6[Tab] §ftags §e${subcommand}`] };
    }
    return {
      handled: true,
      lines: [
        `§6[Tab] §ftags ${this.tabTags.enabled ? "§aon" : "§coff"} §7- shows [CHEATER]/[SNIPER]/[BLACKLIST]/[NICK?]/[FKDR] in tab list`,
        "§7Tag players with /ptag <player> cheater|sniper|sus|legit|friend|clear",
      ],
    };
  }

  private handleTag(args: string[]): CommandResult {
    const [name, tag] = args;
    if (!name || !tag) {
      const tags = this.tabTags.listTags();
      return {
        handled: true,
        lines: tags.length
          ? tags.map((entry) => `§6[Tag] §f${entry.name} §e${entry.tag}`)
          : ["§6[Tag] §fno manual tags. Usage: /ptag <player> cheater|sniper|sus|legit|friend|clear"],
      };
    }
    if (tag === "clear") {
      this.tabTags.removeTag(name);
      return { handled: true, lines: [`§6[Tag] §f${name} tag cleared`] };
    }
    const valid: ManualTag[] = ["cheater", "sniper", "sus", "legit", "friend"];
    if (!valid.includes(tag as ManualTag)) {
      return { handled: true, lines: ["§c[Tag] usage: /ptag <player> cheater|sniper|sus|legit|friend|clear"] };
    }
    this.tabTags.setTag(name, tag as ManualTag);
    return { handled: true, lines: [`§6[Tag] §f${name} tagged §e${tag} §7(shows in tab list)`] };
  }

  private async handleScript(args: string[]): Promise<CommandResult> {
    if (args[0] === "reload") {
      await this.scripts.loadAll();
      return { handled: true, lines: ["§6[Script] §freloaded", ...this.scripts.summaryLines()] };
    }
    return { handled: true, lines: this.scripts.summaryLines() };
  }

  private async handleCheatDb(args: string[]): Promise<CommandResult> {
    const [subcommand, name, tag, ...rest] = args;
    if (!subcommand || subcommand === "list") {
      return { handled: true, lines: this.cheatDb.lines() };
    }
    if (subcommand === "stats") {
      const counts = this.cheatDb.stats();
      return {
        handled: true,
        lines: [
          `§6[CheatDB] §ftotal §e${this.cheatDb.size} §7cheater=${counts.cheater} sniper=${counts.sniper} sus=${counts.sus} legit=${counts.legit} friend=${counts.friend}`,
        ],
      };
    }
    if (subcommand === "add") {
      const valid: CheatTag[] = ["cheater", "sniper", "sus", "legit", "friend"];
      if (!name || !valid.includes(tag as CheatTag)) {
        return { handled: true, lines: ["§c[CheatDB] usage: /pdb add <player> cheater|sniper|sus|legit|friend [reason]"] };
      }
      const replay = this.replays.latest();
      const entry = this.cheatDb.add({
        name,
        tag: tag as CheatTag,
        reason: rest.join(" ") || undefined,
        evidence: replay?.command,
      });
      await this.cheatDb.save().catch(() => {});
      return { handled: true, lines: [`§6[CheatDB] §f${entry.name} -> §e${entry.tag} §7(saved, shows in tab)`] };
    }
    if (subcommand === "remove") {
      if (!name) return { handled: true, lines: ["§c[CheatDB] usage: /pdb remove <player>"] };
      const removed = this.cheatDb.remove(name);
      await this.cheatDb.save().catch(() => {});
      return { handled: true, lines: [`§6[CheatDB] §f${name} ${removed ? "removed" : "not found"}`] };
    }
    if (subcommand === "check") {
      if (!name) return { handled: true, lines: ["§c[CheatDB] usage: /pdb check <player>"] };
      const entry = this.cheatDb.get(name);
      return {
        handled: true,
        lines: entry
          ? [
              `§6[CheatDB] §f${entry.name} §e${entry.tag} §7confidence ${entry.confidence}% via ${entry.source}`,
              ...(entry.reason ? [`§7reason: ${entry.reason}`] : []),
              ...(entry.evidence ? [`§7evidence: ${entry.evidence}`] : []),
            ]
          : [`§6[CheatDB] §f${name} §7not in database`],
      };
    }
    if (subcommand === "export") {
      await this.cheatDb.save().catch(() => {});
      return {
        handled: true,
        lines: [`§6[CheatDB] §fexported ${this.cheatDb.size} entries to §e${this.cheatDb.filePath}`],
      };
    }
    if (subcommand === "sync") {
      const urls = (process.env.PROXY_CHEAT_LIST_URLS ?? "")
        .split(",")
        .map((url) => url.trim())
        .filter(Boolean);
      if (name) urls.push(name);
      if (urls.length === 0) {
        return { handled: true, lines: ["§c[CheatDB] set PROXY_CHEAT_LIST_URLS or /pdb sync <url>"] };
      }
      try {
        const merged = await this.cheatDb.syncFromUrls(urls);
        return { handled: true, lines: [`§6[CheatDB] §fsynced §e${merged} §fentries from ${urls.length} list(s), total ${this.cheatDb.size}`] };
      } catch (error) {
        return { handled: true, lines: [`§c[CheatDB] sync failed: ${error instanceof Error ? error.message : error}`] };
      }
    }
    if (subcommand === "import") {
      const url = name;
      if (!url || !/^https:\/\//.test(url)) {
        return { handled: true, lines: ["§c[CheatDB] usage: /pdb import <https-url-to-json>"] };
      }
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const merged = this.cheatDb.importJson(await response.text(), url);
        await this.cheatDb.save().catch(() => {});
        return { handled: true, lines: [`§6[CheatDB] §fimported/merged §e${merged} §fentries`] };
      } catch (error) {
        return { handled: true, lines: [`§c[CheatDB] import failed: ${error instanceof Error ? error.message : error}`] };
      }
    }
    return { handled: true, lines: ["§c[CheatDB] usage: /pdb list|add|remove|check|stats|export|import"] };
  }

  private async handleReport(args: string[]): Promise<CommandResult> {
    const [name, tag, ...rest] = args;
    const valid: CheatTag[] = ["cheater", "sniper", "sus", "legit", "friend"];
    if (!name || !valid.includes(tag as CheatTag)) {
      return { handled: true, lines: ["§c[Report] usage: /preport <player> cheater|sniper|sus [reason]"] };
    }
    const replay = this.replays.latest();
    const reason = rest.join(" ") || undefined;
    let stats;
    try {
      stats = this.stats.configured ? await this.stats.lookup(name) : undefined;
    } catch {
      stats = undefined;
    }
    const review = reviewReport({
      tag,
      hasReplay: Boolean(replay),
      hasEvidenceLink: false,
      stats,
      possibleNick: this.nickChecker.possibleNicks.some(
        (nick) => nick.name.toLowerCase() === name.toLowerCase(),
      ),
      alreadyListed: Boolean(this.cheatDb.get(name)),
    });
    const lines = [
      `§6[Report] §f${name} §e${tag} §7replay: ${replay ? replay.command : "none captured"}`,
      `§6[Report] §freview score (reference) §e${review.score}/100 §7(${review.verdict})`,
      ...review.reasons.map((reasonText) => `§7  ${reasonText}`),
    ];
    const webhook = process.env.DISCORD_REPORT_WEBHOOK_URL;
    if (webhook) {
      try {
        const response = await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            embeds: [
              {
                title: `Report: ${name} (${tag})`,
                color: review.verdict === "auto-approve" ? 0xff0000 : 0xffaa00,
                fields: [
                  { name: "Replay", value: replay ? replay.command : "none", inline: false },
                  { name: "Reason", value: reason ?? "-", inline: false },
                  {
                    name: "Auto-review",
                    value: `${review.score}/100 ${review.verdict}\n${review.reasons.join("\n")}`,
                    inline: false,
                  },
                ],
              },
            ],
          }),
        });
        lines.push(
          response.ok
            ? "§a[Report] sent to Discord review channel"
            : `§c[Report] Discord webhook failed (${response.status})`,
        );
      } catch (error) {
        lines.push(`§c[Report] Discord webhook error: ${error instanceof Error ? error.message : error}`);
      }
    } else {
      lines.push("§7Set DISCORD_REPORT_WEBHOOK_URL to send reports to Discord");
    }
    return { handled: true, lines };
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
