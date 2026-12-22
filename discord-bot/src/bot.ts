import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { CheatDb, type CheatTag } from "../../src/cheat-db.ts";
import { reviewReport } from "../../src/review.ts";
import { StatsService } from "../../src/stats.ts";

/**
 * Cheat-list Discord bot.
 *
 * Flow: anyone runs /report -> entry goes to a review channel with
 * Approve/Reject buttons -> a moderator approves -> the entry is added to
 * the list, list.json is regenerated, and (optionally) published to a
 * GitHub repository so proxy users auto-sync from the raw URL.
 *
 * Env:
 *   DISCORD_TOKEN        bot token (required)
 *   DISCORD_CLIENT_ID    application id (required)
 *   DISCORD_GUILD_ID     server id for slash commands (required)
 *   REVIEW_CHANNEL_ID    channel for pending reports (required)
 *   MOD_ROLE_ID          role allowed to approve/remove (optional)
 *   LIST_NAME            list name in exported JSON (default "discord-list")
 *   GITHUB_TOKEN         optional: publish list.json to GitHub
 *   GITHUB_REPO          optional: "owner/repo" to publish to
 *   GITHUB_PATH          optional: path in repo (default "list.json")
 */

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;
const reviewChannelId = process.env.REVIEW_CHANNEL_ID;
const modRoleId = process.env.MOD_ROLE_ID;
const listName = process.env.LIST_NAME ?? "discord-list";

if (!token || !clientId || !guildId || !reviewChannelId) {
  console.error(
    "Set DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID, REVIEW_CHANNEL_ID",
  );
  process.exit(1);
}

const db = new CheatDb(process.env.CHEAT_DB_PATH ?? "data/cheat-db.json");
await db.load();

const pending = new Map<
  string,
  { name: string; tag: CheatTag; reason?: string; evidence?: string; reporter: string }
>();

const commands = [
  new SlashCommandBuilder()
    .setName("report")
    .setDescription("Report a player for the cheat list")
    .addStringOption((option) =>
      option.setName("player").setDescription("Minecraft name").setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("tag")
        .setDescription("Tag")
        .setRequired(true)
        .addChoices(
          { name: "cheater", value: "cheater" },
          { name: "sniper", value: "sniper" },
          { name: "sus", value: "sus" },
          { name: "legit", value: "legit" },
          { name: "friend", value: "friend" },
        ),
    )
    .addStringOption((option) =>
      option.setName("reason").setDescription("What they did").setRequired(false),
    )
    .addStringOption((option) =>
      option.setName("evidence").setDescription("Replay/video link").setRequired(false),
    )
    .addStringOption((option) =>
      option
        .setName("replay")
        .setDescription("Replay command, e.g. /replay <uuid> #<code>")
        .setRequired(false),
    ),
  new SlashCommandBuilder()
    .setName("check")
    .setDescription("Check a player in the list")
    .addStringOption((option) =>
      option.setName("player").setDescription("Minecraft name").setRequired(true),
    ),
  new SlashCommandBuilder()
    .setName("list")
    .setDescription("Show list statistics"),
  new SlashCommandBuilder()
    .setName("remove")
    .setDescription("Remove a player (moderators)")
    .addStringOption((option) =>
      option.setName("player").setDescription("Minecraft name").setRequired(true),
    ),
].map((command) => command.toJSON());

const rest = new REST().setToken(token);
await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

function isMod(interaction: ChatInputCommandInteraction): boolean {
  if (!modRoleId) return true;
  const member = interaction.member;
  if (!member || !("roles" in member)) return false;
  const roles = member.roles;
  return Array.isArray(roles) ? roles.includes(modRoleId) : roles.cache.has(modRoleId);
}

async function publishList(): Promise<string> {
  await db.save();
  const githubToken = process.env.GITHUB_TOKEN;
  const githubRepo = process.env.GITHUB_REPO;
  if (!githubToken || !githubRepo) return "saved locally";
  const path = process.env.GITHUB_PATH ?? "list.json";
  const api = `https://api.github.com/repos/${githubRepo}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${githubToken}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "cheat-list-bot",
  };
  let sha: string | undefined;
  const existing = await fetch(api, { headers });
  if (existing.ok) sha = ((await existing.json()) as { sha?: string }).sha;
  const response = await fetch(api, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: `Update cheat list (${db.size} entries)`,
      content: Buffer.from(db.exportJson(listName), "utf8").toString("base64"),
      sha,
    }),
  });
  if (!response.ok) throw new Error(`GitHub publish failed (${response.status})`);
  return `published to https://raw.githubusercontent.com/${githubRepo}/main/${path}`;
}

