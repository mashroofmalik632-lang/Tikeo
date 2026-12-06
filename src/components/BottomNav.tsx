import {
  BarChart3,
  Coins,
  Home,
  MessageSquare,
  Plus,
  Radio,
  Search,
  User,
  Users,
} from 'lucide-react';
import type { NavTab, UserProfile } from '../types/tikeo';
import { useI18n } from '../lib/i18n';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface NavigationProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSearch: () => void;
  onOpenLive?: () => void;
  onOpenWallet?: () => void;
  onOpenCreatorStudio?: () => void;
  unreadInboxCount: number;
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
}

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  unreadInboxCount,
}: Pick<
  NavigationProps,
  'activeTab' | 'onSelectTab' | 'unreadInboxCount'
>) {
  const { t } = useI18n();

  const itemClass = (isActive: boolean) =>
    `relative flex flex-col items-center justify-center min-h-[44px] min-w-[44px] gap-0.5 transition-colors ${
      isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
    }`;

  return (
    <nav
      aria-label="Primary navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-black/95 backdrop-blur-md border-t border-white/10 pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className={itemClass(activeTab === 'home')}
        >
          <Home
            className="w-5 h-5"
            strokeWidth={activeTab === 'home' ? 2.4 : 1.8}
          />
          <span className="text-[10px] font-medium whitespace-nowrap">
            {t('home')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('friends')}
          className={itemClass(activeTab === 'friends')}
        >
          <Users
            className="w-5 h-5"
            strokeWidth={activeTab === 'friends' ? 2.4 : 1.8}
          />
          <span className="text-[10px] font-medium whitespace-nowrap">
            {t('friends')}
          </span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => onSelectTab('create')}
            aria-label={t('create')}
            className="relative flex items-center justify-center w-12 h-8 rounded-xl bg-white text-black active:scale-95 transition-transform shadow-[_-3px_0_0_#25F4EE,_3px_0_0_#FE2C55]"
          >
            <Plus className="w-5 h-5" strokeWidth={2.8} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('inbox')}
          className={itemClass(activeTab === 'inbox')}
        >
          <div className="relative">
            <MessageSquare
              className="w-5 h-5"
              strokeWidth={activeTab === 'inbox' ? 2.4 : 1.8}
            />
            {unreadInboxCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FE2C55] text-white text-[10px] font-bold flex items-center justify-center font-mono-nums">
                {unreadInboxCount > 9 ? '9+' : unreadInboxCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium whitespace-nowrap">
            {t('inbox')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          className={itemClass(activeTab === 'profile')}
        >
          <User
            className="w-5 h-5"
            strokeWidth={activeTab === 'profile' ? 2.4 : 1.8}
          />
          <span className="text-[10px] font-medium whitespace-nowrap">
            {t('profile')}
          </span>
        </button>
      </div>
    </nav>
  );
}

export function DesktopSidebar({
  activeTab,
  onSelectTab,
  onOpenSearch,
  onOpenLive,
  onOpenWallet,
  onOpenCreatorStudio,
  unreadInboxCount,
  currentUser,
  onOpenAuth,
}: NavigationProps) {
  const { t } = useI18n();

  const navBtnClass = (isActive: boolean) =>
    `w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-white/10 text-white font-semibold'
        : 'text-zinc-400 hover:text-white hover:bg-white/5'
    }`;

  return (
    <aside className="hidden lg:flex flex-col w-64 shrink-0 h-dvh bg-black border-r border-white/10 px-4 py-6 justify-between overflow-y-auto">
      <div className="space-y-5">
        <div className="px-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="font-display text-2xl font-extrabold tracking-tight text-white flex items-center gap-2"
          >
            <span className="inline-block w-2.5 h-6 rounded-sm bg-[#FE2C55] shadow-[-2px_0_0_#25F4EE]" />
            <span>TIKEO</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#121216] border border-white/10 text-zinc-400 hover:text-white hover:border-white/20 flex items-center gap-2.5 text-sm transition-colors"
        >
          <Search className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('searchPlaceholder')}</span>
        </button>

        <nav className="space-y-1" aria-label="Desktop navigation">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className={navBtnClass(activeTab === 'home')}
          >
            <Home className="w-5 h-5 shrink-0" />
            <span>{t('forYou')}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('friends')}
            className={navBtnClass(activeTab === 'friends')}
          >
            <Users className="w-5 h-5 shrink-0" />
            <span>{t('friends')}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('create')}
            className={navBtnClass(activeTab === 'create')}
          >
            <Plus className="w-5 h-5 shrink-0 text-[#FE2C55]" />
            <span>{t('create')}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('inbox')}
            className={navBtnClass(activeTab === 'inbox')}
          >
            <MessageSquare className="w-5 h-5 shrink-0" />
            <span className="flex-1 text-left">{t('inbox')}</span>
            {unreadInboxCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FE2C55] text-white text-[11px] font-bold flex items-center justify-center font-mono-nums">
                {unreadInboxCount > 99 ? '99+' : unreadInboxCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            className={navBtnClass(activeTab === 'profile')}
          >
            <User className="w-5 h-5 shrink-0" />
            <span>{t('profile')}</span>
          </button>
        </nav>

        {/* Platform Quick Actions */}
        <div className="pt-3 border-t border-white/10 space-y-1">
          {onOpenLive && (
            <button
              type="button"
              onClick={onOpenLive}
              className={navBtnClass(false)}
            >
              <Radio className="w-5 h-5 shrink-0 text-[#FE2C55]" />
              <span>{t('live')}</span>
            </button>
          )}
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className={navBtnClass(false)}
            >
              <Coins className="w-5 h-5 shrink-0 text-amber-400" />
              <span className="flex-1 text-left truncate">{t('wallet')}</span>
              {currentUser && (
                <span className="text-xs font-mono-nums text-amber-400">
                  {(currentUser.coinBalance || 0).toLocaleString()}
                </span>
              )}
            </button>
          )}
          {currentUser && onOpenCreatorStudio && (
            <button
              type="button"
              onClick={onOpenCreatorStudio}
              className={navBtnClass(false)}
            >
              <BarChart3 className="w-5 h-5 shrink-0 text-[#25F4EE]" />
              <span className="truncate">{t('creatorStudio')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-white/10">
        {currentUser ? (
          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            className="w-full min-h-[52px] p-2 rounded-xl hover:bg-white/5 flex items-center gap-3 transition-colors text-left"
          >
            <Avatar
              src={currentUser.photoURL}
              alt={currentUser.displayName}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <p className="text-sm font-semibold text-white truncate">
                  {currentUser.displayName}
                </p>
                <VerifiedBadge verified={currentUser.isVerified} size="xs" />
              </div>
              <p className="text-xs text-zinc-400 truncate">
                @{currentUser.username}
              </p>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full min-h-[46px] rounded-xl bg-[#FE2C55] hover:bg-[#ff3b63] text-white font-semibold text-sm transition-colors active:scale-[0.98]"
          >
            {t('signIn')}
          </button>
        )}
      </div>
    </aside>
  );
}
