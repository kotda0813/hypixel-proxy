export interface Violation {
  check: string;
  detail: string;
  vl: number;
  at: number;
}

interface Position {
  x: number;
  y: number;
  z: number;
  onGround?: boolean;
}

export interface AnticheatOptions {
  strict?: boolean;
  kickVl?: number;
  setbackVl?: number;
}

/**
 * A deliberately strict anticheat for the Fake Hypixel test server.
 *
 * It is not trying to be fair to every Hypixel mechanic (knockback, launch
 * pads, speed effects); it exists so proxy features and cheat-like packet
 * patterns can be exercised locally with visible alerts, setbacks, and kicks.
 */
export class Anticheat {
  vl = 0;
  violations: Violation[] = [];
  strict: boolean;
  private kickVl: number;
  private setbackVl: number;

  private lastPosition?: Position & { at: number };
  private lastGroundAt = 0;
  private lastY?: number;
  private fallStartY?: number;
  private packetTimes: number[] = [];
  private movementTimes: number[] = [];
  private attackTimes: number[] = [];
  private interactTimes: number[] = [];
  private chatTimes: number[] = [];
  private lastYaw?: number;
  private lastAttackAt = 0;
  private entityPositions = new Map<number, Position>();
  private lastDecayAt = Date.now();

  constructor(options: AnticheatOptions = {}) {
    this.strict = options.strict ?? true;
    this.kickVl = options.kickVl ?? 50;
    this.setbackVl = options.setbackVl ?? 15;
  }

  setEntityPosition(entityId: number, position: Position): void {
    this.entityPositions.set(entityId, position);
  }

  reset(): void {
    this.vl = 0;
    this.violations = [];
  }

  get shouldKick(): boolean {
    return this.vl >= this.kickVl;
  }

  get shouldSetback(): boolean {
    return this.vl >= this.setbackVl;
  }

  summaryLines(username: string): string[] {
    const recent = this.violations.slice(-5);
    const lines = [
      `§6[Anticheat] §f${username} VL=§e${this.vl} §7strict=${this.strict ? "on" : "off"} kickAt=${this.kickVl}`,
    ];
    for (const violation of recent) {
      lines.push(`§6[Anticheat] §c${violation.check} §7${violation.detail} (+${violation.vl} VL)`);
    }
    if (recent.length === 0) lines.push("§6[Anticheat] §ano violations");
    return lines;
  }

