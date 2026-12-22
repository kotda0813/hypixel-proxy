export interface DenickResult {
  displayedName: string;
  realName: string;
  realUuid?: string;
  via: "skin" | "manual";
  seenAt: number;
}

interface TexturePayload {
  profileId?: string;
  profileName?: string;
}

/**
 * Denick via skin texture payload.
 *
 * Mojang-signed texture properties embed the skin owner's profileId and
 * profileName. A nicked player who kept their own skin (instead of a
 * Hypixel nick skin) therefore reveals the real account in player_info.
 * This only reads data the server already sent to the client; it does
 * not query external denick databases or lobby bots.
 */
export class Denicker {
  results = new Map<string, DenickResult>();
  manual = new Map<string, string>();

  /** Feed player_info entries; returns newly denicked players. */
  observePlayerInfo(data: unknown, now = Date.now()): DenickResult[] {
    const found: DenickResult[] = [];
    const entries = (data as { data?: unknown[] })?.data;
    if (!Array.isArray(entries)) return found;
    for (const entry of entries) {
      const item = entry as {
        name?: string;
        properties?: { name?: string; value?: string }[];
      };
      if (!item.name || !Array.isArray(item.properties)) continue;
      for (const property of item.properties) {
        if (property.name !== "textures" || !property.value) continue;
        const payload = decodeTextures(property.value);
        if (!payload?.profileName) continue;
        if (payload.profileName.toLowerCase() === item.name.toLowerCase()) continue;
        const result: DenickResult = {
          displayedName: item.name,
          realName: payload.profileName,
          realUuid: payload.profileId,
          via: "skin",
          seenAt: now,
        };
        if (!this.results.has(item.name.toLowerCase())) found.push(result);
        this.results.set(item.name.toLowerCase(), result);
      }
    }
    return found;
  }

  setManual(nick: string, realName: string): void {
    this.manual.set(nick.toLowerCase(), realName);
  }

  lookup(name: string): DenickResult | undefined {
    const known = this.results.get(name.toLowerCase());
    if (known) return known;
    const manual = this.manual.get(name.toLowerCase());
    if (manual) {
      return { displayedName: name, realName: manual, via: "manual", seenAt: 0 };
    }
    return undefined;
  }

  lines(): string[] {
    const all = [...this.results.values()];
    if (all.length === 0 && this.manual.size === 0) {
      return ["§6[Denick] §fno denicked players yet §7(own-skin nicks reveal themselves)"];
    }
    return [
      ...all.map(
        (result) => `§6[Denick] §e${result.displayedName} §7→ §f${result.realName} §7(${result.via})`,
      ),
      ...[...this.manual.entries()].map(
        ([nick, real]) => `§6[Denick] §e${nick} §7→ §f${real} §7(manual)`,
      ),
    ];
  }
}

export function decodeTextures(value: string): TexturePayload | undefined {
  try {
    const json = Buffer.from(value, "base64").toString("utf8");
    return JSON.parse(json) as TexturePayload;
  } catch {
    return undefined;
  }
}
