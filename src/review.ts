import type { PlayerStats } from "./stats.ts";

export interface ReviewInput {
  tag: string;
  hasReplay: boolean;
  hasEvidenceLink: boolean;
  stats?: PlayerStats;
  possibleNick?: boolean;
  previousReports?: number;
  alreadyListed?: boolean;
}

export interface ReviewResult {
  score: number; // 0-100 suspicion/confidence score
  verdict: "auto-approve" | "manual-review" | "likely-reject";
  reasons: string[];
}

/**
 * Heuristic auto-review for cheat-list reports.
 *
 * This cannot watch the replay itself (Hypixel replays are not available
 * through a public API), so it scores the evidence around the report:
 * replay attached, evidence link, extreme stats ratios, low network
 * level with high ratios (alt-like), nick suspicion, and repeat reports.
 * Auto-approve only fires at a high threshold; everything else stays
 * with human moderators.
 */
export function reviewReport(
  input: ReviewInput,
  autoApproveScore = 85,
): ReviewResult {
  let score = 30;
  const reasons: string[] = [];

  if (input.hasReplay) {
    score += 25;
    reasons.push("replay attached (+25)");
  } else {
    reasons.push("no replay (0)");
  }
  if (input.hasEvidenceLink) {
    score += 10;
    reasons.push("evidence link (+10)");
  }
  if (input.possibleNick) {
    score += 10;
    reasons.push("possible nick (+10)");
  }
  if (input.alreadyListed) {
    score += 15;
    reasons.push("already in list (+15)");
  }
  const reports = input.previousReports ?? 0;
  if (reports > 0) {
    const bonus = Math.min(15, reports * 5);
    score += bonus;
    reasons.push(`${reports} previous report(s) (+${bonus})`);
  }

  const stats = input.stats;
  if (stats) {
    if (stats.bedwarsFkdr !== undefined && stats.bedwarsFkdr >= 10) {
      score += 15;
      reasons.push(`extreme FKDR ${stats.bedwarsFkdr.toFixed(1)} (+15)`);
    } else if (stats.bedwarsFkdr !== undefined && stats.bedwarsFkdr >= 5) {
      score += 8;
      reasons.push(`high FKDR ${stats.bedwarsFkdr.toFixed(1)} (+8)`);
    }
    if (stats.duelsWlr !== undefined && stats.duelsWlr >= 10) {
      score += 10;
      reasons.push(`extreme Duels WLR ${stats.duelsWlr.toFixed(1)} (+10)`);
    }
    if (
      stats.networkLevel !== undefined &&
      stats.networkLevel < 25 &&
      ((stats.bedwarsFkdr ?? 0) >= 5 || (stats.duelsWlr ?? 0) >= 5)
    ) {
      score += 10;
      reasons.push(`low level ${stats.networkLevel} with high ratios, alt-like (+10)`);
    }
    if (
      stats.networkLevel !== undefined &&
      stats.networkLevel >= 200 &&
      (stats.bedwarsFkdr ?? 0) < 3
    ) {
      score -= 15;
      reasons.push(`high level ${stats.networkLevel}, normal ratios (-15)`);
    }
  } else {
    reasons.push("no stats available (0)");
  }

  score = Math.max(0, Math.min(100, score));
  const verdict =
    score >= autoApproveScore
      ? "auto-approve"
      : score < 25
        ? "likely-reject"
        : "manual-review";
  return { score, verdict, reasons };
}
