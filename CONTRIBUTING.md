# Contributing

Thanks for helping improve the project.

## Development

```bash
bun install
bun run typecheck
bun test
bun run dev
```

## Guidelines

- Keep the relay path allocation-light and non-blocking.
- New packet interceptors must fail open.
- Do not commit credentials, tokens, or personal packet captures.
- Packet fixtures must be sanitized before they are added.
- Do not add auto-dodge, blocked-mod bypass, client spoofing, or
  detection-evasion features.
- Respect the licenses and terms of referenced projects and data providers.
  This codebase is clean-room; do not copy GPL-licensed code into it.
