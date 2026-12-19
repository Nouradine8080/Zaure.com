import { doc, getDoc } from 'firebase/firestore';
import { auth, dbFirestore } from '../../firebaseClient';
import type { Capsule, Circle, CommunityGroup, GroupPost } from '../../types';
import type {
  AlgorithmEvent,
  ContentIntelligenceReport,
  ContentSignal,
  MultimodalMediaAnalyzer,
  MultimodalMediaAnalyzerInput,
  MultimodalMediaAnalyzerResult
} from '../../types/algorithm';
import {
  buildCapsuleIntelligenceReport,
  buildGroupPostIntelligenceReport,
  computeContentScores,
  foldEventIntoContentSignal
} from './algorithmConfig';

const MAX_CACHE_ENTRIES = 600;
const FIRESTORE_TTL_MS = 60_000;

export interface PostAnalysisContext {
  group?: CommunityGroup | null;
  viewsCount?: number;
  hidesCount?: number;
  reportsCount?: number;
  videoCompletionsCount?: number;
  captionsText?: string | null;
  transcriptText?: string | null;
  altText?: string | null;
  multimodalLabels?: string[];
}

export interface CapsuleAnalysisContext {
  circle?: Circle | null;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
  sharesCount?: number;
  savesCount?: number;
  hidesCount?: number;
  reportsCount?: number;
  videoCompletionsCount?: number;
  captionsText?: string | null;
  transcriptText?: string | null;
  altText?: string | null;
  multimodalLabels?: string[];
}

function looksLikePrivateMessage(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const obj = payload as Record<string, unknown>;
  return Boolean(
    obj.conversationId ||
      obj.conversation_id ||
      obj.privateMessage ||
      obj.messageContent ||
      (obj.senderId && obj.recipientId) ||
      obj.targetType === 'message'
  );
}

class ContentAnalysisServiceImpl {
  private signalCache = new Map<string, ContentSignal>();
  private reportCache = new Map<string, ContentIntelligenceReport>();
  private fingerprintCache = new Map<string, string>();
  private fetchedAt = new Map<string, number>();
  private mediaAnalyzers = new Map<string, MultimodalMediaAnalyzer>();

  private evictIfNeeded(): void {
    if (this.signalCache.size <= MAX_CACHE_ENTRIES) return;
    let toRemove = this.signalCache.size - MAX_CACHE_ENTRIES + 50;
    for (const key of this.signalCache.keys()) {
      this.signalCache.delete(key);
      this.reportCache.delete(key);
      this.fingerprintCache.delete(key);
      this.fetchedAt.delete(key);
      toRemove -= 1;
      if (toRemove <= 0) break;
    }
  }

  private buildPostFingerprint(post: GroupPost, context?: PostAnalysisContext): string {
    const existing = this.signalCache.get(post.id);
    const catHint = context?.group && context.group.id !== 'public' ? context.group.category : '';
    const v = context?.viewsCount ?? existing?.viewsCount ?? 0;
    const h = context?.hidesCount ?? existing?.hidesCount ?? 0;
    const r = context?.reportsCount ?? existing?.reportsCount ?? 0;
    const vc = context?.videoCompletionsCount ?? existing?.videoCompletionsCount ?? 0;
    const extra = [
      context?.captionsText || '',
      context?.transcriptText || '',
      context?.altText || '',
      (context?.multimodalLabels || []).join(',')
    ].join('|');
    return `${post.id}|${post.updatedAt || post.createdAt}|${post.reactionCount}|${post.commentCount}|${post.shareCount}|${post.savedBy?.length || 0}|${catHint}|${v}:${h}:${r}:${vc}|${extra}`;
  }

  private buildCapsuleFingerprint(capsule: Capsule, context?: CapsuleAnalysisContext): string {
    const existing = this.signalCache.get(capsule.id);
    const catHint = context?.circle?.categorie || capsule.circle_nom || '';
    const v = context?.viewsCount ?? existing?.viewsCount ?? 0;
    const l = context?.likesCount ?? existing?.likesCount ?? 0;
    const c = context?.commentsCount ?? existing?.commentsCount ?? 0;
    const s = context?.sharesCount ?? existing?.sharesCount ?? 0;
    const sv = context?.savesCount ?? existing?.savesCount ?? 0;
    const h = context?.hidesCount ?? existing?.hidesCount ?? 0;
    const r = context?.reportsCount ?? existing?.reportsCount ?? 0;
    const vc = context?.videoCompletionsCount ?? existing?.videoCompletionsCount ?? 0;
    const extra = [
      context?.captionsText || '',
      context?.transcriptText || '',
      context?.altText || '',
      (context?.multimodalLabels || []).join(',')
    ].join('|');
    return `${capsule.id}|${capsule.updated_at || capsule.created_at}|${catHint}|${v}:${l}:${c}:${s}:${sv}:${h}:${r}:${vc}|${extra}`;
  }

