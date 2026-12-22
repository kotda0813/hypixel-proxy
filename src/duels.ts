export type DuelsMode =
  | "UHC"
  | "SkyWars"
  | "Bridge"
  | "Sumo"
  | "Classic"
  | "OP"
  | "Combo"
  | "NoDebuff"
  | "Bow"
  | "Blitz"
  | "MegaWalls"
  | "Boxing"
  | "Parkour"
  | "Unknown";

export type DuelsPhase = "lobby" | "queue" | "pregame" | "live" | "ended";

export interface DuelsState {
  mode: DuelsMode;
  phase: DuelsPhase;
  opponent?: string;
  wins?: number;
  losses?: number;
  startedAt?: number;
  lastEvent?: string;
}

const modePatterns: [RegExp, DuelsMode][] = [
  [/uhc/i, "UHC"],
  [/skywars/i, "SkyWars"],
  [/bridge/i, "Bridge"],
  [/sumo/i, "Sumo"],
  [/classic/i, "Classic"],
  [/\bop\b/i, "OP"],
  [/combo/i, "Combo"],
  [/nodebuff|no debuff/i, "NoDebuff"],
  [/\bbow\b/i, "Bow"],
  [/blitz/i, "Blitz"],
  [/mega ?walls/i, "MegaWalls"],
  [/boxing/i, "Boxing"],
  [/parkour/i, "Parkour"],
];

/**
 * Duels match tracking from chat/scoreboard/roster signals.
 * Clean-room heuristics: mode names in scoreboard/title, join messages,
 * countdown/start messages, and end-of-game summaries.
 */
export class DuelsTracker {
  onResult?: (result: "win" | "loss", mode: DuelsMode, opponent?: string) => void;
  state: DuelsState = { mode: "Unknown", phase: "lobby" };
  sessionWins = 0;
  sessionLosses = 0;

  observeText(text: string, ownName?: string, now = Date.now()): string | undefined {
    const plain = text.replace(/§[0-9a-fk-or]/gi, "");
    for (const [pattern, mode] of modePatterns) {
      if (pattern.test(plain) && /duel/i.test(plain)) {
        // Real Hypixel start banner: "Classic Duel" / "UHC Duel" etc.
        this.state.mode = mode;
      }
    }
    if (/duels/i.test(plain) && this.state.phase === "lobby") {
      this.state.phase = "queue";
    }
    const joined = plain.match(/^([A-Za-z0-9_]{3,16}) has joined \(\d+\/\d+\)!/);
    if (joined && joined[1] !== ownName) {
      this.state.opponent = joined[1];
      if (this.state.phase === "lobby" || this.state.phase === "queue") {
        this.state.phase = "pregame";
      }
      return `opponent ${joined[1]}`;
    }
    if (/the game starts in [2-9]|starting in [2-9]/i.test(plain)) {
      this.state.phase = "pregame";
    }
    // Real Hypixel: countdown ends with "The game starts in 1 second!"
    // followed by "<Mode> Duel" / "Eliminate your opponents!" and
    // "Opponent: [RANK] Name".
    const opponentLine = plain.match(/^Opponent:\s*(?:\[[^\]]+\]\s*)?([A-Za-z0-9_]{1,16})/);
    if (opponentLine) {
      this.state.opponent = opponentLine[1];
      this.state.phase = "live";
      this.state.startedAt = now;
      return `opponent ${opponentLine[1]}`;
    }
    if (/eliminate your opponents/i.test(plain)) {
      this.state.phase = "live";
      this.state.startedAt = now;
      return "match live";
    }
    if (/^fight!|the game has started|match started/i.test(plain)) {
      this.state.phase = "live";
      this.state.startedAt = now;
      return "match live";
    }
    // Real Hypixel end banner: "[MVP+] Name [VIP+] Name WINNER!" and
    // "<Mode> Duel - 00:21". Fall back to "Winner: Name".
    const winner =
      plain.match(/([A-Za-z0-9_]{1,16})\s+WINNER!/) ??
      plain.match(/winner[:\-]?\s*([A-Za-z0-9_]{1,16})/i);
    if (winner) {
      this.state.phase = "ended";
      const won = Boolean(ownName && winner[1].toLowerCase() === ownName.toLowerCase());
      if (won) this.sessionWins++;
      else this.sessionLosses++;
      this.onResult?.(won ? "win" : "loss", this.state.mode, this.state.opponent);
      this.state.lastEvent = `winner ${winner[1]}`;
      return this.state.lastEvent;
    }
    if (/you (won|lost) the (game|match|duel)/i.test(plain)) {
      this.state.phase = "ended";
      const won = /won/i.test(plain);
      if (won) this.sessionWins++;
      else this.sessionLosses++;
      this.onResult?.(won ? "win" : "loss", this.state.mode, this.state.opponent);
    }
    return undefined;
  }

  /** Infer opponent from roster when exactly one other player is present. */
  inferOpponent(rosterNames: string[], ownName?: string): string | undefined {
    const others = rosterNames.filter((name) => name && name !== ownName);
    if (others.length === 1) {
      this.state.opponent = others[0];
      return others[0];
    }
    return this.state.opponent;
  }

  reset(): void {
    this.state = { mode: "Unknown", phase: "lobby" };
  }

  summaryLines(): string[] {
    const s = this.state;
    return [
      `§6[Duels] §fmode=§e${s.mode} §fphase=§e${s.phase} §fopponent=§e${s.opponent ?? "?"}`,
      `§6[Duels] §fsession §a${this.sessionWins}W §c${this.sessionLosses}L` +
        (s.lastEvent ? ` §7last: ${s.lastEvent}` : ""),
    ];
  }
}
