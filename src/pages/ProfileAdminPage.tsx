import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Moon,
  Plus,
  RefreshCw,
  Rss,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { ALL_ADAPTERS } from '../adapters/platforms';
import { usePodcast } from '../context/PodcastContext';
import { PRIMARY_CATEGORIES } from '../data/taxonomy';
import type { PrimaryCategory } from '../types/podcast';
import { formatDateTime } from '../utils/format';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const ProfileAdminPage: React.FC = () => {
  const {
    sources,
    library,
    refreshing,
    lastUpdatedAt,
    offlineAudioIds,
    localAudios,
    allShows,
    allEpisodes,
    setTheme,
    toggleInterestTag,
    clearRecommendationSignals,
    refreshAllSources,
    importFromUrl,
    removeCustomFeed,
    toggleSourceDisabled,
    importOpmlText,
    exportOpmlFile,
    importChartHistoryFile,
    exportBackupFile,
    restoreBackupText,
    clearAppCache,
    updateCorsProxy,
    updateXimalayaConfig,
    notify,
  } = usePodcast();

  const [urlInput, setUrlInput] = useState('');
  const [urlCategory, setUrlCategory] = useState<PrimaryCategory>('人工智能');
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [corsProxyInput, setCorsProxyInput] = useState(library.preferences.corsProxyUrl);
  const [xmlyKeyHint, setXmlyKeyHint] = useState(library.preferences.ximalayaConfigNote.appKeyHint);
  const [xmlyProxy, setXmlyProxy] = useState(library.preferences.ximalayaConfigNote.proxyEndpoint);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const opmlInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const chartInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleImportUrl = async (targetUrl?: string) => {
    const target = (targetUrl ?? urlInput).trim();
    if (!target) return;
    setImporting(true);
    setImportFeedback(null);
    try {
      const res = await importFromUrl(target, urlCategory);
      setImportFeedback(res);
      if (res.ok && !targetUrl) setUrlInput('');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="page-container">
      <header className="masthead">
        <div>
          <div className="masthead-kicker">PROFILE & DATA SOURCE ADMIN</div>
          <h1 className="masthead-title">我的 · 数据管理后台</h1>
          <p className="masthead-sub">
            管理主题偏好、兴趣标签、6 大平台数据源适配器、RSS/OPML 订阅、官方 API 接入说明与本地离线备份
          </p>
        </div>
        <button
          type="button"
          className="btn primary sm"
          onClick={() => void refreshAllSources()}
          disabled={refreshing}
        >
          <RefreshCw size={14} /> {refreshing ? '更新中…' : '手动刷新全部源'}
        </button>
      </header>

      {/* 1. 外观与 PWA 安装 */}
      <section className="section-block grid-2">
        <div className="panel">
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>界面外观</div>
          <div className="chip-row">
            {[
              { id: 'light' as const, label: '浅色 · 暖纸编辑部', icon: <Sun size={14} /> },
              { id: 'dark' as const, label: '深色 · 深夜黑胶', icon: <Moon size={14} /> },
              { id: 'system' as const, label: '跟随系统', icon: <Smartphone size={14} /> },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip ${library.preferences.theme === opt.id ? 'active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => setTheme(opt.id)}
              >
                {opt.icon}
                {opt.label}
              </button>
            ))}
          </div>
          <div style={{ marginTop: 12, fontSize: 12.5, color: 'var(--ink-muted)' }} className="tabular">
            当前已收录 {allShows.length} 档节目 / {allEpisodes.length} 期单集 · 本地音频 {localAudios.length}{' '}
            个 · 已离线缓存 {offlineAudioIds.length} 期
          </div>
        </div>

        <div className="panel">
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Smartphone size={16} color="var(--accent)" /> PWA 安装到主屏幕
          </div>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
            已配置完整 Web App Manifest 与 Service Worker，支持 iPhone Safari（点击底部「分享 → 添加到主屏幕」）与桌面 Chrome/Edge 一键安装。
          </p>
          {installPrompt ? (
            <button
              type="button"
              className="btn primary sm"
              onClick={async () => {
                await installPrompt.prompt();
                await installPrompt.userChoice;
                setInstallPrompt(null);
              }}
            >
              立即安装 Podcast Hub 应用
            </button>
          ) : (
            <span className="badge success">
              <CheckCircle2 size={12} /> PWA Manifest & 离线服务已就绪
            </span>
          )}
        </div>
      </section>

      {/* 2. 兴趣标签与本地个性化推荐设置 */}
      <section className="section-block panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={16} color="var(--accent)" /> 我的兴趣标签（用于本地个性化推荐）
          </div>
          <button type="button" className="btn sm subtle" onClick={clearRecommendationSignals}>
            清除“不感兴趣”屏蔽记录 ({library.preferences.dislikedEpisodeIds.length})
          </button>
        </div>
        <div className="chip-row">
          {PRIMARY_CATEGORIES.map((c) => {
            const active = library.preferences.interestTags.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                className={`chip ${active ? 'active' : ''}`}
                onClick={() => toggleInterestTag(c.id)}
              >
                {active ? '✓ ' : ''}
                {c.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. 添加 RSS / 平台链接导入 */}
      <section className="section-block panel">
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Rss size={16} color="var(--accent)" /> 添加 RSS 订阅源 / 小宇宙 / 喜马拉雅 / Apple / 荔枝 / 得到链接
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
          自动识别平台适配器：标准 RSS 2.0、喜马拉雅公开专辑（<code>ximalaya.com/album/数字</code>）、Apple Podcasts 链接支持自动解析单集；小宇宙、荔枝与得到受限链接保留真实元数据与原平台入口。
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <input
            className="input"
            style={{ flex: 2, minWidth: 240 }}
            placeholder="粘贴 RSS XML 地址，或小宇宙 / 喜马拉雅 / Apple / 荔枝 / 得到节目链接…"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 140 }}
            value={urlCategory}
            onChange={(e) => setUrlCategory(e.target.value as PrimaryCategory)}
          >
            {PRIMARY_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn primary"
            disabled={importing || !urlInput.trim()}
            onClick={() => void handleImportUrl()}
          >
            <Plus size={15} /> {importing ? '解析中…' : '解析并导入'}
          </button>
        </div>

        {importFeedback && (
          <div
            className={`notice-box ${importFeedback.ok ? '' : 'warn'}`}
            role="status"
            style={{
              marginBottom: 10,
              borderColor: importFeedback.ok ? 'var(--success)' : 'var(--danger)',
            }}
          >
            <strong>{importFeedback.ok ? '导入成功：' : '降级提示：'}</strong>
            {importFeedback.message}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>快捷实测公开 RSS：</span>
          <button
            type="button"
            className="btn sm subtle"
            disabled={importing}
            onClick={() => void handleImportUrl('https://feeds.daopub.com/all.xml')}
          >
            津津乐道 RSS
          </button>
          <button
            type="button"
            className="btn sm subtle"
            disabled={importing}
            onClick={() => void handleImportUrl('https://feeds.storyfm.cn/storyfm.xml')}
          >
            故事FM RSS
          </button>
          <button
            type="button"
            className="btn sm subtle"
            disabled={importing}
            onClick={() => void handleImportUrl('https://www.ximalaya.com/album/51076156')}
          >
            声动早咖啡 (喜马拉雅)
          </button>
        </div>

        {library.customFeeds.length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 650 }}>我添加的订阅源 ({library.customFeeds.length})</div>
            {library.customFeeds.map((f) => (
              <div
                key={f.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--bg)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{f.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', wordBreak: 'break-all' }}>
                    {f.feedUrl} · {f.itemCount} 期 · {f.lastError ? `状态：${f.lastError}` : '同步正常'}
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn ghost"
                  onClick={() => removeCustomFeed(f.id)}
                  aria-label="移除订阅源"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. OPML、历史榜单、JSON 备份与缓存管理 */}
      <section className="section-block panel">
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 12 }}>数据导入导出与离线缓存管理</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="btn sm" onClick={() => opmlInputRef.current?.click()}>
            <Upload size={14} /> 导入 OPML
          </button>
          <input
            ref={opmlInputRef}
            type="file"
            accept=".opml,.xml,text/xml"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              await importOpmlText(await file.text());
              e.target.value = '';
            }}
          />

          <button type="button" className="btn sm" onClick={exportOpmlFile}>
            <Download size={14} /> 导出 OPML
          </button>

          <button type="button" className="btn sm" onClick={() => chartInputRef.current?.click()}>
            <Upload size={14} /> 导入历史榜单 (JSON/CSV)
          </button>
          <input
            ref={chartInputRef}
            type="file"
            accept=".json,.csv"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                await importChartHistoryFile(file.name, await file.text());
              } catch (err) {
                notify(`导入失败：${err instanceof Error ? err.message : String(err)}`);
              }
              e.target.value = '';
            }}
          />

          <button type="button" className="btn sm" onClick={exportBackupFile}>
            <Download size={14} /> 导出个人数据备份 (JSON)
          </button>

          <button type="button" className="btn sm" onClick={() => backupInputRef.current?.click()}>
            <Upload size={14} /> 恢复 JSON 备份
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                await restoreBackupText(await file.text());
              } catch (err) {
                notify(`恢复失败：${err instanceof Error ? err.message : String(err)}`);
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            className="btn sm"
            style={{ color: 'var(--danger)' }}
            onClick={() => void clearAppCache()}
          >
            <Trash2 size={14} /> 清除网络与音频缓存
          </button>
        </div>
      </section>

      {/* 5. 6 大平台适配器状态 & 官方 API 安全配置说明 */}
      <section className="section-block panel">
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          <KeyRound size={16} color="var(--accent)" /> 官方 API 配置说明与安全边界
        </div>
        <div className="notice-box" style={{ marginBottom: 14 }}>
          <ShieldCheck size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
          <strong>安全规范：</strong>任何需要保密的 API 密钥（如喜马拉雅开放平台 <code>app_secret</code>）<strong>绝不写入公开前端代码或仓库</strong>。
          推荐在 GitHub 仓库的 <code>Settings → Secrets and variables → Actions</code> 中配置 <code>XIMALAYA_APP_KEY</code> 与 <code>XIMALAYA_APP_SECRET</code>，由定时 GitHub Actions 安全签名刷新静态 JSON；或填写你自己部署的只读代理端点以刷新时效音频链接。
        </div>

        <div className="grid-2" style={{ marginBottom: 14 }}>
          {ALL_ADAPTERS.map((ad) => (
            <div key={ad.id} style={{ padding: 12, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong>{ad.name}</strong>
                <a href={ad.officialDocsUrl} target="_blank" rel="noreferrer" className="link-btn" style={{ fontSize: 12 }}>
                  官方入口 <ExternalLink size={11} />
                </a>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                {ad.capabilitySummary}
              </div>
            </div>
          ))}
        </div>

        <div className="grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 12.5, fontWeight: 600 }}>可选：自建 CORS 代理模板（用于浏览器解析无 CORS 的 RSS/小宇宙页面）</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="例如：https://your-proxy.example.com/?url={url}"
                value={corsProxyInput}
                onChange={(e) => setCorsProxyInput(e.target.value)}
              />
              <button type="button" className="btn sm primary" onClick={() => updateCorsProxy(corsProxyInput)}>
                保存
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 12.5, fontWeight: 600 }}>可选：喜马拉雅 Open API 自建音频刷新代理（仅存备注，不存 Secret）</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="AppKey 标识备注（选填）"
                value={xmlyKeyHint}
                onChange={(e) => setXmlyKeyHint(e.target.value)}
              />
              <input
                className="input"
                placeholder="自建转发 API URL"
                value={xmlyProxy}
                onChange={(e) => setXmlyProxy(e.target.value)}
              />
              <button
                type="button"
                className="btn sm primary"
                onClick={() => updateXimalayaConfig(xmlyKeyHint, xmlyProxy)}
              >
                保存
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. 全部数据源状态监控表（启用/禁用、条目数、更新时间、失败原因） */}
      <section className="section-block panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Database size={16} color="var(--accent)" /> 数据源运行状态 ({sources.length})
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              最近同步时间：{formatDateTime(lastUpdatedAt)} · 单个数据源失效不会影响其余源正常使用
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sources.map((src) => {
            const disabled = library.preferences.disabledSourceIds.includes(src.id);
            const badgeClass = disabled
              ? 'neutral'
              : src.status === 'ok'
              ? 'success'
              : src.status === 'partial' || src.status === 'unconfigured'
              ? 'warn'
              : 'danger';
            const statusText = disabled
              ? '已禁用'
              : src.status === 'ok'
              ? '正常'
              : src.status === 'partial'
              ? '部分接入'
              : src.status === 'unconfigured'
              ? '待配置凭据'
              : '拉取失败';

            return (
              <div
                key={src.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--bg)',
                  opacity: disabled ? 0.6 : 1,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5 }}>{src.name}</strong>
                    <span className={`badge ${badgeClass}`}>{statusText}</span>
                    <span className="badge neutral tabular">{src.itemCount} 条</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                    {src.note} · 更新于 {formatDateTime(src.updatedAt)}
                  </div>
                  {src.error && (
                    <div style={{ fontSize: 11.5, color: 'var(--danger)', marginTop: 2 }}>
                      原因：{src.error}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className={`btn sm ${disabled ? 'primary' : 'subtle'}`}
                  onClick={() => toggleSourceDisabled(src.id)}
                >
                  {disabled ? '重新启用' : '禁用'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
