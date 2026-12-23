import React, { useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Heart,
  ListPlus,
  MoreHorizontal,
  Pause,
  Play,
  ThumbsDown,
} from 'lucide-react';
import { usePodcast } from '../context/PodcastContext';
import { PLATFORM_META, PRIMARY_CATEGORIES } from '../data/taxonomy';
import type { PodcastEpisode, PrimaryCategory } from '../types/podcast';
import {
  buildCoverFallback,
  formatDurationShort,
  formatPublicMetric,
  formatRelativeDate,
} from '../utils/format';

interface EpisodeCardProps {
  episode: PodcastEpisode;
  queueContext?: PodcastEpisode[];
  reasonBadge?: string;
  compact?: boolean;
}

export const EpisodeCard: React.FC<EpisodeCardProps> = ({
  episode,
  queueContext,
  reasonBadge,
  compact = false,
}) => {
  const {
    currentEpisode,
    isPlaying,
    library,
    allTopics,
    playEpisode,
    togglePlayPause,
    toggleFavorite,
    toggleListenLater,
    addToQueue,
    toggleEpisodeInTopic,
    toggleEpisodeInPlaylist,
    markCompleted,
    markNotInterested,
    updateCategoryOverride,
    navigate,
  } = usePodcast();

  const [menuOpen, setMenuOpen] = useState(false);

  const isCurrent = currentEpisode?.id === episode.id;
  const isFav = library.favoriteEpisodeIds.includes(episode.id);
  const isLater = library.listenLaterIds.includes(episode.id);
  const progress = library.progressMap[episode.id];
  const platformMeta = PLATFORM_META[episode.platform];
  const coverSrc = episode.cover || buildCoverFallback(episode.showTitle);

  const handlePlay = () => {
    if (isCurrent) {
      togglePlayPause();
    } else {
      void playEpisode(episode, queueContext);
    }
  };

  const progressPct =
    progress && progress.duration > 0
      ? Math.min(100, Math.round((progress.currentTime / progress.duration) * 100))
      : 0;

  return (
    <article className={`episode-card ${isCurrent ? 'playing' : ''}`}>
      <div className="episode-cover-wrap">
        <img
          src={coverSrc}
          alt={episode.showTitle}
          className="episode-cover"
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = buildCoverFallback(episode.showTitle);
          }}
        />
      </div>

      <div className="episode-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
          <span
            className="badge"
            style={{ background: platformMeta.badgeBg, color: platformMeta.badgeText }}
          >
            {platformMeta.shortName}
          </span>
          <span className="badge neutral">{episode.category}</span>
          {episode.rank != null && <span className="badge accent tabular">官方榜 #{episode.rank}</span>}
          {reasonBadge && <span className="badge success">{reasonBadge}</span>}
          {progress?.completed && (
            <span className="badge success">
              <CheckCircle2 size={11} /> 已听完
            </span>
          )}
        </div>

        <h3 className="episode-title">{episode.episodeTitle}</h3>

        <div className="episode-meta">
          <button
            type="button"
            className="link-btn"
            style={{ padding: 0, fontSize: 12, color: 'var(--ink-secondary)' }}
            onClick={() => navigate({ selectedShowId: episode.showId, searchOpen: false })}
          >
            {episode.showTitle} · {episode.host}
          </button>
          <span className="tabular">{formatDurationShort(episode.durationSec)}</span>
          <span>{formatRelativeDate(episode.publishedAt)}</span>
          {episode.publicPlayCount != null && (
            <span className="tabular">公开播放 {formatPublicMetric(episode.publicPlayCount)}</span>
          )}
        </div>

        {!compact && episode.description && (
          <p className="episode-desc">{episode.description}</p>
        )}

        {progressPct > 0 && !progress?.completed && (
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
            <div
              style={{
                flex: 1,
                maxWidth: 180,
                height: 4,
                borderRadius: 99,
                background: 'var(--bg-subtle)',
                overflow: 'hidden',
              }}
            >
              <div style={{ width: `${progressPct}%`, height: '100%', background: 'var(--accent)' }} />
            </div>
            <span style={{ fontSize: 11, color: 'var(--ink-muted)' }} className="tabular">
              已听 {progressPct}%
            </span>
          </div>
        )}

        <div className="episode-actions">
          {episode.playbackStatus === 'playable' ? (
            <button type="button" className="btn primary sm" onClick={handlePlay}>
              {isCurrent && isPlaying ? <Pause size={13} /> : <Play size={13} />}
              {isCurrent && isPlaying ? '暂停' : progressPct > 0 ? '继续播放' : '播放'}
            </button>
          ) : (
            <a
              href={episode.originalUrl}
              target="_blank"
              rel="noreferrer"
              className="btn sm"
              style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              <ExternalLink size={13} />
              前往原平台收听
            </a>
          )}

          <button
            type="button"
            className={`btn sm ${isFav ? 'primary' : 'subtle'}`}
            onClick={() => toggleFavorite(episode.id)}
            aria-label={isFav ? '取消收藏' : '收藏'}
          >
            <Heart size={13} fill={isFav ? 'currentColor' : 'none'} />
            {isFav ? '已收藏' : '收藏'}
          </button>

          <button
            type="button"
            className="btn sm subtle"
            onClick={() => toggleListenLater(episode.id)}
            aria-label="稍后收听"
          >
            <Clock size={13} />
            {isLater ? '已在稍后' : '稍后听'}
          </button>

          {episode.playbackStatus === 'playable' && (
            <button
              type="button"
              className="btn sm subtle"
              onClick={() => addToQueue(episode)}
              aria-label="加入播放队列"
            >
              <ListPlus size={13} />
              队列
            </button>
          )}

          <button
            type="button"
            className="btn sm subtle"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="更多操作"
          >
            <MoreHorizontal size={14} />
          </button>
        </div>

        {menuOpen && (
          <div
            className="panel"
            style={{ marginTop: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn sm subtle"
                onClick={() => {
                  markCompleted(episode.id, !progress?.completed);
                  setMenuOpen(false);
                }}
              >
                <CheckCircle2 size={13} />
                {progress?.completed ? '取消听完标记' : '标记为已听完'}
              </button>

              {episode.originalUrl && (
                <a
                  href={episode.originalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn sm subtle"
                >
                  <ExternalLink size={13} />
                  打开原平台页面
                </a>
              )}

              <button
                type="button"
                className="btn sm subtle"
                onClick={() => {
                  markNotInterested(episode, false);
                  setMenuOpen(false);
                }}
              >
                <ThumbsDown size={13} />
                不感兴趣
              </button>
            </div>

            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 6 }}>
                <BookmarkPlus size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                收录到「全网经典播客专题」：
              </div>
              <div className="chip-row">
                {allTopics.map((t) => {
                  const inside = t.episodeIds.includes(episode.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`chip ${inside ? 'active' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => toggleEpisodeInTopic(t.id, episode.id)}
                    >
                      {inside ? '✓ ' : '+ '}
                      {t.title}
                    </button>
                  );
                })}
              </div>
            </div>

            {library.playlists.length > 0 && (
              <div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 6 }}>
                  加入个人播放列表：
                </div>
                <div className="chip-row">
                  {library.playlists.map((pl) => {
                    const inside = pl.episodeIds.includes(episode.id);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        className={`chip ${inside ? 'active' : ''}`}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => toggleEpisodeInPlaylist(pl.id, episode.id)}
                      >
                        {inside ? '✓ ' : '+ '}
                        {pl.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 12, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                手动修改分类：
              </label>
              <select
                className="select"
                style={{ padding: '5px 8px', fontSize: 12, maxWidth: 180 }}
                value={episode.category}
                onChange={(e) => updateCategoryOverride(episode.id, e.target.value as PrimaryCategory)}
              >
                {PRIMARY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
