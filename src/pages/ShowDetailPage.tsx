import React, { useMemo } from 'react';
import { ArrowLeft, Check, ExternalLink, Play, Plus, Rss } from 'lucide-react';
import { EpisodeCard } from '../components/EpisodeCard';
import { usePodcast } from '../context/PodcastContext';
import { PLATFORM_META } from '../data/taxonomy';
import { buildCoverFallback, formatDateTime } from '../utils/format';

export const ShowDetailPage: React.FC<{ showId: string }> = ({ showId }) => {
  const { allShows, allEpisodes, library, goBack, toggleSubscribe, playEpisode } = usePodcast();

  const show = allShows.find((s) => s.id === showId);
  const episodes = useMemo(
    () => allEpisodes.filter((e) => e.showId === showId),
    [allEpisodes, showId]
  );

  if (!show) {
    return (
      <div className="page-container">
        <button type="button" className="btn sm" onClick={goBack}>
          <ArrowLeft size={14} /> 返回上一级
        </button>
        <div className="empty-state" style={{ marginTop: 16 }}>
          未找到该播客专辑。
        </div>
      </div>
    );
  }

  const isSubscribed = library.subscribedShowIds.includes(show.id);
  const playable = episodes.filter((e) => e.playbackStatus === 'playable');
  const platMeta = PLATFORM_META[show.platform];

  return (
    <div className="page-container">
      <div style={{ marginBottom: 16 }}>
        <button type="button" className="btn sm" onClick={goBack}>
          <ArrowLeft size={14} /> 返回上一级
        </button>
      </div>

      <section className="hero-card" style={{ marginBottom: 24 }}>
        <img
          src={show.cover || buildCoverFallback(show.title)}
          alt={show.title}
          className="hero-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = buildCoverFallback(show.title);
          }}
        />
        <div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            <span className="badge" style={{ background: platMeta.badgeBg, color: platMeta.badgeText }}>
              {platMeta.name}
            </span>
            <span className="badge neutral">{show.category}</span>
            {show.rank != null && <span className="badge accent tabular">Apple 官方榜 #{show.rank}</span>}
          </div>
          <h1 className="masthead-title" style={{ marginBottom: 6 }}>
            {show.title}
          </h1>
          <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginBottom: 10 }}>
            主播：{show.host} · 已收录 {episodes.length} 期 · 更新于 {formatDateTime(show.updatedAt)}
          </div>
          <p style={{ margin: '0 0 14px', fontSize: 13.5, lineHeight: 1.65, color: 'var(--ink-secondary)' }}>
            {show.description || '暂无公开节目简介。'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn ${isSubscribed ? '' : 'primary'}`}
              onClick={() => toggleSubscribe(show.id)}
            >
              {isSubscribed ? <Check size={15} /> : <Plus size={15} />}
              {isSubscribed ? '已订阅' : '订阅节目'}
            </button>

            {playable.length > 0 && (
              <button
                type="button"
                className="btn"
                onClick={() => void playEpisode(playable[0], playable)}
              >
                <Play size={15} /> 播放最新一期
              </button>
            )}

            {show.originalUrl && (
              <a href={show.originalUrl} target="_blank" rel="noreferrer" className="btn subtle">
                <ExternalLink size={14} /> 原平台主页
              </a>
            )}

            {show.feedUrl && (
              <a href={show.feedUrl} target="_blank" rel="noreferrer" className="btn subtle">
                <Rss size={14} /> RSS 源
              </a>
            )}
          </div>
          <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--ink-muted)', wordBreak: 'break-all' }}>
            溯源地址：{show.dataSource}
          </div>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2 className="section-title">单集列表 ({episodes.length})</h2>
        </div>

        {episodes.length > 0 ? (
          <div className="episode-list">
            {episodes.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={playable} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <p style={{ margin: '0 0 12px' }}>
              该节目来自公开榜单目录，暂未直接关联可跨域读取的 RSS 单集流。
            </p>
            {show.originalUrl && (
              <a href={show.originalUrl} target="_blank" rel="noreferrer" className="btn primary sm">
                <ExternalLink size={14} /> 前往原平台查看全部单集
              </a>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
