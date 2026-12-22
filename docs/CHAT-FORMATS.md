# Real Hypixel chat formats (researched 2026-12-23)

Sources: Hypixel forum threads with real client logs, Hypixel wiki.
These are the formats detection patterns are tuned against; verify with
tester logs when available.

## Duels

```text
Name has joined (1/2)!
Other has joined (2/2)!
The game starts in 5 seconds!
...
The game starts in 1 second!
Classic Duel
Eliminate your opponents!
Opponent: [VIP+] Other
...
Name was killed by Other
Classic Duel - 00:21
[MVP+] Name [VIP+] Other WINNER!
9❤ - Damage Dealt - 14❤
+25 Karma!
Other wants to have a rematch! (1/2)
```

Notes:
- Mode banner is "<Mode> Duel" (singular), not "Duels".
- Opponent line includes rank prefix: `Opponent: [VIP+] Name`.
- End banner puts both names before `WINNER!`; color codes (stripped in
  plain text) distinguish winner/loser, so plain-text winner detection
  is heuristic. Tester logs with raw components would settle this.

## BedWars

```text
BED DESTRUCTION > Green Bed had to raise the white flag...
Blue Bed was bed #123 destroyed by Name   (glorious/triumph kill messages)
Name was Other's final #1234. Final Kill
```

## Castle

- 40v40, three beds per team with names/symbols shown on scoreboard and
  trap announcements ("which bed is being attacked").
- Streak Points: Tier 1 = 30, Tier 2 = 60; chat notification when a
  streak power becomes available; "(Name)'s Streak Power ran out".
- Banker via /banker or /ba, streak menu via /sp.
