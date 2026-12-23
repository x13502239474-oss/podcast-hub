import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  FolderPlus,
  HardDrive,
  Heart,
  History,
  ListMusic,
  Play,
  Plus,
  Rss,
  StickyNote,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { EpisodeCard } from '../components/EpisodeCard';
import { usePodcast } from '../context/PodcastContext';
import { buildCoverFallback, formatDateTime, formatDuration } from '../utils/format';

type LibraryTab =
  | 'subscriptions'
  | 'favorites'
  | 'playlists'
  | 'listen_later'
  | 'in_progress'
  | 'completed'
  | 'history'
  | 'bookmarks'
  | 'notes'
  | 'custom_categories'
  | 'local_audio';

const LIBRARY_TABS: { id: LibraryTab; label: string; icon: React.ReactNode }[] = [
  { id: 'subscriptions', label: '我的订阅', icon: <Rss size={14} /> },
  { id: 'favorites', label: '我的收藏', icon: <Heart size={14} /> },
  { id: 'playlists', label: '播放列表', icon: <ListMusic size={14} /> },
  { id: 'listen_later', label: '稍后收听', icon: <Clock size={14} /> },
  { id: 'in_progress', label: '正在收听', icon: <Play size={14} /> },
  { id: 'completed', label: '已经听完', icon: <CheckCircle2 size={14} /> },
  { id: 'history', label: '收听历史', icon: <History size={14} /> },
  { id: 'bookmarks', label: '时间戳书签', icon: <Bookmark size={14} /> },
  { id: 'notes', label: '我的笔记', icon: <StickyNote size={14} /> },
  { id: 'custom_categories', label: '自定义分类', icon: <Tag size={14} /> },
  { id: 'local_audio', label: '本地音频', icon: <HardDrive size={14} /> },
];

