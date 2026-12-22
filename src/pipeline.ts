export interface PacketMeta {
  name: string;
  state: string;
}

export type PacketDecision =
  | { action: "pass" }
  | { action: "drop" }
  | { action: "replace"; data: unknown };

export type PacketInterceptor = (
  data: unknown,
  meta: PacketMeta,
  direction: "clientbound" | "serverbound",
) => PacketDecision | undefined;

/**
 * Runs interceptors without ever letting a feature module break relaying.
 * Any exception becomes a pass-through decision.
 */
export function runInterceptors(
  interceptors: readonly PacketInterceptor[],
  data: unknown,
  meta: PacketMeta,
  direction: "clientbound" | "serverbound",
  onError: (error: unknown) => void = () => {},
): PacketDecision {
  let current = data;
  let replaced = false;

  for (const interceptor of interceptors) {
    try {
      const decision = interceptor(current, meta, direction);
      if (!decision || decision.action === "pass") continue;
      if (decision.action === "drop") return decision;
      current = decision.data;
      replaced = true;
    } catch (error) {
      onError(error);
      return replaced ? { action: "replace", data: current } : { action: "pass" };
    }
  }

  return replaced ? { action: "replace", data: current } : { action: "pass" };
}
