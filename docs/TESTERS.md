# hypixel-proxy 広報・テスター募集キット（下書き）

前提（2026-12-23確認）:
- GitHub `kotda0813/hypixel-proxy` は star 0 / fork 0。告知は自分のGitHubとDiscord #announcementsのみなので、現状ほぼ誰にも届いていない。
- 実Hypixel接続は未検証。SHO本人はBANリスク回避のため使わない方針なので、外部テスター確保が次のボトルネック。
- Hypixel公式ルールでは、ゲーム内・フォーラムでの第三者サイト/Discord等の広告は原則禁止。フォーラムやロビーチャットへの宣伝投稿はしない（アカウント処分リスク）。ゲーム別Discordの宣伝は該当ゲームセクション等、例外はあるが要確認。

## 1. GitHub検索で見つけてもらう（低リスク・即効）
リポジトリの Topics に追加候補:
`minecraft`, `hypixel`, `minecraft-1-8-9`, `proxy`, `bedwars`, `duels`, `typescript`, `lag-detection`, `open-source`

Descriptionは既にあるので、Topics追加だけで検索流入の入口が増える。

## 2. 投稿用コピー（自分のアカウント/許可された場所用）

### 短文（X / Discord等）
> Minecraft 1.8.9向け、コマンド駆動のオープンソースHypixelプロキシを作りました。/lagでラグ・スパイク検知（TPS推定+ASCIIグラフ）、BedWars Castle支援、Duels/勝敗統計、ニック検出など。ワンクリックDLあり。実環境テスター募集中です（自己責任・BAN保証なし）。
> https://github.com/kotda0813/hypixel-proxy
> Discord: https://discord.gg/ye3yETHJz

### English
> I built an open-source, command-driven Hypixel proxy for Minecraft 1.8.9: lag/spike detection (/lag), BedWars Castle tools, Duels & W/L stats, nick detection. One-click downloads. Looking for real-environment testers (use at your own risk, no ban guarantee).
> https://github.com/kotda0813/hypixel-proxy

## 3. テスター向けチェックリスト（配布用）
- [ ] リリースから自分のOS版をDLして起動できるか
- [ ] Microsoftログイン→127.0.0.1:25565接続できるか
- [ ] `/proxy help` が出るか
- [ ] ロビー/試合で `/lag`、`/pwho`、`/psession` が動くか
- [ ] Castle/Duelsでモジュールが誤検出しないか
- [ ] 切断・再接続、クラッシュ有無
- 報告: OS / バージョン / ログ（トークン・個人情報は絶対に含めない）/ 再現手順

## 4. やらないこと
- Hypixelフォーラム/ロビーでの宣伝（公式ルールで広告禁止）
- 他人のDiscordサーバーへの無断宣伝（スパム扱い・BAN要因）
- 「BANされない」等の保証表現