export const LibraryPage: React.FC = () => {
  const {
    allShows,
    allEpisodes,
    library,
    localAudios,
    navigate,
    playEpisode,
    seekTo,
    toggleSubscribe,
    createPlaylist,
    deletePlaylist,
    deleteBookmark,
    deleteEpisodeNote,
    addCustomCategory,
    removeCustomCategory,
    importLocalAudioFiles,
    removeLocalAudio,
  } = usePodcast();

  const [activeSub, setActiveSub] = useState<LibraryTab>('subscriptions');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOrder, setSortOrder] = useState<'recent' | 'title'>('recent');
  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');
  const [newCatInput, setNewCatInput] = useState('');
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const epMap = useMemo(() => new Map(allEpisodes.map((e) => [e.id, e])), [allEpisodes]);

  const filterAndSortEpisodes = (ids: string[]) => {
    const q = searchTerm.trim().toLowerCase();
    const list = ids
      .map((id) => epMap.get(id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .filter((e) =>
        !q
          ? true
          : e.episodeTitle.toLowerCase().includes(q) ||
            e.showTitle.toLowerCase().includes(q) ||
            e.host.toLowerCase().includes(q)
      );
    if (sortOrder === 'title') {
      return [...list].sort((a, b) => a.episodeTitle.localeCompare(b.episodeTitle, 'zh-CN'));
    }
    return list;
  };

  const subscribedShows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return library.subscribedShowIds
      .map((id) => allShows.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .filter((s) => !q || s.title.toLowerCase().includes(q) || s.host.toLowerCase().includes(q));
  }, [library.subscribedShowIds, allShows, searchTerm]);

  const favoriteEpisodes = useMemo(
    () => filterAndSortEpisodes(library.favoriteEpisodeIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library.favoriteEpisodeIds, epMap, searchTerm, sortOrder]
  );

  const listenLaterEpisodes = useMemo(
    () => filterAndSortEpisodes(library.listenLaterIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library.listenLaterIds, epMap, searchTerm, sortOrder]
  );

  const inProgressEpisodes = useMemo(() => {
    const ids = Object.values(library.progressMap)
      .filter((p) => !p.completed && p.currentTime > 5)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => p.episodeId);
    return filterAndSortEpisodes(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.progressMap, epMap, searchTerm, sortOrder]);

  const completedEpisodes = useMemo(() => {
    const ids = Object.values(library.progressMap)
      .filter((p) => p.completed)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => p.episodeId);
    return filterAndSortEpisodes(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.progressMap, epMap, searchTerm, sortOrder]);

  const historyEpisodes = useMemo(
    () => filterAndSortEpisodes(library.historyEpisodeIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library.historyEpisodeIds, epMap, searchTerm, sortOrder]
  );

  const localEpisodes = useMemo(
    () => allEpisodes.filter((e) => e.platform === 'local'),
    [allEpisodes]
  );

  return (
    <div className="page-container">
      <header className="masthead">
        <div>
          <div className="masthead-kicker">PERSONAL PODCAST LIBRARY · INDEXEDDB</div>
          <h1 className="masthead-title">个人播客库</h1>
          <p className="masthead-sub">
            所有订阅、收藏、播放进度、书签、笔记与本地音频默认存于浏览器 IndexedDB，离线亦可随时查阅
          </p>
        </div>
      </header>

      {/* 11 个库分区切换 */}
      <div className="chip-scroll" style={{ marginBottom: 14 }}>
        {LIBRARY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`chip ${activeSub === t.id ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() => setActiveSub(t.id)}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* 库内搜索与排序 */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <input
          className="input"
          style={{ flex: 1, minWidth: 200 }}
          placeholder="在个人播客库中筛选节目、主播或单集…"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <select
          className="select"
          style={{ width: 150 }}
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'recent' | 'title')}
        >
          <option value="recent">按最近顺序</option>
          <option value="title">按标题排序</option>
        </select>
      </div>

      {/* 1. 我的订阅 */}
      {activeSub === 'subscriptions' && (
        subscribedShows.length === 0 ? (
          <div className="empty-state">
            暂无订阅节目。去「发现」或「排行榜」挑几档常听中文播客订阅吧。
          </div>
        ) : (
          <div className="grid-2">
            {subscribedShows.map((show) => (
              <div key={show.id} className="panel" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <img
                  src={show.cover || buildCoverFallback(show.title)}
                  alt={show.title}
                  style={{ width: 64, height: 64, borderRadius: 12, objectFit: 'cover', cursor: 'pointer' }}
                  onClick={() => navigate({ selectedShowId: show.id })}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = buildCoverFallback(show.title);
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{ fontWeight: 700, fontSize: 15, cursor: 'pointer' }}
                    onClick={() => navigate({ selectedShowId: show.id })}
                  >
                    {show.title}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                    {show.host} · {show.category}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn sm primary"
                      onClick={() => navigate({ selectedShowId: show.id })}
                    >
                      查看单集
                    </button>
                    <button
                      type="button"
                      className="btn sm subtle"
                      onClick={() => toggleSubscribe(show.id)}
                    >
                      取消订阅
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* 2. 我的收藏 */}
      {activeSub === 'favorites' &&
        (favoriteEpisodes.length > 0 ? (
          <div className="episode-list">
            {favoriteEpisodes.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={favoriteEpisodes} />
            ))}
          </div>
        ) : (
          <div className="empty-state">还没有收藏单集，点击任意单集的「收藏」即可沉淀到这里。</div>
        ))}

      {/* 3. 我的播放列表 */}
      {activeSub === 'playlists' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel">
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <FolderPlus size={15} color="var(--accent)" /> 新建播放列表
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="列表名称（如：周末深度长谈、跑步歌单）"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
              />
              <input
                className="input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="简介（可选）"
                value={newPlDesc}
                onChange={(e) => setNewPlDesc(e.target.value)}
              />
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  if (!newPlName.trim()) return;
                  createPlaylist(newPlName, newPlDesc);
                  setNewPlName('');
                  setNewPlDesc('');
                }}
              >
                <Plus size={15} /> 创建
              </button>
            </div>
          </div>

          {library.playlists.map((pl) => {
            const eps = pl.episodeIds
              .map((id) => epMap.get(id))
              .filter((e): e is NonNullable<typeof e> => Boolean(e));
            return (
              <div key={pl.id} className="panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16 }}>
                      {pl.name}{' '}
                      <span className="badge neutral tabular" style={{ marginLeft: 6 }}>
                        {eps.length} 期
                      </span>
                    </h3>
                    {pl.description && (
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {pl.description}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {eps.length > 0 && (
                      <button
                        type="button"
                        className="btn sm primary"
                        onClick={() => void playEpisode(eps[0], eps)}
                      >
                        <Play size={13} /> 连播
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-btn ghost"
                      onClick={() => deletePlaylist(pl.id)}
                      aria-label="删除播放列表"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                {eps.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    列表为空，可在任意单集卡片的「···」菜单中将其加入此播放列表。
                  </div>
                ) : (
                  <div className="episode-list">
                    {eps.map((ep) => (
                      <EpisodeCard key={ep.id} episode={ep} queueContext={eps} compact />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 4. 稍后收听 */}
      {activeSub === 'listen_later' &&
        (listenLaterEpisodes.length > 0 ? (
          <div className="episode-list">
            {listenLaterEpisodes.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={listenLaterEpisodes} />
            ))}
          </div>
        ) : (
          <div className="empty-state">「稍后收听」列表为空。</div>
        ))}

      {/* 5. 正在收听 */}
      {activeSub === 'in_progress' &&
        (inProgressEpisodes.length > 0 ? (
          <div className="episode-list">
            {inProgressEpisodes.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={inProgressEpisodes} />
            ))}
          </div>
        ) : (
          <div className="empty-state">暂无正在收听的未完单集。开始播放后进度会自动保存。</div>
        ))}

      {/* 6. 已经听完 */}
      {activeSub === 'completed' &&
        (completedEpisodes.length > 0 ? (
          <div className="episode-list">
            {completedEpisodes.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={completedEpisodes} />
            ))}
          </div>
        ) : (
          <div className="empty-state">暂无已听完记录。</div>
        ))}

      {/* 7. 收听历史 */}
      {activeSub === 'history' &&
        (historyEpisodes.length > 0 ? (
          <div className="episode-list">
            {historyEpisodes.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={historyEpisodes} compact />
            ))}
          </div>
        ) : (
          <div className="empty-state">暂无收听历史。</div>
        ))}

      {/* 8. 时间戳书签 */}
      {activeSub === 'bookmarks' &&
        (library.bookmarks.length === 0 ? (
          <div className="empty-state">
            暂无时间戳书签。在全屏播放器中点击「书签」即可记下当前秒数的精彩观点。
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {library.bookmarks.map((bm) => {
              const ep = epMap.get(bm.episodeId);
              return (
                <div key={bm.id} className="panel" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button
                    type="button"
                    className="btn primary sm tabular"
                    onClick={async () => {
                      if (!ep) return;
                      await playEpisode(ep);
                      setTimeout(() => seekTo(bm.timeSec), 350);
                    }}
                  >
                    <Play size={12} /> {formatDuration(bm.timeSec)}
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 650, fontSize: 14 }}>{bm.note}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {bm.showTitle} · {bm.episodeTitle} · {formatDateTime(bm.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn ghost"
                    onClick={() => deleteBookmark(bm.id)}
                    aria-label="删除书签"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        ))}

      {/* 9. 我的笔记 */}
      {activeSub === 'notes' &&
        (library.notes.length === 0 ? (
          <div className="empty-state">暂无单集笔记。在全屏播放器点击「笔记」即可随时写下思考。</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {library.notes.map((n) => (
              <div key={n.id} className="panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{n.episodeTitle}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      {n.showTitle} · 更新于 {formatDateTime(n.updatedAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn ghost"
                    onClick={() => deleteEpisodeNote(n.id)}
                    aria-label="删除笔记"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <p style={{ margin: '10px 0 0', fontSize: 13.5, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
                  {n.content}
                </p>
              </div>
            ))}
          </div>
        ))}

      {/* 10. 自定义分类 */}
      {activeSub === 'custom_categories' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="新增自定义分类标签…"
              value={newCatInput}
              onChange={(e) => setNewCatInput(e.target.value)}
            />
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                if (!newCatInput.trim()) return;
                addCustomCategory(newCatInput);
                setNewCatInput('');
              }}
            >
              添加
            </button>
          </div>
          {library.preferences.customCategories.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>暂无自定义分类。</div>
          ) : (
            <div className="chip-row">
              {library.preferences.customCategories.map((c) => (
                <span key={c} className="chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {c}
                  <Trash2 size={12} style={{ cursor: 'pointer' }} onClick={() => removeCustomCategory(c)} />
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 11. 本地音频（离线播放） */}
      {activeSub === 'local_audio' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>导入合法本地音频文件（MP3 / M4A / WAV / OGG）</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                音频保存在本地 IndexedDB，不上传任何服务器，无网络时亦可流畅播放并记录断点进度。
              </div>
            </div>
            <button type="button" className="btn primary" onClick={() => audioInputRef.current?.click()}>
              <Upload size={15} /> 选择本地音频
            </button>
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files) void importLocalAudioFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {localEpisodes.length === 0 ? (
            <div className="empty-state">尚未导入本地音频文件。</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {localEpisodes.map((ep) => {
                const rawRec = localAudios.find((r) => r.id === ep.localBlobId);
                return (
                  <div key={ep.id} style={{ position: 'relative' }}>
                    <EpisodeCard episode={ep} queueContext={localEpisodes} compact />
                    {rawRec && (
                      <button
                        type="button"
                        className="icon-btn ghost"
                        style={{ position: 'absolute', top: 10, right: 10 }}
                        onClick={() => void removeLocalAudio(rawRec.id)}
                        aria-label="删除本地音频"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
