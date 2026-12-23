import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  ExternalLink,
  Info,
  RefreshCw,
  Trophy,
  Upload,
} from 'lucide-react';
import { usePodcast } from '../context/PodcastContext';
import { PLATFORM_META, PRIMARY_CATEGORIES } from '../data/taxonomy';
import type { ChartEntry, PlatformId, PrimaryCategory } from '../types/podcast';
import { computeShowHistoryStats, filterSnapshotsByPeriod } from '../utils/charts';
import { buildCoverFallback, formatDateTime, formatPublicMetric } from '../utils/format';

type ChartDimension =
  | 'overall'
  | 'apple'
  | 'ximalaya'
  | 'xiaoyuzhou'
  | 'lizhi'
  | 'dedao'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'classic'
  | 'trending'
  | 'engagement'
  | 'new_shows'
  | 'category';

const CHART_TABS: { id: ChartDimension; label: string }[] = [
  { id: 'overall', label: '全网综合榜' },
  { id: 'apple', label: 'Apple官方榜' },
  { id: 'ximalaya', label: '喜马拉雅榜' },
  { id: 'xiaoyuzhou', label: '小宇宙榜' },
  { id: 'lizhi', label: '荔枝榜' },
  { id: 'dedao', label: '得到榜' },
  { id: 'daily', label: '日榜' },
  { id: 'weekly', label: '周榜' },
  { id: 'monthly', label: '月榜' },
  { id: 'yearly', label: '年度榜' },
  { id: 'classic', label: '历史经典榜' },
  { id: 'trending', label: '最新热门榜' },
  { id: 'engagement', label: '高互动榜' },
  { id: 'new_shows', label: '新节目榜' },
  { id: 'category', label: '分类排行榜' },
];

