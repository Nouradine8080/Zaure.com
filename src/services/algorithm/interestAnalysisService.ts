import { doc, getDoc } from 'firebase/firestore';
import { auth, dbFirestore } from '../../firebaseClient';
import type {
  AlgorithmEvent,
  EmergingInterestEntry,
  InterestDiversityMetrics,
  InterestTopicId,
  UniversalInterestInsights,
  UserInterestProfile
} from '../../types/algorithm';
import {
  ALGORITHM_DECAY_VERSION,
  computeDecayFactor,
  foldEventIntoInterestProfile,
  getAdjacentTopicsFor,
  getInterestCategoriesCatalog,
  getTopicLabel,
  inferTopicsFromEvent,
  MAX_TOP_TOPICS,
  migrateInterestProfile,
  normalizeInterestMap,
  normalizeTextForMatching,
  stripSensitivePatterns,
  toFirestoreSafeInterestProfile
} from './algorithmConfig';

const STORAGE_PREFIX = 'zaure_alg_interests_';
const EMERGING_STORAGE_PREFIX = 'zaure_alg_emerging_';
const EMERGING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const EMERGING_RECENT_WINDOW_MS = 48 * 60 * 60 * 1000;
const MAX_EMERGING_ENTRIES = 36;

interface StoredEmergingRecord {
  key: string;
  kind: 'category' | 'hashtag';
  label: string;
  mappedTopic?: InterestTopicId;
  weightedVelocity: number;
  recentMentions: number;
  lastSeenAt: string;
}

function safeGetStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

class InterestAnalysisServiceImpl {
  private memoryCache = new Map<string, UserInterestProfile>();
  private emergingMemoryCache = new Map<string, Map<string, StoredEmergingRecord>>();
  private firestoreFetchedAt = new Map<string, number>();

  private getStorageKey(userId: string): string {
    return `${STORAGE_PREFIX}${userId}`;
  }

  private getEmergingStorageKey(userId: string): string {
    return `${EMERGING_STORAGE_PREFIX}${userId}`;
  }

  createEmptyProfile(userId: string): UserInterestProfile {
    return {
      userId,
      interests: {},
      topTopics: [],
      affinityAuthors: {},
      affinityCircles: {},
      decayVersion: ALGORITHM_DECAY_VERSION,
      totalSignals: 0,
      updatedAt: new Date().toISOString()
    };
  }

