# Hypixel Proxy

An open-source local proxy for Minecraft 1.8.9, designed to add convenient
stats and quality-of-life displays while connecting to Hypixel through
`localhost`.

> **Account risk:** This is unofficial software. It cannot guarantee that an
> account will not be punished. Read [docs/SAFETY.md](docs/SAFETY.md) before
> using it.

## Status

Early MVP. The current build provides:

- Localhost proxy listener
- Raw packet relay to Hypixel
- Fail-open packet interceptors
- Structured JSON Lines events for a future launcher
- Lag and lag-spike detection from packet timing and estimated TPS
- Command-driven local UI: `/proxy help`, `/lag`, `/castle`
- BedWars Castle bed/team/streak status tracking
- Chat/scoreboard detection for Castle streak points and bed loss
- Roster and ping tracking (`/pwho`, `/pping`)
- Session and packet counters (`/psession`)
- Countdown timers (`/ptimer`, `/castle timer`)
- Local blacklist with lobby alerts (`/pblacklist`)
- Hypixel stats lookup with cache (`/pstats <player>`, requires `HYPIXEL_API_KEY`)
- ASCII TPS graph (`/lag graph`)
- Test mode: run with `--test` and a built-in Fake Hypixel (Mini Castle
  map, strict anticheat, nick/duels scenarios) starts automatically;
  connect Minecraft 1.8.9 to `127.0.0.1:25565` with an offline account
- Win/loss session stats (`/pwin`, `/psession`): match results are
  appended to `data/match-log.jsonl` and stats (W/L, win rate, streaks,
  per-mode, recent matches) are computed from the log, so they survive
  restarts; also shown on the TUI dashboard
- Duels module (`/pduels`): mode/phase/opponent detection from
  chat/scoreboard, session W/L, opponent stats when an API key is set
- Terminal GUI (TUI): run the binary and a full-screen dashboard opens
  in the terminal — dashboard / settings / players / logs tabs, arrow
  keys + Space to toggle settings (saved to `data/settings.json`).
  `--no-tui` disables it for headless use
- Denick (`/pdenick`): nicked players who kept their own skin reveal
  their real account through the signed texture payload in player_info;
  manual nick→real mappings also supported
- Possible-nick detection (`/pnick`): compares lobby join announcements
  against the tablist roster and alerts when a joined name is missing
- Tab-list tags (`/ptab`, `/ptag`): OneClient-style `[CHEATER]`,
  `[SNIPER]`, `[BLACKLIST]`, `[NICK?]`, and cached `[FKDR]`/`[WLR]`
  labels appended to names in the tab list (local display only)
- User scripts (`/pscript list|reload`): drop TypeScript/JavaScript files
  into `./scripts/` to add custom commands and chat/packet handlers.
  See [docs/MODULES.md) and [docs/TESTERS.md](docs/TESTERS.md](docs/MODULES.md) and [docs/TESTERS.md](docs/TESTERS.md) and `scripts/example.ts`
- Self-hosted cheat-info database (`/pdb`): local JSON list with tags,
  reasons, evidence, confidence, and expiry; export/import JSON lists to
  share or merge (for example from a GitHub raw URL). Tab tags and lobby
  alerts read from it. See `data/cheat-list.example.json`
- Discord automation (`discord-bot/`): `/report` in Discord, moderator
  approve/reject buttons, automatic `list.json` publishing to GitHub, and
  proxy auto-sync via `PROXY_CHEAT_LIST_URLS` or `/pdb sync`.
  See [discord-bot/README.md](discord-bot/README.md)
- Replay capture + review score (`/preplay`, `/preport`): replay IDs are
  captured automatically from end-of-game chat click events and attached
  to reports; a heuristic score (replay, evidence, extreme stats,
  alt-like level, nick, repeat reports) is shown to moderators as a
  reference. Approval is always manual

Duels detection, keyless stats providers, tablist rendering, and the Tauri
launcher are planned. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Development

```bash
bun install
bun run typecheck
bun test
bun run dev
```

Then add `localhost` as a Minecraft server address and connect with
Minecraft 1.8.9. Microsoft authentication may be requested on first use.

## Design principles

- Raw packets pass through unchanged by default.
- Display features must never block or break relaying.
- Authentication data stays on the user's computer.
- No auto-dodge, blocked-mod bypass, client spoofing, or detection-evasion
  features.

## License

MIT. See [LICENSE](LICENSE).
