import React, { useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Heart,
  ListMusic,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { usePodcast } from '../context/PodcastContext';
import { PLATFORM_META } from '../data/taxonomy';
import { buildCoverFallback, formatDuration } from '../utils/format';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

export const FullPlayer: React.FC = () => {
  const {
    currentEpisode,
    fullPlayerOpen,
    setFullPlayerOpen,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    playbackRate,
    playbackError,
    queue,
    sleepTimer,
    library,
    offlineAudioIds,
    togglePlayPause,
    seekTo,
    seekBy,
    setPlaybackRate,
    playNext,
    playPrevious,
    playEpisode,
    removeFromQueue,
    clearQueue,
    setSleepTimer,
    toggleFavorite,
    toggleListenLater,
    markCompleted,
    addBookmark,
    saveEpisodeNote,
    downloadEpisodeForOffline,
    removeOfflineEpisode,
  } = usePodcast();

  const [activeSubPanel, setActiveSubPanel] = useState<'none' | 'queue' | 'bookmark' | 'note' | 'sleep'>(
    'none'
  );
  const [bookmarkInput, setBookmarkInput] = useState('');
  const [noteInput, setNoteInput] = useState('');

  if (!fullPlayerOpen || !currentEpisode) return null;

  const isFav = library.favoriteEpisodeIds.includes(currentEpisode.id);
  const isLater = library.listenLaterIds.includes(currentEpisode.id);
  const isDone = Boolean(library.progressMap[currentEpisode.id]?.completed);
  const isOfflineCached = offlineAudioIds.includes(currentEpisode.id);
  const effectiveDuration = duration || currentEpisode.durationSec || 0;
  const cover = currentEpisode.cover || buildCoverFallback(currentEpisode.showTitle);
  const platformMeta = PLATFORM_META[currentEpisode.platform];
  const epBookmarks = library.bookmarks.filter((b) => b.episodeId === currentEpisode.id);
  const existingNote = library.notes.find((n) => n.episodeId === currentEpisode.id);

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setPlaybackRate(next);
  };

  return (
    <div className="full-player-overlay" role="dialog" aria-modal="true" aria-label="全屏播放器">
      <div className="full-player-inner">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setFullPlayerOpen(false)}
            aria-label="收起播放器"
          >
            <ChevronDown size={20} />
          </button>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{platformMeta.name}</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{currentEpisode.showTitle}</div>
          </div>

          {currentEpisode.originalUrl ? (
            <a
              href={currentEpisode.originalUrl}
              target="_blank"
              rel="noreferrer"
              className="icon-btn"
              title="前往原平台"
              aria-label="前往原平台"
            >
              <ExternalLink size={17} />
            </a>
          ) : (
            <div style={{ width: 40 }} />
          )}
        </div>

        <img
          src={cover}
          alt={currentEpisode.showTitle}
          className="full-player-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = buildCoverFallback(currentEpisode.showTitle);
          }}
        />

        <div style={{ textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 20, lineHeight: 1.35 }}>
            {currentEpisode.episodeTitle}
          </h2>
          <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
            {currentEpisode.host} · {currentEpisode.category}
          </div>
        </div>

        {playbackError && (
          <div className="notice-box warn" style={{ textAlign: 'center' }}>
            <div>{playbackError}</div>
            {currentEpisode.originalUrl && (
              <a
                href={currentEpisode.originalUrl}
                target="_blank"
                rel="noreferrer"
                className="btn primary sm"
                style={{ marginTop: 10 }}
              >
                <ExternalLink size={14} /> 前往原平台收听
              </a>
            )}
          </div>
        )}

        {/* 进度条 */}
        <div>
          <input
            type="range"
            className="range-slider"
            min={0}
            max={Math.max(1, effectiveDuration)}
            value={Math.min(currentTime, Math.max(1, effectiveDuration))}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="播放进度"
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--ink-muted)',
              marginTop: 4,
            }}
            className="tabular"
          >
            <span>{formatDuration(currentTime)}</span>
            <span>{isBuffering ? '正在缓冲…' : formatDuration(effectiveDuration)}</span>
          </div>
        </div>

        {/* 核心播控 */}
        <div className="player-controls">
          <button type="button" className="icon-btn ghost" onClick={playPrevious} aria-label="上一集">
            <SkipBack size={20} />
          </button>
          <button
            type="button"
            className="btn sm subtle tabular"
            onClick={() => seekBy(-15)}
            aria-label="快退15秒"
          >
            <RotateCcw size={14} /> 15s
          </button>
          <button
            type="button"
            className="play-fab"
            onClick={togglePlayPause}
            aria-label={isPlaying ? '暂停' : '播放'}
          >
            {isPlaying ? <Pause size={26} /> : <Play size={26} />}
          </button>
          <button
            type="button"
            className="btn sm subtle tabular"
            onClick={() => seekBy(30)}
            aria-label="快进30秒"
          >
            30s <RotateCw size={14} />
          </button>
          <button type="button" className="icon-btn ghost" onClick={playNext} aria-label="下一集">
            <SkipForward size={20} />
          </button>
        </div>

        {/* 精细微调：快退30s / 倍速 / 快进15s */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn sm subtle tabular" onClick={() => seekBy(-30)}>
            快退 30 秒
          </button>
          <button type="button" className="btn sm tabular" onClick={cycleSpeed}>
            {playbackRate}x 倍速
          </button>
          <button type="button" className="btn sm subtle tabular" onClick={() => seekBy(15)}>
            快进 15 秒
          </button>
          <button
            type="button"
            className={`btn sm ${sleepTimer.mode !== 'off' ? 'primary' : 'subtle'}`}
            onClick={() => setActiveSubPanel(activeSubPanel === 'sleep' ? 'none' : 'sleep')}
          >
            <Moon size={13} />
            {sleepTimer.mode === 'end_of_episode'
              ? '播完关闭'
              : sleepTimer.mode === 'minutes'
              ? '定时中'
              : '定时关闭'}
          </button>
        </div>

        {/* 操作栏：收藏 / 稍后听 / 书签 / 笔记 / 队列 / 已听完 / 离线缓存 */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn sm ${isFav ? 'primary' : 'subtle'}`}
            onClick={() => toggleFavorite(currentEpisode.id)}
          >
            <Heart size={14} fill={isFav ? 'currentColor' : 'none'} />
            {isFav ? '已收藏' : '收藏'}
          </button>

          <button
            type="button"
            className={`btn sm ${isLater ? 'primary' : 'subtle'}`}
            onClick={() => toggleListenLater(currentEpisode.id)}
          >
            <Clock size={14} />
            稍后听
          </button>

          <button
            type="button"
            className={`btn sm ${activeSubPanel === 'bookmark' ? 'primary' : 'subtle'}`}
            onClick={() => setActiveSubPanel(activeSubPanel === 'bookmark' ? 'none' : 'bookmark')}
          >
            <Bookmark size={14} />
            书签 ({epBookmarks.length})
          </button>

          <button
            type="button"
            className={`btn sm ${activeSubPanel === 'note' ? 'primary' : 'subtle'}`}
            onClick={() => {
              setNoteInput(existingNote?.content || '');
              setActiveSubPanel(activeSubPanel === 'note' ? 'none' : 'note');
            }}
          >
            <StickyNote size={14} />
            笔记
          </button>

          <button
            type="button"
            className={`btn sm ${activeSubPanel === 'queue' ? 'primary' : 'subtle'}`}
            onClick={() => setActiveSubPanel(activeSubPanel === 'queue' ? 'none' : 'queue')}
          >
            <ListMusic size={14} />
            队列 ({queue.length})
          </button>

          <button
            type="button"
            className={`btn sm ${isDone ? 'primary' : 'subtle'}`}
            onClick={() => markCompleted(currentEpisode.id, !isDone)}
          >
            <CheckCircle2 size={14} />
            {isDone ? '已听完' : '标为听完'}
          </button>

          {currentEpisode.cacheableAudio && (
            <button
              type="button"
              className={`btn sm ${isOfflineCached ? 'primary' : 'subtle'}`}
              onClick={() =>
                isOfflineCached
                  ? void removeOfflineEpisode(currentEpisode.id)
                  : void downloadEpisodeForOffline(currentEpisode)
              }
            >
              <Download size={14} />
              {isOfflineCached ? '已离线缓存' : '缓存音频'}
            </button>
          )}
        </div>

        {/* 子面板：定时关闭 */}
        {activeSubPanel === 'sleep' && (
          <div className="panel">
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 10 }}>定时关闭</div>
            <div className="chip-row">
              {[
                { label: '关闭定时', val: 'off' as const },
                { label: '15 分钟', val: 15 },
                { label: '30 分钟', val: 30 },
                { label: '45 分钟', val: 45 },
                { label: '60 分钟', val: 60 },
                { label: '播完本集', val: 'end' as const },
              ].map((opt) => (
                <button
                  key={String(opt.val)}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setSleepTimer(opt.val);
                    setActiveSubPanel('none');
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 子面板：时间戳书签 */}
        {activeSubPanel === 'bookmark' && (
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              在 <span className="tabular">{formatDuration(currentTime)}</span> 添加时间戳书签
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="记下这一刻的观点或金句…"
                value={bookmarkInput}
                onChange={(e) => setBookmarkInput(e.target.value)}
              />
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  addBookmark(currentEpisode, currentTime, bookmarkInput);
                  setBookmarkInput('');
                }}
              >
                保存
              </button>
            </div>
            {epBookmarks.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {epBookmarks.map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    className="btn subtle"
                    style={{ justifyContent: 'flex-start', borderRadius: 10 }}
                    onClick={() => seekTo(bm.timeSec)}
                  >
                    <span className="badge accent tabular">{formatDuration(bm.timeSec)}</span>
                    <span style={{ textAlign: 'left' }}>{bm.note}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 子面板：单集笔记 */}
        {activeSubPanel === 'note' && (
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>本集收听笔记</div>
            <textarea
              className="textarea"
              rows={4}
              placeholder="记录你的灵感、摘要或行动启发（自动保存在本地 IndexedDB）…"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn primary sm"
                onClick={() => saveEpisodeNote(currentEpisode, noteInput)}
              >
                保存笔记
              </button>
            </div>
          </div>
        )}

        {/* 子面板：播放队列 */}
        {activeSubPanel === 'queue' && (
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>播放队列 ({queue.length})</span>
              <button type="button" className="link-btn" onClick={clearQueue}>
                清空待播
              </button>
            </div>
            {queue.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: item.id === currentEpisode.id ? 'var(--accent-soft)' : 'var(--bg)',
                }}
              >
                <div
                  style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                  onClick={() => void playEpisode(item, queue)}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: item.id === currentEpisode.id ? 700 : 500,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.episodeTitle}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{item.showTitle}</div>
                </div>
                {item.id !== currentEpisode.id && (
                  <button
                    type="button"
                    className="icon-btn ghost"
                    onClick={() => removeFromQueue(item.id)}
                    aria-label="移出队列"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 节目简介与来源溯源 */}
        <div className="panel">
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>单集简介与来源溯源</div>
          <p style={{ margin: '0 0 10px', fontSize: 13, lineHeight: 1.6, color: 'var(--ink-secondary)' }}>
            {currentEpisode.description || '该单集暂未提供公开简介。'}
          </p>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', wordBreak: 'break-all' }}>
            数据来源：{currentEpisode.dataSource}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            注：iPhone Safari / PWA 锁屏与后台连续播放受系统策略约束，已在支持环境下启用 Media Session API。
          </div>
        </div>
      </div>
    </div>
  );
};
