import type { PodcastEpisode, PodcastShow } from '../types/podcast';
import { classifyPodcastText, hashString, isValidHttpUrl } from '../utils/format';
import { appleAdapter } from './appleAdapter';
import { fetchWithBackoff, parseRssXmlString, rssAdapter } from './rssAdapter';
import type { AdapterOptions, LinkImportResult, PlatformAdapter } from './types';

/**
 * 1. 喜马拉雅 Adapter
 * - 支持公开专辑链接 (ximalaya.com/album/<id>) 直接转换为公开 RSS (https://www.ximalaya.com/album/<id>.xml) 实时解析
 * - 官方开放平台 (open.ximalaya.com) 免费专辑/声音/榜单 API 需 AppKey + AppSecret HMAC-SHA1 签名，
 *   严禁将 AppSecret 写入前端代码；通过 GitHub Actions Secrets 或用户自建转发端点安全调用，并处理音频时效刷新。
 */
export const ximalayaAdapter: PlatformAdapter = {
  id: 'ximalaya',
  name: '喜马拉雅',
  supportsBrowserLiveFetch: true,
  supportsLiveSearch: false,
  authRequirement: 'developer_credentials',
  officialDocsUrl: 'https://open.ximalaya.com/',
  capabilitySummary:
    '支持公开专辑 RSS 站内直连播放；官方 Open API（热门/最新/播放最多榜单与时效音频刷新）需配置开发者凭据至 GitHub Secrets 或后端代理',

  canHandleUrl(url: string): boolean {
    return /ximalaya\.com/i.test(url);
  },

  async importByUrl(url: string, options?: AdapterOptions): Promise<LinkImportResult> {
    const albumMatch = url.match(/album\/(\d+)/i);
    if (!albumMatch) {
      return {
        success: false,
        platform: 'ximalaya',
        episodes: [],
        message: '未能从喜马拉雅链接识别专辑 ID（示例：https://www.ximalaya.com/album/51076156）。',
      };
    }
    const albumId = albumMatch[1];
    const rssUrl = `https://www.ximalaya.com/album/${albumId}.xml`;
    try {
      const res = await fetchWithBackoff(rssUrl, { corsProxyUrl: options?.corsProxyUrl });
      const xml = await res.text();
      const parsed = parseRssXmlString(xml, {
        feedUrl: rssUrl,
        platform: 'ximalaya',
        categoryHint: options?.categoryHint,
      });
      parsed.show.platformShowId = albumId;
      parsed.show.originalUrl = `https://www.ximalaya.com/album/${albumId}`;
      return {
        success: true,
        platform: 'ximalaya',
        show: parsed.show,
        episodes: parsed.episodes,
        message: `已通过喜马拉雅公开专辑 RSS 收录《${parsed.show.title}》共 ${parsed.episodes.length} 期免费单集。`,
      };
    } catch (err) {
      const nowIso = new Date().toISOString();
      const showId = `xmly-${albumId}`;
      const show: PodcastShow = {
        id: showId,
        platform: 'ximalaya',
        platformShowId: albumId,
        title: `喜马拉雅专辑 #${albumId}`,
        host: '喜马拉雅主播',
        cover: '',
        description: `该专辑未开放公开 RSS 或需官方 Open API 授权访问（${err instanceof Error ? err.message : '无法直连'}）。已保留原平台入口。`,
        category: options?.categoryHint || '社会观察',
        tags: ['喜马拉雅', '原平台收听'],
        feedUrl: null,
        originalUrl: `https://www.ximalaya.com/album/${albumId}`,
        episodeCount: 0,
        latestPublishedAt: null,
        rank: null,
        publicPlayCount: null,
        publicEngagementCount: null,
        playbackStatus: 'external_only',
        topicIds: [],
        updatedAt: nowIso,
        dataSource: url,
      };
      return {
        success: true,
        platform: 'ximalaya',
        show,
        episodes: [],
        usedFallback: true,
        message: '该喜马拉雅专辑暂无法直接读取公开 RSS，已保存元数据并提供原平台收听入口。',
      };
    }
  },

  /**
   * 喜马拉雅免费声音播放地址存在时效（按官方文档通常默认 1 天过期）。
   * 若配置了安全的服务端代理（ximalayaProxyEndpoint）或存在公开专辑 RSS，可重新拉取最新音频直链。
   */
  async refreshPlayableUrl(episode: PodcastEpisode, options?: AdapterOptions): Promise<string | null> {
    if (options?.ximalayaProxyEndpoint && isValidHttpUrl(options.ximalayaProxyEndpoint)) {
      try {
        const res = await fetchWithBackoff(
          `${options.ximalayaProxyEndpoint}?track_id=${encodeURIComponent(episode.episodeId)}&album_id=${encodeURIComponent(episode.platformShowId)}`
        );
        const data = (await res.json()) as { playUrl?: string };
        if (data.playUrl && isValidHttpUrl(data.playUrl)) return data.playUrl;
      } catch {
        // 降级尝试公开 RSS 刷新
      }
    }
    if (episode.feedUrl && isValidHttpUrl(episode.feedUrl)) {
      try {
        const res = await fetchWithBackoff(episode.feedUrl, { corsProxyUrl: options?.corsProxyUrl });
        const xml = await res.text();
        const parsed = parseRssXmlString(xml, { feedUrl: episode.feedUrl, platform: 'ximalaya' });
        const matched = parsed.episodes.find(
          (e) => e.episodeTitle === episode.episodeTitle || e.id === episode.id
        );
        if (matched?.audioUrl) return matched.audioUrl;
      } catch {
        return null;
      }
    }
    return null;
  },
};

