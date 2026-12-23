import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { appleAdapter } from '../adapters/appleAdapter';
import { importPodcastFromAnyUrl, ximalayaAdapter } from '../adapters/platforms';
import { generateOpmlXml, parseOpmlXml } from '../adapters/rssAdapter';
import { BUILTIN_CURATED_TOPICS } from '../data/taxonomy';
import {
  clearAllOfflineAudio,
  clearRemoteCache,
  createBackupJson,
  DEFAULT_USER_LIBRARY,
  deleteLocalAudio,
  deleteOfflineAudioBlob,
  getLocalAudioBlob,
  getOfflineAudioBlob,
  listLocalAudios,
  listOfflineAudioIds,
  loadCachedRemoteData,
  loadUserLibrary,
  parseBackupJson,
  saveCachedRemoteData,
  saveLocalAudio,
  saveOfflineAudioBlob,
  saveUserLibrary,
} from '../storage/db';
import type {
  AppTab,
  CatalogPayload,
  ChartHistoryPayload,
  ChartSnapshot,
  ChartsPayload,
  CuratedTopic,
  LocalAudioRecord,
  PodcastEpisode,
  PodcastShow,
  PrimaryCategory,
  SourceStatusItem,
  UserLibraryState,
} from '../types/podcast';
import { parseImportedChartFile } from '../utils/charts';
import { hashString } from '../utils/format';

export interface RouteState {
  tab: AppTab;
  searchOpen?: boolean;
  searchInitialQuery?: string;
  selectedTopicId?: string | null;
  selectedShowId?: string | null;
  selectedCategory?: PrimaryCategory | null;
  adminOpen?: boolean;
}

export interface SleepTimerState {
  mode: 'off' | 'minutes' | 'end_of_episode';
  endsAtMs: number | null;
}

interface ToastItem {
  id: string;
  message: string;
}

interface PodcastContextValue {
  // 数据与状态
  loading: boolean;
  refreshing: boolean;
  isOffline: boolean;
  lastUpdatedAt: string | null;
  catalog: CatalogPayload | null;
  charts: ChartsPayload | null;
  chartHistory: ChartSnapshot[];
  sources: SourceStatusItem[];
  allShows: PodcastShow[];
  allEpisodes: PodcastEpisode[];
  allTopics: CuratedTopic[];
  library: UserLibraryState;
  localAudios: LocalAudioRecord[];
  offlineAudioIds: string[];

  // 路由与返回上一级
  route: RouteState;
  canGoBack: boolean;
  navigate: (next: Partial<RouteState>, reset?: boolean) => void;
  goBack: () => void;

  // 播放器状态与控制
  currentEpisode: PodcastEpisode | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  playbackError: string | null;
  queue: PodcastEpisode[];
  fullPlayerOpen: boolean;
  sleepTimer: SleepTimerState;
  setFullPlayerOpen: (open: boolean) => void;
  playEpisode: (episode: PodcastEpisode, queueList?: PodcastEpisode[]) => Promise<void>;
  togglePlayPause: () => void;
  seekTo: (sec: number) => void;
  seekBy: (deltaSec: number) => void;
  setPlaybackRate: (rate: number) => void;
  playNext: () => void;
  playPrevious: () => void;
  addToQueue: (episode: PodcastEpisode) => void;
  removeFromQueue: (episodeId: string) => void;
  clearQueue: () => void;
  setSleepTimer: (minutes: number | 'end' | 'off') => void;

  // 个人库交互
  toggleSubscribe: (showId: string) => void;
  toggleFavorite: (episodeId: string) => void;
  toggleListenLater: (episodeId: string) => void;
  markCompleted: (episodeId: string, completed?: boolean) => void;
  addBookmark: (episode: PodcastEpisode, timeSec: number, note: string) => void;
  deleteBookmark: (bookmarkId: string) => void;
  saveEpisodeNote: (episode: PodcastEpisode, content: string) => void;
  deleteEpisodeNote: (noteId: string) => void;
  createPlaylist: (name: string, description?: string) => void;
  deletePlaylist: (playlistId: string) => void;
  toggleEpisodeInPlaylist: (playlistId: string, episodeId: string) => void;
  toggleEpisodeInTopic: (topicId: string, episodeId: string) => void;
  createCustomTopic: (title: string, subtitle: string, description: string, accentColor: string) => void;
  deleteCustomTopic: (topicId: string) => void;
  markNotInterested: (episode: PodcastEpisode, wholeShow?: boolean) => void;
  clearRecommendationSignals: () => void;
  updateCategoryOverride: (episodeId: string, category: PrimaryCategory) => void;
  toggleInterestTag: (tag: string) => void;
  addCustomCategory: (name: string) => void;
  removeCustomCategory: (name: string) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  addSearchHistory: (term: string) => void;
  clearSearchHistory: () => void;

  // 数据源、RSS、OPML、本地音频、备份与缓存
  refreshAllSources: () => Promise<void>;
  importFromUrl: (url: string, categoryHint?: PrimaryCategory) => Promise<{ ok: boolean; message: string }>;
  removeCustomFeed: (feedId: string) => void;
  toggleSourceDisabled: (sourceId: string) => void;
  importOpmlText: (xmlText: string) => Promise<{ total: number; imported: number }>;
  exportOpmlFile: () => void;
  importLocalAudioFiles: (files: FileList | File[]) => Promise<void>;
  removeLocalAudio: (audioId: string) => Promise<void>;
  downloadEpisodeForOffline: (episode: PodcastEpisode) => Promise<void>;
  removeOfflineEpisode: (episodeId: string) => Promise<void>;
  importChartHistoryFile: (fileName: string, content: string) => Promise<number>;
  exportBackupFile: () => void;
  restoreBackupText: (rawJson: string) => Promise<void>;
  clearAppCache: () => Promise<void>;
  updateCorsProxy: (url: string) => void;
  updateXimalayaConfig: (appKeyHint: string, proxyEndpoint: string) => void;
  notify: (message: string) => void;
  toasts: ToastItem[];
}

const PodcastContext = createContext<PodcastContextValue | null>(null);