  /**
   * Registers an optional future multimodal analyzer (e.g., server-verified image vision
   * or audio/video speech-to-text transcription). Never synthesizes visual facts without one.
   */
  registerMediaAnalyzer(analyzer: MultimodalMediaAnalyzer): void {
    if (!analyzer?.id || typeof analyzer.analyzeMedia !== 'function') return;
    this.mediaAnalyzers.set(analyzer.id, analyzer);
  }

  unregisterMediaAnalyzer(analyzerId: string): void {
    this.mediaAnalyzers.delete(analyzerId);
  }

  getMediaCapabilities(): {
    visualRecognitionOperational: boolean;
    videoTranscriptionOperational: boolean;
    registeredAnalyzers: string[];
  } {
    const analyzers = Array.from(this.mediaAnalyzers.values());
    return {
      visualRecognitionOperational: analyzers.some((a) => a.supports.includes('image')),
      videoTranscriptionOperational: analyzers.some((a) => a.supports.includes('video')),
      registeredAnalyzers: analyzers.map((a) => a.id)
    };
  }

  /**
   * Extensible hook for running registered real vision/transcription adapters when available.
   * Returns null immediately when no matching analyzer is registered (no artificial guessing).
   */
  async analyzeMediaWithAdapters(
    input: MultimodalMediaAnalyzerInput
  ): Promise<MultimodalMediaAnalyzerResult | null> {
    for (const analyzer of this.mediaAnalyzers.values()) {
      if (!analyzer.supports.includes(input.mediaKind)) continue;
      try {
        const res = await analyzer.analyzeMedia(input);
        if (res) return res;
      } catch {
        // Degraded mode: never crash feed/content pipelines when a multimodal adapter fails
      }
    }
    return null;
  }

  /**
   * Full Content Intelligence inspection for a GroupPost (with Android memoization cache).
   */
  inspectPost(post: GroupPost, context?: PostAnalysisContext): ContentIntelligenceReport {
    if (looksLikePrivateMessage(post)) {
      throw new Error('PRIVACY_GUARD: Private messages cannot be analyzed by ContentAnalysisService.');
    }

    const fingerprint = this.buildPostFingerprint(post, context);
    const cachedReport = this.reportCache.get(post.id);
    if (cachedReport && this.fingerprintCache.get(post.id) === fingerprint) {
      return cachedReport;
    }

    const existing = this.signalCache.get(post.id);
    const report = buildGroupPostIntelligenceReport(post, {
      categoryHint: context?.group?.id !== 'public' ? context?.group?.category : undefined,
      viewsCount: context?.viewsCount ?? existing?.viewsCount ?? 0,
      hidesCount: context?.hidesCount ?? existing?.hidesCount ?? 0,
      reportsCount: context?.reportsCount ?? existing?.reportsCount ?? 0,
      videoCompletionsCount:
        context?.videoCompletionsCount ?? existing?.videoCompletionsCount ?? 0,
      captionsText: context?.captionsText,
      transcriptText: context?.transcriptText,
      altText: context?.altText,
      multimodalLabels: context?.multimodalLabels
    });

    this.signalCache.set(post.id, report.signal);
    this.reportCache.set(post.id, report);
    this.fingerprintCache.set(post.id, fingerprint);
    this.evictIfNeeded();
    return report;
  }

  /**
   * Extracts categories, topics, quality score, popularity score & decay score
   * from an existing ZAURE GroupPost without modifying publishing flows.
   */
  analyzePost(post: GroupPost, context?: PostAnalysisContext): ContentSignal {
    return this.inspectPost(post, context).signal;
  }

