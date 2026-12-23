export type PlatformId =
  | 'apple'
  | 'ximalaya'
  | 'xiaoyuzhou'
  | 'lizhi'
  | 'dedao'
  | 'rss'
  | 'local';

export type PlaybackStatus =
  | 'playable'
  | 'external_only'
  | 'preview_only'
  | 'auth_required'
  | 'expired';

export type PrimaryCategory =
  | '人工智能'
  | '科技数码'
  | '商业财经'
  | '创业副业'
  | '投资经济'
  | '中国历史'
  | '世界历史'
  | '哲学思维'
  | '心理学'
  | '文学读书'
  | '体育运动'
  | '音乐艺术'
  | '英语学习'
  | '社会观察'
  | '人物访谈'
  | '生活娱乐';

export interface PodcastShow {
  id: string;
  platform: PlatformId;
  platformShowId: string;
  title: string;
  host: string;
  cover: string;
  description: string;
  category: PrimaryCategory;
  tags: string[];
  feedUrl: string | null;
  originalUrl: string;
  episodeCount: number;
  latestPublishedAt: string | null;
  rank: number | null;
  publicPlayCount: number | null;
  publicEngagementCount: number | null;
  playbackStatus: PlaybackStatus;
  topicIds: string[];
  updatedAt: string;
  dataSource: string;
}

export interface PodcastEpisode {
  id: string;
  platform: PlatformId;
  platformShowId: string;
  episodeId: string;
  showId: string;
  showTitle: string;
  episodeTitle: string;
  host: string;
  cover: string;
  description: string;
  category: PrimaryCategory;
  subCategory: string | null;
  tags: string[];
  publishedAt: string | null;
  durationSec: number | null;
  publicPlayCount: number | null;
  publicEngagementCount: number | null;
  rank: number | null;
  audioUrl: string | null;
  originalUrl: string;
  feedUrl: string | null;
  updatedAt: string;
  dataSource: string;
  playbackStatus: PlaybackStatus;
  transcript: string | null;
  topicIds: string[];
  cacheableAudio: boolean;
  /** 本地导入音频的 IndexedDB Blob ID */
  localBlobId?: string;
}

export interface ChartEntry {
  chartName: string;
  platform: PlatformId | 'all';
  chartType: 'official' | 'site_recommended' | 'imported';
  rank: number;
  showId: string;
  showTitle: string;
  host: string;
  cover?: string;
  category: PrimaryCategory | string;
  date: string;
  originalUrl: string;
  dataSource: string;
  publicPlayCount: number | null;
  publicEngagementCount: number | null;
  siteScore?: number;
}

export interface ChartSnapshotEntry {
  rank: number;
  showId: string;
  showTitle: string;
  host?: string;
  platform: PlatformId | 'all';
  category?: string;
  originalUrl?: string;
}

export interface ChartSnapshot {
  date: string;
  platform: PlatformId | 'all';
  chartType: string;
  chartName: string;
  source: string;
  entries: ChartSnapshotEntry[];
}

export interface SourceStatusItem {
  id: string;
  name: string;
  platform: PlatformId;
  url: string;
  status: 'ok' | 'partial' | 'unconfigured' | 'error' | 'disabled';
  itemCount: number;
  updatedAt: string;
  error: string | null;
  note: string;
}

export interface CatalogPayload {
  version: number;
  updatedAt: string;
  date: string;
  stats: {
    totalShows: number;
    totalEpisodes: number;
    playableEpisodes: number;
    rssSuccessCount: number;
    rssTotalCount: number;
  };
  shows: PodcastShow[];
  episodes: PodcastEpisode[];
}

export interface ChartsPayload {
  updatedAt: string;
  date: string;
  appleOfficialTop: ChartEntry[];
  siteRecommended: ChartEntry[];
  calculationNote: string;
  platformNotice: Record<string, string>;
}

export interface ChartHistoryPayload {
  updatedAt: string;
  snapshots: ChartSnapshot[];
}

export interface PlaybackProgress {
  episodeId: string;
  currentTime: number;
  duration: number;
  completed: boolean;
  updatedAt: string;
}

export interface TimestampBookmark {
  id: string;
  episodeId: string;
  episodeTitle: string;
  showTitle: string;
  timeSec: number;
  note: string;
  createdAt: string;
}

export interface EpisodeNote {
  id: string;
  episodeId: string;
  episodeTitle: string;
  showTitle: string;
  content: string;
  updatedAt: string;
}

export interface UserPlaylist {
  id: string;
  name: string;
  description: string;
  episodeIds: string[];
  createdAt: string;
}

export interface CuratedTopic {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
  coverEmoji: string;
  keywords: string[];
  episodeIds: string[];
  isBuiltin: boolean;
  updatedAt: string;
}

export interface CustomFeedSource {
  id: string;
  name: string;
  feedUrl: string;
  platform: PlatformId;
  category: PrimaryCategory;
  enabled: boolean;
  addedAt: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  itemCount: number;
}

export interface LocalAudioRecord {
  id: string;
  fileName: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number | null;
  addedAt: string;
  blob: Blob;
}

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  interestTags: string[];
  dislikedEpisodeIds: string[];
  dislikedShowIds: string[];
  customCategories: string[];
  categoryOverrides: Record<string, PrimaryCategory>;
  disabledSourceIds: string[];
  corsProxyUrl: string;
  playbackRate: number;
  ximalayaConfigNote: {
    appKeyHint: string;
    proxyEndpoint: string;
  };
}

export interface UserLibraryState {
  subscribedShowIds: string[];
  favoriteEpisodeIds: string[];
  listenLaterIds: string[];
  historyEpisodeIds: string[];
  progressMap: Record<string, PlaybackProgress>;
  bookmarks: TimestampBookmark[];
  notes: EpisodeNote[];
  playlists: UserPlaylist[];
  customTopics: CuratedTopic[];
  topicEpisodeAdditions: Record<string, string[]>;
  topicEpisodeRemovals: Record<string, string[]>;
  customFeeds: CustomFeedSource[];
  customShows: PodcastShow[];
  customEpisodes: PodcastEpisode[];
  importedSnapshots: ChartSnapshot[];
  searchHistory: string[];
  preferences: UserPreferences;
}

export type AppTab = 'discover' | 'charts' | 'categories' | 'library' | 'profile';
