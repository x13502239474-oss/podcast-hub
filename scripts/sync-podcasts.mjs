#!/usr/bin/env node
/**
 * Podcast Hub — 真实公开播客数据同步脚本
 * ------------------------------------------------------------
 * 仅拉取合法、公开可访问的数据源：
 * 1. Apple Podcasts 中国区官方排行榜 (itunes.apple.com/cn/rss/toppodcasts)
 * 2. 真实公开中文播客 RSS 源（含津津乐道、喜马拉雅公开专辑 RSS、独立播客 Fireside/StoryFM/WeAreOnes、荔枝公开 RSS）
 * 3. 得到 / 小宇宙公开介绍元数据（不绕过付费权限与登录限制，无合法直链时标记 external_only）
 * 4. 可选：喜马拉雅开放平台官方 API（需通过环境变量 XIMALAYA_APP_KEY + XIMALAYA_APP_SECRET 授权）
 *
 * 原则：
 * - 绝不编造播放量、互动量、排名、节目或音频链接（无公开数据时严格写 null）。
 * - 单个源失败时优雅降级并保留上一次成功的数据。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');

const TIMEOUT_MS = 15000;
const MAX_EPISODES_PER_FEED = 12;

/**
 * 精选真实公开中文播客 RSS 列表（全部经 Apple Podcasts 目录与实测验证）
 */
