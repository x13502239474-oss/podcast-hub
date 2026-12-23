import type {
  CustomFeedSource,
  PlatformId,
  PodcastEpisode,
  PodcastShow,
  PrimaryCategory,
} from '../types/podcast';
import {
  classifyPodcastText,
  extractPodcastTags,
  hashString,
  isValidHttpUrl,
  stripHtml,
} from '../utils/format';
import type { AdapterOptions, LinkImportResult, ParsedFeedResult, PlatformAdapter } from './types';

const hostLastFetch = new Map<string, number>();
const MIN_HOST_INTERVAL_MS = 450;

/**
 * 礼貌限速 + 指数退避重试抓取
 */
export async function fetchWithBackoff(
  url: string,
  options: { timeoutMs?: number; retries?: number; corsProxyUrl?: string } = {}
): Promise<Response> {
  const { timeoutMs = 8000, retries = 1, corsProxyUrl } = options;

  let host = 'unknown';
  try {
    host = new URL(url).host;
  } catch {
    // ignore
  }
  const last = hostLastFetch.get(host) || 0;
  const wait = MIN_HOST_INTERVAL_MS - (Date.now() - last);
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait));
  }
  hostLastFetch.set(host, Date.now());

  const targets = [url];
  if (corsProxyUrl && corsProxyUrl.trim()) {
    const base = corsProxyUrl.trim();
    const proxied = base.includes('{url}')
      ? base.replace('{url}', encodeURIComponent(url))
      : `${base}${base.endsWith('=') || base.endsWith('/') ? '' : '/'}${encodeURIComponent(url)}`;
    targets.push(proxied);
  }

  let lastErr: unknown = new Error('网络请求失败');
  for (const targetUrl of targets) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(targetUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} ${res.statusText}`);
        }
        return res;
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
        }
      }
    }
  }
  throw lastErr;
}

export function parseDurationString(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const s = raw.trim();
  if (/^\d+$/.test(s)) return Number(s);
  const parts = s.split(':').map((x) => Number(x));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

function extractXmlTag(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : '';
}

function extractXmlAttr(xml: string, tag: string, attr: string): string {
  const re = new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : '';
}

/**
 * 解析标准 RSS 2.0 / Podcast RSS 文本为统一的 Show + Episodes
 * 兼容浏览器与 Node/Vitest 环境
 */
export function parseRssXmlString(
  xml: string,
  meta: {
    feedUrl: string;
    platform?: PlatformId;
    categoryHint?: PrimaryCategory;
    maxEpisodes?: number;
  }
): ParsedFeedResult {
  const nowIso = new Date().toISOString();
  const maxEpisodes = meta.maxEpisodes ?? 30;
  const platform: PlatformId = meta.platform ?? detectPlatformFromFeedUrl(meta.feedUrl);

  if (!/<rss\b|<feed\b|<channel\b/i.test(xml)) {
    throw new Error('目标地址返回的不是有效的 RSS 2.0 / Podcast XML 文档（可能存在访问限制或非订阅地址）');
  }

  const channelMatch = xml.match(/<channel\b[^>]*>([\s\S]*?)<\/channel>/i);
  const body = channelMatch ? channelMatch[1] : xml;
  const firstItemIdx = body.search(/<item\b/i);
  const header = firstItemIdx >= 0 ? body.slice(0, firstItemIdx) : body;

  const showTitle = stripHtml(extractXmlTag(header, 'title')) || meta.feedUrl;
  const host =
    stripHtml(extractXmlTag(header, 'itunes:author')) ||
    stripHtml(extractXmlTag(header, 'author')) ||
    showTitle;
  const showDesc = stripHtml(
    extractXmlTag(header, 'description') || extractXmlTag(header, 'itunes:summary')
  ).slice(0, 600);
  const showCover =
    extractXmlAttr(header, 'itunes:image', 'href') ||
    stripHtml(extractXmlTag(extractXmlTag(header, 'image'), 'url')) ||
    '';
  const showLink = stripHtml(extractXmlTag(header, 'link')) || meta.feedUrl;

  const showHash = hashString(meta.feedUrl);
  const showId = `${platform}-${showHash}`;
  const showCategory =
    meta.categoryHint || classifyPodcastText(`${showTitle} ${showDesc}`, '社会观察');

  const episodes: PodcastEpisode[] = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRe.exec(body)) !== null && episodes.length < maxEpisodes) {
    const itemXml = match[1];
    const epTitle = stripHtml(extractXmlTag(itemXml, 'title'));
    if (!epTitle) continue;

    const enclosureUrl = extractXmlAttr(itemXml, 'enclosure', 'url');
    const audioUrl = isValidHttpUrl(enclosureUrl) ? enclosureUrl : null;
    const epLink = stripHtml(extractXmlTag(itemXml, 'link')) || showLink;
    const guid = stripHtml(extractXmlTag(itemXml, 'guid')) || audioUrl || `${showId}-${epTitle}`;
    const rawDate = stripHtml(extractXmlTag(itemXml, 'pubDate') || extractXmlTag(itemXml, 'dc:date'));
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const publishedAt =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    const durationSec = parseDurationString(stripHtml(extractXmlTag(itemXml, 'itunes:duration')));
    const epCover = extractXmlAttr(itemXml, 'itunes:image', 'href') || showCover;
    const epDesc = stripHtml(
      extractXmlTag(itemXml, 'content:encoded') ||
        extractXmlTag(itemXml, 'description') ||
        extractXmlTag(itemXml, 'itunes:summary') ||
        showDesc
    ).slice(0, 800);
    const epHost = stripHtml(extractXmlTag(itemXml, 'itunes:author')) || host;
    const epCategory =
      meta.categoryHint || classifyPodcastText(`${showTitle} ${epTitle} ${epDesc.slice(0, 180)}`, showCategory);
    const transcriptUrl = extractXmlAttr(itemXml, 'podcast:transcript', 'url');

    episodes.push({
      id: `ep-${hashString(`${showId}:${guid}`)}`,
      platform,
      platformShowId: showHash,
      episodeId: hashString(guid),
      showId,
      showTitle,
      episodeTitle: epTitle,
      host: epHost,
      cover: epCover,
      description: epDesc,
      category: epCategory,
      subCategory: null,
      tags: extractPodcastTags(`${showTitle} ${epTitle} ${epDesc.slice(0, 150)}`, [epCategory]),
      publishedAt,
      durationSec,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: null,
      audioUrl,
      originalUrl: isValidHttpUrl(epLink) ? epLink : meta.feedUrl,
      feedUrl: meta.feedUrl,
      updatedAt: nowIso,
      dataSource: meta.feedUrl,
      playbackStatus: audioUrl ? 'playable' : 'external_only',
      transcript: transcriptUrl || null,
      topicIds: [],
      cacheableAudio: Boolean(audioUrl && platform === 'rss'),
    });
  }

  const show: PodcastShow = {
    id: showId,
    platform,
    platformShowId: showHash,
    title: showTitle,
    host,
    cover: showCover,
    description: showDesc,
    category: showCategory,
    tags: extractPodcastTags(`${showTitle} ${showDesc}`, [showCategory]),
    feedUrl: meta.feedUrl,
    originalUrl: isValidHttpUrl(showLink) ? showLink : meta.feedUrl,
    episodeCount: episodes.length,
    latestPublishedAt: episodes[0]?.publishedAt || null,
    rank: null,
    publicPlayCount: null,
    publicEngagementCount: null,
    playbackStatus: episodes.some((e) => e.playbackStatus === 'playable') ? 'playable' : 'external_only',
    topicIds: [],
    updatedAt: nowIso,
    dataSource: meta.feedUrl,
  };

  return { show, episodes, sourceUrl: meta.feedUrl };
}

export function detectPlatformFromFeedUrl(url: string): PlatformId {
  const lower = url.toLowerCase();
  if (lower.includes('ximalaya.com')) return 'ximalaya';
  if (lower.includes('xiaoyuzhoufm.com') || lower.includes('xyzfm.space')) return 'xiaoyuzhou';
  if (lower.includes('lizhi.fm')) return 'lizhi';
  if (lower.includes('dedao.cn')) return 'dedao';
  if (lower.includes('apple.com')) return 'apple';
  return 'rss';
}

export interface OpmlOutlineItem {
  title: string;
  xmlUrl: string;
  htmlUrl?: string;
}

/**
 * 解析标准 OPML 2.0 播客订阅文件
 */
export function parseOpmlXml(opmlText: string): OpmlOutlineItem[] {
  const items: OpmlOutlineItem[] = [];
  const seen = new Set<string>();
  const outlineRe = /<outline\b([^>]+)\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = outlineRe.exec(opmlText)) !== null) {
    const attrs = m[1];
    const xmlUrlMatch = attrs.match(/xmlUrl=["']([^"']+)["']/i);
    if (!xmlUrlMatch) continue;
    const xmlUrl = xmlUrlMatch[1].replace(/&amp;/g, '&').trim();
    if (!isValidHttpUrl(xmlUrl) || seen.has(xmlUrl)) continue;
    seen.add(xmlUrl);
    const titleMatch = attrs.match(/(?:title|text)=["']([^"']+)["']/i);
    const htmlUrlMatch = attrs.match(/htmlUrl=["']([^"']+)["']/i);
    items.push({
      title: titleMatch ? stripHtml(titleMatch[1]) : xmlUrl,
      xmlUrl,
      htmlUrl: htmlUrlMatch ? htmlUrlMatch[1].replace(/&amp;/g, '&').trim() : undefined,
    });
  }
  return items;
}

/**
 * 导出标准 OPML 2.0 文件
 */
export function generateOpmlXml(
  shows: { title: string; feedUrl: string | null; originalUrl: string }[],
  customFeeds: CustomFeedSource[] = []
): string {
  const seen = new Set<string>();
  const lines: string[] = [];

  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const pushFeed = (title: string, feedUrl: string, htmlUrl?: string) => {
    if (!isValidHttpUrl(feedUrl) || seen.has(feedUrl)) return;
    seen.add(feedUrl);
    lines.push(
      `      <outline type="rss" text="${esc(title)}" title="${esc(title)}" xmlUrl="${esc(feedUrl)}"${
        htmlUrl ? ` htmlUrl="${esc(htmlUrl)}"` : ''
      } />`
    );
  };

  for (const s of shows) {
    if (s.feedUrl) pushFeed(s.title, s.feedUrl, s.originalUrl);
  }
  for (const f of customFeeds) {
    pushFeed(f.name, f.feedUrl);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>Podcast Hub 个人中文播客订阅导出</title>
    <dateCreated>${new Date().toUTCString()}</dateCreated>
  </head>
  <body>
    <outline text="Podcast Hub 订阅列表">
${lines.join('\n')}
    </outline>
  </body>
</opml>
`;
}

