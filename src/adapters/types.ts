import type {
  ChartEntry,
  PlatformId,
  PodcastEpisode,
  PodcastShow,
  PrimaryCategory,
} from '../types/podcast';

export interface ParsedFeedResult {
  show: PodcastShow;
  episodes: PodcastEpisode[];
  sourceUrl: string;
}

export interface LinkImportResult {
  success: boolean;
  platform: PlatformId;
  show?: PodcastShow;
  episodes: PodcastEpisode[];
  message: string;
  usedFallback?: boolean;
}

export interface AdapterSearchResult {
  platform: PlatformId;
  scope: 'live_api' | 'local_index';
  scopeLabel: string;
  shows: PodcastShow[];
  episodes: PodcastEpisode[];
  error?: string;
}

export interface AdapterOptions {
  corsProxyUrl?: string;
  categoryHint?: PrimaryCategory;
  ximalayaProxyEndpoint?: string;
}

export interface PlatformAdapter {
  id: PlatformId;
  name: string;
  supportsBrowserLiveFetch: boolean;
  supportsLiveSearch: boolean;
  authRequirement: 'none' | 'developer_credentials' | 'public_page_only';
  officialDocsUrl: string;
  capabilitySummary: string;
  canHandleUrl(url: string): boolean;
  importByUrl(url: string, options?: AdapterOptions): Promise<LinkImportResult>;
  searchLive?(query: string, options?: AdapterOptions): Promise<AdapterSearchResult>;
  fetchOfficialChart?(options?: AdapterOptions): Promise<ChartEntry[]>;
  refreshPlayableUrl?(episode: PodcastEpisode, options?: AdapterOptions): Promise<string | null>;
}