export const PodcastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [charts, setCharts] = useState<ChartsPayload | null>(null);
  const [remoteHistory, setRemoteHistory] = useState<ChartHistoryPayload | null>(null);
  const [sources, setSources] = useState<SourceStatusItem[]>([]);
  const [library, setLibrary] = useState<UserLibraryState>(DEFAULT_USER_LIBRARY);
  const [localAudios, setLocalAudios] = useState<LocalAudioRecord[]>([]);
  const [offlineAudioIds, setOfflineAudioIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // 路由与历史栈（支持“返回上一级”）
  const [routeStack, setRouteStack] = useState<RouteState[]>([{ tab: 'discover' }]);
  const route = routeStack[routeStack.length - 1];

  const navigate = useCallback((next: Partial<RouteState>, reset = false) => {
    setRouteStack((prev) => {
      const current = prev[prev.length - 1];
      const merged: RouteState = reset
        ? { tab: next.tab ?? current.tab, ...next }
        : { ...current, ...next };
      if (reset) return [merged];
      return [...prev.slice(-18), merged];
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goBack = useCallback(() => {
    setRouteStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ tab: 'discover' }]));
  }, []);

  const notify = useCallback((message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // 播放器状态
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const lastSavedSecRef = useRef<number>(0);

  const [currentEpisode, setCurrentEpisode] = useState<PodcastEpisode | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [queue, setQueue] = useState<PodcastEpisode[]>([]);
  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);
  const [sleepTimer, setSleepTimerState] = useState<SleepTimerState>({ mode: 'off', endsAtMs: null });

  const libraryRef = useRef(library);
  libraryRef.current = library;

  const updateLibrary = useCallback((updater: (prev: UserLibraryState) => UserLibraryState) => {
    setLibrary((prev) => {
      const next = updater(prev);
      void saveUserLibrary(next);
      return next;
    });
  }, []);

  // 主题切换（浅色/深色/跟随系统）
  useEffect(() => {
    const applyTheme = () => {
      const pref = library.preferences.theme;
      const dark =
        pref === 'dark' ||
        (pref === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    applyTheme();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', applyTheme);
    return () => mq?.removeEventListener?.('change', applyTheme);
  }, [library.preferences.theme]);

  // 在线/离线状态监听
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // 初始加载：先读 IndexedDB 离线缓存 + 用户库，再拉取最新静态 JSON 快照
  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const [userLib, cachedRemote, localList, offIds] = await Promise.all([
        loadUserLibrary(),
        loadCachedRemoteData(),
        listLocalAudios(),
        listOfflineAudioIds(),
      ]);
      if (!active) return;

      setLibrary(userLib);
      setLocalAudios(localList);
      setOfflineAudioIds(offIds);

      if (cachedRemote) {
        if (cachedRemote.catalog) setCatalog(cachedRemote.catalog);
        if (cachedRemote.charts) setCharts(cachedRemote.charts);
        if (cachedRemote.chartHistory) setRemoteHistory(cachedRemote.chartHistory);
        if (cachedRemote.sources) setSources(cachedRemote.sources);
      }

      try {
        const [catRes, chartRes, histRes, srcRes] = await Promise.all([
          fetch('./data/catalog.json', { cache: 'no-cache' }),
          fetch('./data/charts.json', { cache: 'no-cache' }),
          fetch('./data/chart-history.json', { cache: 'no-cache' }),
          fetch('./data/sources-status.json', { cache: 'no-cache' }),
        ]);

        const nextCat = catRes.ok ? ((await catRes.json()) as CatalogPayload) : cachedRemote?.catalog || null;
        const nextCharts = chartRes.ok
          ? ((await chartRes.json()) as ChartsPayload)
          : cachedRemote?.charts || null;
        const nextHist = histRes.ok
          ? ((await histRes.json()) as ChartHistoryPayload)
          : cachedRemote?.chartHistory || null;
        const nextSrcJson = srcRes.ok
          ? ((await srcRes.json()) as { sources?: SourceStatusItem[] })
          : null;
        const nextSources = nextSrcJson?.sources || cachedRemote?.sources || [];

        if (!active) return;
        setCatalog(nextCat);
        setCharts(nextCharts);
        setRemoteHistory(nextHist);
        setSources(nextSources);

        await saveCachedRemoteData({
          catalog: nextCat,
          charts: nextCharts,
          chartHistory: nextHist,
          sources: nextSources,
          cachedAt: new Date().toISOString(),
        });
      } catch {
        // 离线时自动使用 IndexedDB 中的缓存数据
      } finally {
        if (active) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // 合并内置真实目录 + 用户导入节目 + 本地音频 + 禁用源过滤 + 分类手动覆盖
  const disabledSet = useMemo(
    () => new Set(library.preferences.disabledSourceIds),
    [library.preferences.disabledSourceIds]
  );

  const localAudioEpisodes = useMemo<PodcastEpisode[]>(() => {
    return localAudios.map((rec) => ({
      id: `local-${rec.id}`,
      platform: 'local',
      platformShowId: 'local-audio',
      episodeId: rec.id,
      showId: 'local-audio-library',
      showTitle: '本地导入音频',
      episodeTitle: rec.title,
      host: '本机文件',
      cover: '',
      description: `本地音频文件：${rec.fileName}（${(rec.sizeBytes / 1024 / 1024).toFixed(1)} MB），保存在浏览器 IndexedDB，可完全离线播放。`,
      category: library.preferences.categoryOverrides[`local-${rec.id}`] || '生活娱乐',
      subCategory: null,
      tags: ['本地音频', '离线可播'],
      publishedAt: rec.addedAt,
      durationSec: rec.durationSec,
      publicPlayCount: null,
      publicEngagementCount: null,
      rank: null,
      audioUrl: null,
      originalUrl: '',
      feedUrl: null,
      updatedAt: rec.addedAt,
      dataSource: `local://${rec.fileName}`,
      playbackStatus: 'playable',
      transcript: null,
      topicIds: [],
      cacheableAudio: false,
      localBlobId: rec.id,
    }));
  }, [localAudios, library.preferences.categoryOverrides]);

  const allShows = useMemo<PodcastShow[]>(() => {
    const map = new Map<string, PodcastShow>();
    for (const s of catalog?.shows || []) {
      if (disabledSet.has(s.id) || disabledSet.has(`source-${s.platform}`)) continue;
      map.set(s.id, s);
    }
    for (const s of library.customShows) {
      map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [catalog, library.customShows, disabledSet]);

  const allEpisodes = useMemo<PodcastEpisode[]>(() => {
    const map = new Map<string, PodcastEpisode>();
    const overrides = library.preferences.categoryOverrides;
    for (const ep of catalog?.episodes || []) {
      if (disabledSet.has(ep.showId)) continue;
      map.set(ep.id, overrides[ep.id] ? { ...ep, category: overrides[ep.id] } : ep);
    }
    for (const ep of library.customEpisodes) {
      map.set(ep.id, overrides[ep.id] ? { ...ep, category: overrides[ep.id] } : ep);
    }
    for (const ep of localAudioEpisodes) {
      map.set(ep.id, ep);
    }
    return Array.from(map.values()).sort((a, b) => {
      const ta = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const tb = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return tb - ta;
    });
  }, [catalog, library.customEpisodes, localAudioEpisodes, disabledSet, library.preferences.categoryOverrides]);

  // 合并内置 8 大「全网经典播客专题」+ 用户增删沉淀 + 自定义专题
  const allTopics = useMemo<CuratedTopic[]>(() => {
    const mapTopic = (topic: CuratedTopic): CuratedTopic => {
      const additions = library.topicEpisodeAdditions[topic.id] || [];
      const removals = new Set(library.topicEpisodeRemovals[topic.id] || []);
      const epSet = new Set<string>(additions);

      for (const ep of allEpisodes) {
        if (removals.has(ep.id)) continue;
        if (ep.topicIds.includes(topic.id)) {
          epSet.add(ep.id);
        } else if (topic.keywords.length > 0) {
          const hay = `${ep.showTitle} ${ep.episodeTitle} ${ep.tags.join(' ')}`.toLowerCase();
          if (topic.keywords.some((kw) => hay.includes(kw.toLowerCase()))) {
            epSet.add(ep.id);
          }
        }
      }
      return { ...topic, episodeIds: Array.from(epSet) };
    };

    return [
      ...BUILTIN_CURATED_TOPICS.map(mapTopic),
      ...library.customTopics.map(mapTopic),
    ];
  }, [allEpisodes, library.customTopics, library.topicEpisodeAdditions, library.topicEpisodeRemovals]);

  // 合并远程历史快照与用户导入历史榜单快照
  const chartHistory = useMemo<ChartSnapshot[]>(() => {
    const merged = [...(remoteHistory?.snapshots || []), ...library.importedSnapshots];
    return merged.sort((a, b) => b.date.localeCompare(a.date));
  }, [remoteHistory, library.importedSnapshots]);

  // ---------------- HTML Audio API 专业音频播放器核心 ----------------

  const persistProgress = useCallback(
    (episodeId: string, time: number, dur: number, forceCompleted?: boolean) => {
      if (!episodeId || !Number.isFinite(time)) return;
      const completed =
        forceCompleted ?? (dur > 30 && time >= dur - 15);
      updateLibrary((prev) => ({
        ...prev,
        progressMap: {
          ...prev.progressMap,
          [episodeId]: {
            episodeId,
            currentTime: Math.max(0, Math.floor(time)),
            duration: Math.max(0, Math.floor(dur || prev.progressMap[episodeId]?.duration || 0)),
            completed: completed || Boolean(prev.progressMap[episodeId]?.completed && forceCompleted !== false),
            updatedAt: new Date().toISOString(),
          },
        },
      }));
    },
    [updateLibrary]
  );

  const playEpisodeRef = useRef<((ep: PodcastEpisode, list?: PodcastEpisode[]) => Promise<void>) | null>(null);
  const currentEpisodeRef = useRef<PodcastEpisode | null>(null);
  currentEpisodeRef.current = currentEpisode;
  const queueRef = useRef<PodcastEpisode[]>([]);
  queueRef.current = queue;
  const sleepTimerRef = useRef<SleepTimerState>(sleepTimer);
  sleepTimerRef.current = sleepTimer;

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onPlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const onPause = () => {
      setIsPlaying(false);
      const ep = currentEpisodeRef.current;
      if (ep) persistProgress(ep.id, audio.currentTime, audio.duration || ep.durationSec || 0);
    };
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      const ep = currentEpisodeRef.current;
      if (ep) {
        const saved = libraryRef.current.progressMap[ep.id];
        if (saved && !saved.completed && saved.currentTime > 5 && saved.currentTime < (audio.duration || Infinity) - 10) {
          audio.currentTime = saved.currentTime;
          setCurrentTime(saved.currentTime);
        }
      }
    };
    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      const ep = currentEpisodeRef.current;
      if (ep && Math.abs(audio.currentTime - lastSavedSecRef.current) >= 4) {
        lastSavedSecRef.current = audio.currentTime;
        persistProgress(ep.id, audio.currentTime, audio.duration || ep.durationSec || 0);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      const ep = currentEpisodeRef.current;
      if (ep) {
        persistProgress(ep.id, audio.duration || ep.durationSec || 0, audio.duration || ep.durationSec || 0, true);
      }
      if (sleepTimerRef.current.mode === 'end_of_episode') {
        setSleepTimerState({ mode: 'off', endsAtMs: null });
        notify('本集已播完，定时关闭生效');
        return;
      }
      // 自动连续播放队列下一集
      const q = queueRef.current;
      if (ep && q.length > 0) {
        const idx = q.findIndex((item) => item.id === ep.id);
        const nextEp = idx >= 0 && idx + 1 < q.length ? q[idx + 1] : null;
        if (nextEp && playEpisodeRef.current) {
          void playEpisodeRef.current(nextEp, q);
        }
      }
    };
    const onError = async () => {
      setIsPlaying(false);
      setIsBuffering(false);
      const ep = currentEpisodeRef.current;
      if (!ep) return;
      // 若为喜马拉雅音频且失败，尝试按规则刷新时效播放地址一次
      if (ep.platform === 'ximalaya' && ep.audioUrl && audio.dataset.retried !== '1') {
        audio.dataset.retried = '1';
        const refreshed = await ximalayaAdapter.refreshPlayableUrl?.(ep, {
          corsProxyUrl: libraryRef.current.preferences.corsProxyUrl,
          ximalayaProxyEndpoint: libraryRef.current.preferences.ximalayaConfigNote.proxyEndpoint,
        });
        if (refreshed) {
          audio.src = refreshed;
          audio.play().catch(() => {});
          return;
        }
      }
      setPlaybackError('音频加载失败（源站可能限制防盗链、链接已过期或处于离线状态），请点击前往原平台收听。');
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      if (activeObjectUrlRef.current) URL.revokeObjectURL(activeObjectUrlRef.current);
    };
  }, [notify, persistProgress]);

  // 定时关闭倒计时
  useEffect(() => {
    if (sleepTimer.mode !== 'minutes' || !sleepTimer.endsAtMs) return;
    const timer = window.setInterval(() => {
      if (sleepTimer.endsAtMs && Date.now() >= sleepTimer.endsAtMs) {
        audioRef.current?.pause();
        setSleepTimerState({ mode: 'off', endsAtMs: null });
        notify('定时关闭已生效，播放已暂停');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepTimer, notify]);

  const playEpisode = useCallback(
    async (episode: PodcastEpisode, queueList?: PodcastEpisode[]) => {
      const audio = audioRef.current;
      if (!audio) return;

      setPlaybackError(null);
      setCurrentEpisode(episode);
      setCurrentTime(libraryRef.current.progressMap[episode.id]?.currentTime || 0);
      setDuration(episode.durationSec || 0);
      lastSavedSecRef.current = 0;

      if (queueList && queueList.length > 0) {
        setQueue(queueList);
      } else {
        setQueue((prev) => (prev.some((x) => x.id === episode.id) ? prev : [episode, ...prev.slice(0, 49)]));
      }

      // 记录播放历史
      updateLibrary((prev) => ({
        ...prev,
        historyEpisodeIds: [episode.id, ...prev.historyEpisodeIds.filter((id) => id !== episode.id)].slice(
          0,
          200
        ),
      }));

      // 优先检查本地导入音频或已缓存离线音频 Blob
      let playableSrc: string | null = null;
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }

      if (episode.localBlobId) {
        const blob = await getLocalAudioBlob(episode.localBlobId);
        if (blob) {
          playableSrc = URL.createObjectURL(blob);
          activeObjectUrlRef.current = playableSrc;
        }
      } else {
        const offlineBlob = await getOfflineAudioBlob(episode.id);
        if (offlineBlob) {
          playableSrc = URL.createObjectURL(offlineBlob);
          activeObjectUrlRef.current = playableSrc;
        } else if (episode.audioUrl) {
          playableSrc = episode.audioUrl;
        }
      }

      if (!playableSrc) {
        audio.pause();
        audio.removeAttribute('src');
        setIsPlaying(false);
        setPlaybackError('该节目未提供可站内直连播放的公开音频流，已为你保留原平台收听入口。');
        setFullPlayerOpen(true);
        return;
      }

      audio.dataset.retried = '0';
      audio.src = playableSrc;
      audio.playbackRate = libraryRef.current.preferences.playbackRate || 1;
      setIsBuffering(true);

      // Media Session API 锁屏与耳机控制
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: episode.episodeTitle,
            artist: episode.host,
            album: episode.showTitle,
            artwork: episode.cover ? [{ src: episode.cover, sizes: '512x512', type: 'image/jpeg' }] : [],
          });
        } catch {
          // ignore
        }
      }

      try {
        await audio.play();
      } catch {
        setIsBuffering(false);
        setPlaybackError('浏览器阻止了自动播放或音频源暂时不可用，请点击播放键重试或前往原平台收听。');
      }
    },
    [updateLibrary]
  );

  playEpisodeRef.current = playEpisode;

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentEpisode) return;
    if (!audio.src) {
      void playEpisode(currentEpisode);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => {
        setPlaybackError('音频暂时无法播放，请重试或前往原平台收听。');
      });
    } else {
      audio.pause();
    }
  }, [currentEpisode, playEpisode]);

  const seekTo = useCallback((sec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(sec, audio.duration || duration || sec));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const seekBy = useCallback(
    (deltaSec: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      seekTo(audio.currentTime + deltaSec);
    },
    [seekTo]
  );

  const setPlaybackRate = useCallback(
    (rate: number) => {
      const clamped = Math.max(0.5, Math.min(3, rate));
      if (audioRef.current) audioRef.current.playbackRate = clamped;
      updateLibrary((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, playbackRate: clamped },
      }));
    },
    [updateLibrary]
  );

  const playNext = useCallback(() => {
    if (!currentEpisode || queue.length === 0) return;
    const idx = queue.findIndex((x) => x.id === currentEpisode.id);
    if (idx >= 0 && idx + 1 < queue.length) {
      void playEpisode(queue[idx + 1], queue);
    } else {
      notify('已经是播放队列最后一集');
    }
  }, [currentEpisode, queue, playEpisode, notify]);

  const playPrevious = useCallback(() => {
    if (!currentEpisode || queue.length === 0) return;
    const idx = queue.findIndex((x) => x.id === currentEpisode.id);
    if (idx > 0) {
      void playEpisode(queue[idx - 1], queue);
    } else {
      seekTo(0);
    }
  }, [currentEpisode, queue, playEpisode, seekTo]);

  // 绑定 Media Session 动作回调
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeHandler = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        // 某些浏览器不支持部分 action
      }
    };
    safeHandler('play', () => audioRef.current?.play().catch(() => {}));
    safeHandler('pause', () => audioRef.current?.pause());
    safeHandler('seekbackward', () => seekBy(-15));
    safeHandler('seekforward', () => seekBy(30));
    safeHandler('previoustrack', () => playPrevious());
    safeHandler('nexttrack', () => playNext());
    safeHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') seekTo(details.seekTime);
    });
  }, [seekBy, seekTo, playNext, playPrevious]);

  const addToQueue = useCallback(
    (episode: PodcastEpisode) => {
      setQueue((prev) => (prev.some((e) => e.id === episode.id) ? prev : [...prev, episode]));
      notify(`已加入播放队列：《${episode.episodeTitle.slice(0, 18)}》`);
    },
    [notify]
  );

  const removeFromQueue = useCallback((episodeId: string) => {
    setQueue((prev) => prev.filter((e) => e.id !== episodeId));
  }, []);

  const clearQueue = useCallback(() => {
    setQueue((prev) => (currentEpisode ? prev.filter((e) => e.id === currentEpisode.id) : []));
    notify('已清空待播队列');
  }, [currentEpisode, notify]);

  const setSleepTimer = useCallback(
    (val: number | 'end' | 'off') => {
      if (val === 'off') {
        setSleepTimerState({ mode: 'off', endsAtMs: null });
        notify('已取消定时关闭');
      } else if (val === 'end') {
        setSleepTimerState({ mode: 'end_of_episode', endsAtMs: null });
        notify('已设置：播完当前单集后关闭');
      } else {
        setSleepTimerState({ mode: 'minutes', endsAtMs: Date.now() + val * 60000 });
        notify(`已设置：${val} 分钟后暂停播放`);
      }
    },
    [notify]
  );

  // ---------------- 个人播客库操作 ----------------

  const toggleSubscribe = useCallback(
    (showId: string) => {
      const exists = libraryRef.current.subscribedShowIds.includes(showId);
      updateLibrary((prev) => ({
        ...prev,
        subscribedShowIds: exists
          ? prev.subscribedShowIds.filter((id) => id !== showId)
          : [showId, ...prev.subscribedShowIds],
      }));
      notify(exists ? '已取消订阅' : '已加入我的订阅');
    },
    [updateLibrary, notify]
  );

  const toggleFavorite = useCallback(
    (episodeId: string) => {
      const exists = libraryRef.current.favoriteEpisodeIds.includes(episodeId);
      updateLibrary((prev) => ({
        ...prev,
        favoriteEpisodeIds: exists
          ? prev.favoriteEpisodeIds.filter((id) => id !== episodeId)
          : [episodeId, ...prev.favoriteEpisodeIds],
      }));
      notify(exists ? '已取消收藏' : '已收藏该单集');
    },
    [updateLibrary, notify]
  );

  const toggleListenLater = useCallback(
    (episodeId: string) => {
      const exists = libraryRef.current.listenLaterIds.includes(episodeId);
      updateLibrary((prev) => ({
        ...prev,
        listenLaterIds: exists
          ? prev.listenLaterIds.filter((id) => id !== episodeId)
          : [episodeId, ...prev.listenLaterIds],
      }));
      notify(exists ? '已移出稍后收听' : '已加入稍后收听');
    },
    [updateLibrary, notify]
  );

  const markCompleted = useCallback(
    (episodeId: string, completed = true) => {
      updateLibrary((prev) => {
        const cur = prev.progressMap[episodeId];
        return {
          ...prev,
          progressMap: {
            ...prev.progressMap,
            [episodeId]: {
              episodeId,
              currentTime: completed ? cur?.duration || 0 : cur?.currentTime || 0,
              duration: cur?.duration || 0,
              completed,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
      notify(completed ? '已标记为听完' : '已取消听完标记');
    },
    [updateLibrary, notify]
  );

  const addBookmark = useCallback(
    (episode: PodcastEpisode, timeSec: number, note: string) => {
      const bm = {
        id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        episodeId: episode.id,
        episodeTitle: episode.episodeTitle,
        showTitle: episode.showTitle,
        timeSec: Math.max(0, Math.floor(timeSec)),
        note: note.trim() || '精彩片段书签',
        createdAt: new Date().toISOString(),
      };
      updateLibrary((prev) => ({ ...prev, bookmarks: [bm, ...prev.bookmarks] }));
      notify('已保存时间戳书签');
    },
    [updateLibrary, notify]
  );

  const deleteBookmark = useCallback(
    (bookmarkId: string) => {
      updateLibrary((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.filter((b) => b.id !== bookmarkId),
      }));
    },
    [updateLibrary]
  );

  const saveEpisodeNote = useCallback(
    (episode: PodcastEpisode, content: string) => {
      const trimmed = content.trim();
      if (!trimmed) return;
      updateLibrary((prev) => {
        const existing = prev.notes.find((n) => n.episodeId === episode.id);
        const now = new Date().toISOString();
        if (existing) {
          return {
            ...prev,
            notes: prev.notes.map((n) =>
              n.id === existing.id ? { ...n, content: trimmed, updatedAt: now } : n
            ),
          };
        }
        return {
          ...prev,
          notes: [
            {
              id: `note-${Date.now()}`,
              episodeId: episode.id,
              episodeTitle: episode.episodeTitle,
              showTitle: episode.showTitle,
              content: trimmed,
              updatedAt: now,
            },
            ...prev.notes,
          ],
        };
      });
      notify('已保存收听笔记');
    },
    [updateLibrary, notify]
  );

  const deleteEpisodeNote = useCallback(
    (noteId: string) => {
      updateLibrary((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== noteId) }));
    },
    [updateLibrary]
  );

  const createPlaylist = useCallback(
    (name: string, description = '') => {
      const clean = name.trim();
      if (!clean) return;
      updateLibrary((prev) => ({
        ...prev,
        playlists: [
          {
            id: `pl-${Date.now()}`,
            name: clean,
            description: description.trim(),
            episodeIds: [],
            createdAt: new Date().toISOString(),
          },
          ...prev.playlists,
        ],
      }));
      notify(`已创建播放列表「${clean}」`);
    },
    [updateLibrary, notify]
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      updateLibrary((prev) => ({
        ...prev,
        playlists: prev.playlists.filter((p) => p.id !== playlistId),
      }));
      notify('已删除播放列表');
    },
    [updateLibrary, notify]
  );

  const toggleEpisodeInPlaylist = useCallback(
    (playlistId: string, episodeId: string) => {
      updateLibrary((prev) => ({
        ...prev,
        playlists: prev.playlists.map((p) => {
          if (p.id !== playlistId) return p;
          const exists = p.episodeIds.includes(episodeId);
          return {
            ...p,
            episodeIds: exists ? p.episodeIds.filter((x) => x !== episodeId) : [episodeId, ...p.episodeIds],
          };
        }),
      }));
      notify('已更新播放列表');
    },
    [updateLibrary, notify]
  );

  const toggleEpisodeInTopic = useCallback(
    (topicId: string, episodeId: string) => {
      const topic = allTopics.find((t) => t.id === topicId);
      const currentlyIn = topic?.episodeIds.includes(episodeId);
      updateLibrary((prev) => {
        const adds = new Set(prev.topicEpisodeAdditions[topicId] || []);
        const rems = new Set(prev.topicEpisodeRemovals[topicId] || []);
        if (currentlyIn) {
          adds.delete(episodeId);
          rems.add(episodeId);
        } else {
          rems.delete(episodeId);
          adds.add(episodeId);
        }
        return {
          ...prev,
          topicEpisodeAdditions: { ...prev.topicEpisodeAdditions, [topicId]: Array.from(adds) },
          topicEpisodeRemovals: { ...prev.topicEpisodeRemovals, [topicId]: Array.from(rems) },
        };
      });
      notify(currentlyIn ? '已从专题移除该单集' : '已收录到经典专题');
    },
    [allTopics, updateLibrary, notify]
  );

  const createCustomTopic = useCallback(
    (title: string, subtitle: string, description: string, accentColor: string) => {
      const clean = title.trim();
      if (!clean) return;
      const newTopic: CuratedTopic = {
        id: `topic-${hashString(`${clean}-${Date.now()}`)}`,
        title: clean,
        subtitle: subtitle.trim() || '我的私人播客精选专题',
        description: description.trim() || '长期沉淀值得反复回听的播客单集。',
        accentColor: accentColor || '#C8552D',
        coverEmoji: clean.slice(0, 1),
        keywords: [],
        episodeIds: [],
        isBuiltin: false,
        updatedAt: new Date().toISOString(),
      };
      updateLibrary((prev) => ({
        ...prev,
        customTopics: [newTopic, ...prev.customTopics],
      }));
      notify(`已新建专题「${clean}」`);
    },
    [updateLibrary, notify]
  );

  const deleteCustomTopic = useCallback(
    (topicId: string) => {
      updateLibrary((prev) => ({
        ...prev,
        customTopics: prev.customTopics.filter((t) => t.id !== topicId),
      }));
      notify('已删除自定义专题');
    },
    [updateLibrary, notify]
  );

  const markNotInterested = useCallback(
    (episode: PodcastEpisode, wholeShow = false) => {
      updateLibrary((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          dislikedEpisodeIds: Array.from(new Set([...prev.preferences.dislikedEpisodeIds, episode.id])),
          dislikedShowIds: wholeShow
            ? Array.from(new Set([...prev.preferences.dislikedShowIds, episode.showId]))
            : prev.preferences.dislikedShowIds,
        },
      }));
      notify(wholeShow ? `已减少推荐《${episode.showTitle}》` : '已标记不感兴趣，将优化你的推荐');
    },
    [updateLibrary, notify]
  );

  const clearRecommendationSignals = useCallback(() => {
    updateLibrary((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        dislikedEpisodeIds: [],
        dislikedShowIds: [],
      },
    }));
    notify('已重置“不感兴趣”屏蔽记录');
  }, [updateLibrary, notify]);

  const updateCategoryOverride = useCallback(
    (episodeId: string, category: PrimaryCategory) => {
      updateLibrary((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          categoryOverrides: { ...prev.preferences.categoryOverrides, [episodeId]: category },
        },
      }));
      notify(`已将分类修改为「${category}」`);
    },
    [updateLibrary, notify]
  );

  const toggleInterestTag = useCallback(
    (tag: string) => {
      updateLibrary((prev) => {
        const exists = prev.preferences.interestTags.includes(tag);
        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            interestTags: exists
              ? prev.preferences.interestTags.filter((t) => t !== tag)
              : [...prev.preferences.interestTags, tag],
          },
        };
      });
    },
    [updateLibrary]
  );

  const addCustomCategory = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      updateLibrary((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          customCategories: Array.from(new Set([...prev.preferences.customCategories, clean])),
        },
      }));
      notify(`已添加自定义分类「${clean}」`);
    },
    [updateLibrary, notify]
  );

  const removeCustomCategory = useCallback(
    (name: string) => {
      updateLibrary((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          customCategories: prev.preferences.customCategories.filter((c) => c !== name),
        },
      }));
    },
    [updateLibrary]
  );

  const setTheme = useCallback(
    (theme: 'light' | 'dark' | 'system') => {
      updateLibrary((prev) => ({ ...prev, preferences: { ...prev.preferences, theme } }));
    },
    [updateLibrary]
  );

  const addSearchHistory = useCallback(
    (term: string) => {
      const clean = term.trim();
      if (!clean) return;
      updateLibrary((prev) => ({
        ...prev,
        searchHistory: [clean, ...prev.searchHistory.filter((x) => x !== clean)].slice(0, 16),
      }));
    },
    [updateLibrary]
  );

  const clearSearchHistory = useCallback(() => {
    updateLibrary((prev) => ({ ...prev, searchHistory: [] }));
  }, [updateLibrary]);

  // ---------------- 数据源刷新、RSS/OPML 导入、本地音频与备份 ----------------

  const importFromUrl = useCallback(
    async (url: string, categoryHint?: PrimaryCategory) => {
      const res = await importPodcastFromAnyUrl(url, {
        corsProxyUrl: libraryRef.current.preferences.corsProxyUrl,
        categoryHint,
      });
      if (!res.success) {
        notify(res.message);
        return { ok: false, message: res.message };
      }

      const nowIso = new Date().toISOString();
      updateLibrary((prev) => {
        const nextShows = res.show
          ? [res.show, ...prev.customShows.filter((s) => s.id !== res.show!.id)]
          : prev.customShows;
        const epMap = new Map(prev.customEpisodes.map((e) => [e.id, e]));
        for (const ep of res.episodes) epMap.set(ep.id, ep);

        const feedUrl = res.show?.feedUrl || url.trim();
        const feedId = `feed-${hashString(feedUrl)}`;
        const nextFeeds = [
          {
            id: feedId,
            name: res.show?.title || url.trim(),
            feedUrl,
            platform: res.platform,
            category: res.show?.category || categoryHint || '社会观察',
            enabled: true,
            addedAt: nowIso,
            lastSyncedAt: nowIso,
            lastError: res.usedFallback ? '受限源，已保存原平台入口' : null,
            itemCount: res.episodes.length,
          },
          ...prev.customFeeds.filter((f) => f.id !== feedId),
        ];

        const nextSubscribed =
          res.show && !prev.subscribedShowIds.includes(res.show.id)
            ? [res.show.id, ...prev.subscribedShowIds]
            : prev.subscribedShowIds;

        return {
          ...prev,
          customShows: nextShows,
          customEpisodes: Array.from(epMap.values()),
          customFeeds: nextFeeds,
          subscribedShowIds: nextSubscribed,
        };
      });

      notify(res.message);
      return { ok: true, message: res.message };
    },
    [updateLibrary, notify]
  );

  const refreshAllSources = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    let refreshedCharts = charts;
    let refreshedHistory = remoteHistory;
    let updatedCount = 0;

    try {
      // 1. 实时刷新 Apple Podcasts 中国区官方榜（浏览器直连）
      try {
        const liveApple = await appleAdapter.fetchOfficialChart?.();
        if (liveApple && liveApple.length > 0) {
          updatedCount += liveApple.length;
          refreshedCharts = {
            ...(charts || {
              updatedAt: nowIso,
              date: todayStr,
              appleOfficialTop: [],
              siteRecommended: [],
              calculationNote: '',
              platformNotice: {},
            }),
            updatedAt: nowIso,
            date: todayStr,
            appleOfficialTop: liveApple,
          };
          setCharts(refreshedCharts);

          // 保存当日实时快照
          const prevSnaps = (remoteHistory?.snapshots || []).filter(
            (s) => !(s.date === todayStr && s.chartType === 'apple_official')
          );
          const nextSnap: ChartSnapshot = {
            date: todayStr,
            platform: 'apple',
            chartType: 'apple_official',
            chartName: 'Apple Podcasts 中国区官方播客总榜',
            source: 'https://itunes.apple.com/cn/rss/toppodcasts/limit=50/json',
            entries: liveApple.map((e) => ({
              rank: e.rank,
              showId: e.showId,
              showTitle: e.showTitle,
              host: e.host,
              platform: 'apple',
              category: String(e.category),
              originalUrl: e.originalUrl,
            })),
          };
          refreshedHistory = { updatedAt: nowIso, snapshots: [nextSnap, ...prevSnaps] };
          setRemoteHistory(refreshedHistory);
        }
      } catch {
        // Apple 失败时降级保留缓存
      }

      // 2. 刷新用户启用的自定义 RSS 源
      const enabledFeeds = libraryRef.current.customFeeds.filter((f) => f.enabled);
      for (const feed of enabledFeeds) {
        const res = await importPodcastFromAnyUrl(feed.feedUrl, {
          corsProxyUrl: libraryRef.current.preferences.corsProxyUrl,
          categoryHint: feed.category,
        });
        if (res.success && res.episodes.length > 0) {
          updatedCount += res.episodes.length;
          updateLibrary((prev) => {
            const epMap = new Map(prev.customEpisodes.map((e) => [e.id, e]));
            for (const ep of res.episodes) epMap.set(ep.id, ep);
            return {
              ...prev,
              customEpisodes: Array.from(epMap.values()),
              customFeeds: prev.customFeeds.map((f) =>
                f.id === feed.id
                  ? { ...f, lastSyncedAt: nowIso, lastError: null, itemCount: res.episodes.length }
                  : f
              ),
            };
          });
        } else {
          updateLibrary((prev) => ({
            ...prev,
            customFeeds: prev.customFeeds.map((f) =>
              f.id === feed.id ? { ...f, lastSyncedAt: nowIso, lastError: res.message } : f
            ),
          }));
        }
      }

      await saveCachedRemoteData({
        catalog,
        charts: refreshedCharts,
        chartHistory: refreshedHistory,
        sources,
        cachedAt: nowIso,
      });

      notify(
        updatedCount > 0
          ? `数据刷新完成，已同步 ${updatedCount} 条实时榜单与订阅条目`
          : '刷新完成（部分源受网络或跨域限制，已安全保留现有缓存）'
      );
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, charts, remoteHistory, catalog, sources, updateLibrary, notify]);

  const removeCustomFeed = useCallback(
    (feedId: string) => {
      updateLibrary((prev) => ({
        ...prev,
        customFeeds: prev.customFeeds.filter((f) => f.id !== feedId),
      }));
      notify('已移除自定义订阅源');
    },
    [updateLibrary, notify]
  );

  const toggleSourceDisabled = useCallback(
    (sourceId: string) => {
      updateLibrary((prev) => {
        const exists = prev.preferences.disabledSourceIds.includes(sourceId);
        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            disabledSourceIds: exists
              ? prev.preferences.disabledSourceIds.filter((id) => id !== sourceId)
              : [...prev.preferences.disabledSourceIds, sourceId],
          },
        };
      });
    },
    [updateLibrary]
  );

  const importOpmlText = useCallback(
    async (xmlText: string) => {
      const items = parseOpmlXml(xmlText);
      let imported = 0;
      for (const item of items.slice(0, 20)) {
        const r = await importFromUrl(item.xmlUrl);
        if (r.ok) imported++;
      }
      notify(`OPML 解析完成：发现 ${items.length} 个订阅源，成功导入 ${imported} 个`);
      return { total: items.length, imported };
    },
    [importFromUrl, notify]
  );

  const exportOpmlFile = useCallback(() => {
    const subscribedShows = allShows.filter((s) => library.subscribedShowIds.includes(s.id));
    const targetShows = subscribedShows.length > 0 ? subscribedShows : allShows.filter((s) => s.feedUrl);
    const xml = generateOpmlXml(targetShows, library.customFeeds);
    const blob = new Blob([xml], { type: 'text/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `podcast-hub-subscriptions-${new Date().toISOString().slice(0, 10)}.opml`;
    a.click();
    URL.revokeObjectURL(url);
    notify('已导出标准 OPML 2.0 订阅文件');
  }, [allShows, library.subscribedShowIds, library.customFeeds, notify]);

  const importLocalAudioFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      let okCount = 0;
      for (const file of list) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(file.name)) {
          continue;
        }
        const record: LocalAudioRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          title: file.name.replace(/\.[^.]+$/, ''),
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          durationSec: null,
          addedAt: new Date().toISOString(),
          blob: file,
        };
        await saveLocalAudio(record);
        okCount++;
      }
      setLocalAudios(await listLocalAudios());
      notify(okCount > 0 ? `成功导入 ${okCount} 个本地音频文件（支持离线播放）` : '未检测到有效音频文件');
    },
    [notify]
  );

  const removeLocalAudio = useCallback(
    async (audioId: string) => {
      await deleteLocalAudio(audioId);
      setLocalAudios(await listLocalAudios());
      notify('已删除本地音频');
    },
    [notify]
  );

  const downloadEpisodeForOffline = useCallback(
    async (episode: PodcastEpisode) => {
      if (!episode.cacheableAudio || !episode.audioUrl) {
        notify('该平台音频未明确开放离线缓存权限，请在线收听或前往原平台。');
        return;
      }
      notify(`正在缓存《${episode.episodeTitle.slice(0, 16)}》到本地离线库…`);
      try {
        const res = await fetch(episode.audioUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        await saveOfflineAudioBlob({
          episodeId: episode.id,
          sizeBytes: blob.size,
          cachedAt: new Date().toISOString(),
          mimeType: blob.type || 'audio/mpeg',
          blob,
        });
        setOfflineAudioIds(await listOfflineAudioIds());
        notify('离线音频缓存完成，断网也能播放');
      } catch {
        notify('音频源站未开启跨域下载权限，暂仅支持在线流式播放');
      }
    },
    [notify]
  );

  const removeOfflineEpisode = useCallback(
    async (episodeId: string) => {
      await deleteOfflineAudioBlob(episodeId);
      setOfflineAudioIds(await listOfflineAudioIds());
      notify('已清除该单集的离线缓存');
    },
    [notify]
  );

  const importChartHistoryFile = useCallback(
    async (fileName: string, content: string) => {
      const parsed = parseImportedChartFile(fileName, content);
      updateLibrary((prev) => ({
        ...prev,
        importedSnapshots: [...parsed, ...prev.importedSnapshots],
      }));
      notify(`成功导入 ${parsed.length} 份历史榜单快照`);
      return parsed.length;
    },
    [updateLibrary, notify]
  );

  const exportBackupFile = useCallback(() => {
    const json = createBackupJson(library);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `podcast-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('已导出完整 JSON 个人数据备份');
  }, [library, notify]);

  const restoreBackupText = useCallback(
    async (rawJson: string) => {
      const restored = parseBackupJson(rawJson);
      setLibrary(restored);
      await saveUserLibrary(restored);
      notify('个人数据已从备份成功恢复');
    },
    [notify]
  );

  const clearAppCache = useCallback(async () => {
    await Promise.all([clearRemoteCache(), clearAllOfflineAudio()]);
    setOfflineAudioIds([]);
    notify('已清除网络缓存与离线音频缓存（你的订阅、收藏、笔记与书签保持完好）');
  }, [notify]);

  const updateCorsProxy = useCallback(
    (url: string) => {
      updateLibrary((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, corsProxyUrl: url.trim() },
      }));
      notify('已保存 CORS 代理设置');
    },
    [updateLibrary, notify]
  );

  const updateXimalayaConfig = useCallback(
    (appKeyHint: string, proxyEndpoint: string) => {
      updateLibrary((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          ximalayaConfigNote: {
            appKeyHint: appKeyHint.trim(),
            proxyEndpoint: proxyEndpoint.trim(),
          },
        },
      }));
      notify('已保存喜马拉雅开放平台代理端点说明（不含密钥）');
    },
    [updateLibrary, notify]
  );

  const value: PodcastContextValue = {
    loading,
    refreshing,
    isOffline,
    lastUpdatedAt: charts?.updatedAt || catalog?.updatedAt || null,
    catalog,
    charts,
    chartHistory,
    sources,
    allShows,
    allEpisodes,
    allTopics,
    library,
    localAudios,
    offlineAudioIds,
    route,
    canGoBack: routeStack.length > 1,
    navigate,
    goBack,
    currentEpisode,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    playbackRate: library.preferences.playbackRate || 1,
    playbackError,
    queue,
    fullPlayerOpen,
    sleepTimer,
    setFullPlayerOpen,
    playEpisode,
    togglePlayPause,
    seekTo,
    seekBy,
    setPlaybackRate,
    playNext,
    playPrevious,
    addToQueue,
    removeFromQueue,
    clearQueue,
    setSleepTimer,
    toggleSubscribe,
    toggleFavorite,
    toggleListenLater,
    markCompleted,
    addBookmark,
    deleteBookmark,
    saveEpisodeNote,
    deleteEpisodeNote,
    createPlaylist,
    deletePlaylist,
    toggleEpisodeInPlaylist,
    toggleEpisodeInTopic,
    createCustomTopic,
    deleteCustomTopic,
    markNotInterested,
    clearRecommendationSignals,
    updateCategoryOverride,
    toggleInterestTag,
    addCustomCategory,
    removeCustomCategory,
    setTheme,
    addSearchHistory,
    clearSearchHistory,
    refreshAllSources,
    importFromUrl,
    removeCustomFeed,
    toggleSourceDisabled,
    importOpmlText,
    exportOpmlFile,
    importLocalAudioFiles,
    removeLocalAudio,
    downloadEpisodeForOffline,
    removeOfflineEpisode,
    importChartHistoryFile,
    exportBackupFile,
    restoreBackupText,
    clearAppCache,
    updateCorsProxy,
    updateXimalayaConfig,
    notify,
    toasts,
  };

  return <PodcastContext.Provider value={value}>{children}</PodcastContext.Provider>;
};

export function usePodcast(): PodcastContextValue {
  const ctx = useContext(PodcastContext);
  if (!ctx) throw new Error('usePodcast must be used inside PodcastProvider');
  return ctx;
}
