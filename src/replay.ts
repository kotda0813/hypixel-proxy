export interface ReplayRef {
  id: string; // uuid
  code?: string; // short #code
  command: string; // /replay <uuid> #<code>
  seenAt: number;
  context?: string;
}

const replayPattern =
  /\/replay\s+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\s+#([0-9a-f]{6,10}))?/i;

/**
 * Captures Hypixel replay references automatically.
 *
 * Hypixel shows a clickable replay message at the end of a game; the
 * click event carries "/replay <uuid> #<code>". We scan both the plain
 * chat text and the raw chat component JSON (clickEvent values), keep a
 * history, and attach the latest replay to reports as evidence.
 */
export class ReplayTracker {
  history: ReplayRef[] = [];

  observeText(text: string, now = Date.now()): ReplayRef | undefined {
    const match = text.match(replayPattern);
    if (!match) return undefined;
    return this.record(match[1], match[2], now, text.slice(0, 120));
  }

  /** Scan a raw chat component (object or JSON string) recursively. */
  observeComponent(component: unknown, now = Date.now()): ReplayRef | undefined {
    const found = findReplayInValue(component);
    if (!found) return undefined;
    return this.record(found.id, found.code, now);
  }

  private record(
    id: string,
    code: string | undefined,
    now: number,
    context?: string,
  ): ReplayRef {
    const existing = this.history.find((replay) => replay.id === id);
    if (existing) return existing;
    const replay: ReplayRef = {
      id,
      code,
      command: `/replay ${id}${code ? ` #${code}` : ""}`,
      seenAt: now,
      context,
    };
    this.history.push(replay);
    if (this.history.length > 50) this.history.shift();
    return replay;
  }

  latest(): ReplayRef | undefined {
    return this.history[this.history.length - 1];
  }

  lines(limit = 5): string[] {
    if (this.history.length === 0) {
      return ["§6[Replay] §fno replay captured yet §7(finishing a game captures it automatically)"];
    }
    return this.history
      .slice(-limit)
      .reverse()
      .map((replay) => `§6[Replay] §e${replay.command} §7${new Date(replay.seenAt).toLocaleTimeString()}`);
  }
}

function findReplayInValue(value: unknown): { id: string; code?: string } | undefined {
  if (typeof value === "string") {
    const match = value.match(replayPattern);
    return match ? { id: match[1], code: match[2] } : undefined;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findReplayInValue(item);
      if (found) return found;
    }
    return undefined;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      const found = findReplayInValue(item);
      if (found) return found;
    }
  }
  return undefined;
}
