export type CastleTeam = "own" | "enemy";
export type CastleBed = "heart" | "star" | "square";
export type BedState = "unknown" | "alive" | "broken";

export interface CastleEvent {
  at: number;
  message: string;
}

const bedSymbols: Record<CastleBed, string> = {
  heart: "♥",
  star: "★",
  square: "■",
};

export class CastleTracker {
  private beds: Record<CastleTeam, Record<CastleBed, BedState>> = {
    own: { heart: "unknown", star: "unknown", square: "unknown" },
    enemy: { heart: "unknown", star: "unknown", square: "unknown" },
  };
  private alive: Partial<Record<CastleTeam, number>> = {};
  private streakPoints?: number;
  private events: CastleEvent[] = [];

  reset(): void {
    this.beds = {
      own: { heart: "unknown", star: "unknown", square: "unknown" },
      enemy: { heart: "unknown", star: "unknown", square: "unknown" },
    };
    this.alive = {};
    this.streakPoints = undefined;
    this.events = [];
  }

  setBed(team: CastleTeam, bed: CastleBed, state: BedState, now = Date.now()): string {
    this.beds[team][bed] = state;
    const message = `${team} ${bedSymbols[bed]} ${bed} bed -> ${state}`;
    this.events.push({ at: now, message });
    return message;
  }

  setAlive(team: CastleTeam, count: number): void {
    this.alive[team] = Math.max(0, Math.min(40, Math.round(count)));
  }

  setStreakPoints(points: number): void {
    this.streakPoints = Math.max(0, Math.round(points));
  }

  summaryLines(): string[] {
    const formatTeam = (team: CastleTeam) => {
      const beds = (Object.keys(bedSymbols) as CastleBed[])
        .map((bed) => {
          const state = this.beds[team][bed];
          const color = state === "alive" ? "§a" : state === "broken" ? "§c" : "§7";
          return `${color}${bedSymbols[bed]}${bed}`;
        })
        .join(" ");
      const alive = this.alive[team] === undefined ? "?" : String(this.alive[team]);
      return `§6[Castle] §f${team}: ${beds} §7| alive §e${alive}§7/40`;
    };

    const lines = [formatTeam("own"), formatTeam("enemy")];
    if (this.streakPoints !== undefined) {
      const next =
        this.streakPoints < 30
          ? `${30 - this.streakPoints} to Tier 1`
          : this.streakPoints < 60
            ? `${60 - this.streakPoints} to Tier 2`
            : "Tier 2 ready";
      lines.push(`§6[Castle] §fstreak points §e${this.streakPoints} §7(${next})`);
    }
    return lines;
  }

  recentEvents(limit = 5): CastleEvent[] {
    return this.events.slice(-limit);
  }
}

export function parseCastleTeam(value: string | undefined): CastleTeam | undefined {
  if (value === "own" || value === "ally" || value === "us") return "own";
  if (value === "enemy" || value === "them") return "enemy";
  return undefined;
}

export function parseCastleBed(value: string | undefined): CastleBed | undefined {
  if (value === "heart" || value === "star" || value === "square") return value;
  return undefined;
}

export function parseBedState(value: string | undefined): BedState | undefined {
  if (value === "alive" || value === "broken" || value === "unknown") return value;
  return undefined;
}
