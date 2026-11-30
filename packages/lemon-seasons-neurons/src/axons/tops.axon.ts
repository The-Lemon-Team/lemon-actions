import { SeasonsCombinatorBridge } from '../bridge/seasons-combinator-bridge';
import {
  NoteVersionSnapshot,
  TopRecordAttachedBoard,
  TopRecordNoteInput,
  TopsLikeWindow,
} from '../types/seasons.types';

export interface TopsAxonOptions {
  bridge: SeasonsCombinatorBridge;
  streamSlug?: string;
  defaultFeedSlug?: string;
  privacy?: 'public' | 'private';
}

/**
 * High-level Axon for Lemon Records / Tops:
 * - Upserts mutable Living Record Notes (tracking revisions in NoteVersion via externalId)
 * - Syncs time-stamped character likes & patron summaries
 * - Attaches existing Lemon Seasons notes onto 2D Top Boards
 */
export class TopsAxon {
  private readonly bridge: SeasonsCombinatorBridge;
  private readonly streamSlug: string;
  private readonly defaultFeedSlug: string;
  private readonly privacy: 'public' | 'private';

  constructor(options: TopsAxonOptions) {
    this.bridge = options.bridge;
    this.streamSlug = options.streamSlug || 'lemon-records';
    this.defaultFeedSlug = options.defaultFeedSlug || 'records-tops';
    this.privacy = options.privacy || 'private';
  }

  async ensureTopology(boards: Array<{ slug: string; title: string; icon?: string }> = []): Promise<{
    streamId: string;
    feedIds: string[];
  }> {
    const feeds = [
      {
        slug: this.defaultFeedSlug,
        title: 'Lemon Records & Tops',
        icon: '🏆',
        privacy: this.privacy,
        hashtags: ['lemon-records', 'tops'],
      },
      ...boards.map((b) => ({
        slug: `tops-${b.slug}`,
        title: `Top: ${b.title}`,
        icon: b.icon || '🏆',
        privacy: this.privacy,
        hashtags: ['lemon-records', 'tops', b.slug],
      })),
    ];

    return this.bridge.ensureTopology({
      streamSlug: this.streamSlug,
      streamTitle: 'Lemon Records & Tops',
      streamIcon: '🏆',
      privacy: this.privacy,
      feeds,
    });
  }

  async upsertTopRecordNote(
    input: TopRecordNoteInput,
    flowId?: string,
  ): Promise<{ noteId: string; action: 'CREATED' | 'UPDATED'; note?: any }> {
    const feedSlug = input.feedSlug || `tops-${input.boardSlug}`;
    const streamSlug = input.streamSlug || this.streamSlug;
    const metricBadge =
      input.numericValue !== undefined && input.numericValue !== null
        ? `${input.numericValue}${input.unitLabel ? ' ' + input.unitLabel : ''}`
        : null;

    const summaryParts = [
      metricBadge ? `🏆 ${metricBadge}` : null,
      input.actorName || input.actorId,
      input.likesTotal ? `❤️ ${input.likesTotal}` : null,
      `[${input.boardTitle}]`,
    ].filter(Boolean);

    const topsMetadata = {
      trackRevisions: input.trackRevisions ?? input.entryKind === 'LIVING_RECORD',
      commitMessage:
        input.commitMessage ||
        (metricBadge
          ? `${input.actorName || input.actorId}: ${metricBadge}`
          : `Updated ${input.title}`),
      entryKind: input.entryKind,
      boardSlug: input.boardSlug,
      boardTitle: input.boardTitle,
      slotKey: input.slotKey ?? null,
      numericValue: input.numericValue ?? null,
      unitLabel: input.unitLabel ?? null,
      actorId: input.actorId,
      likesTotal: input.likesTotal ?? 0,
      likes7d: input.likes7d ?? 0,
      likes30d: input.likes30d ?? 0,
      topPatrons: input.topPatrons ?? [],
      boardRank: input.boardRank,
    };

    const images = [...(input.images || [])];
    if (input.screenshotUrl && !images.some((i) => i.url === input.screenshotUrl)) {
      images.unshift({
        url: input.screenshotUrl,
        thumbnailUrl: input.screenshotUrl,
        caption: input.title,
        isMain: true,
      });
    }

    return this.bridge.ingestNote(
      {
        externalId: input.externalId,
        title: input.title,
        content: input.content,
        summary: summaryParts.join(' · '),
        type: input.entryKind === 'STREAK' ? 'PERIOD' : 'SINGLE',
        status: 'PUBLISHED',
        privacy: input.privacy || this.privacy,
        streamSlug,
        feedSlug,
        author: input.actorId,
        icon: input.entryKind === 'LIVING_RECORD' ? '🏆' : '📌',
        tags: Array.from(
          new Set([...(input.tags || []), 'lemon-records', `board:${input.boardSlug}`]),
        ),
        origin: 'LEMON_RECORDS',
        images,
        metadata: {
          ...(input.metadata || {}),
          tops: topsMetadata,
          actorId: input.actorId,
          actorName: input.actorName || input.actorId,
          resonanceScore: input.likesTotal ?? 0,
        },
      },
      flowId,
    );
  }

  async syncLikePulse(
    noteId: string,
    actorId: string,
    noteText?: string,
  ) {
    return this.bridge.seasons.addNoteLike(noteId, { actorId, noteText });
  }

  async getLikeTimeline(noteId: string, window: TopsLikeWindow = 'all') {
    return this.bridge.seasons.getNoteLikes(noteId, window);
  }

  async removeLike(noteId: string, likeId: string) {
    return this.bridge.seasons.removeNoteLike(noteId, likeId);
  }

  async getRevisionHistory(noteId: string): Promise<{
    noteId: string;
    currentVersion: number;
    items: NoteVersionSnapshot[];
  }> {
    return this.bridge.seasons.getNoteVersions(noteId);
  }

  async attachNoteToTopBoard(
    noteId: string,
    board: { boardSlug: string; boardTitle: string; posX: number; posY: number },
  ): Promise<any> {
    const current = await this.bridge.seasons.getNote<any>(noteId);
    const prevMeta = (current?.metadata || {}) as Record<string, any>;
    const prevTops = (prevMeta.tops || {}) as Record<string, any>;
    const existingBoards: TopRecordAttachedBoard[] = Array.isArray(prevTops.attachedBoards)
      ? prevTops.attachedBoards
      : [];

    const nextEntry: TopRecordAttachedBoard = {
      boardSlug: board.boardSlug,
      boardTitle: board.boardTitle,
      posX: board.posX,
      posY: board.posY,
      attachedAt: new Date().toISOString(),
    };

    const filtered = existingBoards.filter((b) => b.boardSlug !== board.boardSlug);
    filtered.push(nextEntry);

    return this.bridge.seasons.updateNote(noteId, {
      metadata: {
        ...prevMeta,
        tops: {
          ...prevTops,
          attachedBoards: filtered,
        },
      },
    });
  }
}
