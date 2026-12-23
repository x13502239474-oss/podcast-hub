import React, { useMemo, useState } from 'react';
import { ArrowLeft, Play, Plus, Trash2 } from 'lucide-react';
import { EpisodeCard } from '../components/EpisodeCard';
import { usePodcast } from '../context/PodcastContext';

export const TopicDetailPage: React.FC<{ topicId: string }> = ({ topicId }) => {
  const {
    allTopics,
    allEpisodes,
    goBack,
    playEpisode,
    toggleEpisodeInTopic,
    deleteCustomTopic,
  } = usePodcast();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  const topic = allTopics.find((t) => t.id === topicId);

  const topicEpisodes = useMemo(() => {
    if (!topic) return [];
    const set = new Set(topic.episodeIds);
    return allEpisodes.filter((e) => set.has(e.id));
  }, [topic, allEpisodes]);

  const playableList = useMemo(
    () => topicEpisodes.filter((e) => e.playbackStatus === 'playable'),
    [topicEpisodes]
  );

  const candidateEpisodes = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return allEpisodes
      .filter((e) => {
        if (!q) return true;
        return (
          e.episodeTitle.toLowerCase().includes(q) ||
          e.showTitle.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 24);
  }, [allEpisodes, pickerQuery]);

  if (!topic) {
    return (
      <div className="page-container">
        <button type="button" className="btn sm" onClick={goBack}>
          <ArrowLeft size={14} /> 返回上一级
        </button>
        <div className="empty-state" style={{ marginTop: 16 }}>
          未找到该专题。
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <button type="button" className="btn sm" onClick={goBack}>
          <ArrowLeft size={14} /> 返回上一级
        </button>
        {!topic.isBuiltin && (
          <button
            type="button"
            className="btn sm"
            style={{ color: 'var(--danger)' }}
            onClick={() => {
              deleteCustomTopic(topic.id);
              goBack();
            }}
          >
            <Trash2 size={14} /> 删除专题
          </button>
        )}
      </div>

      <section
        className="hero-card"
        style={{
          gridTemplateColumns: '1fr',
          marginBottom: 24,
          borderLeft: `5px solid ${topic.accentColor}`,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <div className="topic-badge" style={{ background: topic.accentColor }}>
              {topic.coverEmoji}
            </div>
            <span className="badge accent">全网经典播客专题</span>
            <span className="badge neutral tabular">{topicEpisodes.length} 期已收录</span>
          </div>
          <h1 className="masthead-title" style={{ marginBottom: 8 }}>
            {topic.title}
          </h1>
          <p style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>
            {topic.subtitle}
          </p>
          <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
            {topic.description}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {playableList.length > 0 && (
              <button
                type="button"
                className="btn primary"
                onClick={() => void playEpisode(playableList[0], playableList)}
              >
                <Play size={15} /> 连播本专题 ({playableList.length} 期可直连)
              </button>
            )}
            <button type="button" className="btn" onClick={() => setPickerOpen((v) => !v)}>
              <Plus size={15} /> {pickerOpen ? '收起选片器' : '增删收录单集'}
            </button>
          </div>
        </div>
      </section>

      {pickerOpen && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
            从已收录节目库挑选单集加入「{topic.title}」
          </div>
          <input
            className="input"
            placeholder="输入节目名、单集标题或分类关键词筛选…"
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
            style={{ marginBottom: 10 }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
            {candidateEpisodes.map((ep) => {
              const inside = topic.episodeIds.includes(ep.id);
              return (
                <div
                  key={ep.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--bg)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ep.episodeTitle}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                      {ep.showTitle} · {ep.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`btn sm ${inside ? 'primary' : 'subtle'}`}
                    onClick={() => toggleEpisodeInTopic(topic.id, ep.id)}
                  >
                    {inside ? '已收录' : '+ 收录'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {topicEpisodes.length > 0 ? (
        <div className="episode-list">
          {topicEpisodes.map((ep) => (
            <EpisodeCard key={ep.id} episode={ep} queueContext={playableList} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          该专题暂时还没有单集，点击上方「增删收录单集」即可长期积累值得反复听的优质节目。
        </div>
      )}
    </div>
  );
};
