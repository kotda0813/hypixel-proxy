export type ProxyEvent =
  | { type: "listening"; host: string; port: number }
  | { type: "client_connected"; username: string }
  | { type: "upstream_connected"; username: string }
  | { type: "client_disconnected"; username?: string; reason?: string }
  | { type: "upstream_disconnected"; username?: string; reason?: string }
  | { type: "error"; scope: string; message: string }
  | { type: "script_log"; username: string; message: string }
  | { type: "scripts_loaded"; username: string; count: number }
  | { type: "msa_code"; username: string; message: string };

type EventSink = (line: string, event: ProxyEvent) => void;
let sink: EventSink | undefined;
export function setEventSink(next: EventSink | undefined): void {
  sink = next;
}

export function emitEvent(event: ProxyEvent): void {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...event });
  if (sink) sink(line, event);
  else process.stdout.write(`${line}\n`);
}
