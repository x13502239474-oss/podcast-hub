import React, { useMemo, useState } from 'react';
import { Plus, Tag, X } from 'lucide-react';
import { EpisodeCard } from '../components/EpisodeCard';
import { usePodcast } from '../context/PodcastContext';
import { PRIMARY_CATEGORIES } from '../data/taxonomy';
import type { PrimaryCategory } from '../types/podcast';

export const CategoriesPage: React.FC = () => {
  const {
    allEpisodes,
    allShows,
    library,
    route,
    addCustomCategory,
    removeCustomCategory,
    navigate,
  } = usePodcast();

  const [activeCat, setActiveCat] = useState<PrimaryCategory | string>(
    route.selectedCategory || '人工智能'
  );
  const [selectedSub, setSelectedSub] = useState<string>('全部');
  const [customCatInput, setCustomCatInput] = useState('');

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ep of allEpisodes) {
      map.set(ep.category, (map.get(ep.category) || 0) + 1);
    }
    return map;
  }, [allEpisodes]);

  const activeMeta = PRIMARY_CATEGORIES.find((c) => c.id === activeCat);

  const filteredEpisodes = useMemo(() => {
    const isPrimary = PRIMARY_CATEGORIES.some((c) => c.id === activeCat);
    return allEpisodes.filter((ep) => {
      if (isPrimary) {
        if (ep.category !== activeCat) return false;
      } else {
        const hay = `${ep.episodeTitle} ${ep.showTitle} ${ep.description} ${ep.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(activeCat.toLowerCase())) return false;
      }
      if (selectedSub !== '全部') {
        const hay = `${ep.episodeTitle} ${ep.showTitle} ${ep.description} ${ep.tags.join(' ')}`.toLowerCase();
        return hay.includes(selectedSub.replace(/与.*/, '').toLowerCase());
      }
      return true;
    });
  }, [allEpisodes, activeCat, selectedSub]);

  const filteredShows = useMemo(
    () => allShows.filter((s) => s.category === activeCat),
    [allShows, activeCat]
  );

  return (
    <div className="page-container">
      <header className="masthead">
        <div>
          <div className="masthead-kicker">TAXONOMY & TAGS</div>
          <h1 className="masthead-title">播客分类</h1>
          <p className="masthead-sub">
            16 大中文一级分类 · 自动识别归类 · 支持在单集菜单手动纠偏与新建自定义分类
          </p>
        </div>
      </header>

      {/* 16 大一级分类网格 */}
      <section className="section-block">
        <div className="grid-3">
          {PRIMARY_CATEGORIES.map((cat) => {
            const count = categoryCounts.get(cat.id) || 0;
            const active = activeCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className="panel"
                style={{
                  textAlign: 'left',
                  borderColor: active ? cat.accent : undefined,
                  background: active
                    ? `color-mix(in srgb, ${cat.accent} 10%, var(--surface))`
                    : 'var(--surface)',
                  padding: 14,
                }}
                onClick={() => {
                  setActiveCat(cat.id);
                  setSelectedSub('全部');
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 15, color: active ? cat.accent : 'var(--ink)' }}>
                    {cat.label}
                  </span>
                  <span className="badge neutral tabular">{count} 期</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                  {cat.subCategories.slice(0, 3).join(' · ')}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 自定义分类管理 */}
      <section className="section-block">
        <div className="panel">
          <div style={{ fontWeight: 650, fontSize: 14, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Tag size={15} color="var(--accent)" /> 自定义关键词分类
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <input
              className="input"
              placeholder="输入自定义分类/关键词（如：出海、播客制作、日本史、产品经理）"
              value={customCatInput}
              onChange={(e) => setCustomCatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customCatInput.trim()) {
                  addCustomCategory(customCatInput);
                  setActiveCat(customCatInput.trim());
                  setCustomCatInput('');
                }
              }}
            />
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                if (!customCatInput.trim()) return;
                addCustomCategory(customCatInput);
                setActiveCat(customCatInput.trim());
                setCustomCatInput('');
              }}
            >
              <Plus size={15} /> 添加
            </button>
          </div>
          {library.preferences.customCategories.length > 0 && (
            <div className="chip-row">
              {library.preferences.customCategories.map((cc) => (
                <span
                  key={cc}
                  className={`chip ${activeCat === cc ? 'active' : ''}`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
                  onClick={() => {
                    setActiveCat(cc);
                    setSelectedSub('全部');
                  }}
                >
                  {cc}
                  <X
                    size={13}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeCustomCategory(cc);
                    }}
                  />
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 当前选中分类的二级细分与真实节目 */}
      <section className="section-block">
        <div className="section-head">
          <div>
            <h2 className="section-title">「{activeCat}」节目与单集</h2>
            {activeMeta && <div className="section-sub">{activeMeta.description}</div>}
          </div>
          <span className="badge neutral tabular">
            {filteredShows.length} 档节目 · {filteredEpisodes.length} 期单集
          </span>
        </div>

        {activeMeta && (
          <div className="chip-scroll" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={`chip ${selectedSub === '全部' ? 'active' : ''}`}
              onClick={() => setSelectedSub('全部')}
            >
              全部细分
            </button>
            {activeMeta.subCategories.map((sub) => (
              <button
                key={sub}
                type="button"
                className={`chip ${selectedSub === sub ? 'active' : ''}`}
                onClick={() => setSelectedSub(sub)}
              >
                {sub}
              </button>
            ))}
          </div>
        )}

        {filteredShows.length > 0 && (
          <div className="chip-scroll" style={{ marginBottom: 14 }}>
            {filteredShows.map((show) => (
              <button
                key={show.id}
                type="button"
                className="btn sm"
                onClick={() => navigate({ selectedShowId: show.id })}
              >
                {show.title}
              </button>
            ))}
          </div>
        )}

        {filteredEpisodes.length > 0 ? (
          <div className="episode-list">
            {filteredEpisodes.map((ep) => (
              <EpisodeCard key={ep.id} episode={ep} queueContext={filteredEpisodes} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            当前筛选条件下暂无已收录单集。你可以切换「全部细分」，或在「我的 → 数据管理」导入更多该领域公开 RSS。
          </div>
        )}
      </section>
    </div>
  );
};
