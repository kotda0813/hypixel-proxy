export interface LagSpike {
  at: number;
  gapMs: number;
  estimatedTps?: number;
  severity: "minor" | "major" | "severe";
  reason: "packet_gap" | "low_tps" | "time_update_gap";
}

export interface LagSnapshot {
  estimatedTps?: number;
  lastPacketGapMs?: number;
  maxPacketGapMs: number;
  jitterMs?: number;
  packetCount: number;
  spikes: LagSpike[];
  tpsSamples: number[];
  status: "unknown" | "good" | "unstable" | "lagging";
}

interface TimeUpdate {
  age?: unknown;
}

function longToNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "bigint") return Number(value);
  if (Array.isArray(value) && value.length === 2) {
    const [high, low] = value as [number, number];
    return high * 2 ** 32 + (low >>> 0);
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.high === "number" && typeof record.low === "number") {
      return record.high * 2 ** 32 + (record.low >>> 0);
    }
  }
  return undefined;
}

/**
 * Estimates server health from clientbound packet timing.
 *
 * The strongest signal is `time_update`: world age should advance by about
 * 20 ticks per real second. Packet silence is a weaker signal because a
 * quiet lobby naturally sends fewer packets, so it uses a higher threshold.
 */
export class LagMonitor {
  private lastPacketAt?: number;
  private lastTimeUpdateAt?: number;
  private lastWorldAge?: number;
  private estimatedTps?: number;
  private lastPacketGapMs?: number;
  private maxPacketGapMs = 0;
  private jitterMs?: number;
  private packetCount = 0;
  private spikes: LagSpike[] = [];
  private tpsSamples: number[] = [];
  private lastSpikeAt = 0;

  constructor(
    private readonly options: {
      packetGapThresholdMs?: number;
      timeUpdateGapThresholdMs?: number;
      lowTpsThreshold?: number;
      spikeCooldownMs?: number;
      maxHistory?: number;
    } = {},
  ) {}

  observePacket(name: string, data: unknown, now = Date.now()): LagSpike | undefined {
    this.packetCount++;

    let spike: LagSpike | undefined;

    if (this.lastPacketAt !== undefined) {
      const gap = now - this.lastPacketAt;
      this.lastPacketGapMs = gap;
      this.maxPacketGapMs = Math.max(this.maxPacketGapMs, gap);

      const threshold = this.options.packetGapThresholdMs ?? 900;
      if (gap >= threshold) {
        spike = this.recordSpike(now, gap, "packet_gap");
      }
    }
    this.lastPacketAt = now;

    if (name === "update_time" || name === "time_update") {
      spike = this.observeTimeUpdate(data as TimeUpdate, now) ?? spike;
    }

    return spike;
  }

  private observeTimeUpdate(data: TimeUpdate, now: number): LagSpike | undefined {
    const age = longToNumber(data?.age);
    let spike: LagSpike | undefined;

    if (this.lastTimeUpdateAt !== undefined) {
      const elapsedMs = now - this.lastTimeUpdateAt;
      const expectedMs = 1000;
      const deviation = Math.abs(elapsedMs - expectedMs);
      this.jitterMs =
        this.jitterMs === undefined ? deviation : this.jitterMs * 0.8 + deviation * 0.2;

      if (age !== undefined && this.lastWorldAge !== undefined && elapsedMs > 0) {
        const tickDelta = age - this.lastWorldAge;
        // Ignore world switches and other discontinuities.
        if (tickDelta >= 0 && tickDelta <= 200) {
          const instantTps = Math.min(20, (tickDelta / elapsedMs) * 1000);
          this.estimatedTps =
            this.estimatedTps === undefined
              ? instantTps
              : this.estimatedTps * 0.65 + instantTps * 0.35;
          this.tpsSamples.push(this.estimatedTps);
          if (this.tpsSamples.length > 60) this.tpsSamples.shift();

          const lowTpsThreshold = this.options.lowTpsThreshold ?? 16;
          if (instantTps < lowTpsThreshold) {
            spike = this.recordSpike(now, elapsedMs, "low_tps", instantTps);
          }
        }
      }

      const gapThreshold = this.options.timeUpdateGapThresholdMs ?? 1600;
      if (!spike && elapsedMs >= gapThreshold) {
        spike = this.recordSpike(now, elapsedMs, "time_update_gap", this.estimatedTps);
      }
    }

    this.lastTimeUpdateAt = now;
    if (age !== undefined) this.lastWorldAge = age;
    return spike;
  }

