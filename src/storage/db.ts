import type {
  CatalogPayload,
  ChartHistoryPayload,
  ChartsPayload,
  LocalAudioRecord,
  SourceStatusItem,
  UserLibraryState,
} from '../types/podcast';

const DB_NAME = 'podcast-hub-db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_LOCAL_AUDIO = 'local_audio';
const STORE_OFFLINE_AUDIO = 'offline_audio';

export const DEFAULT_USER_LIBRARY: UserLibraryState = {
  subscribedShowIds: [],
  favoriteEpisodeIds: [],
  listenLaterIds: [],
  historyEpisodeIds: [],
  progressMap: {},
  bookmarks: [],
  notes: [],
  playlists: [
    {
      id: 'pl-commute',
      name: '通勤精听清单',
      description: '适合地铁、散步或运动时收听的个人精选单集',
      episodeIds: [],
      createdAt: new Date().toISOString(),
    },
  ],
  customTopics: [],
  topicEpisodeAdditions: {},
  topicEpisodeRemovals: {},
  customFeeds: [],
  customShows: [],
  customEpisodes: [],
  importedSnapshots: [],
  searchHistory: [],
  preferences: {
    theme: 'system',
    interestTags: ['人工智能', '商业财经', '中国历史'],
    dislikedEpisodeIds: [],
    dislikedShowIds: [],
    customCategories: [],
    categoryOverrides: {},
    disabledSourceIds: [],
    corsProxyUrl: '',
    playbackRate: 1,
    ximalayaConfigNote: {
      appKeyHint: '',
      proxyEndpoint: '',
    },
  },
};

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_LOCAL_AUDIO)) {
        db.createObjectStore(STORE_LOCAL_AUDIO, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_OFFLINE_AUDIO)) {
        db.createObjectStore(STORE_OFFLINE_AUDIO, { keyPath: 'episodeId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('无法打开本地 IndexedDB'));
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  if (!hasIndexedDB()) {
    try {
      const raw = localStorage.getItem(`ph:${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  try {
    const db = await openDatabase();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  if (!hasIndexedDB()) {
    try {
      localStorage.setItem(`ph:${key}`, JSON.stringify(value));
    } catch {
      // ignore quota error
    }
    return;
  }
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function kvDelete(key: string): Promise<void> {
  if (!hasIndexedDB()) {
    localStorage.removeItem(`ph:${key}`);
    return;
  }
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function mergeWithDefaultLibrary(partial?: Partial<UserLibraryState> | null): UserLibraryState {
  if (!partial) return structuredClone(DEFAULT_USER_LIBRARY);
  return {
    ...DEFAULT_USER_LIBRARY,
    ...partial,
    preferences: {
      ...DEFAULT_USER_LIBRARY.preferences,
      ...(partial.preferences || {}),
      ximalayaConfigNote: {
        ...DEFAULT_USER_LIBRARY.preferences.ximalayaConfigNote,
        ...(partial.preferences?.ximalayaConfigNote || {}),
      },
    },
  };
}

export async function loadUserLibrary(): Promise<UserLibraryState> {
  const saved = await kvGet<Partial<UserLibraryState>>('user_library');
  return mergeWithDefaultLibrary(saved);
}

export async function saveUserLibrary(state: UserLibraryState): Promise<void> {
  await kvSet('user_library', state);
}

export interface CachedRemoteData {
  catalog: CatalogPayload | null;
  charts: ChartsPayload | null;
  chartHistory: ChartHistoryPayload | null;
  sources: SourceStatusItem[];
  cachedAt: string;
}

export async function loadCachedRemoteData(): Promise<CachedRemoteData | null> {
  return kvGet<CachedRemoteData>('remote_cache');
}

export async function saveCachedRemoteData(data: CachedRemoteData): Promise<void> {
  await kvSet('remote_cache', data);
}

export async function clearRemoteCache(): Promise<void> {
  await kvDelete('remote_cache');
}

// ---------------- 本地导入音频存储（离线可用） ----------------

export async function listLocalAudios(): Promise<LocalAudioRecord[]> {
  if (!hasIndexedDB()) return [];
  try {
    const db = await openDatabase();
    return await new Promise<LocalAudioRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_LOCAL_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_LOCAL_AUDIO).getAll();
      req.onsuccess = () => resolve((req.result as LocalAudioRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveLocalAudio(record: LocalAudioRecord): Promise<void> {
  if (!hasIndexedDB()) {
    throw new Error('当前浏览器不支持 IndexedDB，无法保存本地音频文件。');
  }
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_LOCAL_AUDIO, 'readwrite');
    tx.objectStore(STORE_LOCAL_AUDIO).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLocalAudioBlob(id: string): Promise<Blob | null> {
  if (!hasIndexedDB()) return null;
  try {
    const db = await openDatabase();
    const rec = await new Promise<LocalAudioRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_LOCAL_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_LOCAL_AUDIO).get(id);
      req.onsuccess = () => resolve(req.result as LocalAudioRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    return rec?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deleteLocalAudio(id: string): Promise<void> {
  if (!hasIndexedDB()) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_LOCAL_AUDIO, 'readwrite');
    tx.objectStore(STORE_LOCAL_AUDIO).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------------- 允许缓存的公开音频离线下载（仅用户显式触发） ----------------

export interface OfflineAudioEntry {
  episodeId: string;
  sizeBytes: number;
  cachedAt: string;
  mimeType: string;
  blob: Blob;
}

export async function listOfflineAudioIds(): Promise<string[]> {
  if (!hasIndexedDB()) return [];
  try {
    const db = await openDatabase();
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(STORE_OFFLINE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_OFFLINE_AUDIO).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveOfflineAudioBlob(entry: OfflineAudioEntry): Promise<void> {
  if (!hasIndexedDB()) throw new Error('IndexedDB 不可用');
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OFFLINE_AUDIO, 'readwrite');
    tx.objectStore(STORE_OFFLINE_AUDIO).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getOfflineAudioBlob(episodeId: string): Promise<Blob | null> {
  if (!hasIndexedDB()) return null;
  try {
    const db = await openDatabase();
    const rec = await new Promise<OfflineAudioEntry | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_OFFLINE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_OFFLINE_AUDIO).get(episodeId);
      req.onsuccess = () => resolve(req.result as OfflineAudioEntry | undefined);
      req.onerror = () => reject(req.error);
    });
    return rec?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deleteOfflineAudioBlob(episodeId: string): Promise<void> {
  if (!hasIndexedDB()) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OFFLINE_AUDIO, 'readwrite');
    tx.objectStore(STORE_OFFLINE_AUDIO).delete(episodeId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllOfflineAudio(): Promise<void> {
  if (!hasIndexedDB()) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OFFLINE_AUDIO, 'readwrite');
    tx.objectStore(STORE_OFFLINE_AUDIO).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------------- JSON 备份与恢复 ----------------

export interface BackupEnvelope {
  app: 'podcast-hub';
  schemaVersion: 1;
  exportedAt: string;
  library: UserLibraryState;
}

export function createBackupJson(library: UserLibraryState): string {
  const envelope: BackupEnvelope = {
    app: 'podcast-hub',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    library,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseBackupJson(rawText: string): UserLibraryState {
  const parsed = JSON.parse(rawText) as Partial<BackupEnvelope>;
  if (parsed.app !== 'podcast-hub' || !parsed.library) {
    throw new Error('备份文件格式不匹配（需要 Podcast Hub 导出的 JSON 备份）');
  }
  return mergeWithDefaultLibrary(parsed.library);
}
