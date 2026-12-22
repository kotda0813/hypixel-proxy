export interface PlayerStats {
  name: string;
  uuid: string;
  networkLevel?: number;
  duelsWins?: number;
  duelsLosses?: number;
  duelsWlr?: number;
  bedwarsWins?: number;
  bedwarsFinalKills?: number;
  bedwarsFinalDeaths?: number;
  bedwarsFkdr?: number;
}

type FetchFn = typeof fetch;

export class StatsService {
  private cache = new Map<string, { expiresAt: number; stats: PlayerStats }>();
  private pending = new Map<string, Promise<PlayerStats>>();

  constructor(
    private readonly apiKey = process.env.HYPIXEL_API_KEY,
    private readonly fetchFn: FetchFn = fetch,
    private readonly ttlMs = 5 * 60 * 1000,
  ) {}

  get configured(): boolean {
    return Boolean(this.apiKey);
  }

  async lookup(name: string): Promise<PlayerStats> {
    const key = name.toLowerCase();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.stats;
    const pending = this.pending.get(key);
    if (pending) return pending;

    const promise = this.fetchStats(name)
      .then((stats) => {
        this.cache.set(key, { expiresAt: Date.now() + this.ttlMs, stats });
        return stats;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, promise);
    return promise;
  }

  peekCached(name: string): PlayerStats | undefined {
    const cached = this.cache.get(name.toLowerCase());
    return cached && cached.expiresAt > Date.now() ? cached.stats : undefined;
  }

  clearCache(): void {
    this.cache.clear();
  }

  private async fetchStats(name: string): Promise<PlayerStats> {
    if (!this.apiKey) {
      throw new Error("HYPIXEL_API_KEY is not set");
    }

    const profileResponse = await this.fetchFn(
      `https://api.minecraftservices.com/minecraft/profile/lookup/name/${encodeURIComponent(name)}`,
    );
    if (!profileResponse.ok) throw new Error(`Minecraft profile lookup failed (${profileResponse.status})`);
    const profile = (await profileResponse.json()) as { id?: string; name?: string };
    if (!profile.id) throw new Error("Player not found");

    const response = await this.fetchFn(
      `https://api.hypixel.net/v2/player?uuid=${encodeURIComponent(profile.id)}`,
      { headers: { "API-Key": this.apiKey } },
    );
    if (!response.ok) throw new Error(`Hypixel API failed (${response.status})`);
    const body = (await response.json()) as {
      success?: boolean;
      player?: {
        displayname?: string;
        networkExp?: number;
        stats?: {
          Duels?: Record<string, number>;
          Bedwars?: Record<string, number>;
        };
      };
    };
    if (!body.success || !body.player) throw new Error("Hypixel player data unavailable");

    const duels = body.player.stats?.Duels ?? {};
    const bedwars = body.player.stats?.Bedwars ?? {};
    const duelsWins = duels.wins;
    const duelsLosses = duels.losses;
    const finalKills = bedwars.final_kills_bedwars;
    const finalDeaths = bedwars.final_deaths_bedwars;

    return {
      name: body.player.displayname ?? profile.name ?? name,
      uuid: profile.id,
      networkLevel:
        body.player.networkExp === undefined
          ? undefined
          : Math.floor((Math.sqrt(body.player.networkExp * 2 + 30625) - 125) / 50) + 1,
      duelsWins,
      duelsLosses,
      duelsWlr:
        duelsWins === undefined || !duelsLosses ? undefined : duelsWins / duelsLosses,
      bedwarsWins: bedwars.wins_bedwars,
      bedwarsFinalKills: finalKills,
      bedwarsFinalDeaths: finalDeaths,
      bedwarsFkdr:
        finalKills === undefined || !finalDeaths ? undefined : finalKills / finalDeaths,
    };
  }
}

export function formatPlayerStats(stats: PlayerStats): string[] {
  const value = (input: number | undefined, digits = 0) =>
    input === undefined ? "?" : input.toFixed(digits);
  return [
    `§6[Stats] §f${stats.name} §7lvl §e${value(stats.networkLevel)}`,
    `§6[Stats] §fDuels W/L §e${value(stats.duelsWins)}/${value(stats.duelsLosses)} §7WLR §e${value(stats.duelsWlr, 2)}`,
    `§6[Stats] §fBedWars wins §e${value(stats.bedwarsWins)} §7finals §e${value(stats.bedwarsFinalKills)}/${value(stats.bedwarsFinalDeaths)} §7FKDR §e${value(stats.bedwarsFkdr, 2)}`,
  ];
}
