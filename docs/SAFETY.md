# Safety and account risk

This project is an unofficial, open-source local proxy. It is not affiliated
with Hypixel, Mojang, or Microsoft.

No tool of this kind can guarantee that an account will not be punished.
Server rules and enforcement can change, and users are responsible for
deciding whether to use it.

Design principles:

- Bind only to localhost by default.
- Keep authentication data on the user's own computer.
- Never log tokens or credentials.
- Relay packets unchanged unless a display feature explicitly needs a
  clientbound change.
- Do not automate gameplay, queue dodging, or server commands.
- Do not spoof client brand or mod lists.
- Do not add blocked-mod bypass or detection-evasion features.
- Fail open: if a feature module crashes, relaying continues unchanged.

If you are not comfortable with the account risk, do not use this software.
