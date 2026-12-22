# Cheat-List Discord Bot

Automates a self-hosted cheat-info list through Discord:

```text
/report player tag reason evidence   (anyone)
        ↓
review channel: Approve / Reject buttons   (moderators)
        ↓ approve
list.json regenerated → published to GitHub (optional)
        ↓
proxy users auto-sync:  PROXY_CHEAT_LIST_URLS=https://raw.githubusercontent.com/<owner>/<repo>/main/list.json
```

Commands: `/report`, `/check`, `/list`, `/remove` (moderators).

## Setup

1. Create an application at https://discord.com/developers/applications,
   add a Bot, copy its token and the application ID.
2. Invite the bot with the `bot` + `applications.commands` scopes.
3. Create a private review channel; copy its ID (Developer Mode).
4. Run:

```bash
DISCORD_TOKEN=... \
DISCORD_CLIENT_ID=... \
DISCORD_GUILD_ID=... \
REVIEW_CHANNEL_ID=... \
MOD_ROLE_ID=... \
GITHUB_TOKEN=... \
GITHUB_REPO=owner/cheat-list \
bun run discord-bot/src/bot.ts
```

`GITHUB_TOKEN`/`GITHUB_REPO` are optional; without them the list is only
saved locally. The token needs Contents write access to that one repo
(fine-grained PAT recommended). Never commit tokens.

Proxy side auto-sync: set `PROXY_CHEAT_LIST_URLS` (comma-separated) and
the proxy re-imports every 10 minutes, or run `/pdb sync` in game.
