# Roadmap

## Core

- [x] Localhost proxy skeleton
- [x] Raw packet relay
- [x] Fail-open packet interceptors
- [ ] Microsoft authentication flow polish
- [ ] Reconnect and error recovery
- [ ] Packet fixture replay tests
- [ ] Fake upstream integration tests

## Duels

- [ ] Lobby / queue / pregame / live state detection
- [ ] Mode detection
- [ ] Opponent identification
- [ ] Match-start stats summary in chat
- [ ] Tablist stats
- [ ] Optional nametag stats
- [ ] Pearl and other mode timers where applicable
- [ ] Session stats

## Stats

- [x] Provider abstraction (Hypixel API first)
- [ ] Keyless provider fallback
- [x] Request coalescing and TTL cache
- [ ] Rate-limit handling and circuit breaker
- [x] Local blacklist and notes
- [ ] Name history lookup

## Other games

- [ ] BedWars queue and tab stats
- [x] Lag / lag-spike detection core
- [x] Local command UI (`/proxy`, `/lag`, `/castle`)
- [x] BedWars Castle chat/scoreboard detection foundation
- [x] BedWars Castle generator timer commands
- [ ] SkyWars stats
- [ ] TNT Tag stats and timers
- [ ] Murder Mystery stats

## Launcher

- [ ] Tauri desktop launcher
- [ ] Start / stop proxy sidecar
- [ ] Settings UI
- [ ] Structured log viewer
- [ ] Signed auto-updates
- [ ] Discord Rich Presence
- [ ] Windows / macOS / Linux releases

## Explicit non-goals

- Auto-dodge or automated queue manipulation
- Blocked-mod bypass
- Client-brand or mod-list spoofing
- Detection-evasion features
- Automated gameplay actions
