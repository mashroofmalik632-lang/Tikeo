import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Heart,
  Music2,
  Pause,
  Play,
  Scissors,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import type { SoundCategory, SoundTrack, VideoPost } from '../types/tikeo';
import { showcaseAudio } from '../lib/formatters';
import { SOUND_CATEGORIES, SOUNDS_LIBRARY } from '../lib/soundsLibrary';
import { fetchUserSavedSoundIds, toggleSavedSound } from '../lib/platformService';

interface MusicLibraryModalProps {
  open: boolean;
  onClose: () => void;
  currentUid: string | null;
  selectedSoundId?: string;
  musicStartSec: number;
  musicVolume: number;
  originalAudioVolume: number;
  onSelectTrack: (track: SoundTrack) => void;
  onAudioConfigChange: (patch: {
    musicStartSec?: number;
    musicVolume?: number;
    originalAudioVolume?: number;
  }) => void;
  feedVideos?: VideoPost[];
}

export function MusicLibraryModal({
  open,
  onClose,
  currentUid,
  selectedSoundId,
  musicStartSec,
  musicVolume,
  originalAudioVolume,
  onSelectTrack,
  onAudioConfigChange,
  feedVideos = [],
}: MusicLibraryModalProps) {
  const [category, setCategory] = useState<'All' | 'Saved' | SoundCategory>(
    'All',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      showcaseAudio.stop();
      setPlayingId(null);
      return;
    }
    if (currentUid) {
      void fetchUserSavedSoundIds(currentUid).then(setSavedIds);
    }
  }, [open, currentUid]);

  const allTracks = useMemo<SoundTrack[]>(() => {
    const feedOriginals: SoundTrack[] = [];
    const seen = new Set(SOUNDS_LIBRARY.map((t) => t.title.toLowerCase()));
    for (const v of feedVideos) {
      if (!v.soundName || v.soundId) continue;
      const key = v.soundName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      feedOriginals.push({
        id: `orig_${v.id}`,
        title: v.soundName,
        artist: `@${v.authorUsername}`,
        durationSec: v.durationSec || 15,
        category: 'Original',
        notes: [220, 261.63, 329.63, 392],
        tempoBpm: 112,
        mood: 'Creator Sound',
      });
    }
    return [...SOUNDS_LIBRARY, ...feedOriginals];
  }, [feedVideos]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTracks.filter((track) => {
      if (category === 'Saved' && !savedIds.has(track.id)) return false;
      if (
        category !== 'All' &&
        category !== 'Saved' &&
        track.category !== category
      ) {
        return false;
      }
      if (!q) return true;
      return (
        track.title.toLowerCase().includes(q) ||
        track.artist.toLowerCase().includes(q) ||
        track.category.toLowerCase().includes(q) ||
        (track.mood || '').toLowerCase().includes(q)
      );
    });
  }, [allTracks, category, savedIds, searchQuery]);

  if (!open) return null;

  const selectedTrack = allTracks.find((t) => t.id === selectedSoundId);

  const handleTogglePreview = (track: SoundTrack) => {
    if (playingId === track.id) {
      showcaseAudio.stop();
      setPlayingId(null);
      return;
    }
    showcaseAudio.start(track.id, track.notes, track.tempoBpm);
    setPlayingId(track.id);
  };

  const handleToggleSave = async (track: SoundTrack) => {
    if (!currentUid) return;
    const wasSaved = savedIds.has(track.id);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(track.id);
      else next.add(track.id);
      return next;
    });
    await toggleSavedSound(currentUid, track, wasSaved).catch(() => undefined);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="TIKEO Music and Sounds Library"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl h-[88dvh] sm:h-[680px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Music2 className="w-4 h-4 text-[#25F4EE]" />
              <span>Music & Sounds Library</span>
            </h2>
            <p className="text-[11px] text-zinc-400">
              {allTracks.length} sounds across Trending, Hindi, Pakistani,
              English, Punjabi, Arabic & Original
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close music library"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pt-3 pb-2 space-y-2.5 border-b border-white/10">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracks, artists, moods..."
              className="w-full min-h-[40px] pl-10 pr-3 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
            />
          </div>

          {/* Categories */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(['All', 'Saved', ...SOUND_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border transition-colors ${
                  category === cat
                    ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                    : 'bg-zinc-900 border-white/10 text-zinc-300 hover:text-white'
                }`}
              >
                {cat === 'Saved' ? `Saved (${savedIds.size})` : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Track List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {filteredTracks.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Music2 className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-white">
                No sounds match your filter
              </p>
              <p className="text-xs text-zinc-500">
                Try another category or clear your search.
              </p>
            </div>
          ) : (
            filteredTracks.map((track) => {
              const isSelected = selectedSoundId === track.id;
              const isPlaying = playingId === track.id;
              const isSaved = savedIds.has(track.id);
              return (
                <div
                  key={track.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'bg-[#FE2C55]/10 border-[#FE2C55]/50'
                      : 'bg-black border-white/10 hover:border-white/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleTogglePreview(track)}
                    aria-label={isPlaying ? 'Pause sound' : 'Preview sound'}
                    className="w-10 h-10 rounded-full bg-zinc-900 border border-white/10 text-white flex items-center justify-center shrink-0"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 text-[#25F4EE]" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {track.title}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {track.artist} · {track.category}
                      {track.mood ? ` · ${track.mood}` : ''} · {track.durationSec}s
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {currentUid && (
                      <button
                        type="button"
                        onClick={() => void handleToggleSave(track)}
                        aria-label={isSaved ? 'Remove favorite' : 'Save sound'}
                        className="w-9 h-9 rounded-xl bg-zinc-900 border border-white/10 flex items-center justify-center"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isSaved
                              ? 'text-[#FE2C55] fill-[#FE2C55]'
                              : 'text-zinc-400'
                          }`}
                        />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        showcaseAudio.stop();
                        setPlayingId(null);
                        onSelectTrack(track);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-bold flex items-center gap-1 ${
                        isSelected
                          ? 'bg-[#25F4EE] text-black'
                          : 'bg-[#FE2C55] text-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Selected' : 'Use'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Audio Trim & Volume Mixer Footer */}
        <div className="p-4 border-t border-white/10 bg-black/90 space-y-3">
          {selectedTrack && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-zinc-300">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Scissors className="w-3.5 h-3.5 text-[#25F4EE]" />
                  <span>
                    Trim Sound Start ({selectedTrack.title}): {musicStartSec}s
                  </span>
                </span>
                <span className="font-mono-nums text-zinc-500">
                  Max {selectedTrack.durationSec}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, selectedTrack.durationSec - 3)}
                value={musicStartSec}
                onChange={(e) =>
                  onAudioConfigChange({ musicStartSec: Number(e.target.value) })
                }
                className="w-full accent-[#25F4EE]"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 text-[11px] text-zinc-300">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1">
                  <Volume2 className="w-3 h-3 text-[#FE2C55]" />
                  Original Audio
                </span>
                <span className="font-mono-nums">{originalAudioVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={originalAudioVolume}
                onChange={(e) =>
                  onAudioConfigChange({
                    originalAudioVolume: Number(e.target.value),
                  })
                }
                className="w-full accent-[#FE2C55]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1">
                  <Music2 className="w-3 h-3 text-[#25F4EE]" />
                  Added Sound
                </span>
                <span className="font-mono-nums">{musicVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={musicVolume}
                onChange={(e) =>
                  onAudioConfigChange({ musicVolume: Number(e.target.value) })
                }
                className="w-full accent-[#25F4EE]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-xl bg-white text-black text-xs font-bold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
