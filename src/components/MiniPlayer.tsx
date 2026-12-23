import React from 'react';
import { ChevronUp, Pause, Play, SkipForward } from 'lucide-react';
import { usePodcast } from '../context/PodcastContext';
import { buildCoverFallback, formatDuration } from '../utils/format';

export const MiniPlayer: React.FC = () => {
  const {
    currentEpisode,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    togglePlayPause,
    playNext,
    setFullPlayerOpen,
  } = usePodcast();

  if (!currentEpisode) return null;

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const cover = currentEpisode.cover || buildCoverFallback(currentEpisode.showTitle);

  return (
    <div className="mini-player" role="region" aria-label="迷你播放器">
      <div className="mini-progress-bar">
        <div className="mini-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <img
        src={cover}
        alt={currentEpisode.showTitle}
        className="mini-cover"
        onClick={() => setFullPlayerOpen(true)}
        style={{ cursor: 'pointer' }}
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).src = buildCoverFallback(currentEpisode.showTitle);
        }}
      />

      <div className="mini-info" onClick={() => setFullPlayerOpen(true)}>
        <div className="mini-title">{currentEpisode.episodeTitle}</div>
        <div className="mini-sub tabular">
          {currentEpisode.showTitle} ·{' '}
          {isBuffering
            ? '缓冲中…'
            : `${formatDuration(currentTime)} / ${formatDuration(duration || currentEpisode.durationSec)}`}
        </div>
      </div>

      <button
        type="button"
        className="icon-btn"
        style={{ background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }}
        onClick={togglePlayPause}
        aria-label={isPlaying ? '暂停' : '播放'}
      >
        {isPlaying ? <Pause size={18} /> : <Play size={18} />}
      </button>

      <button
        type="button"
        className="icon-btn ghost"
        onClick={playNext}
        aria-label="下一集"
      >
        <SkipForward size={18} />
      </button>

      <button
        type="button"
        className="icon-btn ghost"
        onClick={() => setFullPlayerOpen(true)}
        aria-label="展开全屏播放器"
      >
        <ChevronUp size={18} />
      </button>
    </div>
  );
};
