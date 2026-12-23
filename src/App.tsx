import React from 'react';
import { Compass, Grid2X2, Library, Trophy, User } from 'lucide-react';
import { FullPlayer } from './components/FullPlayer';
import { MiniPlayer } from './components/MiniPlayer';
import { PodcastProvider, usePodcast } from './context/PodcastContext';
import { CategoriesPage } from './pages/CategoriesPage';
import { ChartsPage } from './pages/ChartsPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { LibraryPage } from './pages/LibraryPage';
import { ProfileAdminPage } from './pages/ProfileAdminPage';
import { SearchPage } from './pages/SearchPage';
import { ShowDetailPage } from './pages/ShowDetailPage';
import { TopicDetailPage } from './pages/TopicDetailPage';
import type { AppTab } from './types/podcast';

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ReactNode }[] = [
  { id: 'discover', label: '发现', icon: <Compass size={20} /> },
  { id: 'charts', label: '排行榜', icon: <Trophy size={20} /> },
  { id: 'categories', label: '分类', icon: <Grid2X2 size={20} /> },
  { id: 'library', label: '播客库', icon: <Library size={20} /> },
  { id: 'profile', label: '我的', icon: <User size={20} /> },
];

const AppShell: React.FC = () => {
  const { route, navigate, toasts, allShows, allEpisodes } = usePodcast();

  const handleTabChange = (tab: AppTab) => {
    navigate(
      {
        tab,
        searchOpen: false,
        selectedTopicId: null,
        selectedShowId: null,
        adminOpen: false,
      },
      true
    );
  };

  const renderMainView = () => {
    if (route.searchOpen) return <SearchPage />;
    if (route.selectedTopicId) return <TopicDetailPage topicId={route.selectedTopicId} />;
    if (route.selectedShowId) return <ShowDetailPage showId={route.selectedShowId} />;

    switch (route.tab) {
      case 'discover':
        return <DiscoverPage />;
      case 'charts':
        return <ChartsPage />;
      case 'categories':
        return <CategoriesPage />;
      case 'library':
        return <LibraryPage />;
      case 'profile':
        return <ProfileAdminPage />;
      default:
        return <DiscoverPage />;
    }
  };

  return (
    <div className="app-shell">
      {/* 桌面端编辑部风侧边栏 */}
      <aside className="desktop-sidebar" aria-label="主导航">
        <div className="brand-header">
          <div className="brand-mark">播</div>
          <div>
            <div className="brand-title">Podcast Hub</div>
            <div className="brand-sub">私人中文播客聚合台</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const active =
              !route.searchOpen &&
              !route.selectedTopicId &&
              !route.selectedShowId &&
              route.tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-nav-btn ${active ? 'active' : ''}`}
                onClick={() => handleTabChange(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }} className="tabular">
            真实收录 {allShows.length} 档节目 · {allEpisodes.length} 期
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.45 }}>
            零服务器免费架构 · 本地 IndexedDB 存储 · 尊重版权与平台边界
          </div>
        </div>
      </aside>

      {/* 主内容区域 */}
      <main className="app-main">{renderMainView()}</main>

      {/* 固定迷你播放器 & 全屏播放器（跨页面持久保持状态） */}
      <MiniPlayer />
      <FullPlayer />

      {/* 手机端底部 5 Tab 导航 */}
      <nav className="mobile-bottom-nav" aria-label="底部导航">
        {NAV_ITEMS.map((item) => {
          const active =
            !route.searchOpen &&
            !route.selectedTopicId &&
            !route.selectedShowId &&
            route.tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${active ? 'active' : ''}`}
              onClick={() => handleTabChange(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 轻提示 Toast */}
      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast-item">
              {t.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <PodcastProvider>
      <AppShell />
    </PodcastProvider>
  );
}
