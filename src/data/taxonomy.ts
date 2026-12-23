import type { CuratedTopic, PlatformId, PrimaryCategory } from '../types/podcast';

export const PRIMARY_CATEGORIES: {
  id: PrimaryCategory;
  label: PrimaryCategory;
  subCategories: string[];
  description: string;
  accent: string;
}[] = [
  {
    id: '人工智能',
    label: '人工智能',
    subCategories: ['大模型与Agent', 'AI创业', '具身智能', '算力与芯片'],
    description: '追踪前沿大模型、AI 产品与一线创业者实战思考',
    accent: '#C8552D',
  },
  {
    id: '科技数码',
    label: '科技数码',
    subCategories: ['硅谷动态', '消费电子', '开源软件', '产品设计'],
    description: '全球科技公司动态、软硬件评测与极客深度对谈',
    accent: '#2D6A7B',
  },
  {
    id: '商业财经',
    label: '商业财经',
    subCategories: ['公司分析', '商业新闻', '品牌与消费', '组织管理'],
    description: '拆解商业模式、行业周期与一线企业决策逻辑',
    accent: '#A96B24',
  },
  {
    id: '创业副业',
    label: '创业副业',
    subCategories: ['独立开发', '出海增长', '个人IP', '一人公司'],
    description: '独立开发者、出海创业与个体副业的真实复盘',
    accent: '#8E4B63',
  },
  {
    id: '投资经济',
    label: '投资经济',
    subCategories: ['宏观经济', '博弈论', '价值投资', '资产配置'],
    description: '宏观周期、经济学原理、博弈思维与理性理财',
    accent: '#3F6D51',
  },
  {
    id: '中国历史',
    label: '中国历史',
    subCategories: ['古代王朝', '近现代史', '制度史', '人物传记'],
    description: '从秦汉唐宋到近代变迁，听懂历史背后的深层脉络',
    accent: '#8C3B2B',
  },
  {
    id: '世界历史',
    label: '世界历史',
    subCategories: ['东亚史', '欧洲文明', '美国史', '冷战与国际关系'],
    description: '跨越国界的文明演进、帝国兴衰与地缘观察',
    accent: '#5B567A',
  },
  {
    id: '哲学思维',
    label: '哲学思维',
    subCategories: ['思辨逻辑', '西方哲学', '东方智慧', '认知方法论'],
    description: '在碎片时代重新打磨底层思考框架与价值判断',
    accent: '#536252',
  },
  {
    id: '心理学',
    label: '心理学',
    subCategories: ['情绪管理', '亲密关系', '行为心理', '自我成长'],
    description: '理解情绪机制、人际边界与更温和的自我觉察',
    accent: '#9A5B4C',
  },
  {
    id: '文学读书',
    label: '文学读书',
    subCategories: ['深度书评', '小说漫谈', '非虚构', '出版与写作'],
    description: '把好书读薄、把经典读厚，和爱书人一起漫游文字',
    accent: '#6F5841',
  },
  {
    id: '体育运动',
    label: '体育运动',
    subCategories: ['英超与欧洲足球', '足球商业', 'NBA篮球', '跑步与户外'],
    description: '战术复盘、转会博弈、体育商业与热血赛场故事',
    accent: '#2B6E4A',
  },
  {
    id: '音乐艺术',
    label: '音乐艺术',
    subCategories: ['说唱与嘻哈', '华语音乐', '电影艺术', '现场文化'],
    description: '说唱文化溯源、唱片赏析与独立音乐人故事',
    accent: '#7D3E57',
  },
  {
    id: '英语学习',
    label: '英语学习',
    subCategories: ['新闻磨耳朵', '地道口语', '职场英语', '原版精读'],
    description: '利用通勤碎片时间沉浸式提升英语听力与表达',
    accent: '#2F5C83',
  },
  {
    id: '社会观察',
    label: '社会观察',
    subCategories: ['田野纪实', '城市文化', '职场代际', '公共议题'],
    description: '真实普通人的口述故事与当下社会的深度切片',
    accent: '#5C646D',
  },
  {
    id: '人物访谈',
    label: '人物访谈',
    subCategories: ['创始人对话', '创作者专访', '跨界对谈', '人生样本'],
    description: '长时间、不设限的深度对话，听见真实的人与选择',
    accent: '#9A632F',
  },
  {
    id: '生活娱乐',
    label: '生活娱乐',
    subCategories: ['喜剧脱口秀', '城市生活', '旅行美食', '深夜闲聊'],
    description: '轻松陪伴、幽默吐槽与高质量的精神放松时刻',
    accent: '#825B3E',
  },
];

