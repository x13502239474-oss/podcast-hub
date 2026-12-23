import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const DIST = path.join(ROOT, 'dist');

test('生产构建产物 dist/index.html 存在且兼容 GitHub Pages 相对子路径', () => {
  const indexPath = path.join(DIST, 'index.html');
  assert.ok(fs.existsSync(indexPath), 'dist/index.html 必须存在');
  const html = fs.readFileSync(indexPath, 'utf8');
  assert.ok(html.includes('<div id="root">'), '必须包含 React 挂载点');
  assert.ok(!/src="\/assets\//.test(html), '禁止根绝对路径 /assets/，必须使用相对路径以兼容 GitHub Pages');
  assert.ok(!/href="\/assets\//.test(html), 'CSS 不得使用根绝对路径 /assets/');
});

test('PWA manifest.webmanifest 与 sw.js 存在、语法合法且不自动下载网络音频', () => {
  const manifestPath = path.join(DIST, 'manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath), 'dist/manifest.webmanifest 必须存在');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, '必须配置至少 2 个图标');

  for (const icon of manifest.icons) {
    const rel = icon.src.replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(DIST, rel)), `PWA 图标文件必须存在: ${rel}`);
  }

  const swPath = path.join(DIST, 'sw.js');
  assert.ok(fs.existsSync(swPath), 'dist/sw.js 必须存在');
  const swText = fs.readFileSync(swPath, 'utf8');
  assert.ok(swText.includes("request.destination === 'audio'"), 'sw.js 必须跳过外部网络音频自动缓存');
});

test('真实同步的静态 JSON 数据文件合法、包含真实可播单集且绝不编造播放量', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(DIST, 'data', 'catalog.json'), 'utf8'));
  const charts = JSON.parse(fs.readFileSync(path.join(DIST, 'data', 'charts.json'), 'utf8'));
  const history = JSON.parse(fs.readFileSync(path.join(DIST, 'data', 'chart-history.json'), 'utf8'));
  const sources = JSON.parse(fs.readFileSync(path.join(DIST, 'data', 'sources-status.json'), 'utf8'));

  assert.ok(catalog.shows.length >= 20, `应至少收录 20 档真实节目，实际 ${catalog.shows.length}`);
  assert.ok(catalog.episodes.length >= 100, `应至少收录 100 期真实单集，实际 ${catalog.episodes.length}`);
  const playable = catalog.episodes.filter((e) => e.playbackStatus === 'playable' && e.audioUrl);
  assert.ok(playable.length >= 50, `应至少包含 50 期可直连播放单集，实际 ${playable.length}`);

  // 验证津津乐道播客网络真实源已收录
  const hasDaoPub = catalog.shows.some((s) => s.feedUrl === 'https://feeds.daopub.com/all.xml');
  assert.ok(hasDaoPub, '必须真实接入津津乐道播客网络 RSS (https://feeds.daopub.com/all.xml)');

  // 验证未公开播放量严格为 null，不得编造
  for (const ep of catalog.episodes) {
    assert.equal(ep.publicPlayCount, null, `RSS 单集 ${ep.id} 不得编造播放量`);
    assert.ok(ep.dataSource, `单集 ${ep.id} 必须保留可追溯的 dataSource`);
  }

  assert.ok(charts.appleOfficialTop.length >= 20, 'Apple 中国区官方榜应至少包含 20 条真实数据');
  assert.ok(charts.siteRecommended.length >= 10, '本站综合推荐榜应正常生成');
  assert.ok(Array.isArray(history.snapshots) && history.snapshots.length >= 1, '必须包含至少 1 份真实历史榜单快照');
  assert.ok(Array.isArray(sources.sources) && sources.sources.length >= 10, '数据源状态清单必须完整');
});
