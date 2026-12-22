export interface RosterPlayer {
  uuid: string;
  name?: string;
  ping?: number;
  displayName?: string;
  joinedAt: number;
}

export class SessionTracker {
  readonly startedAt = Date.now();
  packetsIn = 0;
  packetsOut = 0;
  bytesIn = 0;
  bytesOut = 0;
  worldChanges = 0;
  roster = new Map<string, RosterPlayer>();
  scoreboardLines = new Set<string>();
  tabHeader = "";
  tabFooter = "";

  observeClientbound(name: string, data: unknown, bytes = 0): void {
    this.packetsIn++;
    this.bytesIn += bytes;
    if (name === "respawn" || name === "login") {
      this.worldChanges++;
      this.scoreboardLines.clear();
    }
    if (name === "player_info") this.observePlayerInfo(data);
    if (name === "playerlist_header") {
      const record = data as { header?: unknown; footer?: unknown };
      this.tabHeader = String(record.header ?? "");
      this.tabFooter = String(record.footer ?? "");
    }
    if (name.startsWith("scoreboard_")) this.observeScoreboard(name, data);
  }

  observeServerbound(bytes = 0): void {
    this.packetsOut++;
    this.bytesOut += bytes;
  }

  private observePlayerInfo(data: unknown): void {
    const packet = data as {
      action?: number | string;
      data?: Array<{
        UUID?: string;
        uuid?: string;
        name?: string;
        ping?: number;
        latency?: number;
        displayName?: string;
      }>;
    };
    for (const entry of packet.data ?? []) {
      const uuid = entry.UUID ?? entry.uuid;
      if (!uuid) continue;
      if (packet.action === 4 || packet.action === "remove_player") {
        this.roster.delete(uuid);
        continue;
      }
      const existing = this.roster.get(uuid);
      this.roster.set(uuid, {
        uuid,
        name: entry.name ?? existing?.name,
        ping: entry.ping ?? entry.latency ?? existing?.ping,
        displayName: entry.displayName ?? existing?.displayName,
        joinedAt: existing?.joinedAt ?? Date.now(),
      });
    }
  }

  private observeScoreboard(name: string, data: unknown): void {
    const record = data as Record<string, unknown>;
    for (const key of ["name", "displayText", "prefix", "suffix", "itemName"]) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) this.scoreboardLines.add(value);
    }
    if (Array.isArray(record.players)) {
      for (const player of record.players) {
        if (typeof player === "string") this.scoreboardLines.add(player);
      }
    }
    if (name === "scoreboard_objective" && record.action === 1) {
      this.scoreboardLines.clear();
    }
  }

  findPlayer(name: string): RosterPlayer | undefined {
    const lower = name.toLowerCase();
    return [...this.roster.values()].find((player) => player.name?.toLowerCase() === lower);
  }

  summaryLines(now = Date.now()): string[] {
    const uptimeSec = Math.floor((now - this.startedAt) / 1000);
    const minutes = Math.floor(uptimeSec / 60);
    const seconds = uptimeSec % 60;
    return [
      `§6[Session] §fuptime §e${minutes}m ${seconds}s §7| roster §e${this.roster.size} §7| worlds §e${this.worldChanges}`,
      `§6[Session] §fpackets in/out §e${this.packetsIn}/${this.packetsOut} §7| bytes §e${this.bytesIn}/${this.bytesOut}`,
    ];
  }

  rosterLines(limit = 20): string[] {
    const players = [...this.roster.values()]
      .filter((player) => player.name)
      .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
    if (players.length === 0) return ["§6[Who] §fno roster data yet"];
    const shown = players.slice(0, limit).map((player) => {
      const ping = player.ping === undefined ? "?" : `${player.ping}ms`;
      return `§f${player.name} §7(${ping})`;
    });
    const suffix = players.length > limit ? ` §7+${players.length - limit} more` : "";
    return [`§6[Who] §e${players.length} players`, shown.join("§7, ") + suffix];
  }
}
