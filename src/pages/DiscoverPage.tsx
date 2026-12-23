import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Flame,
  History,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Moon,
  WifiOff,
} from 'lucide-react';
import { EpisodeCard } from '../components/EpisodeCard';
import { usePodcast } from '../context/PodcastContext';
import { PLATFORM_META, PRIMARY_CATEGORIES } from '../data/taxonomy';
import type { PrimaryCategory } from '../types/podcast';
import {
  buildCoverFallback,
  formatDateTime,
  formatDurationShort,
  formatRelativeDate,
} from '../utils/format';
import { buildPersonalizedRecommendations } from '../utils/recommendations';

export const DiscoverPage: React.FC = () => {
  const {
    loading,
    refreshing,
    isOffline,
    lastUpdatedAt,
    charts,
    allShows,
    allEpisodes,
    allTopics,
    library,
    navigate,
    playEpisode,
    refreshAllSources,
    setTheme,
    createCustomTopic,
  } = usePodcast();

  const [hotPeriod, setHotPeriod] = useState<'today' | 'week' | 'month'>('today');
  const [quickCat, setQuickCat] = useState<PrimaryCategory>('人工智能');
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicSub, setNewTopicSub] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');

  const playableEpisodes = useMemo(
    () => allEpisodes.filter((e) => e.playbackStatus === 'playable'),
    [allEpisodes]
  );

  // 今日推荐：优先选取带封面的最新可播优质单集
  const heroEpisode = useMemo(() => {
    return (
      playableEpisodes.find((e) => e.rank != null && e.cover) ||
      playableEpisodes.find((e) => e.topicIds.length > 0 && e.cover) ||
      playableEpisodes[0] ||
      allEpisodes[0] ||
      null
    );
  }, [playableEpisodes, allEpisodes]);

  // 继续收听
  const continueListening = useMemo(() => {
    return Object.values(library.progressMap)
      .filter((p) => !p.completed && p.currentTime > 10)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => allEpisodes.find((e) => e.id === p.episodeId))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .slice(0, 6);
  }, [library.progressMap, allEpisodes]);

  // 我的订阅更新
  const subscriptionUpdates = useMemo(() => {
    if (library.subscribedShowIds.length === 0) return [];
    const subSet = new Set(library.subscribedShowIds);
    return allEpisodes.filter((e) => subSet.has(e.showId)).slice(0, 8);
  }, [library.subscribedShowIds, allEpisodes]);

  // 全网热门（优先真实榜单推荐）
  const networkHotShows = useMemo(() => {
    const entries = charts?.siteRecommended || charts?.appleOfficialTop || [];
    return entries.slice(0, 12);
  }, [charts]);

  // 今日/本周/本月热门真实单集
  const hotPeriodEpisodes = useMemo(() => {
    const nowMs = Date.now();
    const days = hotPeriod === 'today' ? 10 : hotPeriod === 'week' ? 30 : 120;
    const within = playableEpisodes.filter((e) => {
      if (!e.publishedAt) return false;
      return (nowMs - new Date(e.publishedAt).getTime()) / 86400000 <= days;
    });
    const list = within.length >= 4 ? within : playableEpisodes;
    return [...list]
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
      .slice(0, 6);
  }, [playableEpisodes, hotPeriod]);

  // 历史经典（经典专题与历史/商业/人文长青单集）
  const classicEpisodes = useMemo(() => {
    const picks = playableEpisodes.filter(
      (e) =>
        e.topicIds.includes('china-history') ||
        e.topicIds.includes('business-thinking') ||
        e.topicIds.includes('game-theory-econ') ||
        e.category === '中国历史' ||
        e.category === '哲学思维'
    );
    // 每个节目最多取 1 期，提升多样性
    const seenShow = new Set<string>();
    const result = [];
    for (const ep of picks) {
      if (seenShow.has(ep.showId)) continue;
      seenShow.add(ep.showId);
      result.push(ep);
      if (result.length >= 6) break;
    }
    return result;
  }, [playableEpisodes]);

  // 最新更新
  const latestEpisodes = useMemo(() => allEpisodes.slice(0, 8), [allEpisodes]);

  // 分类精选
  const categorySpotlight = useMemo(
    () => allEpisodes.filter((e) => e.category === quickCat).slice(0, 5),
    [allEpisodes, quickCat]
  );

  // 个性化推荐（本地算法）
  const personalized = useMemo(
    () => buildPersonalizedRecommendations(allEpisodes, library, 6),
    [allEpisodes, library]
  );

  const toggleQuickTheme = () => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    setTheme(isDark ? 'light' : 'dark');
  };

  if (loading && allEpisodes.length === 0) {
    return (
      <div className="page-container">
        <div className="skeleton" style={{ height: 44, marginBottom: 20 }} />
        <div className="skeleton" style={{ height: 210, marginBottom: 24 }} />
        <div className="grid-2">
          <div className="skeleton" style={{ height: 120 }} />
          <div className="skeleton" style={{ height: 120 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* 1. 顶部搜索栏 */}
      <div className="top-bar">
        <button
          type="button"
          className="search-trigger"
          onClick={() => navigate({ searchOpen: true, searchInitialQuery: '' })}
        >
          <Search size={17} />
          <span>搜索中文播客、主播、单集或实时检索 Apple 目录…</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={() => void refreshAllSources()}
          disabled={refreshing}
          title="手动刷新数据源"
          aria-label="手动刷新数据源"
        >
          <RefreshCw size={17} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={toggleQuickTheme}
          title="切换浅色 / 深色模式"
          aria-label="切换浅色或深色模式"
        >
          {library.preferences.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>

      {isOffline && (
        <div className="notice-box warn" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <WifiOff size={16} />
          当前处于离线状态：可正常浏览已缓存节目资料、历史榜单、笔记与本地导入音频。
        </div>
      )}

      {/* 杂志刊头 */}
      <header className="masthead">
        <div>
          <div className="masthead-kicker">PODCAST HUB · 中文播客策展与聚合</div>
          <h1 className="masthead-title">播客发现</h1>
          <p className="masthead-sub">
            已聚合 {allShows.length} 档真实节目 · {allEpisodes.length} 期单集（{playableEpisodes.length}{' '}
            期可站内直连播放）· 最近更新 {formatDateTime(lastUpdatedAt)}
          </p>
        </div>
        <button
          type="button"
          className="btn sm"
          onClick={() => navigate({ tab: 'profile', adminOpen: true })}
        >
          <Plus size={14} /> 添加 RSS / 小宇宙链接
        </button>
      </header>

      {/* 2. 今日推荐（Editorial Hero） */}
      {heroEpisode && (
        <section className="section-block" aria-label="今日推荐">
          <div className="section-head">
            <div>
              <h2 className="section-title">
                <Sparkles size={18} color="var(--accent)" /> 今日推荐
              </h2>
              <div className="section-sub">编辑部精选 · 真实公开源直连试听</div>
            </div>
          </div>

          <div className="hero-card">
            <img
              src={heroEpisode.cover || buildCoverFallback(heroEpisode.showTitle)}
              alt={heroEpisode.showTitle}
              className="hero-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = buildCoverFallback(heroEpisode.showTitle);
              }}
            />
            <div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                <span className="badge accent">今日主编精选</span>
                <span className="badge neutral">{PLATFORM_META[heroEpisode.platform].name}</span>
                <span className="badge neutral">{heroEpisode.category}</span>
                {heroEpisode.rank != null && (
                  <span className="badge success tabular">Apple 官方榜 #{heroEpisode.rank}</span>
                )}
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: 20, lineHeight: 1.35 }}>
                {heroEpisode.episodeTitle}
              </h3>
              <p
                style={{
                  margin: '0 0 14px',
                  fontSize: 13.5,
                  lineHeight: 1.6,
                  color: 'var(--ink-secondary)',
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {heroEpisode.description || `${heroEpisode.showTitle} · 主播：${heroEpisode.host}`}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => void playEpisode(heroEpisode, playableEpisodes.slice(0, 20))}
                >
                  <Play size={15} /> 立即收听 ({formatDurationShort(heroEpisode.durationSec)})
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => navigate({ selectedShowId: heroEpisode.showId })}
                >
                  查看《{heroEpisode.showTitle}》
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 特色核心模块：全网经典播客专题 */}
      <section className="section-block" aria-label="全网经典播客专题">
        <div className="section-head">
          <div>
            <h2 className="section-title">
              <Compass size={18} color="var(--accent)" /> 全网经典播客专题
            </h2>
            <div className="section-sub">解决「全网这么多播客，到底哪些值得听」· 可长期沉淀你的精选单集</div>
          </div>
          <button type="button" className="link-btn" onClick={() => setTopicModalOpen(true)}>
            <Plus size={14} /> 新建专题
          </button>
        </div>

        <div className="horizontal-rail">
          {allTopics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className="topic-card"
              onClick={() => navigate({ selectedTopicId: topic.id })}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div className="topic-badge" style={{ background: topic.accentColor }}>
                    {topic.coverEmoji}
                  </div>
                  <span className="badge neutral tabular">{topic.episodeIds.length} 期已收录</span>
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6, lineHeight: 1.3 }}>
                  {topic.title}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.5,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {topic.subtitle}
                </div>
              </div>
              <div
                style={{
                  marginTop: 14,
                  fontSize: 12,
                  fontWeight: 600,
                  color: topic.accentColor,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                进入专题收听 <ChevronRight size={14} />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 10. 继续收听 */}
      {continueListening.length > 0 && (
        <section className="section-block" aria-label="继续收听">
          <div className="section-head">
            <h2 className="section-title">
              <History size={18} /> 继续收听
            </h2>
            <button type="button" className="link-btn" onClick={() => navigate({ tab: 'library' })}>
              全部记录 <ChevronRight size={14} />
            </button>
          </div>
          <div className="episode-list">
            {continueListening.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={continueListening} compact />
            ))}
          </div>
        </section>
      )}

      {/* 11. 我的订阅更新 */}
      <section className="section-block" aria-label="我的订阅更新">
        <div className="section-head">
          <div>
            <h2 className="section-title">我的订阅更新</h2>
            <div className="section-sub">
              {library.subscribedShowIds.length > 0
                ? `已订阅 ${library.subscribedShowIds.length} 档播客`
                : '订阅喜爱的节目后，最新单集将第一时间出现在这里'}
            </div>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate({ tab: 'library' })}>
            管理订阅 <ChevronRight size={14} />
          </button>
        </div>

        {subscriptionUpdates.length > 0 ? (
          <div className="episode-list">
            {subscriptionUpdates.slice(0, 4).map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={subscriptionUpdates} compact />
            ))}
          </div>
        ) : (
          <div className="panel" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
              还没有订阅播客。点击任意节目进入详情页即可订阅，或在「排行榜」快速挑选头部中文节目。
            </div>
            <button type="button" className="btn sm primary" onClick={() => navigate({ tab: 'charts' })}>
              去排行榜挑节目
            </button>
          </div>
        )}
      </section>

      {/* 3. 全网热门（横向滑动专题栏目） */}
      <section className="section-block" aria-label="全网热门">
        <div className="section-head">
          <div>
            <h2 className="section-title">
              <Flame size={18} color="var(--accent)" /> 全网热门
            </h2>
            <div className="section-sub">综合 Apple 中国区官方榜与公开 RSS 活跃节目（本站综合推荐）</div>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate({ tab: 'charts' })}>
            完整排行榜 <ChevronRight size={14} />
          </button>
        </div>

        <div className="horizontal-rail">
          {networkHotShows.map((entry) => {
            const matchedShow = allShows.find((s) => s.id === entry.showId);
            const cover = entry.cover || matchedShow?.cover || buildCoverFallback(entry.showTitle);
            return (
              <div
                key={`${entry.showId}-${entry.rank}`}
                className="rail-card"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  if (matchedShow) {
                    navigate({ selectedShowId: matchedShow.id });
                  } else {
                    window.open(entry.originalUrl, '_blank', 'noopener,noreferrer');
                  }
                }}
              >
                <div style={{ position: 'relative' }}>
                  <img
                    src={cover}
                    alt={entry.showTitle}
                    className="rail-cover"
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = buildCoverFallback(entry.showTitle);
                    }}
                  />
                  <span
                    className="badge tabular"
                    style={{
                      position: 'absolute',
                      top: 8,
                      left: 8,
                      background: 'rgba(20,19,18,0.82)',
                      color: '#fff',
                    }}
                  >
                    #{entry.rank}
                  </span>
                </div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 14,
                    marginBottom: 4,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {entry.showTitle}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>
                  {entry.host}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <span className="badge neutral">{entry.category}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4/5/6. 今日热榜 / 本周热榜 / 本月热门 */}
      <section className="section-block" aria-label="近期热门单集">
        <div className="section-head">
          <div>
            <h2 className="section-title">近期热门单集</h2>
            <div className="section-sub">真实公开 RSS 更新 × 官方榜单关联</div>
          </div>
          <div className="chip-row">
            {[
              { id: 'today' as const, label: '今日热榜' },
              { id: 'week' as const, label: '本周热榜' },
              { id: 'month' as const, label: '本月热门' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`chip ${hotPeriod === tab.id ? 'active' : ''}`}
                style={{ padding: '5px 12px', fontSize: 12.5 }}
                onClick={() => setHotPeriod(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="episode-list">
          {hotPeriodEpisodes.map((ep) => (
            <EpisodeCard key={ep.id} episode={ep} queueContext={hotPeriodEpisodes} />
          ))}
        </div>
      </section>

      {/* 7. 历史经典 */}
      <section className="section-block" aria-label="历史经典">
        <div className="section-head">
          <div>
            <h2 className="section-title">历史经典</h2>
            <div className="section-sub">经得起时间检验的商业、历史与思辨长青节目</div>
          </div>
          <button
            type="button"
            className="link-btn"
            onClick={() => navigate({ selectedTopicId: 'china-history' })}
          >
            更多经典 <ChevronRight size={14} />
          </button>
        </div>
        <div className="horizontal-rail">
          {classicEpisodes.map((ep) => (
            <div key={ep.id} className="rail-card">
              <img
                src={ep.cover || buildCoverFallback(ep.showTitle)}
                alt={ep.showTitle}
                className="rail-cover"
                loading="lazy"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = buildCoverFallback(ep.showTitle);
                }}
              />
              <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600, marginBottom: 4 }}>
                {ep.showTitle}
              </div>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 650,
                  lineHeight: 1.4,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  marginBottom: 8,
                }}
              >
                {ep.episodeTitle}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginBottom: 10 }}>
                {formatDurationShort(ep.durationSec)} · {formatRelativeDate(ep.publishedAt)}
              </div>
              <button
                type="button"
                className="btn primary sm"
                style={{ marginTop: 'auto' }}
                onClick={() => void playEpisode(ep, classicEpisodes)}
              >
                <Play size={12} /> 立即播放
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 9. 分类精选 */}
      <section className="section-block" aria-label="分类精选">
        <div className="section-head">
          <h2 className="section-title">分类精选</h2>
          <button type="button" className="link-btn" onClick={() => navigate({ tab: 'categories' })}>
            全部 16 分类 <ChevronRight size={14} />
          </button>
        </div>
        <div className="chip-scroll" style={{ marginBottom: 12 }}>
          {PRIMARY_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip ${quickCat === c.id ? 'active' : ''}`}
              onClick={() => setQuickCat(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
        {categorySpotlight.length > 0 ? (
          <div className="episode-list">
            {categorySpotlight.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={categorySpotlight} compact />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            该分类暂未收录节目，你可以在「我的 → 数据管理」添加对应领域的公开 RSS 地址。
          </div>
        )}
      </section>

      {/* 12. 个性化推荐 */}
      <section className="section-block" aria-label="个性化推荐">
        <div className="section-head">
          <div>
            <h2 className="section-title">为你推荐</h2>
            <div className="section-sub">
              纯本地推荐算法 · 依据你的订阅、收藏、完播与兴趣标签计算（不上传任何隐私数据）
            </div>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate({ tab: 'profile' })}>
            调整兴趣标签 <ChevronRight size={14} />
          </button>
        </div>
        <div className="episode-list">
          {personalized.map(({ episode, reason }) => (
            <EpisodeCard
              key={episode.id}
              episode={episode}
              reasonBadge={reason}
              queueContext={personalized.map((p) => p.episode)}
            />
          ))}
        </div>
      </section>

      {/* 8. 最新更新 */}
      <section className="section-block" aria-label="最新更新">
        <div className="section-head">
          <div>
            <h2 className="section-title">最新更新</h2>
            <div className="section-sub">按公开 RSS 真实发布时间排序</div>
          </div>
        </div>
        <div className="episode-list">
          {latestEpisodes.map((ep) => (
            <EpisodeCard key={ep.id} episode={ep} queueContext={latestEpisodes} />
          ))}
        </div>
      </section>

      {/* 新建自定义经典专题弹窗 */}
      {topicModalOpen && (
        <div className="modal-backdrop" onClick={() => setTopicModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>新建「经典播客专题」</h3>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 0 }}>
              创建你自己的长期主题清单，随后可在任意单集的「更多」菜单中一键收录进专题。
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                className="input"
                placeholder="专题标题（例如：投资必听50期、产品经理思维）"
                value={newTopicTitle}
                onChange={(e) => setNewTopicTitle(e.target.value)}
              />
              <input
                className="input"
                placeholder="一句话副标题"
                value={newTopicSub}
                onChange={(e) => setNewTopicSub(e.target.value)}
              />
              <textarea
                className="textarea"
                rows={3}
                placeholder="专题介绍与收录标准"
                value={newTopicDesc}
                onChange={(e) => setNewTopicDesc(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="btn" onClick={() => setTopicModalOpen(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    if (!newTopicTitle.trim()) return;
                    createCustomTopic(newTopicTitle, newTopicSub, newTopicDesc, '#C8552D');
                    setNewTopicTitle('');
                    setNewTopicSub('');
                    setNewTopicDesc('');
                    setTopicModalOpen(false);
                  }}
                >
                  创建专题
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