export const rssAdapter: PlatformAdapter = {
  id: 'rss',
  name: '独立播客 RSS',
  supportsBrowserLiveFetch: true,
  supportsLiveSearch: false,
  authRequirement: 'none',
  officialDocsUrl: 'https://feeds.daopub.com/all.xml',
  capabilitySummary: '支持标准 RSS 2.0 / Podcast RSS 实时解析、音频直连播放与 OPML 导入导出',

  canHandleUrl(url: string): boolean {
    return isValidHttpUrl(url);
  },

  async importByUrl(url: string, options?: AdapterOptions): Promise<LinkImportResult> {
    if (!isValidHttpUrl(url)) {
      return {
        success: false,
        platform: 'rss',
        episodes: [],
        message: '请输入以 http:// 或 https:// 开头的合法 RSS 地址。',
      };
    }
    try {
      const res = await fetchWithBackoff(url, { corsProxyUrl: options?.corsProxyUrl });
      const xml = await res.text();
      const parsed = parseRssXmlString(xml, {
        feedUrl: url,
        categoryHint: options?.categoryHint,
      });
      return {
        success: true,
        platform: parsed.show.platform,
        show: parsed.show,
        episodes: parsed.episodes,
        message: `成功解析《${parsed.show.title}》，收录 ${parsed.episodes.length} 期真实单集。`,
      };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        platform: detectPlatformFromFeedUrl(url),
        episodes: [],
        message: `RSS 拉取失败（${detail}）。如果该源未开启浏览器跨域 CORS，可在「数据管理」配置自建 CORS 代理，或将其加入仓库同步脚本由 GitHub Actions 定时拉取。`,
      };
    }
  },
};
