/**
 * Canonical cross-project identifiers, enums, and metadata constants.
 * Zero runtime dependencies — safe for every Lemon Stack app & SDK.
 */

export type ActorId = string;
export type EpochId = string;
export type ZoneId = string;
export type PointId = string;
export type SkillId = string;

export const TOWER_ELEMENTS = ['GENESIS', 'EARTH', 'WATER', 'FIRE', 'AIR'] as const;
export type TowerElement = (typeof TOWER_ELEMENTS)[number];

export const ELEMENTAL_TOWERS = ['EARTH', 'WATER', 'FIRE', 'AIR'] as const;
export type ElementalTower = (typeof ELEMENTAL_TOWERS)[number];

export interface TowerElementMeta {
  id: TowerElement;
  label: string;
  emoji: string;
  accent: string;
}

export const TOWER_ELEMENT_META: Record<TowerElement, TowerElementMeta> = {
  GENESIS: { id: 'GENESIS', label: 'Эмитент', emoji: '🏛️', accent: '#facc15' },
  EARTH: { id: 'EARTH', label: 'Земля', emoji: '🜃', accent: '#a3a36b' },
  WATER: { id: 'WATER', label: 'Вода', emoji: '🜄', accent: '#60a5fa' },
  FIRE: { id: 'FIRE', label: 'Огонь', emoji: '🜂', accent: '#fb923c' },
  AIR: { id: 'AIR', label: 'Воздух', emoji: '🜁', accent: '#93c5fd' },
};

export function normalizeTowerElement(raw: unknown): TowerElement | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  return (TOWER_ELEMENTS as readonly string[]).includes(upper) ? (upper as TowerElement) : null;
}

/** Unified 4-tier rarity scale across Lemon Space & Lemon Heroes. */
export const ACHIEVEMENT_RARITIES = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;
export type AchievementRarity = (typeof ACHIEVEMENT_RARITIES)[number];

export interface AchievementRarityMeta {
  id: AchievementRarity;
  label: string;
  defaultPoints: number;
  order: number;
  accent: string;
}

export const ACHIEVEMENT_RARITY_META: Record<AchievementRarity, AchievementRarityMeta> = {
  COMMON: { id: 'COMMON', label: 'Обычное', defaultPoints: 25, order: 1, accent: '#94a3b8' },
  RARE: { id: 'RARE', label: 'Редкое', defaultPoints: 60, order: 2, accent: '#38bdf8' },
  EPIC: { id: 'EPIC', label: 'Эпическое', defaultPoints: 150, order: 3, accent: '#a855f7' },
  LEGENDARY: { id: 'LEGENDARY', label: 'Легендарное', defaultPoints: 350, order: 4, accent: '#f59e0b' },
};

/** Normalizes legacy/external rarities (including lemon-heroes MYTHIC -> LEGENDARY). */
export function normalizeAchievementRarity(raw: unknown, fallback: AchievementRarity = 'COMMON'): AchievementRarity {
  if (typeof raw !== 'string') return fallback;
  const upper = raw.trim().toUpperCase();
  if (upper === 'MYTHIC') return 'LEGENDARY';
  if ((ACHIEVEMENT_RARITIES as readonly string[]).includes(upper)) {
    return upper as AchievementRarity;
  }
  return fallback;
}

export const WAYPOINT_STAGES = ['idea', 'active', 'review', 'done', 'rest'] as const;
export type WaypointStage = (typeof WAYPOINT_STAGES)[number];

export const ZONE_KINDS = ['TOWER', 'PROJECT', 'POINT'] as const;
export type ZoneKind = (typeof ZONE_KINDS)[number];

export const CRAFT_BONUS_PRESETS = [0, 10, 20, 30] as const;
export type CraftBonusPct = (typeof CRAFT_BONUS_PRESETS)[number];

export interface CraftBonusMeta {
  pct: CraftBonusPct;
  label: string;
  description: string;
}

export const CRAFT_BONUS_META: Record<CraftBonusPct, CraftBonusMeta> = {
  0: { pct: 0, label: 'Стандарт', description: 'Базовое выполнение по спецификации' },
  10: { pct: 10, label: '+10% Продуманность', description: 'Аккуратная реализация и внимание к деталям' },
  20: { pct: 20, label: '+20% Мастерство', description: 'Сильное творческое решение или переиспользуемый паттерн' },
  30: { pct: 30, label: '+30% Прорыв', description: 'Выдающийся кейс с высокой ценностью для всей экосистемы' },
};

export function normalizeCraftBonusPct(raw: unknown): CraftBonusPct {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n >= 30) return 30;
  if (n >= 20) return 20;
  if (n >= 10) return 10;
  return 0;
}

export const DELIVERABLE_KINDS = ['HERO_CARD', 'ASSET', 'PORTFOLIO_CASE', 'RELEASE', 'NOTE'] as const;
export type DeliverableKind = (typeof DELIVERABLE_KINDS)[number];

export const DELIVERABLE_DEFAULT_PP: Record<DeliverableKind, number> = {
  HERO_CARD: 25,
  ASSET: 15,
  PORTFOLIO_CASE: 35,
  RELEASE: 40,
  NOTE: 10,
};

export const HERO_CONTRIBUTION_ROLES = ['CURATOR', 'LEAD', 'PARTICIPANT', 'PERFORMER', 'REVIEWER'] as const;
export type HeroContributionRole = (typeof HERO_CONTRIBUTION_ROLES)[number];