client.on("interactionCreate", async (interaction) => {
  if (interaction.isButton()) {
    const [action, id] = interaction.customId.split(":");
    const report = pending.get(id);
    if (!report) {
      await interaction.reply({ content: "This report was already handled.", ephemeral: true });
      return;
    }
    const member = interaction.member;
    const roles = member && "roles" in member ? member.roles : undefined;
    const allowed =
      !modRoleId ||
      (Array.isArray(roles) ? roles.includes(modRoleId) : roles?.cache.has(modRoleId));
    if (!allowed) {
      await interaction.reply({ content: "Moderators only.", ephemeral: true });
      return;
    }
    pending.delete(id);
    if (action === "approve") {
      const entry = db.add({
        name: report.name,
        tag: report.tag,
        reason: report.reason,
        evidence: report.evidence,
        source: `discord:${report.reporter}`,
        confidence: report.evidence ? 90 : 70,
      });
      const published = await publishList().catch((error) => `publish error: ${error.message}`);
      await interaction.update({
        content: `✅ Approved **${entry.name}** as **${entry.tag}** (${published})`,
        components: [],
      });
    } else {
      await interaction.update({
        content: `❌ Rejected report for **${report.name}**`,
        components: [],
      });
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "report") {
    const name = interaction.options.getString("player", true);
    const tag = interaction.options.getString("tag", true) as CheatTag;
    const reason = interaction.options.getString("reason") ?? undefined;
    const evidence =
      interaction.options.getString("replay") ??
      interaction.options.getString("evidence") ??
      undefined;
    let stats;
    try {
      const statsService = new StatsService(process.env.HYPIXEL_API_KEY);
      stats = statsService.configured ? await statsService.lookup(name) : undefined;
    } catch {
      stats = undefined;
    }
    const review = reviewReport(
      {
        tag,
        hasReplay: Boolean(evidence?.includes("/replay")),
        hasEvidenceLink: Boolean(evidence?.startsWith("http")),
        stats,
        alreadyListed: Boolean(db.get(name)),
      },
      Number(process.env.AUTO_APPROVE_SCORE ?? 101),
    );
    if (review.verdict === "auto-approve") {
      const entry = db.add({
        name,
        tag,
        reason,
        evidence,
        source: `discord:${interaction.user.username}`,
        confidence: review.score,
      });
      const published = await publishList().catch(
        (error) => `publish error: ${error.message}`,
      );
      await interaction.reply(
        `🤖 Auto-approved **${entry.name}** as **${entry.tag}** ` +
          `(score ${review.score}/100, ${published})\n${review.reasons.join("\n")}`,
      );
      return;
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    pending.set(id, { name, tag, reason, evidence, reporter: interaction.user.username });

    const channel = await client.channels.fetch(reviewChannelId);
    if (channel?.isSendable()) {
      const embed = new EmbedBuilder()
        .setTitle(`Report: ${name}`)
        .setColor(tag === "cheater" || tag === "sniper" ? 0xff0000 : 0xffaa00)
        .addFields(
          { name: "Tag", value: tag, inline: true },
          { name: "Reporter", value: interaction.user.username, inline: true },
          { name: "Reason", value: reason ?? "-" },
          { name: "Evidence", value: evidence ?? "-" },
          {
            name: "Auto-review",
            value: `${review.score}/100 ${review.verdict}\n${review.reasons.join("\n")}`,
          },
        );
      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`approve:${id}`)
          .setLabel("Approve")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`reject:${id}`)
          .setLabel("Reject")
          .setStyle(ButtonStyle.Danger),
      );
      await channel.send({ embeds: [embed], components: [row] });
    }
    await interaction.reply({
      content: `Report for **${name}** sent for review.`,
      ephemeral: true,
    });
    return;
  }

  if (interaction.commandName === "check") {
    const name = interaction.options.getString("player", true);
    const entry = db.get(name);
    await interaction.reply(
      entry
        ? `**${entry.name}**: ${entry.tag} (${entry.confidence}% via ${entry.source})` +
            (entry.reason ? `\nReason: ${entry.reason}` : "")
        : `**${name}** is not in the list.`,
    );
    return;
  }

  if (interaction.commandName === "list") {
    const counts = db.stats();
    await interaction.reply(
      `List **${listName}**: ${db.size} entries ` +
        `(cheater=${counts.cheater}, sniper=${counts.sniper}, sus=${counts.sus}, ` +
        `legit=${counts.legit}, friend=${counts.friend})`,
    );
    return;
  }

  if (interaction.commandName === "remove") {
    if (!isMod(interaction)) {
      await interaction.reply({ content: "Moderators only.", ephemeral: true });
      return;
    }
    const name = interaction.options.getString("player", true);
    const removed = db.remove(name);
    if (removed) await publishList().catch(() => {});
    await interaction.reply(removed ? `Removed **${name}**.` : `**${name}** not found.`);
  }
});

client.once("ready", () => {
  console.log(`Cheat-list bot ready as ${client.user?.tag}, ${db.size} entries loaded`);
});

await client.login(token);