  private recordSpike(
    at: number,
    gapMs: number,
    reason: LagSpike["reason"],
    estimatedTps = this.estimatedTps,
  ): LagSpike | undefined {
    const cooldown = this.options.spikeCooldownMs ?? 3000;
    if (at - this.lastSpikeAt < cooldown) return undefined;
    this.lastSpikeAt = at;

    const severity: LagSpike["severity"] =
      gapMs >= 3000 || (estimatedTps !== undefined && estimatedTps < 10)
        ? "severe"
        : gapMs >= 1800 || (estimatedTps !== undefined && estimatedTps < 14)
          ? "major"
          : "minor";

    const spike: LagSpike = { at, gapMs, estimatedTps, severity, reason };
    this.spikes.push(spike);
    const maxHistory = this.options.maxHistory ?? 50;
    if (this.spikes.length > maxHistory) this.spikes.splice(0, this.spikes.length - maxHistory);
    return spike;
  }

  snapshot(): LagSnapshot {
    const recentSpike = this.spikes.at(-1);
    const status: LagSnapshot["status"] =
      this.estimatedTps === undefined && this.packetCount < 20
        ? "unknown"
        : (this.estimatedTps !== undefined && this.estimatedTps < 15) ||
            recentSpike?.severity === "severe"
          ? "lagging"
          : (this.estimatedTps !== undefined && this.estimatedTps < 18.5) ||
              recentSpike !== undefined
            ? "unstable"
            : "good";

    return {
      estimatedTps: this.estimatedTps,
      lastPacketGapMs: this.lastPacketGapMs,
      maxPacketGapMs: this.maxPacketGapMs,
      jitterMs: this.jitterMs,
      packetCount: this.packetCount,
      spikes: [...this.spikes],
      tpsSamples: [...this.tpsSamples],
      status,
    };
  }

  reset(): void {
    this.lastPacketAt = undefined;
    this.lastTimeUpdateAt = undefined;
    this.lastWorldAge = undefined;
    this.estimatedTps = undefined;
    this.lastPacketGapMs = undefined;
    this.maxPacketGapMs = 0;
    this.jitterMs = undefined;
    this.packetCount = 0;
    this.spikes = [];
    this.tpsSamples = [];
    this.lastSpikeAt = 0;
  }
}

export function formatLagSnapshot(snapshot: LagSnapshot): string[] {
  const tps =
    snapshot.estimatedTps === undefined ? "?" : snapshot.estimatedTps.toFixed(1);
  const jitter = snapshot.jitterMs === undefined ? "?" : `${Math.round(snapshot.jitterMs)}ms`;
  return [
    `§6[Lag] §fstatus=§e${snapshot.status} §fTPS≈§e${tps} §fjitter=§e${jitter}`,
    `§6[Lag] §flast gap=§e${snapshot.lastPacketGapMs ?? "?"}ms §fmax gap=§e${snapshot.maxPacketGapMs}ms §fspikes=§e${snapshot.spikes.length}`,
  ];
}

export function formatLagGraph(samples: number[]): string[] {
  if (samples.length === 0) return ["§6[Lag] §fno TPS samples yet"];
  const blocks = "▁▂▃▄▅▆▇█";
  const graph = samples
    .map((tps) => blocks[Math.max(0, Math.min(blocks.length - 1, Math.floor((tps / 20) * blocks.length)))])
    .join("");
  return [`§6[Lag] §fTPS graph §7(0-20)`, `§e${graph}`];
}