export const PLATFORM_META: Record<
  PlatformId,
  {
    name: string;
    shortName: string;
    badgeBg: string;
    badgeText: string;
    homeUrl: string;
    accessNote: string;
  }
> = {
  apple: {
    name: '苹果播客',
    shortName: 'Apple',
    badgeBg: 'rgba(135, 68, 224, 0.12)',
    badgeText: '#7B3FD4',
    homeUrl: 'https://podcasts.apple.com/cn/',
    accessNote: '官方公开目录搜索 + 中国区 Top 50 实时官方榜单（浏览器直连）',
  },
  ximalaya: {
    name: '喜马拉雅',
    shortName: '喜马拉雅',
    badgeBg: 'rgba(220, 74, 45, 0.12)',
    badgeText: '#C84429',
    homeUrl: 'https://www.ximalaya.com/',
    accessNote: '已通过公开专辑 RSS 收录可直播节目；开放平台 API 支持配置 Secrets 接入',
  },
  xiaoyuzhou: {
    name: '小宇宙',
    shortName: '小宇宙',
    badgeBg: 'rgba(42, 134, 152, 0.13)',
    badgeText: '#227486',
    homeUrl: 'https://www.xiaoyuzhoufm.com/',
    accessNote: '支持粘贴链接导入；托管于受限主机的节目保留真实元数据并提供原平台直达',
  },
  lizhi: {
    name: '荔枝FM',
    shortName: '荔枝FM',
    badgeBg: 'rgba(199, 63, 75, 0.12)',
    badgeText: '#B83440',
    homeUrl: 'https://www.lizhi.fm/',
    accessNote: '支持公开 RSS 节目收录与站内播放，无法直接播放时跳转原平台',
  },
  dedao: {
    name: '得到',
    shortName: '得到',
    badgeBg: 'rgba(204, 122, 34, 0.14)',
    badgeText: '#A86117',
    homeUrl: 'https://www.dedao.cn/',
    accessNote: '仅展示公开介绍与免费试听入口，严格遵守付费与版权边界',
  },
  rss: {
    name: '独立播客 RSS',
    shortName: 'RSS',
    badgeBg: 'rgba(63, 109, 81, 0.14)',
    badgeText: '#2F6344',
    homeUrl: 'https://feeds.daopub.com/all.xml',
    accessNote: '标准 RSS 2.0 / Podcast RSS 直连，支持手动添加与 OPML 导入导出',
  },
  local: {
    name: '本地音频',
    shortName: '本地',
    badgeBg: 'rgba(92, 100, 109, 0.14)',
    badgeText: '#495057',
    homeUrl: '',
    accessNote: '用户导入的合法本地音频，存储于本地 IndexedDB，完全支持离线播放',
  },
};

