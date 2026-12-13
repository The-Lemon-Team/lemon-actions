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
  WAYPOINT_CREATED: 'lemon.lemon-space.waypoint.created',
  WAYPOINT_STAGE_CHANGED: 'lemon.lemon-space.waypoint.stage_changed',
  WAYPOINT_GRADUATED: 'lemon.lemon-space.waypoint.graduated',
} as const;