  observe(name: string, data: unknown, now = Date.now()): Violation[] {
    const found: Violation[] = [];
    const flag = (check: string, detail: string, vl: number) => {
      const violation = { check, detail, vl, at: now };
      this.vl += vl;
      this.violations.push(violation);
      if (this.violations.length > 100) this.violations.shift();
      found.push(violation);
    };

    // VL decays slowly so one lag spike does not permanently doom a player.
    if (now - this.lastDecayAt > 5000) {
      this.vl = Math.max(0, this.vl - 2);
      this.lastDecayAt = now;
    }

    this.packetTimes = prune(this.packetTimes, now, 1000);
    this.packetTimes.push(now);
    if (this.packetTimes.length > 350) flag("PacketFlood", `${this.packetTimes.length} packets/s`, 5);

    const record = (data ?? {}) as Record<string, unknown>;

    if (name === "position" || name === "position_look" || name === "look" || name === "flying") {
      this.movementTimes = prune(this.movementTimes, now, 1000);
      this.movementTimes.push(now);
      if (this.movementTimes.length > 32) {
        flag("Timer", `${this.movementTimes.length} movement packets/s`, 4);
      }
    }

    if (typeof record.yaw === "number" && typeof record.pitch === "number") {
      if (!Number.isFinite(record.yaw) || !Number.isFinite(record.pitch) || Math.abs(record.pitch) > 90) {
        flag("InvalidRotation", `yaw=${record.yaw} pitch=${record.pitch}`, 10);
      } else if (this.lastYaw !== undefined && now - this.lastAttackAt < 250) {
        const delta = Math.abs(angleDelta(record.yaw, this.lastYaw));
        if (delta > 120) flag("KillAuraRotation", `snap ${Math.round(delta)}° while attacking`, 6);
      }
      this.lastYaw = record.yaw;
    }

    if (name === "position" || name === "position_look") {
      const position = record as unknown as Position;
      if (![position.x, position.y, position.z].every(Number.isFinite)) {
        flag("InvalidPosition", "NaN/Infinity coordinate", 20);
      } else if (position.y < -64 || position.y > 320) {
        flag("InvalidPosition", `y=${position.y}`, 10);
      } else {
        this.checkMovement(position, now, flag);
      }
    }

    if (name === "use_entity") {
      const mouse = record.mouse;
      if (mouse === 1 || mouse === "attack") {
        this.lastAttackAt = now;
        this.attackTimes = prune(this.attackTimes, now, 1000);
        this.attackTimes.push(now);
        if (this.attackTimes.length > 20) {
          flag("AutoClicker", `${this.attackTimes.length} attacks/s`, 5);
        }
        const targetId = record.target;
        if (typeof targetId === "number" && this.lastPosition) {
          const target = this.entityPositions.get(targetId);
          if (target) {
            const distance = Math.hypot(
              target.x - this.lastPosition.x,
              target.y - this.lastPosition.y,
              target.z - this.lastPosition.z,
            );
            if (distance > 4.5) flag("Reach", `${distance.toFixed(2)} blocks`, 8);
          }
        }
      }
    }

    if (name === "block_dig" || name === "block_place") {
      this.interactTimes = prune(this.interactTimes, now, 1000);
      this.interactTimes.push(now);
      if (this.interactTimes.length > 35) {
        flag("FastInteract", `${this.interactTimes.length} block interactions/s`, 4);
      }
    }

    if (name === "chat") {
      this.chatTimes = prune(this.chatTimes, now, 2000);
      this.chatTimes.push(now);
      if (this.chatTimes.length > 6) flag("ChatSpam", `${this.chatTimes.length} messages/2s`, 3);
    }

    return found;
  }

  private checkMovement(
    position: Position,
    now: number,
    flag: (check: string, detail: string, vl: number) => void,
  ): void {
    const speedLimit = this.strict ? 11 : 16;
    if (this.lastPosition) {
      const dt = Math.max(1, now - this.lastPosition.at) / 1000;
      const horizontal = Math.hypot(
        position.x - this.lastPosition.x,
        position.z - this.lastPosition.z,
      );
      const speed = horizontal / dt;
      if (speed > speedLimit && horizontal > 0.5) {
        flag("Speed", `${speed.toFixed(1)} m/s`, speed > 25 ? 10 : 5);
      }
      const verticalSpeed = (position.y - this.lastPosition.y) / dt;
      if (verticalSpeed > 12) flag("Fly", `upward ${verticalSpeed.toFixed(1)} m/s`, 8);
    }

    if (position.onGround) {
      if (this.fallStartY !== undefined && this.lastY !== undefined) {
        const fall = this.fallStartY - position.y;
        if (fall > 6 && now - this.lastGroundAt < 400) {
          flag("NoFall", `fell ${fall.toFixed(1)} blocks too fast`, 5);
        }
      }
      this.lastGroundAt = now;
      this.fallStartY = undefined;
    } else {
      if (this.fallStartY === undefined) this.fallStartY = position.y;
      const airTime = now - this.lastGroundAt;
      const notFalling = this.lastY !== undefined && position.y >= this.lastY - 0.01;
      if (this.lastGroundAt > 0 && airTime > 2500 && notFalling) {
        flag("Fly", `airborne ${(airTime / 1000).toFixed(1)}s without falling`, 8);
        this.lastGroundAt = now; // avoid flagging every packet
      }
    }

    this.lastY = position.y;
    this.lastPosition = { ...position, at: now };
  }
}

function prune(times: number[], now: number, windowMs: number): number[] {
  return times.filter((time) => now - time <= windowMs);
}

function angleDelta(a: number, b: number): number {
  let delta = (a - b) % 360;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}
