import type {
  SoundCategory,
  SoundTrack,
  TransitionPreset,
  VideoEditorEffects,
  VideoFilterPreset,
  VoiceEffectPreset,
} from '../types/tikeo';

export const VIDEO_FILTERS: {
  id: VideoFilterPreset;
  label: string;
  className: string;
}[] = [
  { id: 'none', label: 'Original', className: 'video-filter-none' },
  { id: 'vivid', label: 'Vivid', className: 'video-filter-vivid' },
  { id: 'warm', label: 'Golden', className: 'video-filter-warm' },
  { id: 'cool', label: 'Neon', className: 'video-filter-cool' },
  { id: 'noir', label: 'Noir', className: 'video-filter-noir' },
  { id: 'vintage', label: '35mm', className: 'video-filter-vintage' },
];

export const DEFAULT_EDITOR_EFFECTS: VideoEditorEffects = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  beautyLevel: 0,
  cropZoom: 1,
  transition: 'none',
  faceEffect: 'none',
  greenScreenBg: 'none',
  voiceEffect: 'original',
  musicVolume: 75,
  originalAudioVolume: 85,
  musicStartSec: 0,
};

export const FACE_EFFECT_OPTIONS: {
  id: VideoEditorEffects['faceEffect'];
  label: string;
}[] = [
  { id: 'none', label: 'None' },
  { id: 'neon_frame', label: 'Neon Halo' },
  { id: 'sparkle', label: 'Stardust' },
  { id: 'cyber_visor', label: 'Cyber HUD' },
];

export const GREEN_SCREEN_OPTIONS: {
  id: VideoEditorEffects['greenScreenBg'];
  label: string;
  colors: [string, string];
}[] = [
  { id: 'none', label: 'Off', colors: ['#000000', '#000000'] },
  { id: 'studio', label: 'Studio', colors: ['#18181b', '#27272a'] },
  { id: 'neon', label: 'Cyber Neon', colors: ['#FE2C55', '#25F4EE'] },
  { id: 'galaxy', label: 'Galaxy', colors: ['#1e1b4b', '#581c87'] },
];

export const TRANSITION_OPTIONS: { id: TransitionPreset; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'flash', label: 'Flash' },
  { id: 'slide', label: 'Slide' },
];

export const VOICE_EFFECT_OPTIONS: { id: VoiceEffectPreset; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'chipmunk', label: 'Chipmunk' },
  { id: 'deep', label: 'Deep Bass' },
  { id: 'robot', label: 'Robot' },
  { id: 'echo', label: 'Studio Echo' },
];

export const SOUND_CATEGORIES: SoundCategory[] = [
  'Trending',
  'Popular',
  'Hindi',
  'Pakistani',
  'English',
  'Punjabi',
  'Arabic',
  'Original',
];

export function getFilterClass(preset?: VideoFilterPreset): string {
  return (
    VIDEO_FILTERS.find((f) => f.id === preset)?.className || 'video-filter-none'
  );
}

