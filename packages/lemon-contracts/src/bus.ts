export interface StackBusEnvelope<TPayload = Record<string, unknown>> {
  eventId: string;
  seq: number;
  topic: string;
  projectSlug: string;
  domain: string;
  event: string;
  sourceApp: string;
  timestamp: string;
  correlationId?: string;
  dedupKey?: string;
  tags?: string[];
  epochIds?: string[];
  payload: TPayload;
}

export const SPACE_BUS_TOPICS = {
  ACHIEVEMENT_GRANTED: 'lemon.lemon-space.achievement.granted',
  ACHIEVEMENT_ISSUED: 'lemon.lemon-space.achievement.issued',
  REWARD_ISSUED: 'lemon.lemon-space.reward.issued',
  HERO_LEVELED_UP: 'lemon.lemon-space.hero.leveled_up',
  HERO_ZONE_UPDATED: 'lemon.lemon-space.hero.zone_updated',
  HERO_RETIRED: 'lemon.lemon-space.hero.retired',
  HERO_RESTORED: 'lemon.lemon-space.hero.restored',
  HERO_PURGED: 'lemon.lemon-space.hero.purged',
  WAYPOINT_CREATED: 'lemon.lemon-space.waypoint.created',
  WAYPOINT_STAGE_CHANGED: 'lemon.lemon-space.waypoint.stage_changed',
  WAYPOINT_GRADUATED: 'lemon.lemon-space.waypoint.graduated',
} as const;

export const HEROES_BUS_TOPICS = {
  HERO_CREATED: 'lemon.lemon-heroes.hero.created',
  HERO_UPDATED: 'lemon.lemon-heroes.hero.updated',
  HERO_RANK_CHANGED: 'lemon.lemon-heroes.hero.rank_changed',
  HERO_TOWER_CHANGED: 'lemon.lemon-heroes.hero.tower_changed',
  HERO_ARCHIVED: 'lemon.lemon-heroes.hero.archived',
  HERO_RESTORED: 'lemon.lemon-heroes.hero.restored',
  HERO_DELETED: 'lemon.lemon-heroes.hero.deleted',
} as const;
