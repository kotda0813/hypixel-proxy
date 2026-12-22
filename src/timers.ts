export interface TimerInfo {
  name: string;
  endsAt: number;
  durationSec: number;
}

export class TimerManager {
  private timers = new Map<string, { info: TimerInfo; handle: ReturnType<typeof setTimeout> }>();

  constructor(private readonly onExpire: (timer: TimerInfo) => void = () => {}) {}

  start(name: string, durationSec: number, now = Date.now()): TimerInfo {
    this.cancel(name);
    const info: TimerInfo = {
      name,
      durationSec,
      endsAt: now + durationSec * 1000,
    };
    const handle = setTimeout(() => {
      this.timers.delete(name);
      this.onExpire(info);
    }, durationSec * 1000);
    if (typeof handle === "object" && "unref" in handle) handle.unref();
    this.timers.set(name, { info, handle });
    return info;
  }

  cancel(name: string): boolean {
    const existing = this.timers.get(name);
    if (!existing) return false;
    clearTimeout(existing.handle);
    this.timers.delete(name);
    return true;
  }

  list(now = Date.now()): TimerInfo[] {
    return [...this.timers.values()]
      .map(({ info }) => info)
      .filter((timer) => timer.endsAt > now)
      .sort((a, b) => a.endsAt - b.endsAt);
  }

  lines(now = Date.now()): string[] {
    const timers = this.list(now);
    if (timers.length === 0) return ["§6[Timer] §fno active timers"];
    return timers.map((timer) => {
      const remaining = Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
      return `§6[Timer] §e${timer.name} §f${remaining}s`;
    });
  }

  clear(): void {
    for (const { handle } of this.timers.values()) clearTimeout(handle);
    this.timers.clear();
  }
}