  private readLocalProfile(userId: string): UserInterestProfile | null {
    const inMem = this.memoryCache.get(userId);
    if (inMem) return inMem;

    const storage = safeGetStorage();
    if (!storage || !userId) return null;
    try {
      const raw = storage.getItem(this.getStorageKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as UserInterestProfile;
      if (parsed && parsed.userId === userId && typeof parsed.interests === 'object') {
        const migrated = migrateInterestProfile(parsed);
        this.memoryCache.set(userId, migrated);
        return migrated;
      }
      return null;
    } catch {
      return null;
    }
  }

  saveLocalProfile(profile: UserInterestProfile): void {
    if (!profile.userId) return;
    const migrated = migrateInterestProfile(profile);
    this.memoryCache.set(migrated.userId, migrated);
    const storage = safeGetStorage();
    if (!storage) return;
    try {
      storage.setItem(this.getStorageKey(migrated.userId), JSON.stringify(migrated));
    } catch {
      // Ignore quota errors
    }
  }

  private readEmergingMap(userId: string): Map<string, StoredEmergingRecord> {
    const existing = this.emergingMemoryCache.get(userId);
    if (existing) return existing;

    const map = new Map<string, StoredEmergingRecord>();
    const storage = safeGetStorage();
    if (storage && userId) {
      try {
        const raw = storage.getItem(this.getEmergingStorageKey(userId));
        if (raw) {
          const parsed = JSON.parse(raw) as StoredEmergingRecord[];
          if (Array.isArray(parsed)) {
            const nowMs = Date.now();
            for (const item of parsed) {
              const seenMs = Date.parse(item.lastSeenAt || '');
              if (item?.key && Number.isFinite(seenMs) && nowMs - seenMs <= EMERGING_WINDOW_MS) {
                map.set(item.key, item);
              }
            }
          }
        }
      } catch {
        // Ignore parse errors
      }
    }
    this.emergingMemoryCache.set(userId, map);
    return map;
  }

  private saveEmergingMap(userId: string, map: Map<string, StoredEmergingRecord>): void {
    const nowMs = Date.now();
    const pruned = Array.from(map.values())
      .filter((entry) => {
        const seenMs = Date.parse(entry.lastSeenAt || '');
        return entry.weightedVelocity > 0.1 && Number.isFinite(seenMs) && nowMs - seenMs <= EMERGING_WINDOW_MS;
      })
      .sort((a, b) => b.weightedVelocity - a.weightedVelocity)
      .slice(0, MAX_EMERGING_ENTRIES);

    const nextMap = new Map<string, StoredEmergingRecord>();
    pruned.forEach((entry) => nextMap.set(entry.key, entry));
    this.emergingMemoryCache.set(userId, nextMap);

    const storage = safeGetStorage();
    if (!storage) return;
    try {
      storage.setItem(this.getEmergingStorageKey(userId), JSON.stringify(pruned));
    } catch {
      // Ignore quota errors
    }
  }

  private recordEmergingSignalsFromEvent(
    event: AlgorithmEvent,
    profileBeforeUpdate: UserInterestProfile
  ): void {
    // Strictly exclude private messaging targets or sensitive tokens
    if (!event.userId || (event.targetType as string) === 'message') return;

    const map = this.readEmergingMap(event.userId);
    const nowIso = event.timestamp || new Date().toISOString();
    const eventMs = Date.parse(nowIso) || Date.now();
    const isNegative = event.eventType === 'post_hide' || event.eventType === 'post_report';
    const signalBoost =
      event.eventType === 'video_completion' || event.eventType === 'post_share'
        ? 2.2
        : event.eventType === 'post_save' || event.eventType === 'post_comment' || event.eventType === 'user_follow'
          ? 1.7
          : event.eventType === 'post_like' || event.eventType === 'search' || event.eventType === 'circle_join'
            ? 1.3
            : 0.7;

    const topics = inferTopicsFromEvent(event);
    const totalBaseline = Object.values(profileBeforeUpdate.interests || {}).reduce((s, v) => s + v, 0);

    for (const topic of topics) {
      const key = `cat:${topic}`;
      const prevScore = profileBeforeUpdate.interests?.[topic] || 0;
      const prevRec = map.get(key);

      if (isNegative) {
        if (prevRec) {
          prevRec.weightedVelocity = Math.max(0, prevRec.weightedVelocity - 2.0);
        }
        continue;
      }

      // Topics that are newer or growing faster than their entrenched long-term share score higher
      const share = totalBaseline > 0 ? prevScore / totalBaseline : 0;
      const noveltyFactor = share < 0.08 ? 1.65 : share < 0.18 ? 1.15 : 0.65;
      const recencyDecay = prevRec
        ? Math.pow(0.5, Math.max(0, eventMs - (Date.parse(prevRec.lastSeenAt) || eventMs)) / EMERGING_RECENT_WINDOW_MS)
        : 0;

      map.set(key, {
        key,
        kind: 'category',
        label: getTopicLabel(topic),
        mappedTopic: topic,
        weightedVelocity: Math.round(((prevRec?.weightedVelocity || 0) * recencyDecay + signalBoost * noveltyFactor) * 100) / 100,
        recentMentions: (prevRec?.recentMentions || 0) + 1,
        lastSeenAt: nowIso
      });
    }

    const rawHashtags = Array.isArray(event.metadata?.hashtags) ? event.metadata.hashtags : [];
    for (const rawTag of rawHashtags.slice(0, 6)) {
      if (typeof rawTag !== 'string') continue;
      const cleanTag = normalizeTextForMatching(stripSensitivePatterns(rawTag).replace(/^#/, '')).replace(
        /[^a-z0-9_]/g,
        ''
      );
      if (cleanTag.length < 2 || cleanTag.includes('redacted')) continue;

      const key = `tag:${cleanTag}`;
      const prevRec = map.get(key);
      if (isNegative) {
        if (prevRec) {
          prevRec.weightedVelocity = Math.max(0, prevRec.weightedVelocity - 2.0);
        }
        continue;
      }

      const recencyDecay = prevRec
        ? Math.pow(0.5, Math.max(0, eventMs - (Date.parse(prevRec.lastSeenAt) || eventMs)) / EMERGING_RECENT_WINDOW_MS)
        : 0;

      map.set(key, {
        key,
        kind: 'hashtag',
        label: `#${cleanTag}`,
        mappedTopic: topics[0],
        weightedVelocity: Math.round(((prevRec?.weightedVelocity || 0) * recencyDecay + signalBoost * 1.25) * 100) / 100,
        recentMentions: (prevRec?.recentMentions || 0) + 1,
        lastSeenAt: nowIso
      });
    }

    this.saveEmergingMap(event.userId, map);
  }

  /**
   * Applies time decay so older habits fade naturally as new interests emerge.
   */
  applyDecay(profile: UserInterestProfile, referenceIso = new Date().toISOString()): UserInterestProfile {
    const migrated = migrateInterestProfile(profile);
    const decay = computeDecayFactor(migrated.updatedAt, referenceIso);
    if (decay >= 0.999) return migrated;

    const decayedInterests: Record<string, number> = {};
    for (const [k, v] of Object.entries(migrated.interests || {})) {
      const next = v * decay;
      if (next > 0.05) decayedInterests[k] = next;
    }

    const normalized = normalizeInterestMap(decayedInterests);
    const topTopics = Object.entries(normalized)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_TOP_TOPICS)
      .map(([k]) => k);

    return {
      ...migrated,
      interests: normalized,
      topTopics,
      updatedAt: referenceIso
    };
  }

  /**
   * Analyzes a sequence of interaction events and updates the user's interest profile cleanly.
   */
  analyzeEvents(
    userId: string,
    events: AlgorithmEvent[],
    seedProfile?: UserInterestProfile | null
  ): UserInterestProfile {
    let current = seedProfile
      ? migrateInterestProfile(seedProfile)
      : this.readLocalProfile(userId) || this.createEmptyProfile(userId);
    for (const evt of events) {
      if (evt.userId !== userId || (evt.targetType as string) === 'message') continue;
      this.recordEmergingSignalsFromEvent(evt, current);
      current = foldEventIntoInterestProfile(current, evt);
    }
    this.saveLocalProfile(current);
    return current;
  }

  updateFromSingleEvent(event: AlgorithmEvent): UserInterestProfile {
    const current = this.readLocalProfile(event.userId) || this.createEmptyProfile(event.userId);
    if ((event.targetType as string) === 'message') {
      return current;
    }
    this.recordEmergingSignalsFromEvent(event, current);
    const updated = foldEventIntoInterestProfile(current, event);
    this.saveLocalProfile(updated);
    return updated;
  }

  /**
   * Fetches user interests using SWR cache + minimal Firestore reads (60s TTL).
   */
  async getUserInterests(userId: string, forceRefresh = false): Promise<UserInterestProfile> {
    const local = this.readLocalProfile(userId);
    const lastFetch = this.firestoreFetchedAt.get(userId) || 0;
    const isFresh = !forceRefresh && Date.now() - lastFetch < 60_000;

    if (local && isFresh) {
      return this.applyDecay(local);
    }

    if (dbFirestore && auth?.currentUser?.uid === userId) {
      try {
        const snap = await getDoc(doc(dbFirestore, 'user_interests', userId));
        this.firestoreFetchedAt.set(userId, Date.now());
        if (snap.exists()) {
          const remote = migrateInterestProfile(snap.data() as UserInterestProfile);
          // Prefer whichever has more recent or higher signal count when local has optimistic updates
          if (!local || (remote.totalSignals || 0) >= (local.totalSignals || 0)) {
            this.saveLocalProfile(remote);
            return this.applyDecay(remote);
          }
        }
      } catch {
        // Offline or permission fallback uses local profile cleanly
      }
    }

    return local ? this.applyDecay(local) : this.createEmptyProfile(userId);
  }

  getReadableTopInterests(
    profile: UserInterestProfile,
    maxItems = 8
  ): Array<{ id: string; label: string; score: number }> {
    return Object.entries(profile.interests || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxItems)
      .map(([id, score]) => ({
        id,
        label: getTopicLabel(id),
        score: Math.round(score * 100) / 100
      }));
  }

  getEmergingInterests(userId: string, maxItems = 6): EmergingInterestEntry[] {
    const map = this.readEmergingMap(userId);
    const nowMs = Date.now();
    return Array.from(map.values())
      .filter((entry) => {
        const seenMs = Date.parse(entry.lastSeenAt || '');
        return entry.weightedVelocity >= 1.2 && Number.isFinite(seenMs) && nowMs - seenMs <= EMERGING_WINDOW_MS;
      })
      .sort((a, b) => b.weightedVelocity - a.weightedVelocity)
      .slice(0, maxItems)
      .map((entry) => ({
        key: entry.key,
        kind: entry.kind,
        label: entry.label,
        velocityScore: entry.weightedVelocity,
        recentMentions: entry.recentMentions,
        mappedTopic: entry.mappedTopic,
        lastSeenAt: entry.lastSeenAt
      }));
  }

  /**
   * Computes Shannon-normalized interest diversity index [0..1] to detect
   * single-topic filter bubbles without penalizing genuine passion.
   */
  getInterestDiversityMetrics(profile: UserInterestProfile): InterestDiversityMetrics {
    const entries = Object.entries(profile.interests || {}).filter(([, v]) => v > 0.1);
    if (entries.length === 0) {
      return {
        diversityIndex: 1,
        dominantTopic: null,
        dominantShare: 0,
        activeCategoriesCount: 0
      };
    }

    entries.sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, v]) => sum + v, 0);
    const dominantTopic = entries[0][0];
    const dominantShare = Math.round((entries[0][1] / total) * 1000) / 1000;

    if (entries.length === 1) {
      return {
        diversityIndex: 0,
        dominantTopic,
        dominantShare: 1,
        activeCategoriesCount: 1
      };
    }

    let entropy = 0;
    for (const [, val] of entries) {
      const p = val / total;
      if (p > 0) entropy -= p * Math.log(p);
    }
    const maxEntropy = Math.log(Math.max(2, Math.min(entries.length, 8)));
    const diversityIndex = Math.round(Math.min(1, Math.max(0, entropy / maxEntropy)) * 1000) / 1000;

    return {
      diversityIndex,
      dominantTopic,
      dominantShare,
      activeCategoriesCount: entries.length
    };
  }

  /**
   * Recommends adjacent + unexplored generalist discovery topics to broaden
   * user horizons gracefully without forgetting core tastes.
   */
  suggestDiscoveryTopics(
    profile: UserInterestProfile,
    maxItems = 5
  ): Array<{ id: InterestTopicId; label: string; reason: 'adjacent' | 'explore' | 'emerging' }> {
    const suggestions: Array<{ id: InterestTopicId; label: string; reason: 'adjacent' | 'explore' | 'emerging' }> = [];
    const seen = new Set<string>();
    const topKeys = Object.entries(profile.interests || {})
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k);

    const emerging = this.getEmergingInterests(profile.userId, 4);
    for (const item of emerging) {
      const targetTopic = item.kind === 'category' ? item.mappedTopic : undefined;
      if (targetTopic && !seen.has(targetTopic) && topKeys[0] !== targetTopic) {
        seen.add(targetTopic);
        suggestions.push({ id: targetTopic, label: getTopicLabel(targetTopic), reason: 'emerging' });
      }
    }

    for (const topTopic of topKeys.slice(0, 3)) {
      const adjList = getAdjacentTopicsFor(topTopic);
      for (const adj of adjList) {
        if (seen.has(adj) || (profile.interests?.[adj] || 0) >= 6) continue;
        seen.add(adj);
        suggestions.push({ id: adj, label: getTopicLabel(adj), reason: 'adjacent' });
        if (suggestions.length >= maxItems) return suggestions;
      }
    }

    const catalog = getInterestCategoriesCatalog({ includeLegacyAliases: false });
    for (const cat of catalog) {
      if (seen.has(cat.id) || (profile.interests?.[cat.id] || 0) > 1.5) continue;
      seen.add(cat.id);
      suggestions.push({ id: cat.id, label: cat.label, reason: 'explore' });
      if (suggestions.length >= maxItems) break;
    }

    return suggestions.slice(0, maxItems);
  }

  async getUniversalInterestSnapshot(userId: string): Promise<UniversalInterestInsights> {
    const profile = await this.getUserInterests(userId);
    return {
      userId,
      topInterests: this.getReadableTopInterests(profile, 8),
      emergingInterests: this.getEmergingInterests(userId, 6),
      discoverySuggestions: this.suggestDiscoveryTopics(profile, 5),
      diversity: this.getInterestDiversityMetrics(profile),
      totalSignals: profile.totalSignals || 0,
      updatedAt: profile.updatedAt
    };
  }

  toFirestoreSafeProfile(profile: UserInterestProfile): UserInterestProfile {
    return toFirestoreSafeInterestProfile(profile);
  }

  clearUserCache(userId?: string): void {
    if (userId) {
      this.memoryCache.delete(userId);
      this.emergingMemoryCache.delete(userId);
      this.firestoreFetchedAt.delete(userId);
      const storage = safeGetStorage();
      storage?.removeItem(this.getStorageKey(userId));
      storage?.removeItem(this.getEmergingStorageKey(userId));
    } else {
      this.memoryCache.clear();
      this.emergingMemoryCache.clear();
      this.firestoreFetchedAt.clear();
    }
  }
}

export const interestAnalysisService = new InterestAnalysisServiceImpl();
