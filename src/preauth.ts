import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Authflow, Titles } from "prismarine-auth";
import { emitEvent } from "./events.ts";

export const AUTH_CACHE_DIR = process.env.PROXY_AUTH_CACHE ?? "data/auth-cache";
const AUTH_STATE = "data/auth.json";

export function savedUsername(): string | undefined {
  try {
    if (!existsSync(AUTH_STATE)) return undefined;
    return (JSON.parse(readFileSync(AUTH_STATE, "utf8")) as { username?: string }).username;
  } catch {
    return undefined;
  }
}

/**
 * Authenticate with Microsoft immediately at startup so the device-code
 * prompt appears right away instead of after joining the proxy.
 * Tokens are cached by prismarine-auth in AUTH_CACHE_DIR (local only).
 */
export async function preauthenticate(): Promise<string | undefined> {
  const username = process.env.PROXY_USERNAME ?? savedUsername() ?? "hypixel-proxy";
  try {
    const flow = new Authflow(
      username,
      AUTH_CACHE_DIR,
      { authTitle: Titles.MinecraftNintendoSwitch, deviceType: "Nintendo", flow: "live" },
      (data: { user_code?: string; verification_uri?: string; message?: string }) => {
        const message =
          data.message ??
          `Microsoft login: open ${data.verification_uri ?? "https://microsoft.com/link"} and enter code ${data.user_code ?? ""}`;
        emitEvent({ type: "msa_code", username, message });
        console.log(`\n[Login] ${message}\n`);
      },
    );
    const { profile } = await flow.getMinecraftJavaToken({ fetchProfile: true });
    const name = profile?.name as string | undefined;
    if (name) {
      mkdirSync("data", { recursive: true });
      writeFileSync(AUTH_STATE, JSON.stringify({ username: name }, null, 2));
      emitEvent({ type: "msa_code", username: name, message: `Logged in as ${name}` });
      console.log(`[Login] Logged in as ${name}`);
    }
    return name;
  } catch (error) {
    emitEvent({
      type: "error",
      scope: "preauth",
      message: error instanceof Error ? error.message : String(error),
    });
    console.log("[Login] Pre-authentication failed; will retry on join.");
    return undefined;
  }
}