/**
 * 2. 小宇宙 Adapter
 * - 支持粘贴 xiaoyuzhoufm.com/podcast/<id> 或 xiaoyuzhoufm.com/episode/<id> 链接导入
 * - 若用户配置了自建 CORS 代理，可合法读取公开页面 OpenGraph 元数据（og:title/og:image/og:description）
 * - 否则不绕过任何访问控制，直接保留规范元数据与原平台收听入口，并引导匹配公开 RSS
 */
export const xiaoyuzhouAdapter: PlatformAdapter = {
  id: 'xiaoyuzhou',
  name: '小宇宙',
  supportsBrowserLiveFetch: false,
  supportsLiveSearch: false,
  authRequirement: 'public_page_only',
  officialDocsUrl: 'https://www.xiaoyuzhoufm.com/',
  capabilitySummary:
    '支持粘贴小宇宙节目/单集链接导入；优先匹配公开 RSS 站内直连播放，受限节目保留元数据并提供原平台直达入口',

  canHandleUrl(url: string): boolean {
    return /xiaoyuzhoufm\.com|xyzfm\.space/i.test(url);
  },

  async importByUrl(url: string, options?: AdapterOptions): Promise<LinkImportResult> {
    const epMatch = url.match(/xiaoyuzhoufm\.com\/episode\/([a-zA-Z0-9]+)/i);
    const podMatch = url.match(/xiaoyuzhoufm\.com\/podcast\/([a-zA-Z0-9]+)/i);
    const id = epMatch?.[1] || podMatch?.[1] || hashString(url);
    const isEpisode = Boolean(epMatch);
    const nowIso = new Date().toISOString();

    let title = isEpisode ? `小宇宙单集 (${id.slice(0, 8)})` : `小宇宙播客 (${id.slice(0, 8)})`;
    let description =
      '已收录小宇宙原平台链接。由于小宇宙未开启浏览器跨域 CORS 且部分托管 RSS 受访问限制，本站不绕过平台限制，点击即可跳转小宇宙原平台收听；若该节目有公开 RSS，也可直接添加其 RSS 地址实现站内播放。';
    let cover = '';
    let audioUrl: string | null = null;
    let parsedViaProxy = false;

    if (options?.corsProxyUrl && options.corsProxyUrl.trim()) {
      try {
        const res = await fetchWithBackoff(url, {
          corsProxyUrl: options.corsProxyUrl,
          retries: 1,
        });
        const html = await res.text();
        const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1];
        const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1];
        const ogImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1];
        const ogAudio = html.match(/<meta[^>]+property=["']og:audio["'][^>]+content=["']([^"']+)["']/i)?.[1];
        if (ogTitle) title = ogTitle.trim();
        if (ogDesc) description = ogDesc.trim();
        if (ogImg && isValidHttpUrl(ogImg)) cover = ogImg;
        if (ogAudio && isValidHttpUrl(ogAudio)) audioUrl = ogAudio;
        parsedViaProxy = Boolean(ogTitle);
      } catch {
        // 降级保留链接与基础元数据
      }
    }

    const category = options?.categoryHint || classifyPodcastText(`${title} ${description}`, '社会观察');
    const showId = `xyz-${id}`;
    const show: PodcastShow = {
      id: showId,
      platform: 'xiaoyuzhou',
      platformShowId: id,
      title,
      host: '小宇宙主播',
      cover,
      description,
      category,
      tags: ['小宇宙', category],
      feedUrl: null,
      originalUrl: url,
      episodeCount: 1,
      latestPublishedAt: nowIso,
      rank: null,
      publicPlayCount: null,
      publicEngagementCount: null,
      playbackStatus: audioUrl ? 'playable' : 'external_only',
      topicIds: [],
      updatedAt: nowIso,
      dataSource: url,
    };

    const episode: PodcastEpisode = {
      id: `ep-xyz-${hashString(url)}`,
      platform: 'xiaoyuzhou',
      platformShowId: id,
      episodeId: id,
      showId,
      showTitle: title,
      episodeTitle: isEpisode ? title : `${title} · 前往小宇宙收听`,
      host: '小宇宙主播',
      cover,
      description,
      category,
      subCategory: null,
      tags: ['小宇宙', category],
      publishedAt: nowIso,
      durationSec: null,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: null,
      audioUrl,
      originalUrl: url,
      feedUrl: null,
      updatedAt: nowIso,
      dataSource: url,
      playbackStatus: audioUrl ? 'playable' : 'external_only',
      transcript: null,
      topicIds: [],
      cacheableAudio: false,
    };

    return {
      success: true,
      platform: 'xiaoyuzhou',
      show,
      episodes: [episode],
      usedFallback: !parsedViaProxy,
      message: parsedViaProxy
        ? `已解析小宇宙公开页面《${title}》${audioUrl ? '并获取公开音频地址' : '（提供原平台直达入口）'}。`
        : '已收录小宇宙链接元数据并提供原平台直达入口（配置自建代理可自动抓取标题与封面，或直接添加该节目的公开 RSS）。',
    };
  },
};