export const ChartsPage: React.FC = () => {
  const {
    charts,
    chartHistory,
    allShows,
    allEpisodes,
    refreshing,
    refreshAllSources,
    importChartHistoryFile,
    navigate,
    notify,
  } = usePodcast();

  const [activeChart, setActiveChart] = useState<ChartDimension>('overall');
  const [selectedCategory, setSelectedCategory] = useState<PrimaryCategory>('人工智能');
  const [historyMode, setHistoryMode] = useState<'live' | 'snapshot'>('live');
  const [periodMode, setPeriodMode] = useState<'day' | 'week' | 'month'>('day');
  const [selectedDate, setSelectedDate] = useState<string>(
    charts?.date || new Date().toISOString().slice(0, 10)
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const availableDates = useMemo(
    () => Array.from(new Set(chartHistory.map((s) => s.date))).sort((a, b) => b.localeCompare(a)),
    [chartHistory]
  );

  // 根据当前选中的榜单维度构建真实展示数据与诚实说明
  const activeChartView = useMemo<{
    title: string;
    badge: string;
    isOfficial: boolean;
    explanation: string;
    entries: ChartEntry[];
  }>(() => {
    const today = charts?.date || new Date().toISOString().slice(0, 10);
    const appleTop = charts?.appleOfficialTop || [];
    const siteRec = charts?.siteRecommended || [];

    if (activeChart === 'apple' || activeChart === 'daily') {
      return {
        title:
          activeChart === 'apple'
            ? 'Apple Podcasts 中国区官方播客总榜'
            : '今日官方日榜（基于 Apple 中国区实时官方榜）',
        badge: '官方公开榜单',
        isOfficial: true,
        explanation:
          '数据直接来自 Apple Podcasts 中国区官方公开接口（itunes.apple.com/cn/rss/toppodcasts），每条记录均保留原始排名、数据日期与原平台链接。',
        entries: appleTop,
      };
    }

    if (activeChart === 'overall' || activeChart === 'weekly' || activeChart === 'monthly' || activeChart === 'yearly') {
      const labelMap = {
        overall: '全网综合推荐榜（本站综合推荐）',
        weekly: '本周综合推荐榜（本站综合推荐）',
        monthly: '本月综合推荐榜（本站综合推荐）',
        yearly: '年度综合推荐榜（本站综合推荐）',
      };
      return {
        title: labelMap[activeChart],
        badge: '本站综合推荐',
        isOfficial: false,
        explanation:
          charts?.calculationNote ||
          '本站综合推荐按 Apple 官方排名权重、公开 RSS 最近更新活跃度、站内可播状态与专题策展收录加权计算，绝不把不同平台的播放量直接混比。',
        entries: siteRec,
      };
    }

    if (activeChart === 'ximalaya' || activeChart === 'xiaoyuzhou' || activeChart === 'lizhi' || activeChart === 'dedao') {
      const plat = activeChart as PlatformId;
      const platShows = allShows.filter((s) => s.platform === plat);
      const notice = charts?.platformNotice?.[plat] || PLATFORM_META[plat].accessNote;
      const entries: ChartEntry[] = platShows.map((s, idx) => ({
        chartName: `${PLATFORM_META[plat].name} · 本站收录推荐（非平台官方榜）`,
        platform: plat,
        chartType: 'site_recommended',
        rank: idx + 1,
        showId: s.id,
        showTitle: s.title,
        host: s.host,
        cover: s.cover,
        category: s.category,
        date: today,
        originalUrl: s.originalUrl,
        dataSource: s.dataSource,
        publicPlayCount: s.publicPlayCount,
        publicEngagementCount: s.publicEngagementCount,
      }));
      return {
        title: `${PLATFORM_META[plat].name}已收录节目推荐榜`,
        badge: '本站收录整理 · 非官方榜',
        isOfficial: false,
        explanation: `${notice} 本站严格遵守「无官方公开接口时不伪造官方榜」原则，以下展示本站已真实收录的 ${PLATFORM_META[plat].name} 节目，也可通过右上角导入来源明确的官方历史榜单文件。`,
        entries,
      };
    }

    if (activeChart === 'classic') {
      const classicShows = allShows.filter((s) => s.topicIds.length > 0);
      return {
        title: '历史经典榜（本站综合推荐）',
        badge: '本站综合推荐 · 长青策展',
        isOfficial: false,
        explanation: '汇总入选「全网经典播客专题」的长期高口碑真实中文节目，按专题覆盖度与官方榜单关联排序。',
        entries: classicShows
          .sort((a, b) => b.topicIds.length - a.topicIds.length || (a.rank ?? 999) - (b.rank ?? 999))
          .map((s, idx) => ({
            chartName: '历史经典榜（本站综合推荐）',
            platform: s.platform,
            chartType: 'site_recommended',
            rank: idx + 1,
            showId: s.id,
            showTitle: s.title,
            host: s.host,
            cover: s.cover,
            category: s.category,
            date: today,
            originalUrl: s.originalUrl,
            dataSource: s.dataSource,
            publicPlayCount: s.publicPlayCount,
            publicEngagementCount: s.publicEngagementCount,
          })),
      };
    }

    if (activeChart === 'trending' || activeChart === 'new_shows') {
      const sorted = [...allShows]
        .filter((s) => s.latestPublishedAt)
        .sort((a, b) => (b.latestPublishedAt || '').localeCompare(a.latestPublishedAt || ''))
        .slice(0, 25);
      return {
        title: activeChart === 'trending' ? '最新热门更新榜（本站综合推荐）' : '新锐与活跃节目榜（本站综合推荐）',
        badge: '本站综合推荐 · 按真实更新时间',
        isOfficial: false,
        explanation: '根据真实公开 RSS 最近一期发布时间与更新活跃度生成，每条均可点击试听或追溯原始订阅源。',
        entries: sorted.map((s, idx) => ({
          chartName: '最新热门更新榜（本站综合推荐）',
          platform: s.platform,
          chartType: 'site_recommended',
          rank: idx + 1,
          showId: s.id,
          showTitle: s.title,
          host: s.host,
          cover: s.cover,
          category: s.category,
          date: today,
          originalUrl: s.originalUrl,
          dataSource: s.dataSource,
          publicPlayCount: s.publicPlayCount,
          publicEngagementCount: s.publicEngagementCount,
        })),
      };
    }

    if (activeChart === 'engagement') {
      const withEngagement = allShows.filter((s) => s.publicEngagementCount != null);
      return {
        title: '高互动榜',
        badge: '真实公开互动口径',
        isOfficial: false,
        explanation:
          '不同平台的评论/点赞/订阅口径互不相同，不得混合伪造。当前公开 RSS 与 Apple 官方榜单未返回统一公开互动量，仅在数据源提供真实公开互动字段或用户导入外部来源数据后展示。',
        entries: withEngagement
          .sort((a, b) => (b.publicEngagementCount || 0) - (a.publicEngagementCount || 0))
          .map((s, idx) => ({
            chartName: '高互动榜',
            platform: s.platform,
            chartType: 'site_recommended',
            rank: idx + 1,
            showId: s.id,
            showTitle: s.title,
            host: s.host,
            cover: s.cover,
            category: s.category,
            date: today,
            originalUrl: s.originalUrl,
            dataSource: s.dataSource,
            publicPlayCount: s.publicPlayCount,
            publicEngagementCount: s.publicEngagementCount,
          })),
      };
    }

    // 分类排行榜
    const catShows = allShows.filter((s) => s.category === selectedCategory);
    const catFromApple = appleTop.filter((e) => e.category === selectedCategory);
    const merged: ChartEntry[] =
      catShows.length > 0
        ? catShows
            .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
            .map((s, idx) => ({
              chartName: `${selectedCategory}分类排行榜（本站综合推荐）`,
              platform: s.platform,
              chartType: s.rank ? 'official' : 'site_recommended',
              rank: idx + 1,
              showId: s.id,
              showTitle: s.title,
              host: s.host,
              cover: s.cover,
              category: s.category,
              date: today,
              originalUrl: s.originalUrl,
              dataSource: s.dataSource,
              publicPlayCount: s.publicPlayCount,
              publicEngagementCount: s.publicEngagementCount,
            }))
        : catFromApple;

    return {
      title: `「${selectedCategory}」分类排行榜`,
      badge: '分类真实收录 × 官方榜',
      isOfficial: false,
      explanation: `汇总已收录的「${selectedCategory}」分类真实播客，按 Apple 中国区官方排名与更新活跃度排序。`,
      entries: merged,
    };
  }, [activeChart, charts, allShows, selectedCategory]);

  // 历史榜单快照查询
  const matchedSnapshots = useMemo(
    () => filterSnapshotsByPeriod(chartHistory, periodMode, selectedDate),
    [chartHistory, periodMode, selectedDate]
  );

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importChartHistoryFile(file.name, text);
      setHistoryMode('snapshot');
    } catch (err) {
      notify(`历史榜单导入失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="page-container">
      <header className="masthead">
        <div>
          <div className="masthead-kicker">RANKINGS & HISTORICAL SNAPSHOTS</div>
          <h1 className="masthead-title">排行榜</h1>
          <p className="masthead-sub">
            官方公开榜与本站综合推荐严格区分 · 每次更新自动留存历史快照 · 最近同步{' '}
            {formatDateTime(charts?.updatedAt)}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> 导入历史榜单 (JSON/CSV)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            style={{ display: 'none' }}
            onChange={(e) => void handleFileImport(e)}
          />
          <button
            type="button"
            className="btn sm primary"
            onClick={() => void refreshAllSources()}
            disabled={refreshing}
          >
            <RefreshCw size={14} /> {refreshing ? '刷新中…' : '立即更新榜单'}
          </button>
        </div>
      </header>

      {/* 模式切换：实时榜单 vs 历史快照回溯 */}
      <div className="chip-row" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`chip ${historyMode === 'live' ? 'active' : ''}`}
          onClick={() => setHistoryMode('live')}
        >
          <Trophy size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
          实时榜单视图
        </button>
        <button
          type="button"
          className={`chip ${historyMode === 'snapshot' ? 'active' : ''}`}
          onClick={() => setHistoryMode('snapshot')}
        >
          <Calendar size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
          历史榜单快照 ({chartHistory.length} 份)
        </button>
      </div>

      {historyMode === 'live' ? (
        <>
          {/* 15 种榜单类型切换 */}
          <div className="chip-scroll" style={{ marginBottom: 14 }}>
            {CHART_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`chip ${activeChart === t.id ? 'active' : ''}`}
                onClick={() => setActiveChart(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeChart === 'category' && (
            <div className="chip-scroll" style={{ marginBottom: 14 }}>
              {PRIMARY_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip ${selectedCategory === c.id ? 'active' : ''}`}
                  style={{ fontSize: 12, padding: '5px 11px' }}
                  onClick={() => setSelectedCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {/* 透明榜单规则说明 */}
          <div className="notice-box" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
              <strong style={{ color: 'var(--ink)' }}>{activeChartView.title}</strong>
              <span className={`badge ${activeChartView.isOfficial ? 'success' : 'accent'}`}>
                {activeChartView.badge}
              </span>
              <span className="badge neutral tabular">数据日期：{charts?.date || '今日'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
              <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{activeChartView.explanation}</span>
            </div>
          </div>

          {activeChartView.entries.length === 0 ? (
            <div className="empty-state">
              <div style={{ fontWeight: 600, marginBottom: 6 }}>暂无该榜单维度的真实公开数据</div>
              <div style={{ fontSize: 13, color: 'var(--ink-muted)', marginBottom: 14 }}>
                我们严格遵守「绝不编造播放量、互动量或官方排名」的原则。你可以导入来源明确的 JSON/CSV 榜单文件，或添加该平台的公开 RSS。
              </div>
              <button
                type="button"
                className="btn sm primary"
                onClick={() => fileInputRef.current?.click()}
              >
                导入来源明确的历史榜单文件
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeChartView.entries.map((entry) => {
                const matchedShow = allShows.find(
                  (s) =>
                    s.id === entry.showId ||
                    s.title.trim().toLowerCase() === entry.showTitle.trim().toLowerCase()
                );
                const playableEpCount = matchedShow
                  ? allEpisodes.filter((e) => e.showId === matchedShow.id && e.playbackStatus === 'playable').length
                  : 0;
                const histStats = computeShowHistoryStats(entry.showTitle, chartHistory);
                const platMeta = PLATFORM_META[(entry.platform === 'all' ? 'rss' : entry.platform) as PlatformId];
                const cover = entry.cover || matchedShow?.cover || buildCoverFallback(entry.showTitle);

                return (
                  <div key={`${entry.rank}-${entry.showId}`} className="chart-row">
                    <div className={`chart-rank tabular ${entry.rank <= 3 ? 'top3' : ''}`}>
                      {entry.rank}
                    </div>

                    <img
                      src={cover}
                      alt={entry.showTitle}
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 10,
                        objectFit: 'cover',
                        flexShrink: 0,
                        background: 'var(--bg-subtle)',
                      }}
                      loading="lazy"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = buildCoverFallback(entry.showTitle);
                      }}
                    />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="link-btn"
                          style={{
                            padding: 0,
                            fontSize: 15,
                            fontWeight: 700,
                            color: 'var(--ink)',
                            textAlign: 'left',
                          }}
                          onClick={() => {
                            if (matchedShow) {
                              navigate({ selectedShowId: matchedShow.id });
                            } else {
                              window.open(entry.originalUrl, '_blank', 'noopener,noreferrer');
                            }
                          }}
                        >
                          {entry.showTitle}
                        </button>
                        <span
                          className="badge"
                          style={{ background: platMeta.badgeBg, color: platMeta.badgeText }}
                        >
                          {platMeta.shortName}
                        </span>
                        <span className="badge neutral">{entry.category}</span>
                        {playableEpCount > 0 && (
                          <span className="badge success">站内可播 {playableEpCount} 期</span>
                        )}
                      </div>

                      <div
                        style={{
                          marginTop: 4,
                          fontSize: 12,
                          color: 'var(--ink-secondary)',
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '4px 12px',
                        }}
                        className="tabular"
                      >
                        <span>主播：{entry.host || '未标注'}</span>
                        <span>日期：{entry.date}</span>
                        <span>历史上榜：{histStats.appearances} 次</span>
                        {histStats.bestRank != null && <span>最高排名：#{histStats.bestRank}</span>}
                        {histStats.rankDelta != null && histStats.rankDelta !== 0 && (
                          <span
                            style={{
                              color: histStats.rankDelta > 0 ? 'var(--success)' : 'var(--danger)',
                              fontWeight: 600,
                            }}
                          >
                            {histStats.rankDelta > 0 ? (
                              <>
                                <ArrowUpRight size={12} style={{ verticalAlign: -2 }} /> 上升 {histStats.rankDelta}
                              </>
                            ) : (
                              <>
                                <ArrowDownRight size={12} style={{ verticalAlign: -2 }} /> 下降{' '}
                                {Math.abs(histStats.rankDelta)}
                              </>
                            )}
                          </span>
                        )}
                        {entry.publicPlayCount != null && (
                          <span>公开播放：{formatPublicMetric(entry.publicPlayCount)}</span>
                        )}
                      </div>
                    </div>

                    <a
                      href={entry.originalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="icon-btn"
                      title="查看来源链接"
                      aria-label={`查看《${entry.showTitle}》原平台链接`}
                    >
                      <ExternalLink size={15} />
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* 历史榜单快照视图 */
        <section>
          <div className="panel" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <div className="chip-row">
              {[
                { id: 'day' as const, label: '按日查看' },
                { id: 'week' as const, label: '按周查看' },
                { id: 'month' as const, label: '按月查看' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`chip ${periodMode === m.id ? 'active' : ''}`}
                  onClick={() => setPeriodMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label htmlFor="chart-date-picker" style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                选择日期：
              </label>
              <input
                id="chart-date-picker"
                type="date"
                className="input"
                style={{ width: 168, padding: '7px 10px' }}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>

            {availableDates.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>已有真实快照日期：</span>
                {availableDates.slice(0, 6).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`chip ${selectedDate === d ? 'active' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => setSelectedDate(d)}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>

          {matchedSnapshots.length === 0 ? (
            <div className="empty-state">
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>
                暂无 {selectedDate} 的历史榜单数据
              </div>
              <p style={{ fontSize: 13, color: 'var(--ink-muted)', maxWidth: 460, margin: '0 auto 14px' }}>
                对于项目启动前或尚未抓取快照的历史日期，本站不会编造历史榜单。如果你手头有来源明确的历史榜单 JSON / CSV 文件，可以点击下方按钮导入存档。
              </p>
              <button type="button" className="btn primary sm" onClick={() => fileInputRef.current?.click()}>
                <Upload size={14} /> 导入历史榜单文件
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {matchedSnapshots.map((snap, sIdx) => (
                <div key={`${snap.date}-${snap.chartType}-${sIdx}`} className="panel">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 12,
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16 }}>{snap.chartName}</h3>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        快照日期：{snap.date} · 来源：{snap.source}
                      </div>
                    </div>
                    <span className="badge neutral tabular">{snap.entries.length} 条记录</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {snap.entries.slice(0, 30).map((e) => {
                      const stats = computeShowHistoryStats(e.showTitle, chartHistory, snap.chartType);
                      return (
                        <div
                          key={`${e.rank}-${e.showId}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '8px 10px',
                            borderRadius: 10,
                            background: 'var(--bg)',
                          }}
                        >
                          <span className="tabular" style={{ width: 28, fontWeight: 700, color: e.rank <= 3 ? 'var(--accent)' : 'var(--ink-muted)' }}>
                            #{e.rank}
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 600 }}>{e.showTitle}</div>
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }} className="tabular">
                              {e.host || '未标注主播'} · 历史上榜 {stats.appearances} 次
                              {stats.bestRank != null ? ` · 最高 #${stats.bestRank}` : ''}
                            </div>
                          </div>
                          {e.originalUrl && (
                            <a href={e.originalUrl} target="_blank" rel="noreferrer" className="link-btn">
                              来源 <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