export const BUILTIN_CURATED_TOPICS: CuratedTopic[] = [
  {
    id: 'ai-startup-100',
    title: 'AI创业必听100期',
    subtitle: '从大模型范式迁移到 AI 应用落地的一线复盘',
    description:
      '聚合硅谷与国内一线 AI 创业者、研究员与投资人的长期深度对谈，不追一次性热点，聚焦真正经得起时间检验的 AI 产品与商业思考。',
    accentColor: '#C8552D',
    coverEmoji: 'AI',
    keywords: ['AI', '大模型', 'Agent', 'OpenAI', 'DeepSeek', '硅谷101', '十字路口', '42章经', '人工智能'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'business-thinking',
    title: '商业思维经典播客',
    subtitle: '读懂商业模式、定价权与企业兴衰的底层规律',
    description:
      '精选声动早咖啡、商业就是这样、乱翻书、晚点聊等长青商业节目，持续沉淀值得反复回听的商业分析案例。',
    accentColor: '#A96B24',
    coverEmoji: '商',
    keywords: ['商业', '战略', '财报', '公司', '品牌', '消费', '声动早咖啡', '商业就是这样', '乱翻书'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'china-history',
    title: '中国历史深度节目',
    subtitle: '制度、人物与大历史背后的真实细节',
    description:
      '超越教科书式的年份罗列，汇集忽左忽右、东腔西调、故事FM 等高口碑历史人文音频，还原制度演进与普通人的历史切面。',
    accentColor: '#8C3B2B',
    coverEmoji: '史',
    keywords: ['中国历史', '历史', '王朝', '近代', '忽左忽右', '东腔西调', '明朝', '清朝', '唐朝', '宋朝'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'game-theory-econ',
    title: '博弈论与经济学',
    subtitle: '激励机制、信息不对称与理性决策训练',
    description:
      '收录宏观经济、行为经济学、博弈论与投资理财相关中文播客，帮助你建立清晰的机会成本与激励分析框架。',
    accentColor: '#3F6D51',
    coverEmoji: '经',
    keywords: ['经济学', '博弈', '宏观', '投资', '知行小酒馆', '起朱楼宴宾客', '周期', '金融', '利率'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'indie-sidehustle',
    title: '个人创业与副业',
    subtitle: '独立开发、出海增长与可持续的个体商业',
    description:
      '专为独立开发者、内容创作者与一人公司打造，聚焦从 0 到 1 验证需求、出海变现与长期复利，拒绝焦虑贩卖。',
    accentColor: '#8E4B63',
    coverEmoji: '创',
    keywords: ['创业', '副业', '独立开发', '出海', '搞钱', '硬地骇客', 'IndieHackers', 'SaaS', '变现'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'china-rap-culture',
    title: '中国说唱文化',
    subtitle: '从地下厂牌、Beat 风格到中文说唱发展脉络',
    description:
      '梳理中文说唱与全球 Hip-Hop 风格谱系、词作技巧与厂牌文化，收集真正懂音乐、讲干货的说唱垂类中文播客。',
    accentColor: '#7D3E57',
    coverEmoji: '乐',
    keywords: ['说唱', '嘻哈', 'Rap', 'HipHop', '硬核说', 'Beat', '地下', '音乐史'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'epl-football-biz',
    title: '英超与足球商业',
    subtitle: '英超战术、转会博弈与现代足球资本版图',
    description:
      '不只聊比分和集锦，更深入英超 20 队技战术演变、俱乐部财政公平法案、版权转播与体育商业逻辑。',
    accentColor: '#2B6E4A',
    coverEmoji: '球',
    keywords: ['英超', '足球', '欧冠', '曼联', '利物浦', '阿森纳', '曼城', '切尔西', '转会', '战术'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'global-tech-interviews',
    title: '全球科技公司深度访谈',
    subtitle: '听一线亲历者讲述科技巨头的组织、技术与转折点',
    description:
      '汇聚硅谷101、晚点聊、科技早知道、张小珺商业访谈录等高质量长访谈，穿透新闻通稿看见真实决策现场。',
    accentColor: '#2D6A7B',
    coverEmoji: '访',
    keywords: ['硅谷', '科技', '访谈', '晚点聊', '科技早知道', '张小珺', '英伟达', '苹果', '特斯拉', '津津乐道'],
    episodeIds: [],
    isBuiltin: true,
    updatedAt: new Date().toISOString(),
  },
];

export const HOT_SEARCH_TERMS = [
  'AI',
  '硅谷101',
  '声动早咖啡',
  '商业',
  '历史',
  '英超',
  '说唱',
  '经济学',
  '独立开发',
  '故事FM',
  '津津乐道',
  '迟早更新',
];