/**
 * 3. 荔枝FM Adapter
 */
export const lizhiAdapter: PlatformAdapter = {
  id: 'lizhi',
  name: '荔枝FM',
  supportsBrowserLiveFetch: false,
  supportsLiveSearch: false,
  authRequirement: 'public_page_only',
  officialDocsUrl: 'https://www.lizhi.fm/',
  capabilitySummary: '支持公开 RSS (rss.lizhi.fm) 节目聚合，无法站内播放时提供荔枝 FM 原平台入口',

  canHandleUrl(url: string): boolean {
    return /lizhi\.fm/i.test(url);
  },

  async importByUrl(url: string, options?: AdapterOptions): Promise<LinkImportResult> {
    const idMatch = url.match(/lizhi\.fm\/(?:rss\/)?(\d+)/i);
    const id = idMatch?.[1] || hashString(url);
    const rssUrl = `https://rss.lizhi.fm/rss/${id}.xml`;
    try {
      const res = await fetchWithBackoff(rssUrl, { corsProxyUrl: options?.corsProxyUrl });
      const xml = await res.text();
      const parsed = parseRssXmlString(xml, {
        feedUrl: rssUrl,
        platform: 'lizhi',
        categoryHint: options?.categoryHint,
      });
      return {
        success: true,
        platform: 'lizhi',
        show: parsed.show,
        episodes: parsed.episodes,
        message: `已解析荔枝 FM 公开 RSS《${parsed.show.title}》共 ${parsed.episodes.length} 期。`,
      };
    } catch {
      const nowIso = new Date().toISOString();
      const showId = `lizhi-${id}`;
      const show: PodcastShow = {
        id: showId,
        platform: 'lizhi',
        platformShowId: id,
        title: `荔枝FM电台 #${id}`,
        host: '荔枝FM主播',
        cover: '',
        description: '该荔枝 FM 电台 RSS 未开启浏览器跨域访问，已保存原平台直达入口。',
        category: options?.categoryHint || '生活娱乐',
        tags: ['荔枝FM', '原平台收听'],
        feedUrl: rssUrl,
        originalUrl: url,
        episodeCount: 0,
        latestPublishedAt: null,
        rank: null,
        publicPlayCount: null,
        publicEngagementCount: null,
        playbackStatus: 'external_only',
        topicIds: [],
        updatedAt: nowIso,
        dataSource: url,
      };
      return {
        success: true,
        platform: 'lizhi',
        show,
        episodes: [
          {
            id: `ep-${showId}`,
            platform: 'lizhi',
            platformShowId: id,
            episodeId: id,
            showId,
            showTitle: show.title,
            episodeTitle: `${show.title} · 前往荔枝FM收听`,
            host: show.host,
            cover: '',
            description: show.description,
            category: show.category,
            subCategory: null,
            tags: show.tags,
            publishedAt: nowIso,
            durationSec: null,
            publicPlayCount: null,
            publicEngagementCount: null,
            rank: null,
            audioUrl: null,
            originalUrl: url,
            feedUrl: rssUrl,
            updatedAt: nowIso,
            dataSource: url,
            playbackStatus: 'external_only',
            transcript: null,
            topicIds: [],
            cacheableAudio: false,
          },
        ],
        usedFallback: true,
        message: '已收录荔枝 FM 节目入口（由于浏览器跨域限制，建议点击前往原平台收听或通过 GitHub Actions 同步）。',
      };
    }
  },
};

