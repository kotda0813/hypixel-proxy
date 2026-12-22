export type ProxyEvent =
  | { type: "listening"; host: string; port: number }
  | { type: "client_connected"; username: string }
  | { type: "upstream_connected"; username: string }
  | { type: "client_disconnected"; username?: string; reason?: string }
  | { type: "upstream_disconnected"; username?: string; reason?: string }
  | { type: "error"; scope: string; message: string }
  | { type: "script_log"; username: string; message: string }
  | { type: "scripts_loaded"; username: string; count: number };

export function emitEvent(event: ProxyEvent): void {
  process.stdout.write(`${JSON.stringify({ ts: new Date().toISOString(), ...event })}\n`);
}
