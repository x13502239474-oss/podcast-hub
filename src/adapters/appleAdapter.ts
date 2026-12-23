import type { ChartEntry, PodcastEpisode, PodcastShow } from '../types/podcast';
import { classifyPodcastText, extractPodcastTags, isValidHttpUrl } from '../utils/format';
import { fetchWithBackoff, parseRssXmlString } from './rssAdapter';
import type { AdapterOptions, AdapterSearchResult, LinkImportResult, PlatformAdapter } from './types';

interface ItunesSearchResult {
  collectionId: number;
  collectionName: string;
  artistName: string;
  feedUrl?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  collectionViewUrl?: string;
  trackCount?: number;
  releaseDate?: string;
}

export const appleAdapter: PlatformAdapter = {
  id: 'apple',
  name: '苹果播客',
  supportsBrowserLiveFetch: true,
  supportsLiveSearch: true,
  authRequirement: 'none',
  officialDocsUrl: 'https://performance-partners.apple.com/search-api',
  capabilitySummary: '支持浏览器直连中国区官方实时搜索、官方 Top 50 排行榜，并自动提取公开 RSS 订阅源',

  canHandleUrl(url: string): boolean {
    return /podcasts\.apple\.com/i.test(url);
  },

  async importByUrl(url: string, options?: AdapterOptions): Promise<LinkImportResult> {
    const idMatch = url.match(/id(\d+)/i);
    if (!idMatch) {
      return {
        success: false,
        platform: 'apple',
        episodes: [],
        message: '未能从 Apple Podcasts 链接中识别节目 ID（需包含 id123456789）。',
      };
    }
    const appleId = idMatch[1];
    try {
      const res = await fetchWithBackoff(`https://itunes.apple.com/lookup?id=${appleId}&country=cn`);
      const json = (await res.json()) as { results?: ItunesSearchResult[] };
      const info = json.results?.[0];
      if (!info) {
        return {
          success: false,
          platform: 'apple',
          episodes: [],
          message: 'Apple Podcasts 目录未找到该节目。',
        };
      }

      if (info.feedUrl && isValidHttpUrl(info.feedUrl)) {
        try {
          const feedRes = await fetchWithBackoff(info.feedUrl, {
            corsProxyUrl: options?.corsProxyUrl,
          });
          const xml = await feedRes.text();
          const parsed = parseRssXmlString(xml, {
            feedUrl: info.feedUrl,
            platform: 'apple',
            categoryHint: options?.categoryHint,
          });
          return {
            success: true,
            platform: 'apple',
            show: parsed.show,
            episodes: parsed.episodes,
            message: `已通过 Apple Podcasts 目录找到公开 RSS，收录《${parsed.show.title}》共 ${parsed.episodes.length} 期。`,
          };
        } catch {
          // RSS 未开放 CORS 时降级保留官方元数据 + 原平台直达
        }
      }

      const nowIso = new Date().toISOString();
      const category = classifyPodcastText(`${info.collectionName} ${info.primaryGenreName || ''}`, '社会观察');
      const showId = `apple-${appleId}`;
      const show: PodcastShow = {
        id: showId,
        platform: 'apple',
        platformShowId: appleId,
        title: info.collectionName,
        host: info.artistName,
        cover: info.artworkUrl600 || info.artworkUrl100 || '',
        description: `${info.collectionName}（主播：${info.artistName}）。该节目公开 RSS 受浏览器跨域限制，已收录官方目录元数据并保留原平台直达链接。`,
        category,
        tags: extractPodcastTags(`${info.collectionName} ${info.primaryGenreName || ''}`, [category]),
        feedUrl: info.feedUrl || null,
        originalUrl: info.collectionViewUrl || url,
        episodeCount: info.trackCount || 0,
        latestPublishedAt: info.releaseDate || null,
        rank: null,
        publicPlayCount: null,
        publicEngagementCount: null,
        playbackStatus: 'external_only',
        topicIds: [],
        updatedAt: nowIso,
        dataSource: `https://itunes.apple.com/lookup?id=${appleId}&country=cn`,
      };
      const ep: PodcastEpisode = {
        id: `ep-${showId}-entry`,
        platform: 'apple',
        platformShowId: appleId,
        episodeId: `${appleId}-entry`,
        showId,
        showTitle: show.title,
        episodeTitle: `${show.title} · 前往 Apple Podcasts 收听`,
        host: show.host,
        cover: show.cover,
        description: show.description,
        category,
        subCategory: info.primaryGenreName || null,
        tags: show.tags,
        publishedAt: show.latestPublishedAt,
        durationSec: null,
        publicPlayCount: null,
        publicEngagementCount: null,
        rank: null,
        audioUrl: null,
        originalUrl: show.originalUrl,
        feedUrl: show.feedUrl,
        updatedAt: nowIso,
        dataSource: show.dataSource,
        playbackStatus: 'external_only',
        transcript: null,
        topicIds: [],
        cacheableAudio: false,
      };
      return {
        success: true,
        platform: 'apple',
        show,
        episodes: [ep],
        usedFallback: true,
        message: `已收录《${show.title}》官方元数据（其 RSS 源未开启浏览器 CORS，支持一键前往原平台收听）。`,
      };
    } catch (err) {
      return {
        success: false,
        platform: 'apple',
        episodes: [],
        message: `Apple Podcasts 查询失败：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  },

  async searchLive(query: string): Promise<AdapterSearchResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        platform: 'apple',
        scope: 'live_api',
        scopeLabel: 'Apple Podcasts 中国区实时搜索',
        shows: [],
        episodes: [],
      };
    }
    try {
      const apiUrl = `https://itunes.apple.com/search?media=podcast&country=cn&limit=18&term=${encodeURIComponent(trimmed)}`;
      const res = await fetchWithBackoff(apiUrl, { retries: 1 });
      const data = (await res.json()) as { results?: ItunesSearchResult[] };
      const nowIso = new Date().toISOString();
      const shows: PodcastShow[] = (data.results || []).map((item) => {
        const category = classifyPodcastText(
          `${item.collectionName} ${item.primaryGenreName || ''}`,
          '社会观察'
        );
        return {
          id: `apple-${item.collectionId}`,
          platform: 'apple',
          platformShowId: String(item.collectionId),
          title: item.collectionName,
          host: item.artistName,
          cover: item.artworkUrl600 || item.artworkUrl100 || '',
          description: `${item.collectionName} · ${item.artistName}${item.primaryGenreName ? ` · ${item.primaryGenreName}` : ''}`,
          category,
          tags: extractPodcastTags(`${item.collectionName} ${item.primaryGenreName || ''}`, [category]),
          feedUrl: item.feedUrl || null,
          originalUrl:
            item.collectionViewUrl || `https://podcasts.apple.com/cn/podcast/id${item.collectionId}`,
          episodeCount: item.trackCount || 0,
          latestPublishedAt: item.releaseDate || null,
          rank: null,
          publicPlayCount: null,
          publicEngagementCount: null,
          playbackStatus: item.feedUrl ? 'playable' : 'external_only',
          topicIds: [],
          updatedAt: nowIso,
          dataSource: apiUrl,
        };
      });
      return {
        platform: 'apple',
        scope: 'live_api',
        scopeLabel: 'Apple Podcasts 中国区实时官方目录',
        shows,
        episodes: [],
      };
    } catch (err) {
      return {
        platform: 'apple',
        scope: 'live_api',
        scopeLabel: 'Apple Podcasts 中国区实时搜索（当前不可达）',
        shows: [],
        episodes: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },

  async fetchOfficialChart(): Promise<ChartEntry[]> {
    const url = 'https://itunes.apple.com/cn/rss/toppodcasts/limit=50/json';
    const res = await fetchWithBackoff(url, { retries: 1 });
    const data = (await res.json()) as {
      feed?: {
        entry?: Array<{
          id?: { attributes?: { 'im:id'?: string } };
          'im:name'?: { label?: string };
          'im:artist'?: { label?: string };
          'im:image'?: Array<{ label?: string }>;
          summary?: { label?: string };
          link?: { attributes?: { href?: string } };
          category?: { attributes?: { label?: string } };
        }>;
      };
    };
    const todayStr = new Date().toISOString().slice(0, 10);
    return (data.feed?.entry || []).map((entry, idx) => {
      const appleId = entry.id?.attributes?.['im:id'] || String(idx + 1);
      const title = entry['im:name']?.label || '未知节目';
      const artist = entry['im:artist']?.label || '未知主播';
      const imgs = entry['im:image'] || [];
      const cover = imgs[imgs.length - 1]?.label || '';
      const catRaw = entry.category?.attributes?.label || '';
      const summary = entry.summary?.label || '';
      return {
        chartName: 'Apple Podcasts 中国区官方播客总榜',
        platform: 'apple',
        chartType: 'official',
        rank: idx + 1,
        showId: `apple-${appleId}`,
        showTitle: title,
        host: artist,
        cover,
        category: classifyPodcastText(`${title} ${catRaw} ${summary}`, '社会观察'),
        date: todayStr,
        originalUrl: entry.link?.attributes?.href || `https://podcasts.apple.com/cn/podcast/id${appleId}`,
        dataSource: url,
        publicPlayCount: null,
        publicEngagementCount: null,
      };
    });
  },
};