/**
 * 4. 得到 Adapter（严格遵守付费边界，仅公开导览与原平台跳转）
 */
export const dedaoAdapter: PlatformAdapter = {
  id: 'dedao',
  name: '得到',
  supportsBrowserLiveFetch: false,
  supportsLiveSearch: false,
  authRequirement: 'public_page_only',
  officialDocsUrl: 'https://www.dedao.cn/',
  capabilitySummary: '仅收录公开免费试听与课程介绍入口，不绕过任何会员或付费限制',

  canHandleUrl(url: string): boolean {
    return /dedao\.cn|igetget\.com/i.test(url);
  },

  async importByUrl(url: string, options?: AdapterOptions): Promise<LinkImportResult> {
    const id = hashString(url);
    const nowIso = new Date().toISOString();
    const showId = `dedao-${id}`;
    const show: PodcastShow = {
      id: showId,
      platform: 'dedao',
      platformShowId: id,
      title: '得到 · 收录课程/听书入口',
      host: '得到官方',
      cover: '',
      description: '已收录得到公开页面链接。尊重版权与平台付费权限，点击将跳转至得到官方页面查看试听与详情。',
      category: options?.categoryHint || '商业财经',
      tags: ['得到', '免费试听入口'],
      feedUrl: null,
      originalUrl: url,
      episodeCount: 1,
      latestPublishedAt: nowIso,
      rank: null,
      publicPlayCount: null,
      publicEngagementCount: null,
      playbackStatus: 'external_only',
      topicIds: [],
      updatedAt: nowIso,
      dataSource: url,
    };
    return {
      success: true,
      platform: 'dedao',
      show,
      episodes: [
        {
          id: `ep-${showId}`,
          platform: 'dedao',
          platformShowId: id,
          episodeId: id,
          showId,
          showTitle: show.title,
          episodeTitle: '得到公开试听 / 课程介绍 · 原平台入口',
          host: show.host,
          cover: '',
          description: show.description,
          category: show.category,
          subCategory: null,
          tags: show.tags,
          publishedAt: nowIso,
          durationSec: null,
          publicPlayCount: null,
          publicEngagementCount: null,
          rank: null,
          audioUrl: null,
          originalUrl: url,
          feedUrl: null,
          updatedAt: nowIso,
          dataSource: url,
          playbackStatus: 'external_only',
          transcript: null,
          topicIds: [],
          cacheableAudio: false,
        },
      ],
      usedFallback: true,
      message: '已收录得到原平台入口（本站严格遵守版权与付费边界，不绕过会员权限）。',
    };
  },
};

export const ALL_ADAPTERS: PlatformAdapter[] = [
  appleAdapter,
  ximalayaAdapter,
  xiaoyuzhouAdapter,
  lizhiAdapter,
  dedaoAdapter,
  rssAdapter,
];

export function resolveAdapterForUrl(url: string): PlatformAdapter {
  for (const adapter of [appleAdapter, ximalayaAdapter, xiaoyuzhouAdapter, lizhiAdapter, dedaoAdapter]) {
    if (adapter.canHandleUrl(url)) return adapter;
  }
  return rssAdapter;
}

export async function importPodcastFromAnyUrl(
  url: string,
  options?: AdapterOptions
): Promise<LinkImportResult> {
  const adapter = resolveAdapterForUrl(url.trim());
  return adapter.importByUrl(url.trim(), options);
}
