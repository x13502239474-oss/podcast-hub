import type { PrimaryCategory } from '../types/podcast';

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '时长未知';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDurationShort(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const mins = Math.round(seconds / 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}小时${m}分` : `${h}小时`;
  }
  return `${Math.max(1, mins)}分钟`;
}

export function formatRelativeDate(iso: string | null | undefined): string {
  if (!iso) return '日期未知';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '日期未知';
  const diffMs = Date.now() - d.getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays <= 0) return '今天';
  if (diffDays === 1) return '昨天';
  if (diffDays < 7) return `${diffDays}天前`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}周前`;
  if (diffDays < 365) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '尚未更新';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '尚未更新';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatPublicMetric(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '未公开';
  if (val >= 100000000) return `${(val / 100000000).toFixed(1)}亿`;
  if (val >= 10000) return `${(val / 10000).toFixed(1)}万`;
  return String(val);
}

export function isValidHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const CATEGORY_PATTERNS: [PrimaryCategory, RegExp][] = [
  ['人工智能', /AI|人工智能|大模型|LLM|GPT|Agent|OpenAI|DeepSeek|Claude|算力|具身智能/i],
  ['科技数码', /科技|硅谷|芯片|苹果|Apple|硬件|数码|互联网|开发者|开源|软件|编程/i],
  ['投资经济', /投资|经济|宏观|博弈|股市|基金|理财|资产|美联储|通胀|金融|周期/i],
  ['创业副业', /创业|副业|搞钱|独立开发|出海|变现|自由职业|个人IP|增长|一人公司|SaaS/i],
  ['商业财经', /商业|财经|公司|战略|管理|营销|品牌|消费|零售|电商|供应链|CEO/i],
  ['中国历史', /中国史|中国历史|明朝|清朝|唐朝|宋朝|汉朝|三国|民国|近代史|古代|王朝/i],
  ['世界历史', /世界史|欧洲史|美国史|日本史|罗马|二战|一战|冷战|帝国|文明史|东亚/i],
  ['哲学思维', /哲学|思维|逻辑|认知|方法论|存在主义|尼采|康德|斯多葛|人生观/i],
  ['心理学', /心理|情绪|焦虑|亲密关系|抑郁|依恋|原生家庭|MBTI|潜意识|疗愈/i],
  ['文学读书', /文学|读书|书评|小说|作家|诗歌|名著|阅读|出版|传记|散文/i],
  ['体育运动', /英超|足球|篮球|NBA|欧冠|曼联|利物浦|阿森纳|切尔西|皇马|巴萨|体育/i],
  ['音乐艺术', /说唱|嘻哈|Rap|HipHop|音乐|摇滚|爵士|电影|艺术|美术|戏剧|唱片/i],
  ['英语学习', /英语|English|口语|听力|雅思|托福|单词|磨耳朵|外刊/i],
  ['人物访谈', /访谈|对谈|对话|人物|创始人|嘉宾|专访/i],
  ['社会观察', /社会|文化|城市|性别|职场|教育|代际|媒体|新闻|热点|纪实/i],
  ['生活娱乐', /生活|喜剧|脱口秀|八卦|美食|旅行|闲聊|娱乐|吐槽/i],
];

export function classifyPodcastText(text: string, fallback: PrimaryCategory = '社会观察'): PrimaryCategory {
  for (const [cat, re] of CATEGORY_PATTERNS) {
    if (re.test(text)) return cat;
  }
  return fallback;
}

export function extractPodcastTags(text: string, extra: string[] = []): string[] {
  const dict = [
    'AI', '大模型', '硅谷', '商业', '创业', '副业', '出海', '投资', '经济学', '博弈论',
    '中国历史', '世界历史', '哲学', '心理学', '读书', '英超', '足球', '说唱', '嘻哈',
    '音乐', '英语', '访谈', '社会', '科技', '独立开发', '职场', '消费',
  ];
  const set = new Set(extra.filter(Boolean));
  const lower = text.toLowerCase();
  for (const kw of dict) {
    if (lower.includes(kw.toLowerCase())) set.add(kw);
  }
  return Array.from(set).slice(0, 6);
}

/**
 * 为暂无封面的节目生成高质感暖纸编辑部风 SVG 占位图（绝不使用外部失效占位图）
 */
export function buildCoverFallback(title: string, accent = '#C8552D'): string {
  const char = (title || '播').trim().slice(0, 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${accent}"/>
        <stop offset="100%" stop-color="#262220"/>
      </linearGradient>
    </defs>
    <rect width="320" height="320" fill="url(#g)"/>
    <circle cx="260" cy="64" r="96" fill="rgba(255,255,255,0.08)"/>
    <circle cx="54" cy="276" r="110" fill="rgba(0,0,0,0.16)"/>
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#FBF8F3" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="84" font-weight="700" letter-spacing="4">${char.replace(/[<>&"]/g, '')}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
