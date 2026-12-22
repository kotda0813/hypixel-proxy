declare module "minecraft-protocol" {
  import type { EventEmitter } from "node:events";

  export interface Client extends EventEmitter {
    username: string;
    uuid: string;
    protocolVersion: number;
    write(name: string, data: unknown): void;
    writeRaw(buffer: Buffer): void;
    end(reason?: string): void;
  }

  export interface Server extends EventEmitter {
    close(): void;
  }

  export function createServer(options: Record<string, unknown>): Server;
  export function createClient(options: Record<string, unknown>): Client;
  export const states: Record<string, string>;
}
