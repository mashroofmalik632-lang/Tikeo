import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { AppLanguage } from '../types/tikeo';

type DictKey =
  | 'home'
  | 'friends'
  | 'create'
  | 'inbox'
  | 'profile'
  | 'forYou'
  | 'following'
  | 'live'
  | 'stories'
  | 'searchPlaceholder'
  | 'signIn'
  | 'signOut'
  | 'settings'
  | 'wallet'
  | 'creatorStudio'
  | 'adminPanel'
  | 'editProfile'
  | 'followers'
  | 'likes'
  | 'videos'
  | 'liked'
  | 'saved'
  | 'reposts'
  | 'follow'
  | 'requested'
  | 'message';

const TRANSLATIONS: Record<AppLanguage, Record<DictKey, string>> = {
  en: {
    home: 'Home',
    friends: 'Friends',
    create: 'Create',
    inbox: 'Inbox',
    profile: 'Profile',
    forYou: 'For You',
    following: 'Following',
    live: 'LIVE',
    stories: 'Stories',
    searchPlaceholder: 'Search accounts, captions, #tags...',
    signIn: 'Sign in',
    signOut: 'Sign out',
    settings: 'Settings',
    wallet: 'Wallet & Coins',
    creatorStudio: 'Creator Studio',
    adminPanel: 'Admin Panel',
    editProfile: 'Edit profile',
    followers: 'Followers',
    likes: 'Likes',
    videos: 'Videos',
    liked: 'Liked',
    saved: 'Saved',
    reposts: 'Reposts',
    follow: 'Follow',
    requested: 'Requested',
    message: 'Message',
  },
  es: {
    home: 'Inicio',
    friends: 'Amigos',
    create: 'Crear',
    inbox: 'Bandeja',
    profile: 'Perfil',
    forYou: 'Para ti',
    following: 'Siguiendo',
    live: 'EN VIVO',
    stories: 'Historias',
    searchPlaceholder: 'Buscar cuentas, videos, #etiquetas...',
    signIn: 'Iniciar sesión',
    signOut: 'Cerrar sesión',
    settings: 'Ajustes',
    wallet: 'Billetera y Monedas',
    creatorStudio: 'Estudio Creador',
    adminPanel: 'Panel Admin',
    editProfile: 'Editar perfil',
    followers: 'Seguidores',
    likes: 'Me gusta',
    videos: 'Videos',
    liked: 'Gustados',
    saved: 'Guardados',
    reposts: 'Republicados',
    follow: 'Seguir',
    requested: 'Solicitado',
    message: 'Mensaje',
  },
  fr: {
    home: 'Accueil',
    friends: 'Amis',
    create: 'Créer',
    inbox: 'Boîte',
    profile: 'Profil',
    forYou: 'Pour toi',
    following: 'Abonnements',
    live: 'LIVE',
    stories: 'Stories',
    searchPlaceholder: 'Rechercher comptes, vidéos, #tags...',
    signIn: 'Se connecter',
    signOut: 'Déconnexion',
    settings: 'Paramètres',
    wallet: 'Portefeuille',
    creatorStudio: 'Studio Créateur',
    adminPanel: 'Admin',
    editProfile: 'Modifier le profil',
    followers: 'Abonnés',
    likes: 'J’aime',
    videos: 'Vidéos',
    liked: 'Aimées',
    saved: 'Favoris',
    reposts: 'Republiées',
    follow: 'Suivre',
    requested: 'Demandé',
    message: 'Message',
  },
  hi: {
    home: 'होम',
    friends: 'दोस्त',
    create: 'बनाएं',
    inbox: 'इनबॉक्स',
    profile: 'प्रोफ़ाइल',
    forYou: 'आपके लिए',
    following: 'फ़ॉलोइंग',
    live: 'लाइव',
    stories: 'स्टोरीज़',
    searchPlaceholder: 'अकाउंट, वीडियो, #टैग खोजें...',
    signIn: 'साइन इन',
    signOut: 'साइन आउट',
    settings: 'सेटिंग्स',
    wallet: 'वॉलेट और कॉइन्स',
    creatorStudio: 'क्रिएटर स्टूडियो',
    adminPanel: 'एडमिन पैनल',
    editProfile: 'प्रोफ़ाइल संपादित करें',
    followers: 'फ़ॉलोअर्स',
    likes: 'लाइक्स',
    videos: 'वीडियो',
    liked: 'पसंद',
    saved: 'सेव किए गए',
    reposts: 'रीपोस्ट',
    follow: 'फ़ॉलो करें',
    requested: 'अनुरोधित',
    message: 'मैसेज',
  },
  ja: {
    home: 'ホーム',
    friends: '友達',
    create: '投稿',
    inbox: '通知',
    profile: 'マイページ',
    forYou: 'おすすめ',
    following: 'フォロー中',
    live: 'LIVE',
    stories: 'ストーリー',
    searchPlaceholder: 'アカウント・動画・#タグを検索...',
    signIn: 'ログイン',
    signOut: 'ログアウト',
    settings: '設定',
    wallet: 'ウォレット',
    creatorStudio: 'クリエイター',
    adminPanel: '管理パネル',
    editProfile: 'プロフィール編集',
    followers: 'フォロワー',
    likes: 'いいね',
    videos: '動画',
    liked: 'いいね済',
    saved: 'お気に入り',
    reposts: '再投稿',
    follow: 'フォロー',
    requested: '申請中',
    message: 'メッセージ',
  },
};

export const LANGUAGE_OPTIONS: { code: AppLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ja', label: '日本語' },
];

interface I18nContextValue {
  language: AppLanguage;
  t: (key: DictKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  language: 'en',
  t: (key) => TRANSLATIONS.en[key],
});

export function I18nProvider({
  language,
  children,
}: {
  language: AppLanguage;
  children: ReactNode;
}) {
  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      t: (key) => TRANSLATIONS[language]?.[key] || TRANSLATIONS.en[key],
    }),
    [language],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
