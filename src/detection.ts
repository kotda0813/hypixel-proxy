import type { CastleBed, CastleTeam, CastleTracker } from "./castle.ts";
import { stripFormatting } from "./text.ts";

const bedBySymbol: Record<string, CastleBed> = {
  "♥": "heart",
  "★": "star",
  "■": "square",
};

export interface DetectionResult {
  game?: "castle" | "bedwars" | "duels";
  messages: string[];
}

export function detectFromText(rawText: string, castle: CastleTracker): DetectionResult {
  const text = stripFormatting(rawText);
  const lower = text.toLowerCase();
  const messages: string[] = [];
  let game: DetectionResult["game"];

  if (lower.includes("castle") || lower.includes("40v40")) game = "castle";
  else if (lower.includes("bed wars") || lower.includes("bedwars")) game = "bedwars";
  else if (lower.includes("duels")) game = "duels";

  const streakMatch = text.match(/(\d+)\s+streak points?/i);
  if (streakMatch) {
    castle.setStreakPoints(Number(streakMatch[1]));
    messages.push(`streak points -> ${streakMatch[1]}`);
    game = "castle";
  }

  const bedDestroyed = /(destroyed|broken|lost)/i.test(text) && /bed/i.test(text);
  if (bedDestroyed) {
    const symbol = Object.keys(bedBySymbol).find((candidate) => text.includes(candidate));
    const namedBed = (["heart", "star", "square"] as CastleBed[]).find((bed) =>
      lower.includes(bed),
    );
    const bed = symbol ? bedBySymbol[symbol] : namedBed;
    const team: CastleTeam | undefined = /\byour\b|\bown\b/.test(lower)
      ? "own"
      : /\benemy\b|\btheir\b/.test(lower)
        ? "enemy"
        : undefined;
    if (bed && team) {
      messages.push(castle.setBed(team, bed, "broken"));
      game = "castle";
    }
  }

  // Scoreboard-style bed lines, e.g. "♥ Heart: ✓" or "★ Star: ✗".
  for (const [symbol, bed] of Object.entries(bedBySymbol)) {
    if (!text.includes(symbol)) continue;
    if (/[✓✔]/.test(text)) {
      // Without team context, only record it as an event message.
      messages.push(`${bed} bed appears alive`);
    } else if (/[✗✘x]/i.test(text) && /bed|heart|star|square/i.test(text)) {
      messages.push(`${bed} bed appears broken`);
    }
  }

  return { game, messages };
}
