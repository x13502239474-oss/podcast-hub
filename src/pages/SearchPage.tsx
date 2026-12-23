import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Globe,
  History,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { appleAdapter } from '../adapters/appleAdapter';
import { EpisodeCard } from '../components/EpisodeCard';
import { usePodcast } from '../context/PodcastContext';
import { HOT_SEARCH_TERMS, PLATFORM_META, PRIMARY_CATEGORIES } from '../data/taxonomy';
import type { PlatformId, PodcastShow, PrimaryCategory } from '../types/podcast';
import { buildCoverFallback } from '../utils/format';
import { buildSearchSuggestions, searchLocalEpisodes, type SearchFilters } from '../utils/search';

export const SearchPage: React.FC = () => {
  const {
    allShows,
    allEpisodes,
    library,
    route,
    goBack,
    addSearchHistory,
    clearSearchHistory,
    importFromUrl,
    notify,
  } = usePodcast();

  const [filters, setFilters] = useState<SearchFilters>({
    query: route.searchInitialQuery || '',
    platform: 'all',
    category: 'all',
    timeRange: 'all',
    durationRange: 'all',
    sortBy: 'relevance',
  });

  const [liveLoading, setLiveLoading] = useState(false);
  const [liveShows, setLiveShows] = useState<PodcastShow[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveSearchedTerm, setLiveSearchedTerm] = useState<string>('');
  const [importingId, setImportingId] = useState<string | null>(null);

  const localResults = useMemo(
    () => searchLocalEpisodes(allEpisodes, filters),
    [allEpisodes, filters]
  );

  const suggestions = useMemo(
    () => buildSearchSuggestions(filters.query, allShows, allEpisodes, HOT_SEARCH_TERMS),
    [filters.query, allShows, allEpisodes]
  );

  const runLiveAppleSearch = async (termOverride?: string) => {
    const q = (termOverride ?? filters.query).trim();
    if (!q) return;
    addSearchHistory(q);
    setLiveLoading(true);
    setLiveError(null);
    setLiveSearchedTerm(q);
    try {
      const res = await appleAdapter.searchLive?.(q);
      if (res?.error) {
        setLiveError(res.error);
        setLiveShows([]);
      } else {
        setLiveShows(res?.shows || []);
      }
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : String(err));
      setLiveShows([]);
    } finally {
      setLiveLoading(false);
    }
  };

  const handleImportLiveShow = async (show: PodcastShow) => {
    const targetUrl = show.feedUrl || show.originalUrl;
    if (!targetUrl) return;
    setImportingId(show.id);
    try {
      await importFromUrl(targetUrl, show.category);
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="page-container">
      {/* 顶部搜索输入栏 */}
      <div className="top-bar">
        <button type="button" className="icon-btn" onClick={goBack} aria-label="返回上一级">
          <ArrowLeft size={18} />
        </button>

        <div style={{ flex: 1, position: 'relative' }}>
          <input
            className="input"
            style={{ paddingLeft: 38, paddingRight: 36, borderRadius: 999 }}
            placeholder="搜索标题、播客专辑、主播、简介、标签或文字稿…"
            value={filters.query}
            autoFocus
            onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filters.query.trim()) {
                void runLiveAppleSearch();
              }
            }}
          />
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 13,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--ink-muted)',
            }}
          />
          {filters.query && (
            <button
              type="button"
              className="icon-btn ghost"
              style={{
                position: 'absolute',
                right: 2,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
              }}
              onClick={() => setFilters((f) => ({ ...f, query: '' }))}
              aria-label="清空搜索词"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <button
          type="button"
          className="btn primary sm"
          onClick={() => void runLiveAppleSearch()}
          disabled={liveLoading || !filters.query.trim()}
        >
          <Globe size={14} /> {liveLoading ? '检索中…' : '全网检索'}
        </button>
      </div>

      {/* 明确标注搜索范围 */}
      <div className="notice-box" style={{ marginBottom: 14 }}>
        <strong>搜索范围说明：</strong>
        输入关键词时实时检索<strong>本地已收录的全部跨平台节目</strong>（含标题、专辑、主播、简介、分类、标签与已获取文字稿）；点击「全网检索」可实时调用{' '}
        <strong>Apple Podcasts 中国区官方目录 API</strong> 发现新节目并一键导入公开 RSS。未开放公开实时搜索接口的平台（小宇宙/喜马拉雅/荔枝/得到）仅检索本地已收录数据，绝不伪造结果。
      </div>

      {/* 热门搜索 & 搜索历史 & 自动建议 */}
      {!filters.query.trim() ? (
        <div className="panel" style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {library.searchHistory.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <History size={14} /> 搜索历史
                </span>
                <button type="button" className="link-btn" onClick={clearSearchHistory}>
                  <Trash2 size={12} /> 清空
                </button>
              </div>
              <div className="chip-row">
                {library.searchHistory.map((h) => (
                  <button
                    key={h}
                    type="button"
                    className="chip"
                    onClick={() => {
                      setFilters((f) => ({ ...f, query: h }));
                      void runLiveAppleSearch(h);
                    }}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div style={{ fontSize: 13, fontWeight: 650, marginBottom: 8 }}>热门搜索词</div>
            <div className="chip-row">
              {HOT_SEARCH_TERMS.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setFilters((f) => ({ ...f, query: term }));
                    addSearchHistory(term);
                  }}
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        suggestions.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div className="chip-scroll">
              <span style={{ fontSize: 12, color: 'var(--ink-muted)', alignSelf: 'center', whiteSpace: 'nowrap' }}>
                建议：
              </span>
              {suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  className="chip"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => setFilters((f) => ({ ...f, query: sug }))}
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>
        )
      )}

      {/* 多维筛选器：平台 / 分类 / 时间 / 时长 / 排序 */}
      <div
        className="panel"
        style={{
          marginBottom: 18,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
          gap: 10,
        }}
      >
        <div>
          <label style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
            平台筛选
          </label>
          <select
            className="select"
            style={{ padding: '7px 8px', fontSize: 13 }}
            value={filters.platform}
            onChange={(e) => setFilters((f) => ({ ...f, platform: e.target.value as PlatformId | 'all' }))}
          >
            <option value="all">全部平台</option>
            {(Object.keys(PLATFORM_META) as PlatformId[]).map((pid) => (
              <option key={pid} value={pid}>
                {PLATFORM_META[pid].name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
            分类筛选
          </label>
          <select
            className="select"
            style={{ padding: '7px 8px', fontSize: 13 }}
            value={filters.category}
            onChange={(e) =>
              setFilters((f) => ({ ...f, category: e.target.value as PrimaryCategory | 'all' }))
            }
          >
            <option value="all">全部分类</option>
            {PRIMARY_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
            发布时间
          </label>
          <select
            className="select"
            style={{ padding: '7px 8px', fontSize: 13 }}
            value={filters.timeRange}
            onChange={(e) =>
              setFilters((f) => ({ ...f, timeRange: e.target.value as SearchFilters['timeRange'] }))
            }
          >
            <option value="all">不限时间</option>
            <option value="7d">近 7 天</option>
            <option value="30d">近 30 天</option>
            <option value="365d">近 1 年</option>
          </select>
        </div>

        <div>
          <label style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
            节目时长
          </label>
          <select
            className="select"
            style={{ padding: '7px 8px', fontSize: 13 }}
            value={filters.durationRange}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                durationRange: e.target.value as SearchFilters['durationRange'],
              }))
            }
          >
            <option value="all">不限时长</option>
            <option value="short">20 分钟以内</option>
            <option value="medium">20 - 60 分钟</option>
            <option value="long">60 分钟以上</option>
          </select>
        </div>

        <div>
          <label style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
            排序方式
          </label>
          <select
            className="select"
            style={{ padding: '7px 8px', fontSize: 13 }}
            value={filters.sortBy}
            onChange={(e) =>
              setFilters((f) => ({ ...f, sortBy: e.target.value as SearchFilters['sortBy'] }))
            }
          >
            <option value="relevance">相关度优先</option>
            <option value="latest">最新发布优先</option>
            <option value="rank">官方排名热度优先</option>
          </select>
        </div>
      </div>

      {/* Apple Podcasts 中国区实时在线搜索结果 */}
      {liveSearchedTerm && (
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title">
                Apple Podcasts 中国区实时搜索：「{liveSearchedTerm}」
              </h2>
              <div className="section-sub">实时官方目录 · 支持一键导入其公开 RSS 并订阅</div>
            </div>
            <span className="badge success tabular">{liveShows.length} 档节目</span>
          </div>

          {liveError ? (
            <div className="notice-box warn">Apple 实时检索失败：{liveError}（本地检索结果不受影响）</div>
          ) : liveShows.length === 0 && !liveLoading ? (
            <div className="notice-box">Apple 中国区目录未找到与「{liveSearchedTerm}」匹配的节目。</div>
          ) : (
            <div className="grid-2">
              {liveShows.map((show) => (
                <div key={show.id} className="panel" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <img
                    src={show.cover || buildCoverFallback(show.title)}
                    alt={show.title}
                    style={{ width: 58, height: 58, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }}
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = buildCoverFallback(show.title);
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 14,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {show.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {show.host} · {show.category}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn primary sm"
                        disabled={importingId === show.id}
                        onClick={() => void handleImportLiveShow(show)}
                      >
                        <Plus size={12} />
                        {importingId === show.id ? '导入中…' : show.feedUrl ? '导入RSS订阅' : '收录元数据'}
                      </button>
                      <a
                        href={show.originalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn sm subtle"
                      >
                        <ExternalLink size={12} /> 原平台
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 本地跨平台收录结果 */}
      <section className="section-block">
        <div className="section-head">
          <div>
            <h2 className="section-title">本地已收录节目匹配 ({localResults.length})</h2>
            <div className="section-sub">覆盖喜马拉雅公开 RSS、独立播客 RSS、荔枝、小宇宙公开元数据、本地音频</div>
          </div>
          {filters.query.trim() && (
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                notify('正在向 Apple 官方目录发起实时检索…');
                void runLiveAppleSearch();
              }}
            >
              没找到？实时搜 Apple 目录
            </button>
          )}
        </div>

        {localResults.length === 0 ? (
          <div className="empty-state">
            本地已收录库中未找到匹配单集，可尝试放宽筛选条件，或点击右上角「全网检索」实时搜索 Apple 中国区目录。
          </div>
        ) : (
          <div className="episode-list">
            {localResults.slice(0, 40).map(({ episode, matchedFields }) => (
              <EpisodeCard
                key={episode.id}
                episode={episode}
                reasonBadge={matchedFields.length > 0 ? `命中：${matchedFields.join('/')}` : undefined}
                queueContext={localResults.map((r) => r.episode)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