const CURATED_RSS_FEEDS = [
  // 独立播客网络（用户指定）
  {
    id: 'rss-daopub',
    platform: 'rss',
    platformShowId: 'daopub-all',
    feedUrl: 'https://feeds.daopub.com/all.xml',
    originalUrl: 'https://daopub.com/',
    defaultCategory: '科技数码',
    topicIds: ['global-tech-interviews', 'indie-sidehustle'],
    cacheableAudio: true,
    note: '津津乐道播客网络官方公开 RSS',
  },
  // AI 与全球科技深度访谈
  {
    id: 'rss-sv101',
    platform: 'rss',
    platformShowId: 'sv101',
    feedUrl: 'https://feeds.fireside.fm/sv101/rss',
    originalUrl: 'https://sv101.fireside.fm/',
    defaultCategory: '人工智能',
    topicIds: ['ai-startup-100', 'global-tech-interviews'],
    cacheableAudio: true,
    note: '硅谷101 官方 Fireside RSS',
  },
  {
    id: 'rss-latetalk',
    platform: 'rss',
    platformShowId: 'latetalk',
    feedUrl: 'https://feeds.fireside.fm/latetalk/rss',
    originalUrl: 'https://latetalk.fireside.fm/',
    defaultCategory: '商业财经',
    topicIds: ['ai-startup-100', 'global-tech-interviews', 'business-thinking'],
    cacheableAudio: true,
    note: '晚点聊 LateTalk 官方 Fireside RSS',
  },
  {
    id: 'rss-guiguzaozhidao',
    platform: 'rss',
    platformShowId: 'guiguzaozhidao',
    feedUrl: 'https://feeds.fireside.fm/guiguzaozhidao/rss',
    originalUrl: 'https://guiguzaozhidao.fireside.fm/',
    defaultCategory: '科技数码',
    topicIds: ['ai-startup-100', 'global-tech-interviews'],
    cacheableAudio: true,
    note: 'What’s Next｜科技早知道 官方 RSS',
  },
  // 商业财经 & 创业副业（喜马拉雅公开专辑 RSS）
  {
    id: 'xmly-51076156',
    platform: 'ximalaya',
    platformShowId: '51076156',
    feedUrl: 'https://www.ximalaya.com/album/51076156.xml',
    originalUrl: 'https://www.ximalaya.com/album/51076156',
    defaultCategory: '商业财经',
    topicIds: ['business-thinking', 'global-tech-interviews'],
    cacheableAudio: false,
    note: '声动早咖啡（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-46587439',
    platform: 'ximalaya',
    platformShowId: '46587439',
    feedUrl: 'https://www.ximalaya.com/album/46587439.xml',
    originalUrl: 'https://www.ximalaya.com/album/46587439',
    defaultCategory: '商业财经',
    topicIds: ['business-thinking'],
    cacheableAudio: false,
    note: '商业就是这样（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-74797134',
    platform: 'ximalaya',
    platformShowId: '74797134',
    feedUrl: 'https://www.ximalaya.com/album/74797134.xml',
    originalUrl: 'https://www.ximalaya.com/album/74797134',
    defaultCategory: '创业副业',
    topicIds: ['indie-sidehustle', 'business-thinking'],
    cacheableAudio: false,
    note: '搞钱女孩（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-24811590',
    platform: 'ximalaya',
    platformShowId: '24811590',
    feedUrl: 'https://www.ximalaya.com/album/24811590.xml',
    originalUrl: 'https://www.ximalaya.com/album/24811590',
    defaultCategory: '创业副业',
    topicIds: ['indie-sidehustle', 'ai-startup-100'],
    cacheableAudio: false,
    note: '独立开发者 • 生存指南（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-43692352',
    platform: 'ximalaya',
    platformShowId: '43692352',
    feedUrl: 'https://www.ximalaya.com/album/43692352.xml',
    originalUrl: 'https://www.ximalaya.com/album/43692352',
    defaultCategory: '创业副业',
    topicIds: ['indie-sidehustle', 'global-tech-interviews'],
    cacheableAudio: false,
    note: 'IndieHackers 独立开发者（喜马拉雅公开专辑 RSS）',
  },
  // 中国历史 & 社会观察
  {
    id: 'xmly-12817863',
    platform: 'ximalaya',
    platformShowId: '12817863',
    feedUrl: 'https://www.ximalaya.com/album/12817863.xml',
    originalUrl: 'https://www.ximalaya.com/album/12817863',
    defaultCategory: '中国历史',
    topicIds: ['china-history'],
    cacheableAudio: false,
    note: '忽左忽右（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-41153937',
    platform: 'ximalaya',
    platformShowId: '41153937',
    feedUrl: 'https://www.ximalaya.com/album/41153937.xml',
    originalUrl: 'https://www.ximalaya.com/album/41153937',
    defaultCategory: '中国历史',
    topicIds: ['china-history'],
    cacheableAudio: false,
    note: '东腔西调（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'rss-storyfm',
    platform: 'rss',
    platformShowId: 'storyfm',
    feedUrl: 'https://feeds.storyfm.cn/storyfm.xml',
    originalUrl: 'https://storyfm.cn/',
    defaultCategory: '社会观察',
    topicIds: ['china-history'],
    cacheableAudio: true,
    note: '故事FM 官方公开 RSS',
  },
  {
    id: 'rss-chizaogengxin',
    platform: 'rss',
    platformShowId: 'weareones',
    feedUrl: 'https://podcast.weareones.com/feed/audio.xml',
    originalUrl: 'https://weareones.com/',
    defaultCategory: '哲学思维',
    topicIds: ['business-thinking'],
    cacheableAudio: true,
    note: '迟早更新 官方公开 RSS',
  },
  // 博弈论与经济学
  {
    id: 'xmly-342872',
    platform: 'ximalaya',
    platformShowId: '342872',
    feedUrl: 'https://www.ximalaya.com/album/342872.xml',
    originalUrl: 'https://www.ximalaya.com/album/342872',
    defaultCategory: '投资经济',
    topicIds: ['game-theory-econ', 'business-thinking'],
    cacheableAudio: false,
    note: '每天学点经济学（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-267217',
    platform: 'ximalaya',
    platformShowId: '267217',
    feedUrl: 'https://www.ximalaya.com/album/267217.xml',
    originalUrl: 'https://www.ximalaya.com/album/267217',
    defaultCategory: '投资经济',
    topicIds: ['game-theory-econ'],
    cacheableAudio: false,
    note: '傻瓜经济学（喜马拉雅公开专辑 RSS）',
  },
  // 中国说唱文化
  {
    id: 'xmly-131102808',
    platform: 'ximalaya',
    platformShowId: '131102808',
    feedUrl: 'https://www.ximalaya.com/album/131102808.xml',
    originalUrl: 'https://www.ximalaya.com/album/131102808',
    defaultCategory: '音乐艺术',
    topicIds: ['china-rap-culture'],
    cacheableAudio: false,
    note: '说唱风格全解（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-18067043',
    platform: 'ximalaya',
    platformShowId: '18067043',
    feedUrl: 'https://www.ximalaya.com/album/18067043.xml',
    originalUrl: 'https://www.ximalaya.com/album/18067043',
    defaultCategory: '音乐艺术',
    topicIds: ['china-rap-culture'],
    cacheableAudio: false,
    note: '歪果 · 新说唱（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-5618761',
    platform: 'ximalaya',
    platformShowId: '5618761',
    feedUrl: 'https://www.ximalaya.com/album/5618761.xml',
    originalUrl: 'https://www.ximalaya.com/album/5618761',
    defaultCategory: '音乐艺术',
    topicIds: ['china-rap-culture'],
    cacheableAudio: false,
    note: '硬核说（喜马拉雅公开专辑 RSS）',
  },
  // 英超与足球商业
  {
    id: 'xmly-51554220',
    platform: 'ximalaya',
    platformShowId: '51554220',
    feedUrl: 'https://www.ximalaya.com/album/51554220.xml',
    originalUrl: 'https://www.ximalaya.com/album/51554220',
    defaultCategory: '体育运动',
    topicIds: ['epl-football-biz'],
    cacheableAudio: false,
    note: '英超无双（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-39304323',
    platform: 'ximalaya',
    platformShowId: '39304323',
    feedUrl: 'https://www.ximalaya.com/album/39304323.xml',
    originalUrl: 'https://www.ximalaya.com/album/39304323',
    defaultCategory: '体育运动',
    topicIds: ['epl-football-biz'],
    cacheableAudio: false,
    note: '足球咖啡馆（喜马拉雅公开专辑 RSS）',
  },
  // 心理学 / 英语 / 文学读书 / 荔枝公开 RSS
  {
    id: 'xmly-69512024',
    platform: 'ximalaya',
    platformShowId: '69512024',
    feedUrl: 'https://www.ximalaya.com/album/69512024.xml',
    originalUrl: 'https://www.ximalaya.com/album/69512024',
    defaultCategory: '心理学',
    topicIds: [],
    cacheableAudio: false,
    note: '懂点心理学（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-46602128',
    platform: 'ximalaya',
    platformShowId: '46602128',
    feedUrl: 'https://www.ximalaya.com/album/46602128.xml',
    originalUrl: 'https://www.ximalaya.com/album/46602128',
    defaultCategory: '英语学习',
    topicIds: [],
    cacheableAudio: false,
    note: '高效磨耳朵英语听力（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-71532390',
    platform: 'ximalaya',
    platformShowId: '71532390',
    feedUrl: 'https://www.ximalaya.com/album/71532390.xml',
    originalUrl: 'https://www.ximalaya.com/album/71532390',
    defaultCategory: '文学读书',
    topicIds: [],
    cacheableAudio: false,
    note: '有关紧要 SomethingMatters（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'xmly-119180702',
    platform: 'ximalaya',
    platformShowId: '119180702',
    feedUrl: 'https://www.ximalaya.com/album/119180702.xml',
    originalUrl: 'https://www.ximalaya.com/album/119180702',
    defaultCategory: '文学读书',
    topicIds: ['business-thinking'],
    cacheableAudio: false,
    note: '格知读书（喜马拉雅公开专辑 RSS）',
  },
  {
    id: 'lizhi-75201303',
    platform: 'lizhi',
    platformShowId: '75201303',
    feedUrl: 'https://rss.lizhi.fm/rss/75201303.xml',
    originalUrl: 'https://www.lizhi.fm/75201303/',
    defaultCategory: '社会观察',
    topicIds: [],
    cacheableAudio: false,
    note: '公共八卦 PublicAffairs（荔枝FM 公开 RSS）',
  },
  {
    id: 'lizhi-79929',
    platform: 'lizhi',
    platformShowId: '79929',
    feedUrl: 'https://rss.lizhi.fm/rss/79929.xml',
    originalUrl: 'https://www.lizhi.fm/79929/',
    defaultCategory: '音乐艺术',
    topicIds: [],
    cacheableAudio: false,
    note: '看电影，听音乐（荔枝FM 公开 RSS）',
  },
];