export const HERO_ROLE_XP_MULTIPLIER: Record<HeroContributionRole, number> = {
  CURATOR: 1.0,
  LEAD: 1.0,
  PARTICIPANT: 1.0,
  PERFORMER: 1.0,
  REVIEWER: 0.25,
};

export const GUILD_RANKS = ['INITIATE', 'ADEPT', 'VETERAN', 'MENTOR', 'MASTER'] as const;
export type GuildRank = (typeof GUILD_RANKS)[number];

export const GUILD_RANK_LEVEL_HINTS: ReadonlyArray<{ rank: GuildRank; minLevel: number }> = [
  { rank: 'MASTER', minLevel: 20 },
  { rank: 'MENTOR', minLevel: 15 },
  { rank: 'VETERAN', minLevel: 10 },
  { rank: 'ADEPT', minLevel: 5 },
  { rank: 'INITIATE', minLevel: 1 },
];

export type VisibilityScope = 'PUBLIC' | 'PRIVATE';

/** Canonical employee specializations across LemonStack (distinct from elemental Tower affiliation). */
export const HERO_SPECIALIZATIONS = [
  'DEVELOPER',
  'ARCHITECT',
  'MANAGER',
  'ANALYST',
  'QA',
  'DESIGNER',
  'DEVOPS',
  'WRITER',
] as const;

export type HeroSpecialization = (typeof HERO_SPECIALIZATIONS)[number];

export interface HeroSpecializationMeta {
  id: HeroSpecialization;
  label: string;
  shortLabel: string;
  emoji: string;
  icon: string;
  accent: string;
}

export const HERO_SPECIALIZATION_META: Record<HeroSpecialization, HeroSpecializationMeta> = {
  DEVELOPER: {
    id: 'DEVELOPER',
    label: 'Программист',
    shortLabel: 'Разработка',
    emoji: '💻',
    icon: 'code',
    accent: '#06b6d4',
  },
  ARCHITECT: {
    id: 'ARCHITECT',
    label: 'Архитектор',
    shortLabel: 'Архитектура',
    emoji: '📐',
    icon: 'account_tree',
    accent: '#6366f1',
  },
  MANAGER: {
    id: 'MANAGER',
    label: 'Менеджер / Лид',
    shortLabel: 'Менеджмент',
    emoji: '🧭',
    icon: 'groups',
    accent: '#f59e0b',
  },
  ANALYST: {
    id: 'ANALYST',
    label: 'Аналитик / Стратег',
    shortLabel: 'Аналитика',
    emoji: '📊',
    icon: 'analytics',
    accent: '#10b981',
  },
  QA: {
    id: 'QA',
    label: 'Тестировщик / QA',
    shortLabel: 'QA / Приёмка',
    emoji: '🎯',
    icon: 'verified',
    accent: '#f43f5e',
  },
  DESIGNER: {
    id: 'DESIGNER',
    label: 'Дизайнер / UI-UX',
    shortLabel: 'Дизайн',
    emoji: '🎨',
    icon: 'palette',
    accent: '#8b5cf6',
  },
  DEVOPS: {
    id: 'DEVOPS',
    label: 'Инфраструктура / DevOps',
    shortLabel: 'DevOps',
    emoji: '⚙️',
    icon: 'dns',
    accent: '#64748b',
  },
  WRITER: {
    id: 'WRITER',
    label: 'Лор / Документация',
    shortLabel: 'Контент',
    emoji: '📜',
    icon: 'auto_stories',
    accent: '#ec4899',
  },
};

export function normalizeHeroSpecialization(raw: unknown): HeroSpecialization | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  if (upper === 'TESTER' || upper === 'QC') return 'QA';
  if (upper === 'DEV' || upper === 'ENGINEER' || upper === 'PROGRAMMER' || upper === 'CODER') return 'DEVELOPER';
  if (upper === 'PM' || upper === 'LEAD' || upper === 'COORDINATOR') return 'MANAGER';
  if (upper === 'UX' || upper === 'UI') return 'DESIGNER';
  return (HERO_SPECIALIZATIONS as readonly string[]).includes(upper) ? (upper as HeroSpecialization) : null;
}

/** How a hero participates in collaborative dialogues and team workflows. */
export const HERO_WORK_MODES = ['LEAD', 'EXECUTOR', 'ADVISOR', 'REVIEWER'] as const;
export type HeroWorkMode = (typeof HERO_WORK_MODES)[number];

export interface HeroWorkModeMeta {
  id: HeroWorkMode;
  label: string;
  emoji: string;
  dialogueHint: string;
}

export const HERO_WORK_MODE_META: Record<HeroWorkMode, HeroWorkModeMeta> = {
  LEAD: {
    id: 'LEAD',
    label: 'Координатор',
    emoji: '👑',
    dialogueHint: 'Задаёт вектор, распределяет роли и принимает решения',
  },
  EXECUTOR: {
    id: 'EXECUTOR',
    label: 'Исполнитель',
    emoji: '⚡',
    dialogueHint: 'Берёт задачу в работу и доводит до рабочего артефакта',
  },
  ADVISOR: {
    id: 'ADVISOR',
    label: 'Советник',
    emoji: '🧭',
    dialogueHint: 'Подсвечивает риски, парадоксы, альтернативы и системные связи',
  },
  REVIEWER: {
    id: 'REVIEWER',
    label: 'Ревьюер / Приёмка',
    emoji: '🔎',
    dialogueHint: 'Проверяет качество, контракты, эстетику и соответствие цели',
  },
};

export function normalizeHeroWorkMode(raw: unknown): HeroWorkMode | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  return (HERO_WORK_MODES as readonly string[]).includes(upper) ? (upper as HeroWorkMode) : null;
}
