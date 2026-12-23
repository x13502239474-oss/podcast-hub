import type { PlatformId, PodcastEpisode, PodcastShow, PrimaryCategory } from '../types/podcast';

export interface SearchFilters {
  query: string;
  platform: PlatformId | 'all';
  category: PrimaryCategory | 'all';
  timeRange: 'all' | '7d' | '30d' | '365d';
  durationRange: 'all' | 'short' | 'medium' | 'long';
  sortBy: 'relevance' | 'latest' | 'rank';
}

export interface ScoredEpisodeResult {
  episode: PodcastEpisode;
  score: number;
  matchedFields: string[];
}

export function searchLocalEpisodes(
  episodes: PodcastEpisode[],
  filters: SearchFilters
): ScoredEpisodeResult[] {
  const q = filters.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const nowMs = Date.now();

  const results: ScoredEpisodeResult[] = [];

  for (const ep of episodes) {
    if (filters.platform !== 'all' && ep.platform !== filters.platform) continue;
    if (filters.category !== 'all' && ep.category !== filters.category) continue;

    if (filters.timeRange !== 'all') {
      if (!ep.publishedAt) continue;
      const ageDays = (nowMs - new Date(ep.publishedAt).getTime()) / 86400000;
      if (filters.timeRange === '7d' && ageDays > 7) continue;
      if (filters.timeRange === '30d' && ageDays > 30) continue;
      if (filters.timeRange === '365d' && ageDays > 365) continue;
    }

    if (filters.durationRange !== 'all') {
      if (ep.durationSec == null) continue;
      const mins = ep.durationSec / 60;
      if (filters.durationRange === 'short' && mins >= 20) continue;
      if (filters.durationRange === 'medium' && (mins < 20 || mins > 60)) continue;
      if (filters.durationRange === 'long' && mins <= 60) continue;
    }

    if (tokens.length === 0) {
      results.push({ episode: ep, score: 1, matchedFields: [] });
      continue;
    }

    let score = 0;
    const fields = new Set<string>();
    const titleL = ep.episodeTitle.toLowerCase();
    const showL = ep.showTitle.toLowerCase();
    const hostL = ep.host.toLowerCase();
    const descL = ep.description.toLowerCase();
    const catL = ep.category.toLowerCase();
    const tagsL = ep.tags.join(' ').toLowerCase();
    const transL = (ep.transcript || '').toLowerCase();

    let allMatched = true;
    for (const tk of tokens) {
      let tkHit = false;
      if (titleL.includes(tk)) {
        score += 12;
        fields.add('单集标题');
        tkHit = true;
      }
      if (showL.includes(tk)) {
        score += 10;
        fields.add('播客专辑');
        tkHit = true;
      }
      if (hostL.includes(tk)) {
        score += 8;
        fields.add('主播');
        tkHit = true;
      }
      if (catL.includes(tk) || tagsL.includes(tk)) {
        score += 6;
        fields.add('分类/标签');
        tkHit = true;
      }
      if (descL.includes(tk)) {
        score += 4;
        fields.add('简介');
        tkHit = true;
      }
      if (transL && transL.includes(tk)) {
        score += 5;
        fields.add('文字稿');
        tkHit = true;
      }
      if (!tkHit) allMatched = false;
    }

    if (allMatched && score > 0) {
      if (ep.playbackStatus === 'playable') score += 2;
      results.push({ episode: ep, score, matchedFields: Array.from(fields) });
    }
  }

  results.sort((a, b) => {
    if (filters.sortBy === 'latest') {
      const ta = a.episode.publishedAt ? new Date(a.episode.publishedAt).getTime() : 0;
      const tb = b.episode.publishedAt ? new Date(b.episode.publishedAt).getTime() : 0;
      return tb - ta;
    }
    if (filters.sortBy === 'rank') {
      const ra = a.episode.rank ?? 9999;
      const rb = b.episode.rank ?? 9999;
      if (ra !== rb) return ra - rb;
      return b.score - a.score;
    }
    if (b.score !== a.score) return b.score - a.score;
    const ta = a.episode.publishedAt ? new Date(a.episode.publishedAt).getTime() : 0;
    const tb = b.episode.publishedAt ? new Date(b.episode.publishedAt).getTime() : 0;
    return tb - ta;
  });

  return results;
}

export function buildSearchSuggestions(
  query: string,
  shows: PodcastShow[],
  episodes: PodcastEpisode[],
  hotTerms: string[]
): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return hotTerms.slice(0, 8);
  const set = new Set<string>();
  for (const s of shows) {
    if (s.title.toLowerCase().includes(q)) set.add(s.title);
    if (s.host.toLowerCase().includes(q)) set.add(s.host);
    if (set.size >= 8) break;
  }
  for (const ep of episodes) {
    if (set.size >= 10) break;
    if (ep.episodeTitle.toLowerCase().includes(q)) set.add(ep.episodeTitle.slice(0, 26));
  }
  return Array.from(set).slice(0, 8);
}