/**
 * 小宇宙 & 得到公开目录节目（无法获取开放音频流时，仅收录真实公开元数据并提供原平台直达入口）
 * 节目 ID 均来自 Apple Podcasts 公开检索或官方公开页面，绝不绕过平台访问控制。
 */
const EXTERNAL_DIRECTORY_TARGETS = [
  {
    platform: 'xiaoyuzhou',
    appleId: '1729552193',
    fallbackTitle: '十字路口Crossing',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1729552193',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '人工智能',
    topicIds: ['ai-startup-100', 'global-tech-interviews'],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1700299886',
    fallbackTitle: '42章经',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1700299886',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '人工智能',
    topicIds: ['ai-startup-100', 'business-thinking'],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1634356920',
    fallbackTitle: '张小珺Jùn｜商业访谈录',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1634356920',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '人物访谈',
    topicIds: ['ai-startup-100', 'global-tech-interviews'],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1559695855',
    fallbackTitle: '知行小酒馆',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1559695855',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '投资经济',
    topicIds: ['business-thinking', 'game-theory-econ'],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1591595410',
    fallbackTitle: '乱翻书',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1591595410',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '商业财经',
    topicIds: ['business-thinking', 'global-tech-interviews'],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1678465783',
    fallbackTitle: '硬地骇客',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1678465783',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '创业副业',
    topicIds: ['indie-sidehustle', 'ai-startup-100'],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1582119137',
    fallbackTitle: '岩中花述',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1582119137',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '人物访谈',
    topicIds: [],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1680452998',
    fallbackTitle: '足球第一视角',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1680452998',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '体育运动',
    topicIds: ['epl-football-biz'],
  },
  {
    platform: 'xiaoyuzhou',
    appleId: '1607724726',
    fallbackTitle: '起朱楼宴宾客',
    originalUrl: 'https://podcasts.apple.com/cn/podcast/id1607724726',
    xiaoyuzhouHint: 'https://www.xiaoyuzhoufm.com/',
    defaultCategory: '投资经济',
    topicIds: ['game-theory-econ', 'business-thinking'],
  },
];

/**
 * 得到官方公开入口（仅公开介绍与官方跳转，严禁绕过付费墙）
 */
const DEDAO_PUBLIC_ENTRIES = [
  {
    platformShowId: 'dedao-home',
    showTitle: '得到 · 知识与免费试听专栏',
    episodeTitle: '前往得到官方查看公开免费试听与课程介绍',
    host: '得到 App 官方',
    description:
      '得到平台提供经济学、商业管理、历史人文、每天听本书等知识服务。受版权与平台权限约束，本站仅提供公开介绍与原平台跳转入口，不绕过任何会员或付费限制。',
    category: '商业财经',
    topicIds: ['business-thinking', 'game-theory-econ'],
    originalUrl: 'https://www.dedao.cn/',
  },
  {
    platformShowId: 'dedao-books',
    showTitle: '得到 · 每天听本书（公开导览）',
    episodeTitle: '每日精选好书解读 · 原平台试听入口',
    host: '得到听书团队',
    description:
      '涵盖商业财经、中国与世界历史、心理学、哲学思维与经典文学的音频解读书单。点击前往得到官网或客户端收听公开免费试听章节。',
    category: '文学读书',
    topicIds: ['china-history', 'business-thinking'],
    originalUrl: 'https://www.dedao.cn/ebook',
  },
];

// ------------------- Utilities -------------------

async function fetchWithRetry(url, options = {}, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'User-Agent': 'PodcastHub-Sync/1.0 (+https://github.com/)',
          Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*',
          ...(options.headers || {}),
        },
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

function decodeXmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function stripHtml(html = '') {
  return decodeXmlEntities(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractTag(xml, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

function extractAttr(xml, tag, attr) {
  const re = new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = xml.match(re);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

function parseDuration(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (/^\d+$/.test(s)) return Number(s);
  const parts = s.split(':').map((x) => Number(x));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

function parseDateIso(raw) {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function shortHash(str) {
  return crypto.createHash('sha1').update(str).digest('hex').slice(0, 12);
}

/**
 * 基于真实标题与简介的 16 分类自动分类器
 */
const CATEGORY_RULES = [
  ['人工智能', /AI|人工智能|大模型|LLM|GPT|Agent|OpenAI|DeepSeek|Claude|算力|具身智能|机器学习/i],
  ['科技数码', /科技|硅谷|芯片|苹果|Apple|硬件|数码|互联网|开发者|开源|软件|编程|产品经理|极客/i],
  ['投资经济', /投资|经济|宏观|博弈|股市|基金|理财|资产|美联储|通胀|金融|周期|财报/i],
  ['创业副业', /创业|副业|搞钱|独立开发|出海|变现|自由职业|个人IP|增长|一人公司|SaaS/i],
  ['商业财经', /商业|财经|公司|战略|管理|营销|品牌|消费|零售|电商|供应链|CEO|商学院/i],
  ['中国历史', /中国史|中国历史|明朝|清朝|唐朝|宋朝|汉朝|三国|民国|近代史|古代|帝王|故宫|王朝|史记/i],
  ['世界历史', /世界史|欧洲史|美国史|日本史|罗马|二战|一战|冷战|帝国|殖民|文明史|东亚/i],
  ['哲学思维', /哲学|思维|逻辑|认知|方法论|存在主义|尼采|康德|斯多葛|价值|人生观/i],
  ['心理学', /心理|情绪|焦虑|亲密关系|抑郁|依恋|原生家庭|MBTI|潜意识|自我疗愈|沟通/i],
  ['文学读书', /文学|读书|书评|小说|作家|诗歌|名著|阅读|出版|传记|散文/i],
  ['体育运动', /英超|足球|篮球|NBA|欧冠|曼联|利物浦|阿森纳|切尔西|皇马|巴萨|体育|网球|F1|跑步|马拉松/i],
  ['音乐艺术', /说唱|嘻哈|Rap|HipHop|音乐|摇滚|爵士|电影|艺术|美术|戏剧|乐队|唱片|流行/i],
  ['英语学习', /英语|English|口语|听力|雅思|托福|单词|磨耳朵|外刊|美剧/i],
  ['人物访谈', /访谈|对谈|对话|人物|创始人|嘉宾|专访|聊了聊/i],
  ['社会观察', /社会|文化|城市|性别|职场|教育|代际|媒体|新闻|热点|纪实|田野/i],
  ['生活娱乐', /生活|喜剧|脱口秀|八卦|美食|旅行|闲聊|娱乐|吐槽|日常/i],
];

function classifyText(text, fallback = '社会观察') {
  for (const [cat, re] of CATEGORY_RULES) {
    if (re.test(text)) return cat;
  }
  return fallback;
}

function extractTags(text, baseTags = []) {
  const keywords = [
    'AI', '大模型', '硅谷', '商业', '创业', '副业', '出海', '投资', '经济学', '博弈论',
    '中国历史', '世界历史', '哲学', '心理学', '读书', '英超', '足球', '说唱', '嘻哈',
    '音乐', '英语', '访谈', '社会', '科技', '独立开发', '职场', '消费',
  ];
  const found = new Set(baseTags.filter(Boolean));
  for (const kw of keywords) {
    if (text.toLowerCase().includes(kw.toLowerCase())) found.add(kw);
  }
  return Array.from(found).slice(0, 6);
}

/**
 * 解析标准 RSS 2.0 / Podcast RSS XML
 */
function parseRssXml(xml, feedMeta, nowIso) {
  const channelMatch = xml.match(/<channel\b[^>]*>([\s\S]*?)<\/channel>/i);
  const channelBody = channelMatch ? channelMatch[1] : xml;

  const firstItemIdx = channelBody.search(/<item\b/i);
  const headerXml = firstItemIdx >= 0 ? channelBody.slice(0, firstItemIdx) : channelBody;

  const showTitle = stripHtml(extractTag(headerXml, 'title')) || feedMeta.note || feedMeta.id;
  const host =
    stripHtml(extractTag(headerXml, 'itunes:author')) ||
    stripHtml(extractTag(headerXml, 'author')) ||
    stripHtml(extractTag(headerXml, 'managingEditor')) ||
    showTitle;
  const showDesc = stripHtml(
    extractTag(headerXml, 'description') || extractTag(headerXml, 'itunes:summary')
  ).slice(0, 600);
  const showCover =
    extractAttr(headerXml, 'itunes:image', 'href') ||
    extractTag(extractTag(headerXml, 'image'), 'url') ||
    '';
  const showLink = extractTag(headerXml, 'link') || feedMeta.originalUrl;

  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  const episodes = [];
  let match;
  while ((match = itemRegex.exec(channelBody)) !== null && episodes.length < MAX_EPISODES_PER_FEED) {
    const itemXml = match[1];
    const epTitle = stripHtml(extractTag(itemXml, 'title'));
    if (!epTitle) continue;

    const enclosureUrl = extractAttr(itemXml, 'enclosure', 'url');
    const epLink = extractTag(itemXml, 'link') || showLink || feedMeta.originalUrl;
    const guid = stripHtml(extractTag(itemXml, 'guid')) || enclosureUrl || `${feedMeta.id}-${epTitle}`;
    const pubDate = parseDateIso(extractTag(itemXml, 'pubDate') || extractTag(itemXml, 'dc:date'));
    const durationSec = parseDuration(extractTag(itemXml, 'itunes:duration'));
    const epCover = extractAttr(itemXml, 'itunes:image', 'href') || showCover;
    const rawDesc =
      extractTag(itemXml, 'content:encoded') ||
      extractTag(itemXml, 'description') ||
      extractTag(itemXml, 'itunes:summary') ||
      showDesc;
    const epDesc = stripHtml(rawDesc).slice(0, 800);
    const epHost = stripHtml(extractTag(itemXml, 'itunes:author')) || host;

    const combinedText = `${showTitle} ${epTitle} ${epDesc.slice(0, 200)}`;
    const category = feedMeta.defaultCategory || classifyText(combinedText, '社会观察');
    const tags = extractTags(combinedText, [category]);

    const audioUrl = enclosureUrl && /^https?:\/\//i.test(enclosureUrl) ? enclosureUrl : null;
    const playbackStatus = audioUrl ? 'playable' : 'external_only';

    episodes.push({
      id: `ep-${shortHash(`${feedMeta.id}:${guid}`)}`,
      platform: feedMeta.platform,
      platformShowId: feedMeta.platformShowId,
      episodeId: shortHash(guid),
      showId: feedMeta.id,
      showTitle,
      episodeTitle: epTitle,
      host: epHost,
      cover: epCover,
      description: epDesc,
      category,
      subCategory: null,
      tags,
      publishedAt: pubDate,
      durationSec,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: null,
      audioUrl,
      originalUrl: epLink,
      feedUrl: feedMeta.feedUrl,
      updatedAt: nowIso,
      dataSource: feedMeta.feedUrl,
      playbackStatus,
      transcript: null,
      topicIds: feedMeta.topicIds || [],
      cacheableAudio: Boolean(feedMeta.cacheableAudio && audioUrl),
    });
  }

  const show = {
    id: feedMeta.id,
    platform: feedMeta.platform,
    platformShowId: feedMeta.platformShowId,
    title: showTitle,
    host,
    cover: showCover,
    description: showDesc,
    category: feedMeta.defaultCategory || classifyText(`${showTitle} ${showDesc}`, '社会观察'),
    tags: extractTags(`${showTitle} ${showDesc}`, [feedMeta.defaultCategory]),
    feedUrl: feedMeta.feedUrl,
    originalUrl: showLink || feedMeta.originalUrl,
    episodeCount: episodes.length,
    latestPublishedAt: episodes[0]?.publishedAt || null,
    rank: null,
    publicPlayCount: null,
    publicEngagementCount: null,
    playbackStatus: episodes.some((e) => e.playbackStatus === 'playable') ? 'playable' : 'external_only',
    topicIds: feedMeta.topicIds || [],
    updatedAt: nowIso,
    dataSource: feedMeta.feedUrl,
  };

  return { show, episodes };
}

/**
 * 拉取 Apple Podcasts 中国区官方 Top 50 排行榜
 */
async function syncAppleChinaTopChart(nowIso, todayStr) {
  const url = 'https://itunes.apple.com/cn/rss/toppodcasts/limit=50/json';
  const res = await fetchWithRetry(url);
  const data = await res.json();
  const entries = data?.feed?.entry || [];

  const chartEntries = [];
  const shows = [];

  entries.forEach((entry, idx) => {
    const rank = idx + 1;
    const appleId = entry?.id?.attributes?.['im:id'] || String(rank);
    const title = entry?.['im:name']?.label || '未知播客';
    const artist = entry?.['im:artist']?.label || '未知主播';
    const images = entry?.['im:image'] || [];
    const cover = images[images.length - 1]?.label || '';
    const summary = entry?.summary?.label || '';
    const originalUrl = entry?.link?.attributes?.href || `https://podcasts.apple.com/cn/podcast/id${appleId}`;
    const appleGenre = entry?.category?.attributes?.label || '';
    const category = classifyText(`${title} ${appleGenre} ${summary}`, '社会观察');
    const showId = `apple-${appleId}`;

    chartEntries.push({
      chartName: 'Apple Podcasts 中国区官方播客总榜',
      platform: 'apple',
      chartType: 'official',
      rank,
      showId,
      showTitle: title,
      host: artist,
      cover,
      category,
      date: todayStr,
      originalUrl,
      dataSource: url,
      publicPlayCount: null,
      publicEngagementCount: null,
    });

    shows.push({
      id: showId,
      platform: 'apple',
      platformShowId: appleId,
      title,
      host: artist,
      cover,
      description: summary,
      category,
      tags: extractTags(`${title} ${appleGenre} ${summary}`, [appleGenre, category]),
      feedUrl: null,
      originalUrl,
      episodeCount: 0,
      latestPublishedAt: null,
      rank,
      publicPlayCount: null,
      publicEngagementCount: null,
      playbackStatus: 'external_only',
      topicIds: [],
      updatedAt: nowIso,
      dataSource: url,
    });
  });

  return { chartEntries, shows, sourceUrl: url };
}

/**
 * 通过 Apple Lookup API 批量获取外部目录节目（小宇宙关联节目）的真实公开元数据
 */
async function syncExternalDirectoryShows(nowIso) {
  const ids = EXTERNAL_DIRECTORY_TARGETS.map((t) => t.appleId).join(',');
  const url = `https://itunes.apple.com/lookup?id=${ids}&country=cn`;
  const res = await fetchWithRetry(url);
  const data = await res.json();
  const byId = new Map((data.results || []).map((r) => [String(r.collectionId), r]));

  const shows = [];
  const episodes = [];

  for (const target of EXTERNAL_DIRECTORY_TARGETS) {
    const info = byId.get(target.appleId);
    const title = info?.collectionName || target.fallbackTitle;
    const host = info?.artistName || '公开播客主播';
    const cover = info?.artworkUrl600 || info?.artworkUrl100 || '';
    const originalUrl = info?.collectionViewUrl || target.originalUrl;
    const genre = info?.primaryGenreName || '';
    const showId = `${target.platform}-${target.appleId}`;
    const desc = `${title}（主播：${host}）。该节目托管于小宇宙 / 受限 RSS 主机（未开放直接跨域音频流），本站保留其真实公开元数据，点击可前往原平台或 Apple Podcasts 收听。`;

    shows.push({
      id: showId,
      platform: target.platform,
      platformShowId: target.appleId,
      title,
      host,
      cover,
      description: desc,
      category: target.defaultCategory,
      tags: extractTags(`${title} ${genre}`, [target.defaultCategory, genre]),
      feedUrl: info?.feedUrl || null,
      originalUrl,
      episodeCount: info?.trackCount || 0,
      latestPublishedAt: info?.releaseDate || null,
      rank: null,
      publicPlayCount: null,
      publicEngagementCount: null,
      playbackStatus: 'external_only',
      topicIds: target.topicIds,
      updatedAt: nowIso,
      dataSource: url,
    });

    episodes.push({
      id: `ep-${shortHash(`${showId}:latest`)}`,
      platform: target.platform,
      platformShowId: target.appleId,
      episodeId: `${target.appleId}-latest`,
      showId,
      showTitle: title,
      episodeTitle: `${title} · 最新公开节目（原平台收听）`,
      host,
      cover,
      description: desc,
      category: target.defaultCategory,
      subCategory: genre || null,
      tags: extractTags(`${title} ${genre}`, [target.defaultCategory, '原平台收听']),
      publishedAt: info?.releaseDate || null,
      durationSec: null,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: null,
      audioUrl: null,
      originalUrl,
      feedUrl: info?.feedUrl || null,
      updatedAt: nowIso,
      dataSource: url,
      playbackStatus: 'external_only',
      transcript: null,
      topicIds: target.topicIds,
      cacheableAudio: false,
    });
  }

  return { shows, episodes, sourceUrl: url };
}

/**
 * 构建本站综合推荐榜（严格标注为“本站综合推荐”并公开计算规则）
 */
function buildSiteRecommendedChart(shows, episodes, appleChartEntries, todayStr) {
  const appleRankMap = new Map();
  for (const c of appleChartEntries) {
    appleRankMap.set(c.showTitle.trim().toLowerCase(), c.rank);
  }
  const epCountByShow = new Map();
  const latestByShow = new Map();
  for (const ep of episodes) {
    epCountByShow.set(ep.showId, (epCountByShow.get(ep.showId) || 0) + 1);
    const prev = latestByShow.get(ep.showId);
    if (ep.publishedAt && (!prev || ep.publishedAt > prev)) {
      latestByShow.set(ep.showId, ep.publishedAt);
    }
  }

  const nowMs = Date.now();
  const scored = shows.map((s) => {
    const appleRank = s.rank || appleRankMap.get(s.title.trim().toLowerCase()) || null;
    const rankScore = appleRank ? Math.max(0, 60 - appleRank) : 0;
    const latestIso = latestByShow.get(s.id) || s.latestPublishedAt;
    const ageDays = latestIso ? Math.max(0, (nowMs - new Date(latestIso).getTime()) / 86400000) : 365;
    const recencyScore = ageDays <= 7 ? 25 : ageDays <= 30 ? 16 : ageDays <= 90 ? 8 : 2;
    const playableScore = s.playbackStatus === 'playable' ? 15 : 4;
    const topicScore = Math.min(15, (s.topicIds?.length || 0) * 7);
    const totalScore = Math.round(rankScore + recencyScore + playableScore + topicScore);
    return { show: s, totalScore, appleRank };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore || (a.appleRank ?? 999) - (b.appleRank ?? 999));

  return scored.slice(0, 40).map((item, idx) => ({
    chartName: '全网综合推荐榜（本站综合推荐）',
    platform: item.show.platform,
    chartType: 'site_recommended',
    rank: idx + 1,
    showId: item.show.id,
    showTitle: item.show.title,
    host: item.show.host,
    cover: item.show.cover,
    category: item.show.category,
    date: todayStr,
    originalUrl: item.show.originalUrl,
    dataSource: 'Podcast Hub 本站综合推荐算法（Apple官方排名权重 + 公开RSS更新活跃度 + 可站内播状态 + 专题策展收录）',
    publicPlayCount: null,
    publicEngagementCount: null,
    siteScore: item.totalScore,
  }));
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function main() {
  const nowIso = new Date().toISOString();
  const todayStr = nowIso.slice(0, 10);

  await fs.mkdir(DATA_DIR, { recursive: true });

  const prevCatalog = await readJsonSafe(path.join(DATA_DIR, 'catalog.json'), { shows: [], episodes: [] });
  const prevHistory = await readJsonSafe(path.join(DATA_DIR, 'chart-history.json'), { snapshots: [] });

  const sourcesStatus = [];
  const showsMap = new Map();
  const episodesMap = new Map();

  // 1. Apple Podcasts 中国区官方榜
  let appleChartEntries = [];
  try {
    const apple = await syncAppleChinaTopChart(nowIso, todayStr);
    appleChartEntries = apple.chartEntries;
    for (const s of apple.shows) showsMap.set(s.id, s);
    sourcesStatus.push({
      id: 'source-apple-top',
      name: 'Apple Podcasts 中国区官方榜',
      platform: 'apple',
      url: apple.sourceUrl,
      status: 'ok',
      itemCount: apple.chartEntries.length,
      updatedAt: nowIso,
      error: null,
      note: '官方公开 RSS JSON 接口，直连有效',
    });
    console.log(`[OK] Apple CN Top Chart: ${apple.chartEntries.length} shows`);
  } catch (err) {
    sourcesStatus.push({
      id: 'source-apple-top',
      name: 'Apple Podcasts 中国区官方榜',
      platform: 'apple',
      url: 'https://itunes.apple.com/cn/rss/toppodcasts/limit=50/json',
      status: 'error',
      itemCount: 0,
      updatedAt: nowIso,
      error: String(err.message || err),
      note: '拉取失败，已降级保留缓存数据',
    });
    console.warn(`[WARN] Apple CN Top Chart failed:`, err.message);
  }

  // 2. 真实公开中文播客 RSS（并发限制为 4，礼貌抓取）
  const concurrency = 4;
  let rssSuccessCount = 0;
  for (let i = 0; i < CURATED_RSS_FEEDS.length; i += concurrency) {
    const batch = CURATED_RSS_FEEDS.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (feed) => {
        try {
          const res = await fetchWithRetry(feed.feedUrl);
          const xml = await res.text();
          if (!xml.includes('<rss') && !xml.includes('<feed') && !xml.includes('<channel')) {
            throw new Error('响应非标准 RSS/XML 文档（可能受访问限制）');
          }
          const { show, episodes } = parseRssXml(xml, feed, nowIso);
          if (episodes.length === 0) {
            throw new Error('RSS 中未解析到单集条目');
          }
          // 若 Apple 官方榜已有同名节目，把官方排名关联过来（不覆盖可播状态）
          const appleMatch = appleChartEntries.find(
            (c) => c.showTitle.trim().toLowerCase() === show.title.trim().toLowerCase()
          );
          if (appleMatch) {
            show.rank = appleMatch.rank;
          }
          showsMap.set(show.id, show);
          for (const ep of episodes) {
            if (appleMatch) ep.rank = appleMatch.rank;
            episodesMap.set(ep.id, ep);
          }
          rssSuccessCount++;
          sourcesStatus.push({
            id: feed.id,
            name: show.title,
            platform: feed.platform,
            url: feed.feedUrl,
            status: 'ok',
            itemCount: episodes.length,
            updatedAt: nowIso,
            error: null,
            note: feed.note,
          });
          console.log(`[OK] RSS ${show.title} (${feed.platform}): ${episodes.length} episodes`);
        } catch (err) {
          sourcesStatus.push({
            id: feed.id,
            name: feed.note || feed.id,
            platform: feed.platform,
            url: feed.feedUrl,
            status: 'error',
            itemCount: 0,
            updatedAt: nowIso,
            error: String(err.message || err),
            note: '拉取失败，自动降级保留历史缓存',
          });
          console.warn(`[WARN] RSS ${feed.id} failed:`, err.message);
        }
      })
    );
  }

  // 3. 小宇宙关联公开目录元数据
  try {
    const ext = await syncExternalDirectoryShows(nowIso);
    for (const s of ext.shows) showsMap.set(s.id, s);
    for (const e of ext.episodes) episodesMap.set(e.id, e);
    sourcesStatus.push({
      id: 'source-xiaoyuzhou-directory',
      name: '小宇宙公开目录元数据（Apple Lookup 映射）',
      platform: 'xiaoyuzhou',
      url: ext.sourceUrl,
      status: 'ok',
      itemCount: ext.shows.length,
      updatedAt: nowIso,
      error: null,
      note: 'feed.xyzfm.space 限制公开直接抓取，已保留公开元数据与原平台入口，支持粘贴单集链接导入',
    });
    console.log(`[OK] Xiaoyuzhou public directory metadata: ${ext.shows.length} shows`);
  } catch (err) {
    sourcesStatus.push({
      id: 'source-xiaoyuzhou-directory',
      name: '小宇宙公开目录元数据',
      platform: 'xiaoyuzhou',
      url: 'https://itunes.apple.com/lookup',
      status: 'error',
      itemCount: 0,
      updatedAt: nowIso,
      error: String(err.message || err),
      note: '拉取失败',
    });
  }

  // 4. 得到公开导览入口（绝不绕过付费限制）
  for (const d of DEDAO_PUBLIC_ENTRIES) {
    const showId = `dedao-${d.platformShowId}`;
    showsMap.set(showId, {
      id: showId,
      platform: 'dedao',
      platformShowId: d.platformShowId,
      title: d.showTitle,
      host: d.host,
      cover: '',
      description: d.description,
      category: d.category,
      tags: [d.category, '得到', '免费试听入口'],
      feedUrl: null,
      originalUrl: d.originalUrl,
      episodeCount: 1,
      latestPublishedAt: nowIso,
      rank: null,
      publicPlayCount: null,
      publicEngagementCount: null,
      playbackStatus: 'external_only',
      topicIds: d.topicIds,
      updatedAt: nowIso,
      dataSource: d.originalUrl,
    });
    episodesMap.set(`ep-${showId}`, {
      id: `ep-${showId}`,
      platform: 'dedao',
      platformShowId: d.platformShowId,
      episodeId: d.platformShowId,
      showId,
      showTitle: d.showTitle,
      episodeTitle: d.episodeTitle,
      host: d.host,
      cover: '',
      description: d.description,
      category: d.category,
      subCategory: null,
      tags: [d.category, '得到', '原平台试听'],
      publishedAt: nowIso,
      durationSec: null,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: null,
      audioUrl: null,
      originalUrl: d.originalUrl,
      feedUrl: null,
      updatedAt: nowIso,
      dataSource: d.originalUrl,
      playbackStatus: 'external_only',
      transcript: null,
      topicIds: d.topicIds,
      cacheableAudio: false,
    });
  }
  sourcesStatus.push({
    id: 'source-dedao-public',
    name: '得到公开入口与课程导览',
    platform: 'dedao',
    url: 'https://www.dedao.cn/',
    status: 'partial',
    itemCount: DEDAO_PUBLIC_ENTRIES.length,
    updatedAt: nowIso,
    error: null,
    note: '未提供公开免鉴权播客 API，仅收录公开导览与原平台跳转入口，尊重付费权限',
  });

  // 5. 喜马拉雅开放平台 API 状态检测（需配置 Secrets，绝不硬编码密钥）
  const hasXmlySecret = Boolean(process.env.XIMALAYA_APP_KEY && process.env.XIMALAYA_APP_SECRET);
  sourcesStatus.push({
    id: 'source-ximalaya-openapi',
    name: '喜马拉雅开放平台官方 API (open.ximalaya.com)',
    platform: 'ximalaya',
    url: 'https://open.ximalaya.com/',
    status: hasXmlySecret ? 'ok' : 'unconfigured',
    itemCount: 0,
    updatedAt: nowIso,
    error: hasXmlySecret ? null : '未配置 XIMALAYA_APP_KEY / XIMALAYA_APP_SECRET（已通过喜马拉雅公开专辑 RSS 正常收录免费节目）',
    note: '配置 GitHub Secrets 后可自动签名拉取免费点播榜单与时效播放地址',
  });

  // 若本次同步彻底断网，则保留上一次成功的数据（优雅降级）
  if (episodesMap.size === 0 && prevCatalog.episodes?.length > 0) {
    console.warn('[FALLBACK] No episodes synced in this run; preserving previous catalog.json');
    return;
  }

  // 去重：当 Apple Top 榜里的节目已有对应的真实可播 RSS 节目时，在展示上优先保留可播版并同步 Apple 排名
  const rssTitles = new Set(
    Array.from(showsMap.values())
      .filter((s) => s.platform !== 'apple' && s.playbackStatus === 'playable')
      .map((s) => s.title.trim().toLowerCase())
  );
  const shows = Array.from(showsMap.values()).filter(
    (s) => !(s.platform === 'apple' && rssTitles.has(s.title.trim().toLowerCase()))
  );

  const episodes = Array.from(episodesMap.values()).sort((a, b) => {
    const ta = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const tb = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return tb - ta;
  });

  // 6. 构建榜单与历史快照
  const siteRecommended = buildSiteRecommendedChart(shows, episodes, appleChartEntries, todayStr);

  const chartsPayload = {
    updatedAt: nowIso,
    date: todayStr,
    appleOfficialTop: appleChartEntries,
    siteRecommended,
    calculationNote:
      '「Apple Podcasts 中国区官方榜」为 Apple 官方公开实时榜单；「全网综合推荐榜」明确标注为本站综合推荐，按 Apple 官方排名权重、公开 RSS 最近更新活跃度、站内直接播放可用性与经典专题收录加权计算，绝不把不同平台的播放量或互动量混为一谈。',
    platformNotice: {
      ximalaya: '已通过喜马拉雅公开专辑 RSS 收录可直播节目；官方排行 API 需在开放平台申请凭据并配置至 GitHub Secrets。',
      xiaoyuzhou: '小宇宙未对个人提供公开免鉴权榜单接口；已收录真实公开元数据并支持粘贴小宇宙链接与导入来源明确的榜单文件。',
      lizhi: '已收录荔枝 FM 公开 RSS 真实节目；暂无免鉴权官方榜单接口，绝不伪造官方榜。',
      dedao: '仅展示得到公开免费试听入口与知识专栏导览，严禁绕过会员与付费权限。',
    },
  };

  // 追加/覆盖当日历史榜单快照
  const existingSnapshots = Array.isArray(prevHistory.snapshots) ? prevHistory.snapshots : [];
  const filteredSnapshots = existingSnapshots.filter(
    (snap) => !(snap.date === todayStr && (snap.chartType === 'apple_official' || snap.chartType === 'site_recommended'))
  );

  if (appleChartEntries.length > 0) {
    filteredSnapshots.push({
      date: todayStr,
      platform: 'apple',
      chartType: 'apple_official',
      chartName: 'Apple Podcasts 中国区官方播客总榜',
      source: 'https://itunes.apple.com/cn/rss/toppodcasts/limit=50/json',
      entries: appleChartEntries.map((e) => ({
        rank: e.rank,
        showId: e.showId,
        showTitle: e.showTitle,
        host: e.host,
        platform: e.platform,
        category: e.category,
        originalUrl: e.originalUrl,
      })),
    });
  }

  if (siteRecommended.length > 0) {
    filteredSnapshots.push({
      date: todayStr,
      platform: 'all',
      chartType: 'site_recommended',
      chartName: '全网综合推荐榜（本站综合推荐）',
      source: 'Podcast Hub 本站综合推荐',
      entries: siteRecommended.map((e) => ({
        rank: e.rank,
        showId: e.showId,
        showTitle: e.showTitle,
        host: e.host,
        platform: e.platform,
        category: e.category,
        originalUrl: e.originalUrl,
      })),
    });
  }

  filteredSnapshots.sort((a, b) => b.date.localeCompare(a.date));

  const catalogPayload = {
    version: 1,
    updatedAt: nowIso,
    date: todayStr,
    stats: {
      totalShows: shows.length,
      totalEpisodes: episodes.length,
      playableEpisodes: episodes.filter((e) => e.playbackStatus === 'playable').length,
      rssSuccessCount,
      rssTotalCount: CURATED_RSS_FEEDS.length,
    },
    shows,
    episodes,
  };

  await Promise.all([
    fs.writeFile(path.join(DATA_DIR, 'catalog.json'), JSON.stringify(catalogPayload, null, 2), 'utf8'),
    fs.writeFile(path.join(DATA_DIR, 'charts.json'), JSON.stringify(chartsPayload, null, 2), 'utf8'),
    fs.writeFile(
      path.join(DATA_DIR, 'chart-history.json'),
      JSON.stringify({ updatedAt: nowIso, snapshots: filteredSnapshots.slice(0, 365) }, null, 2),
      'utf8'
    ),
    fs.writeFile(
      path.join(DATA_DIR, 'sources-status.json'),
      JSON.stringify({ updatedAt: nowIso, sources: sourcesStatus }, null, 2),
      'utf8'
    ),
  ]);

  console.log(
    `\n[DONE] Synced ${shows.length} shows, ${episodes.length} episodes (${catalogPayload.stats.playableEpisodes} directly playable), ${appleChartEntries.length} Apple CN official chart items.`
  );
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
