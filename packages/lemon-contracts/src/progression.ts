import {
  CraftBonusPct,
  DELIVERABLE_DEFAULT_PP,
  DeliverableKind,
  GUILD_RANK_LEVEL_HINTS,
  GuildRank,
  HERO_ROLE_XP_MULTIPLIER,
  HeroContributionRole,
  SkillId,
  normalizeCraftBonusPct,
} from './enums';

export const XP_CURVE_CONFIG = {
  /** Base XP required for Lv.1 -> Lv.2 */
  baseStep: 100,
  /** Linear growth per level */
  linearStep: 40,
  /** Mild quadratic growth per level */
  quadStep: 10,
} as const;

export const PP_CALC_CONFIG = {
  /** Default conversion rate from AP reward to base Path Points (1000 AP -> 100 PP) */
  apToPpRate: 0.1,
  /** Minimum base PP when AP > 0 */
  minApPoints: 5,
  /** Maximum deliverables of the same kind counted per single reward (anti-spam cap) */
  maxDeliverablesPerKind: 3,
  /** When AP > 0, content bonus is capped at this ratio of baseFromAp (or minContentCap) */
  maxContentRatioOfAp: 0.75,
  /** Floor cap for content-only rewards (when AP = 0) */
  minContentCap: 120,
} as const;

export interface HeroLevelState {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
}

/** XP delta required to advance from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  const L = Math.max(1, Math.floor(level));
  const d = L - 1;
  return XP_CURVE_CONFIG.baseStep + XP_CURVE_CONFIG.linearStep * d + XP_CURVE_CONFIG.quadStep * d * d;
}

/** Pure deterministic projection from cumulative totalXp -> HeroLevelState. */
export function computeLevelFromXp(rawTotalXp: number): HeroLevelState {
  const totalXp = Math.max(0, Math.floor(Number.isFinite(rawTotalXp) ? rawTotalXp : 0));
  let level = 1;
  let remaining = totalXp;
  let nextLevelXp = xpForNextLevel(level);

  while (remaining >= nextLevelXp) {
    remaining -= nextLevelXp;
    level += 1;
    nextLevelXp = xpForNextLevel(level);
  }

  const progressPct = nextLevelXp > 0 ? Math.min(100, Math.round((remaining / nextLevelXp) * 100)) : 100;

  return {
    level,
    totalXp,
    currentLevelXp: remaining,
    nextLevelXp,
    progressPct,
  };
}

/** Soft advisory GuildRank based on XP level (never overrides Master assignment). */
export function suggestGuildRankFromLevel(level: number): GuildRank {
  const L = Math.max(1, Math.floor(level));
  for (const hint of GUILD_RANK_LEVEL_HINTS) {
    if (L >= hint.minLevel) return hint.rank;
  }
  return 'INITIATE';
}

export interface DeliverableInput {
  kind: DeliverableKind;
  refId: string;
  title?: string | null;
  skillIds?: SkillId[];
  pointsOverride?: number;
}

export interface DeliverableContribution {
  kind: DeliverableKind;
  refId: string;
  title: string | null;
  skillIds: SkillId[];
  points: number;
}

export interface PathPointsCalculationInput {
  /** AP reward amount associated with the task / path point */
  apReward?: number;
  /** Optional explicit base PP (used when work has no AP bounty) */
  basePointsOverride?: number;
  /** Attached verified deliverables (cards, assets, portfolio cases, releases, notes) */
  deliverables?: DeliverableInput[];
  /** Capped discrete quality/craft bonus: 0 | 10 | 20 | 30 */
  craftBonusPct?: number;
  craftBonusReason?: string | null;
  /** Hero's role in this work (defaults to PERFORMER = 1.0, REVIEWER = 0.25) */
  role?: HeroContributionRole;
}

export interface PathPointsBreakdown {
  apReward: number;
  baseFromAp: number;
  baseFromContent: DeliverableContribution[];
  rawContentPoints: number;
  cappedContentPoints: number;
  contentCapApplied: boolean;
  craftBonusPct: CraftBonusPct;
  craftBonusReason: string | null;
  role: HeroContributionRole;
  roleMultiplier: number;
  totalPP: number;
}

/**
 * Hybrid PP calculation:
 *   totalPP = round((baseFromAp + cappedContentPoints) * (1 + craftBonusPct/100) * roleMultiplier)
 * Deterministic, anti-abuse capped, and preserves full traceability per deliverable & skill.
 */
export function calculatePathPoints(input: PathPointsCalculationInput): PathPointsBreakdown {
  const apReward = Math.max(0, Number.isFinite(input.apReward) ? Number(input.apReward) : 0);
  const baseFromAp =
    Number.isFinite(input.basePointsOverride) && (input.basePointsOverride ?? 0) >= 0
      ? Math.round(Number(input.basePointsOverride))
      : apReward > 0
        ? Math.max(PP_CALC_CONFIG.minApPoints, Math.round(apReward * PP_CALC_CONFIG.apToPpRate))
        : 0;

  const perKindCount = new Map<DeliverableKind, number>();
  const baseFromContent: DeliverableContribution[] = [];
  let rawContentPoints = 0;

  for (const item of input.deliverables ?? []) {
    if (!item || !item.refId) continue;
    const count = perKindCount.get(item.kind) ?? 0;
    const counted = count < PP_CALC_CONFIG.maxDeliverablesPerKind;
    perKindCount.set(item.kind, count + 1);

    const defaultPts = DELIVERABLE_DEFAULT_PP[item.kind] ?? 10;
    const pts = counted
      ? Math.max(
          0,
          Math.min(
            defaultPts * 2,
            Math.round(Number.isFinite(item.pointsOverride) ? Number(item.pointsOverride) : defaultPts),
          ),
        )
      : 0;

    rawContentPoints += pts;
    baseFromContent.push({
      kind: item.kind,
      refId: String(item.refId),
      title: item.title ? String(item.title) : null,
      skillIds: Array.from(new Set((item.skillIds ?? []).map((s) => String(s).trim()).filter(Boolean))),
      points: pts,
    });
  }

  const contentCap =
    baseFromAp > 0
      ? Math.max(PP_CALC_CONFIG.minContentCap, Math.round(baseFromAp * PP_CALC_CONFIG.maxContentRatioOfAp))
      : PP_CALC_CONFIG.minContentCap;

  const cappedContentPoints = Math.min(rawContentPoints, contentCap);
  const contentCapApplied = rawContentPoints > contentCap;

  const craftBonusPct = normalizeCraftBonusPct(input.craftBonusPct ?? 0);
  const craftBonusReason = input.craftBonusReason?.trim() ? input.craftBonusReason.trim() : null;
  const role: HeroContributionRole = input.role && input.role in HERO_ROLE_XP_MULTIPLIER ? input.role : 'PERFORMER';
  const roleMultiplier = HERO_ROLE_XP_MULTIPLIER[role];

  const subtotal = baseFromAp + cappedContentPoints;
  const withCraft = subtotal * (1 + craftBonusPct / 100);
  const totalPP = Math.max(0, Math.round(withCraft * roleMultiplier));

  return {
    apReward,
    baseFromAp,
    baseFromContent,
    rawContentPoints,
    cappedContentPoints,
    contentCapApplied,
    craftBonusPct,
    craftBonusReason,
    role,
    roleMultiplier,
    totalPP,
  };
}
