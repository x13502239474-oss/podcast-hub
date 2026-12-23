import type { PodcastEpisode, UserLibraryState } from '../types/podcast';

export interface RecommendedEpisode {
  episode: PodcastEpisode;
  score: number;
  reason: string;
}

/**
 * 本地个性化推荐算法（不依赖付费 AI 接口）
 * 综合考虑：订阅、收藏、收听历史、完播率、分类偏好、主播偏好、用户兴趣标签、不感兴趣过滤
 */
export function buildPersonalizedRecommendations(
  episodes: PodcastEpisode[],
  library: UserLibraryState,
  limit = 16
): RecommendedEpisode[] {
  const dislikedEpisodes = new Set(library.preferences.dislikedEpisodeIds);
  const dislikedShows = new Set(library.preferences.dislikedShowIds);
  const subscribed = new Set(library.subscribedShowIds);
  const favorited = new Set(library.favoriteEpisodeIds);
  const interestTags = new Set(library.preferences.interestTags);

  const epById = new Map(episodes.map((e) => [e.id, e]));

  // 1. 从收藏、订阅、收听完成行为中计算分类与主播亲和度
  const categoryWeights = new Map<string, number>();
  const hostWeights = new Map<string, number>();

  const bump = (map: Map<string, number>, key: string, delta: number) => {
    if (!key) return;
    map.set(key, (map.get(key) || 0) + delta);
  };

  for (const tag of interestTags) {
    bump(categoryWeights, tag, 4);
  }

  for (const epId of library.favoriteEpisodeIds) {
    const ep = epById.get(epId);
    if (!ep) continue;
    bump(categoryWeights, ep.category, 5);
    bump(hostWeights, ep.host, 4);
  }

  for (const epId of library.historyEpisodeIds.slice(0, 40)) {
    const ep = epById.get(epId);
    if (!ep) continue;
    const prog = library.progressMap[epId];
    const ratio = prog && prog.duration > 0 ? prog.currentTime / prog.duration : 0.25;
    const weight = prog?.completed || ratio >= 0.75 ? 4 : ratio >= 0.25 ? 2 : 0.5;
    bump(categoryWeights, ep.category, weight);
    bump(hostWeights, ep.host, weight * 0.8);
  }

  for (const ep of episodes) {
    if (subscribed.has(ep.showId)) {
      bump(categoryWeights, ep.category, 1.5);
      bump(hostWeights, ep.host, 2);
    }
  }

  const nowMs = Date.now();
  const candidates: RecommendedEpisode[] = [];

  for (const ep of episodes) {
    if (dislikedEpisodes.has(ep.id) || dislikedShows.has(ep.showId)) continue;
    const prog = library.progressMap[ep.id];
    if (prog?.completed) continue;

    let score = 0;
    let topReason = '为你精选的优质中文播客';
    let topSignal = 0;

    const tryReason = (signal: number, reason: string) => {
      if (signal > topSignal) {
        topSignal = signal;
        topReason = reason;
      }
    };

    if (subscribed.has(ep.showId)) {
      score += 18;
      tryReason(18, `来自你订阅的《${ep.showTitle}》`);
    }

    const catAff = categoryWeights.get(ep.category) || 0;
    if (catAff > 0) {
      const catScore = Math.min(20, catAff * 2.2);
      score += catScore;
      tryReason(catScore, `匹配你偏好的「${ep.category}」分类`);
    }

    const hostAff = hostWeights.get(ep.host) || 0;
    if (hostAff > 0) {
      const hostScore = Math.min(14, hostAff * 2);
      score += hostScore;
      tryReason(hostScore, `你常听的主播「${ep.host}」`);
    }

    for (const tag of ep.tags) {
      if (interestTags.has(tag)) {
        score += 8;
        tryReason(10, `符合你的兴趣标签「${tag}」`);
      }
    }

    if (ep.topicIds.length > 0) {
      score += 6;
      tryReason(6, '入选全网经典播客专题');
    }

    if (ep.rank != null && ep.rank <= 30) {
      const rankBoost = Math.max(2, (31 - ep.rank) * 0.35);
      score += rankBoost;
      tryReason(rankBoost, `Apple 中国区官方榜第 ${ep.rank} 名`);
    }

    if (ep.playbackStatus === 'playable') {
      score += 7;
    }

    if (ep.publishedAt) {
      const ageDays = Math.max(0, (nowMs - new Date(ep.publishedAt).getTime()) / 86400000);
      if (ageDays <= 14) score += 6;
      else if (ageDays <= 45) score += 3;
    }

    // 已经收藏过的略微降权，把新鲜内容排在前面
    if (favorited.has(ep.id)) score -= 5;

    candidates.push({ episode: ep, score, reason: topReason });
  }

  // 多样性控制：同一节目最多连续出现 2 期
  candidates.sort((a, b) => b.score - a.score);
  const picked: RecommendedEpisode[] = [];
  const showCount = new Map<string, number>();

  for (const item of candidates) {
    const count = showCount.get(item.episode.showId) || 0;
    if (count >= 2) continue;
    showCount.set(item.episode.showId, count + 1);
    picked.push(item);
    if (picked.length >= limit) break;
  }

  return picked;
}