  /**
   * Full Content Intelligence inspection for a Capsule (with Android memoization cache).
   */
  inspectCapsule(capsule: Capsule, context?: CapsuleAnalysisContext): ContentIntelligenceReport {
    if (looksLikePrivateMessage(capsule)) {
      throw new Error('PRIVACY_GUARD: Private messages cannot be analyzed by ContentAnalysisService.');
    }

    const fingerprint = this.buildCapsuleFingerprint(capsule, context);
    const cachedReport = this.reportCache.get(capsule.id);
    if (cachedReport && this.fingerprintCache.get(capsule.id) === fingerprint) {
      return cachedReport;
    }

    const existing = this.signalCache.get(capsule.id);
    const report = buildCapsuleIntelligenceReport(capsule, {
      categoryHint: context?.circle?.categorie || capsule.circle_nom,
      likesCount: context?.likesCount ?? existing?.likesCount ?? 0,
      commentsCount: context?.commentsCount ?? existing?.commentsCount ?? 0,
      viewsCount: context?.viewsCount ?? existing?.viewsCount ?? 0,
      sharesCount: context?.sharesCount ?? existing?.sharesCount ?? 0,
      savesCount: context?.savesCount ?? existing?.savesCount ?? 0,
      hidesCount: context?.hidesCount ?? existing?.hidesCount ?? 0,
      reportsCount: context?.reportsCount ?? existing?.reportsCount ?? 0,
      videoCompletionsCount:
        context?.videoCompletionsCount ?? existing?.videoCompletionsCount ?? 0,
      captionsText: context?.captionsText,
      transcriptText: context?.transcriptText,
      altText: context?.altText,
      multimodalLabels: context?.multimodalLabels
    });

    this.signalCache.set(capsule.id, report.signal);
    this.reportCache.set(capsule.id, report);
    this.fingerprintCache.set(capsule.id, fingerprint);
    this.evictIfNeeded();
    return report;
  }

  /**
   * Extracts categories, topics, quality score, popularity score & decay score
   * from an existing ZAURE Capsule without modifying publishing flows.
   */
  analyzeCapsule(capsule: Capsule, context?: CapsuleAnalysisContext): ContentSignal {
    return this.inspectCapsule(capsule, context).signal;
  }

  applyEventToContentSignal(event: AlgorithmEvent): ContentSignal | null {
    if ((event.targetType as string) === 'message' || looksLikePrivateMessage(event.metadata)) {
      return null;
    }
    if (event.targetType !== 'post' && event.targetType !== 'capsule' && event.targetType !== 'video') {
      return null;
    }
    const existing = this.signalCache.get(event.targetId) || null;
    const updated = foldEventIntoContentSignal(existing, event);
    this.signalCache.set(event.targetId, updated);
    // Invalidate memoized fingerprint so next inspection reflects updated counters cleanly
    this.fingerprintCache.delete(event.targetId);
    const prevReport = this.reportCache.get(event.targetId);
    if (prevReport) {
      this.reportCache.set(event.targetId, {
        ...prevReport,
        signal: updated,
        analyzedAt: updated.updatedAt
      });
    }
    this.evictIfNeeded();
    return updated;
  }

  refreshDecay(signal: ContentSignal, nowMs = Date.now()): ContentSignal {
    const scores = computeContentScores({
      publishedAt: signal.publishedAt,
      viewsCount: signal.viewsCount || 0,
      likesCount: signal.likesCount || 0,
      commentsCount: signal.commentsCount || 0,
      sharesCount: signal.sharesCount || 0,
      savesCount: signal.savesCount || 0,
      hidesCount: signal.hidesCount || 0,
      reportsCount: signal.reportsCount || 0,
      videoCompletionsCount: signal.videoCompletionsCount || 0,
      hasRichMedia: signal.contentType !== 'text' && signal.contentType !== 'texte',
      topicMatchCount: signal.topics?.length || signal.categories?.length || 0,
      nowMs
    });
    const next = { ...signal, ...scores };
    this.signalCache.set(signal.contentId, next);
    return next;
  }

  async getContentSignal(contentId: string, forceRefresh = false): Promise<ContentSignal | null> {
    const cached = this.signalCache.get(contentId) || null;
    const last = this.fetchedAt.get(contentId) || 0;
    if (cached && !forceRefresh && Date.now() - last < FIRESTORE_TTL_MS) {
      return this.refreshDecay(cached);
    }

    if (dbFirestore && auth?.currentUser) {
      try {
        const snap = await getDoc(doc(dbFirestore, 'content_signals', contentId));
        this.fetchedAt.set(contentId, Date.now());
        if (snap.exists()) {
          const remote = snap.data() as ContentSignal;
          this.signalCache.set(contentId, remote);
          this.evictIfNeeded();
          return this.refreshDecay(remote);
        }
      } catch {
        // Fallback cleanly to local analysis cache
      }
    }

    return cached ? this.refreshDecay(cached) : null;
  }

  getIntelligenceReport(contentId: string): ContentIntelligenceReport | undefined {
    return this.reportCache.get(contentId);
  }

  getCachedSignal(contentId: string): ContentSignal | undefined {
    return this.signalCache.get(contentId);
  }

  getCachedSignals(): ContentSignal[] {
    return Array.from(this.signalCache.values());
  }

  clearCache(): void {
    this.signalCache.clear();
    this.reportCache.clear();
    this.fingerprintCache.clear();
    this.fetchedAt.clear();
  }
}

export const contentAnalysisService = new ContentAnalysisServiceImpl();
