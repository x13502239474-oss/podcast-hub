import type { ChartSnapshot, ChartSnapshotEntry, PlatformId } from '../types/podcast';

export interface ShowChartHistoryStats {
  appearances: number;
  bestRank: number | null;
  latestRank: number | null;
  previousRank: number | null;
  rankDelta: number | null; // 正数表示上升（例如 5 -> 3 => +2）
}

/**
 * 计算某个节目在历史快照中的上榜次数、历史最高排名和排名变化
 */
export function computeShowHistoryStats(
  showKey: string,
  snapshots: ChartSnapshot[],
  chartTypeFilter?: string
): ShowChartHistoryStats {
  const relevant = snapshots
    .filter((s) => !chartTypeFilter || s.chartType === chartTypeFilter)
    .sort((a, b) => b.date.localeCompare(a.date));

  const keyLower = showKey.trim().toLowerCase();
  const matchedRanks: { date: string; rank: number }[] = [];

  for (const snap of relevant) {
    const entry = snap.entries.find(
      (e) => e.showId === showKey || e.showTitle.trim().toLowerCase() === keyLower
    );
    if (entry) {
      matchedRanks.push({ date: snap.date, rank: entry.rank });
    }
  }

  if (matchedRanks.length === 0) {
    return {
      appearances: 0,
      bestRank: null,
      latestRank: null,
      previousRank: null,
      rankDelta: null,
    };
  }

  const bestRank = Math.min(...matchedRanks.map((m) => m.rank));
  const latestRank = matchedRanks[0].rank;
  const previousRank = matchedRanks[1]?.rank ?? null;
  const rankDelta = previousRank != null ? previousRank - latestRank : null;

  return {
    appearances: matchedRanks.length,
    bestRank,
    latestRank,
    previousRank,
    rankDelta,
  };
}

/**
 * 按日/周/月筛选历史快照
 */
export function filterSnapshotsByPeriod(
  snapshots: ChartSnapshot[],
  mode: 'day' | 'week' | 'month',
  anchorDate: string,
  chartType?: string
): ChartSnapshot[] {
  const base = snapshots.filter((s) => !chartType || s.chartType === chartType);
  if (!anchorDate) return base;

  if (mode === 'day') {
    return base.filter((s) => s.date === anchorDate);
  }
  if (mode === 'month') {
    const ym = anchorDate.slice(0, 7);
    return base.filter((s) => s.date.startsWith(ym));
  }
  // week: 以 anchorDate 为终点往前 7 天窗口
  const endMs = new Date(`${anchorDate}T23:59:59Z`).getTime();
  const startMs = endMs - 6 * 86400000;
  return base.filter((s) => {
    const t = new Date(`${s.date}T12:00:00Z`).getTime();
    return t >= startMs && t <= endMs;
  });
}

/**
 * 解析用户导入的来源明确的历史榜单文件（支持 JSON 和 CSV）
 */
export function parseImportedChartFile(fileName: string, content: string): ChartSnapshot[] {
  const trimmed = content.trim();
  if (!trimmed) throw new Error('文件内容为空');

  if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as
      | ChartSnapshot
      | ChartSnapshot[]
      | { snapshots?: ChartSnapshot[] };
    const list = Array.isArray(parsed)
      ? parsed
      : 'snapshots' in parsed && Array.isArray(parsed.snapshots)
      ? parsed.snapshots
      : [parsed as ChartSnapshot];

    const valid = list.filter(
      (s) =>
        s &&
        typeof s.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
        Array.isArray(s.entries) &&
        s.entries.length > 0
    );
    if (valid.length === 0) {
      throw new Error('JSON 缺少有效字段：每条快照需要包含 date (YYYY-MM-DD)、source 与 entries 数组');
    }
    return valid.map((s) => ({
      date: s.date,
      platform: (s.platform || 'all') as PlatformId | 'all',
      chartType: s.chartType || 'imported',
      chartName: s.chartName || `导入历史榜单 (${s.date})`,
      source: s.source || `用户导入文件: ${fileName}`,
      entries: s.entries.map((e, i) => ({
        rank: Number(e.rank) || i + 1,
        showId: e.showId || `imported-${s.date}-${i + 1}`,
        showTitle: String(e.showTitle || '未命名节目'),
        host: e.host ? String(e.host) : '',
        platform: (e.platform || s.platform || 'all') as PlatformId | 'all',
        category: e.category || '社会观察',
        originalUrl: e.originalUrl || '',
      })),
    }));
  }

  // CSV 格式：date,rank,showTitle,host,platform,chartName,source,originalUrl
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) {
    throw new Error('CSV 至少需要包含表头与一行榜单数据');
  }
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name.toLowerCase());

  const dateIdx = idx('date');
  const rankIdx = idx('rank');
  const titleIdx = idx('showtitle') >= 0 ? idx('showtitle') : idx('title');
  if (dateIdx < 0 || rankIdx < 0 || titleIdx < 0) {
    throw new Error('CSV 表头必须至少包含 date, rank, showTitle 列');
  }

  const hostIdx = idx('host');
  const platIdx = idx('platform');
  const chartIdx = idx('chartname');
  const srcIdx = idx('source');
  const urlIdx = idx('originalurl');

  const grouped = new Map<string, ChartSnapshot>();
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const date = cols[dateIdx];
    const rank = Number(cols[rankIdx]);
    const showTitle = cols[titleIdx];
    if (!date || !showTitle || Number.isNaN(rank)) continue;

    const platform = ((platIdx >= 0 ? cols[platIdx] : 'all') || 'all') as PlatformId | 'all';
    const chartName = (chartIdx >= 0 ? cols[chartIdx] : '') || `导入历史榜单 (${platform})`;
    const source = (srcIdx >= 0 ? cols[srcIdx] : '') || `用户导入 CSV: ${fileName}`;
    const key = `${date}|${platform}|${chartName}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        date,
        platform,
        chartType: 'imported',
        chartName,
        source,
        entries: [],
      });
    }
    const entry: ChartSnapshotEntry = {
      rank,
      showId: `imported-${date}-${rank}`,
      showTitle,
      host: hostIdx >= 0 ? cols[hostIdx] : '',
      platform,
      originalUrl: urlIdx >= 0 ? cols[urlIdx] : '',
    };
    grouped.get(key)!.entries.push(entry);
  }

  const result = Array.from(grouped.values()).map((s) => ({
    ...s,
    entries: s.entries.sort((a, b) => a.rank - b.rank),
  }));
  if (result.length === 0) {
    throw new Error('未能从 CSV 中解析出任何有效历史榜单条目');
  }
  return result;
}
