export type ProxyEvent =
  | { type: "listening"; host: string; port: number }
  | { type: "client_connected"; username: string }
  | { type: "upstream_connected"; username: string }
  | { type: "client_disconnected"; username?: string; reason?: string }
  | { type: "upstream_disconnected"; username?: string; reason?: string }
  | { type: "error"; scope: string; message: string };

export function emitEvent(event: ProxyEvent): void {
  process.stdout.write(`${JSON.stringify({ ts: new Date().toISOString(), ...event })}\n`);
}