export function buildCssFilterFromEffects(
  preset?: VideoFilterPreset,
  effects?: Partial<VideoEditorEffects>,
): string {
  const parts: string[] = [];
  if (preset === 'noir') parts.push('grayscale(1) contrast(1.2) brightness(0.95)');
  else if (preset === 'warm') parts.push('sepia(0.28) saturate(1.3) contrast(1.05)');
  else if (preset === 'cool') parts.push('hue-rotate(15deg) saturate(1.15)');
  else if (preset === 'vivid') parts.push('saturate(1.48) contrast(1.1)');
  else if (preset === 'vintage') parts.push('sepia(0.45) contrast(0.95)');

  const brightness = effects?.brightness ?? 100;
  const contrast = effects?.contrast ?? 100;
  const saturation = effects?.saturation ?? 100;
  const beauty = effects?.beautyLevel ?? 0;

  if (brightness !== 100 || beauty > 0) {
    const bVal = brightness / 100 + beauty * 0.0012;
    parts.push(`brightness(${bVal.toFixed(2)})`);
  }
  if (contrast !== 100 || beauty > 0) {
    const cVal = contrast / 100 - beauty * 0.001;
    parts.push(`contrast(${Math.max(0.5, cVal).toFixed(2)})`);
  }
  if (saturation !== 100 || beauty > 0) {
    const sVal = saturation / 100 + beauty * 0.0015;
    parts.push(`saturate(${sVal.toFixed(2)})`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export const SOUNDS_LIBRARY: SoundTrack[] = [
  // Trending
  {
    id: 'snd_tr_shibuya',
    title: 'Midnight Shibuya Pulse',
    artist: 'Kenji Sato',
    durationSec: 18,
    category: 'Trending',
    notes: [146.83, 174.61, 220.0, 261.63, 293.66],
    tempoBpm: 122,
    mood: 'Viral Synth',
  },
  {
    id: 'snd_tr_velocity',
    title: 'Velocity Rush 2026',
    artist: 'TIKEO Sound Lab',
    durationSec: 15,
    category: 'Trending',
    notes: [196.0, 246.94, 293.66, 392.0, 440.0],
    tempoBpm: 128,
    mood: 'Fast Cut',
  },
  {
    id: 'snd_tr_neon_drift',
    title: 'Neon Drift Loop',
    artist: 'Mira Novak',
    durationSec: 20,
    category: 'Trending',
    notes: [130.81, 164.81, 196.0, 246.94],
    tempoBpm: 118,
    mood: 'Night Drive',
  },

  // Popular
  {
    id: 'snd_pop_golden',
    title: 'Golden Concrete Beat',
    artist: 'Marcus Vance',
    durationSec: 18,
    category: 'Popular',
    notes: [196.0, 246.94, 293.66, 392.0],
    tempoBpm: 98,
    mood: 'Groove',
  },
  {
    id: 'snd_pop_sunlight',
    title: 'Summer Rooftop Bounce',
    artist: 'Chloe & Kai',
    durationSec: 16,
    category: 'Popular',
    notes: [261.63, 329.63, 392.0, 523.25],
    tempoBpm: 112,
    mood: 'Upbeat',
  },
  {
    id: 'snd_pop_velvet',
    title: 'Velvet Pulse 909',
    artist: 'TIKEO Originals',
    durationSec: 15,
    category: 'Popular',
    notes: [174.61, 220.0, 261.63, 349.23],
    tempoBpm: 126,
    mood: 'Club',
  },

  // Hindi
  {
    id: 'snd_hi_monsoon',
    title: 'Mumbai Monsoon Sitar',
    artist: 'Aarav Mehta',
    durationSec: 20,
    category: 'Hindi',
    notes: [261.63, 277.18, 329.63, 349.23, 392.0, 415.3],
    tempoBpm: 104,
    mood: 'Raga Bhairav',
  },
  {
    id: 'snd_hi_bollywood',
    title: 'Jashn-e-Beat',
    artist: 'Riya Kapoor',
    durationSec: 18,
    category: 'Hindi',
    notes: [293.66, 349.23, 392.0, 440.0, 523.25],
    tempoBpm: 120,
    mood: 'Festive Dance',
  },
  {
    id: 'snd_hi_chandni',
    title: 'Chandni Lo-Fi Acoustic',
    artist: 'Kabir Sen',
    durationSec: 22,
    category: 'Hindi',
    notes: [220.0, 261.63, 311.13, 329.63, 392.0],
    tempoBpm: 90,
    mood: 'Romantic Chill',
  },

  // Pakistani
  {
    id: 'snd_pk_lahore',
    title: 'Lahore Midnight Coke',
    artist: 'Zainab & Bilal',
    durationSec: 20,
    category: 'Pakistani',
    notes: [246.94, 293.66, 329.63, 369.99, 440.0],
    tempoBpm: 100,
    mood: 'Sufi Fusion',
  },
  {
    id: 'snd_pk_karachi',
    title: 'Clifton Sea Breeze',
    artist: 'Hamza Qureshi',
    durationSec: 18,
    category: 'Pakistani',
    notes: [196.0, 220.0, 261.63, 293.66, 349.23],
    tempoBpm: 108,
    mood: 'Indie Pop',
  },
  {
    id: 'snd_pk_qawwal',
    title: 'Dastak Qawwal Rhythm',
    artist: 'Nusrat Studio Mix',
    durationSec: 16,
    category: 'Pakistani',
    notes: [261.63, 293.66, 329.63, 392.0, 440.0],
    tempoBpm: 116,
    mood: 'Folk Groove',
  },

  // English
  {
    id: 'snd_en_skyline',
    title: 'London Skyline Indie',
    artist: 'Olivia Brooks',
    durationSec: 18,
    category: 'English',
    notes: [220.0, 277.18, 329.63, 440.0],
    tempoBpm: 115,
    mood: 'Alt Pop',
  },
  {
    id: 'snd_en_downtown',
    title: 'Brooklyn 808 Flow',
    artist: 'Devon Cole',
    durationSec: 16,
    category: 'English',
    notes: [146.83, 174.61, 196.0, 220.0],
    tempoBpm: 94,
    mood: 'Hip-Hop',
  },
  {
    id: 'snd_en_sunrise',
    title: 'California Acoustic',
    artist: 'Maya Reed',
    durationSec: 20,
    category: 'English',
    notes: [261.63, 329.63, 392.0, 493.88],
    tempoBpm: 106,
    mood: 'Vlog Chill',
  },

  // Punjabi
  {
    id: 'snd_pa_bhangra',
    title: 'Patiala Dhol Drop',
    artist: 'Diljit Beat Co.',
    durationSec: 16,
    category: 'Punjabi',
    notes: [293.66, 329.63, 392.0, 440.0, 587.33],
    tempoBpm: 132,
    mood: 'High Energy Dhol',
  },
  {
    id: 'snd_pa_patiala',
    title: 'Chandigarh Highway',
    artist: 'Gurpreet Singh',
    durationSec: 18,
    category: 'Punjabi',
    notes: [246.94, 293.66, 349.23, 392.0],
    tempoBpm: 118,
    mood: 'Bass Bhangra',
  },
  {
    id: 'snd_pa_amber',
    title: 'Amritsar Sunset',
    artist: 'Harman Gill',
    durationSec: 20,
    category: 'Punjabi',
    notes: [220.0, 246.94, 293.66, 369.99],
    tempoBpm: 104,
    mood: 'Melodic',
  },

  // Arabic
  {
    id: 'snd_ar_oud',
    title: 'Dubai Dunes Oud',
    artist: 'Tariq Al-Mansoor',
    durationSec: 20,
    category: 'Arabic',
    notes: [220.0, 233.08, 277.18, 293.66, 329.63, 349.23],
    tempoBpm: 108,
    mood: 'Hijaz Maqam',
  },
  {
    id: 'snd_ar_habibi',
    title: 'Cairo Nights Trap',
    artist: 'Layla Haddad',
    durationSec: 16,
    category: 'Arabic',
    notes: [196.0, 207.65, 246.94, 261.63, 311.13],
    tempoBpm: 124,
    mood: 'Modern Dabke',
  },
  {
    id: 'snd_ar_marhaba',
    title: 'Riyadh Starlight',
    artist: 'Omar Khoury',
    durationSec: 18,
    category: 'Arabic',
    notes: [261.63, 277.18, 329.63, 349.23, 415.3],
    tempoBpm: 112,
    mood: 'Desert Electro',
  },

  // Original
  {
    id: 'snd_orig_kitchen',
    title: 'Osaka Kitchen Foley (Original)',
    artist: 'Ren Takahashi',
    durationSec: 15,
    category: 'Original',
    notes: [220.0, 261.63, 329.63, 440.0],
    tempoBpm: 124,
    mood: 'ASMR Foley',
  },
  {
    id: 'snd_orig_studio',
    title: 'TIKEO Voiceover Bed (Original)',
    artist: 'TIKEO Creator Kit',
    durationSec: 20,
    category: 'Original',
    notes: [174.61, 220.0, 261.63],
    tempoBpm: 88,
    mood: 'Clean Bed',
  },
];

export interface VirtualGiftItem {
  id: string;
  name: string;
  coins: number;
  accent: string;
}

export const VIRTUAL_GIFTS: VirtualGiftItem[] = [
  { id: 'gift_rose', name: 'Neon Rose', coins: 5, accent: 'text-[#FE2C55]' },
  { id: 'gift_spark', name: 'Cyber Spark', coins: 25, accent: 'text-[#25F4EE]' },
  { id: 'gift_flame', name: 'Wok Flame', coins: 100, accent: 'text-amber-400' },
  { id: 'gift_crown', name: 'Creator Crown', coins: 500, accent: 'text-yellow-300' },
  { id: 'gift_stage', name: 'Galaxy Stage', coins: 1500, accent: 'text-violet-400' },
];
