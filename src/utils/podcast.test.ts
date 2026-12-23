import { describe, expect, it } from 'vitest';
import { resolveAdapterForUrl } from '../adapters/platforms';
import { generateOpmlXml, parseDurationString, parseOpmlXml, parseRssXmlString } from '../adapters/rssAdapter';
import { createBackupJson, DEFAULT_USER_LIBRARY, parseBackupJson } from '../storage/db';
import type { PodcastEpisode } from '../types/podcast';
import { computeShowHistoryStats, filterSnapshotsByPeriod, parseImportedChartFile } from './charts';
import { buildPersonalizedRecommendations } from './recommendations';
import { searchLocalEpisodes } from './search';

describe('RSS 2.0 & OPML 解析测试', () => {
  it('正确解析标准中文播客 RSS 2.0 并提取真实音频 enclosure 与时长', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
      <channel>
        <title>津津乐道播客网络</title>
        <link>https://daopub.com/</link>
        <description><![CDATA[<p>讨论科技、AI 大模型与数字生活的中文播客。</p>]]></description>
        <itunes:author>津津乐道</itunes:author>
        <itunes:image href="https://example.com/cover.jpg" />
        <item>
          <title>Vol.101 AI Agent 的商业落地观察</title>
          <guid>daopub-101</guid>
          <pubDate>Mon, 21 Dec 2026 08:00:00 GMT</pubDate>
          <itunes:duration>01:05:30</itunes:duration>
          <enclosure url="https://cdn.example.com/ep101.mp3" type="audio/mpeg" length="123456" />
          <description><![CDATA[聊聊大模型和独立开发者的真实商业实践。]]></description>
        </item>
      </channel>
    </rss>`;

    const parsed = parseRssXmlString(sampleXml, {
      feedUrl: 'https://feeds.daopub.com/all.xml',
    });
    expect(parsed.show.title).toBe('津津乐道播客网络');
    expect(parsed.show.platform).toBe('rss');
    expect(parsed.episodes).toHaveLength(1);
    expect(parsed.episodes[0].audioUrl).toBe('https://cdn.example.com/ep101.mp3');
    expect(parsed.episodes[0].durationSec).toBe(3930);
    expect(parsed.episodes[0].category).toBe('人工智能');
    expect(parsed.episodes[0].publicPlayCount).toBeNull();
    expect(parsed.episodes[0].playbackStatus).toBe('playable');
  });

  it('正确解析各种格式的时长字符串', () => {
    expect(parseDurationString('3600')).toBe(3600);
    expect(parseDurationString('45:12')).toBe(2712);
    expect(parseDurationString('01:02:03')).toBe(3723);
    expect(parseDurationString('invalid')).toBeNull();
  });

  it('支持 OPML 2.0 导出与重新导入往返一致', () => {
    const xml = generateOpmlXml([
      {
        title: '津津乐道',
        feedUrl: 'https://feeds.daopub.com/all.xml',
        originalUrl: 'https://daopub.com/',
      },
      {
        title: '故事FM',
        feedUrl: 'https://feeds.storyfm.cn/storyfm.xml',
        originalUrl: 'https://storyfm.cn/',
      },
    ]);
    const items = parseOpmlXml(xml);
    expect(items).toHaveLength(2);
    expect(items[0].xmlUrl).toBe('https://feeds.daopub.com/all.xml');
    expect(items[1].title).toBe('故事FM');
  });
});

describe('多平台适配器路由与降级测试', () => {
  it('按 URL 准确路由到 6 个平台 Adapter', () => {
    expect(resolveAdapterForUrl('https://podcasts.apple.com/cn/podcast/id1573189055').id).toBe('apple');
    expect(resolveAdapterForUrl('https://www.ximalaya.com/album/51076156').id).toBe('ximalaya');
    expect(resolveAdapterForUrl('https://www.xiaoyuzhoufm.com/episode/abc123').id).toBe('xiaoyuzhou');
    expect(resolveAdapterForUrl('https://www.lizhi.fm/75201303/').id).toBe('lizhi');
    expect(resolveAdapterForUrl('https://www.dedao.cn/course/123').id).toBe('dedao');
    expect(resolveAdapterForUrl('https://feeds.daopub.com/all.xml').id).toBe('rss');
  });
});

describe('历史榜单快照与统计测试', () => {
  it('正确导入 CSV 历史榜单并计算上榜次数、最高排名与排名变化', () => {
    const csv = [
      'date,rank,showTitle,host,platform,chartName,source,originalUrl',
      '2026-12-20,5,声动早咖啡,声动活泼,apple,Apple官方榜,Apple公开接口,https://podcasts.apple.com/cn/podcast/id1573189055',
      '2026-12-21,2,声动早咖啡,声动活泼,apple,Apple官方榜,Apple公开接口,https://podcasts.apple.com/cn/podcast/id1573189055',
    ].join('\n');

    const snaps = parseImportedChartFile('history.csv', csv);
    expect(snaps).toHaveLength(2);

    const stats = computeShowHistoryStats('声动早咖啡', snaps);
    expect(stats.appearances).toBe(2);
    expect(stats.bestRank).toBe(2);
    expect(stats.rankDelta).toBe(3); // 从第5上升到第2 => +3

    // 项目启动前的历史日期应返回空数组（绝不伪造）
    const emptyHistory = filterSnapshotsByPeriod(snaps, 'day', '2020-01-01');
    expect(emptyHistory).toHaveLength(0);
  });
});

describe('本地推荐、统一搜索与备份恢复测试', () => {
  const mockEpisodes: PodcastEpisode[] = [
    {
      id: 'ep-ai-1',
      platform: 'rss',
      platformShowId: 's1',
      episodeId: '1',
      showId: 'show-ai',
      showTitle: '硅谷101',
      episodeTitle: '深度解析大模型 Agent 创业潮',
      host: '泓君',
      cover: '',
      description: 'AI 创业与硅谷公司访谈',
      category: '人工智能',
      subCategory: null,
      tags: ['AI', '硅谷'],
      publishedAt: new Date().toISOString(),
      durationSec: 2800,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: 8,
      audioUrl: 'https://example.com/1.mp3',
      originalUrl: 'https://example.com/1',
      feedUrl: 'https://example.com/rss',
      updatedAt: new Date().toISOString(),
      dataSource: 'https://example.com/rss',
      playbackStatus: 'playable',
      transcript: null,
      topicIds: ['ai-startup-100'],
      cacheableAudio: true,
    },
    {
      id: 'ep-his-1',
      platform: 'ximalaya',
      platformShowId: 's2',
      episodeId: '2',
      showId: 'show-his',
      showTitle: '忽左忽右',
      episodeTitle: '明清制度变迁与历史细节',
      host: '程衍樑',
      cover: '',
      description: '中国历史深度对谈',
      category: '中国历史',
      subCategory: null,
      tags: ['中国历史'],
      publishedAt: new Date().toISOString(),
      durationSec: 4200,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: null,
      audioUrl: 'https://example.com/2.mp3',
      originalUrl: 'https://example.com/2',
      feedUrl: 'https://example.com/rss2',
      updatedAt: new Date().toISOString(),
      dataSource: 'https://example.com/rss2',
      playbackStatus: 'playable',
      transcript: null,
      topicIds: ['china-history'],
      cacheableAudio: false,
    },
  ];

  it('个性化推荐尊重不感兴趣屏蔽并依据偏好排序', () => {
    const lib = structuredClone(DEFAULT_USER_LIBRARY);
    lib.subscribedShowIds = ['show-ai'];
    lib.preferences.dislikedEpisodeIds = ['ep-his-1'];

    const recs = buildPersonalizedRecommendations(mockEpisodes, lib, 10);
    expect(recs).toHaveLength(1);
    expect(recs[0].episode.id).toBe('ep-ai-1');
  });

  it('搜索系统正确过滤关键词、平台与时长', () => {
    const res = searchLocalEpisodes(mockEpisodes, {
      query: '大模型',
      platform: 'rss',
      category: '人工智能',
      timeRange: '30d',
      durationRange: 'medium',
      sortBy: 'relevance',
    });
    expect(res).toHaveLength(1);
    expect(res[0].episode.id).toBe('ep-ai-1');
  });

  it('JSON 个人数据备份导出与恢复校验完整', () => {
    const lib = structuredClone(DEFAULT_USER_LIBRARY);
    lib.favoriteEpisodeIds = ['ep-ai-1'];
    const raw = createBackupJson(lib);
    const restored = parseBackupJson(raw);
    expect(restored.favoriteEpisodeIds).toEqual(['ep-ai-1']);
    expect(() => parseBackupJson('{"app":"other"}')).toThrow();
  });
});
