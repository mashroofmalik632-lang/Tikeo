import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  FolderOpen,
  Radio,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  SoundTrack,
  StoryItem,
  TimedCaptionItem,
  UserProfile,
  VideoEditorEffects,
  VideoFilterPreset,
  VideoOverlayItem,
  VideoPost,
} from '../types/tikeo';
import {
  captureVideoPosterBlob,
  extractHashtags,
  formatDuration,
  showcaseAudio,
} from '../lib/formatters';
import {
  deleteDraft,
  listDrafts,
  saveDraft,
  type VideoDraftRecord,
} from '../lib/draftsDb';
import { DEFAULT_EDITOR_EFFECTS } from '../lib/soundsLibrary';
import { processAndMergeClips } from '../lib/videoProcessor';
import { createVideoPost, uploadFileToStorage } from '../lib/tikeoService';
import { createStory } from '../lib/platformService';
import { CameraRecorder } from './CameraRecorder';
import { MusicLibraryModal } from './MusicLibraryModal';
import { VideoEditorPanel, type EditorClip } from './VideoEditorPanel';

export interface RemixTarget {
  mode: 'duet' | 'stitch';
  video: VideoPost;
}

interface CreateUploadViewProps {
  currentUser: UserProfile | null;
  onRequireAuth: (reason: string) => void;
  onVideoPublished: (video: VideoPost) => void;
  onStoryPublished?: (story: StoryItem) => void;
  onOpenLive: () => void;
  remixTarget?: RemixTarget | null;
  onClearRemix?: () => void;
  initialMode?: 'reel' | 'story';
  feedVideos?: VideoPost[];
}

export function CreateUploadView({
  currentUser,
  onRequireAuth,
  onVideoPublished,
  onStoryPublished,
  onOpenLive,
  remixTarget,
  onClearRemix,
  initialMode = 'reel',
  feedVideos = [],
}: CreateUploadViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const storyInputRef = useRef<HTMLInputElement | null>(null);

  const [createTab, setCreateTab] = useState<'reel' | 'story'>(initialMode);
  const [reelStage, setReelStage] = useState<'camera' | 'editor'>('camera');

  // Clips & Editor state
  const [clips, setClips] = useState<EditorClip[]>([]);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [durationSec, setDurationSec] = useState<number>(15);
  const [trimStartSec, setTrimStartSec] = useState<number>(0);
  const [trimEndSec, setTrimEndSec] = useState<number>(15);
  const [filterPreset, setFilterPreset] = useState<VideoFilterPreset>('none');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [effects, setEffects] = useState<VideoEditorEffects>({
    ...DEFAULT_EDITOR_EFFECTS,
  });
  const [overlays, setOverlays] = useState<VideoOverlayItem[]>([]);
  const [timedCaptions, setTimedCaptions] = useState<TimedCaptionItem[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<UserProfile[]>([]);
  const [isAgeRestricted, setIsAgeRestricted] = useState(false);

  const [caption, setCaption] = useState('');
  const [soundName, setSoundName] = useState('');
  const [selectedSoundId, setSelectedSoundId] = useState<string | undefined>(
    undefined,
  );
  const [showMusicModal, setShowMusicModal] = useState(false);

  // Drafts modal
  const [drafts, setDrafts] = useState<VideoDraftRecord[]>([]);
  const [showDraftsModal, setShowDraftsModal] = useState(false);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

  // Story state
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreviewUrl, setStoryPreviewUrl] = useState<string | null>(null);
  const [storyCaption, setStoryCaption] = useState('');

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCreateTab(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (remixTarget) {
      setCreateTab('reel');
      setSoundName(remixTarget.video.soundName);
      setCaption(
        `${remixTarget.mode === 'duet' ? '#duet' : '#stitch'} with @${remixTarget.video.authorUsername} `,
      );
    }
  }, [remixTarget]);

  const refreshDrafts = async () => {
    const items = await listDrafts();
    setDrafts(items);
  };

  useEffect(() => {
    void refreshDrafts();
    return () => {
      showcaseAudio.stop();
    };
  }, []);

  const clearClipsAndReset = () => {
    clips.forEach((c) => URL.revokeObjectURL(c.previewUrl));
    setClips([]);
    setPosterBlob(null);
    setFilterPreset('none');
    setPlaybackSpeed(1);
    setEffects({ ...DEFAULT_EDITOR_EFFECTS });
    setOverlays([]);
    setTimedCaptions([]);
    setTaggedUsers([]);
    setActiveDraftId(null);
    setError(null);
    setReelStage('camera');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGalleryFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const picked = e.target.files?.[0];
    if (!picked) return;

    setError(null);
    if (!picked.type.startsWith('video/')) {
      setError('Please choose a valid video file (MP4, WebM, or MOV).');
      return;
    }
    if (picked.size > 120 * 1024 * 1024) {
      setError('Video size must be 120 MB or smaller.');
      return;
    }

    const { blob: poster, durationSec: detectedDuration } =
      await captureVideoPosterBlob(picked);

    const newClip: EditorClip = {
      id: `clip_${Date.now()}`,
      blob: picked,
      previewUrl: URL.createObjectURL(picked),
      durationSec: detectedDuration,
    };

    const nextClips = [...clips, newClip];
    const sumDur = nextClips.reduce((acc, c) => acc + c.durationSec, 0);
    setClips(nextClips);
    if (!posterBlob && poster) setPosterBlob(poster);
    setDurationSec(sumDur);
    setTrimStartSec(0);
    setTrimEndSec(sumDur);
    setReelStage('editor');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCameraFinishClips = async (
    recorded: { blob: Blob; durationSec: number; speed: number }[],
  ) => {
    if (recorded.length === 0) return;
    const mapped: EditorClip[] = recorded.map((seg, i) => ({
      id: `cam_${Date.now()}_${i}`,
      blob: seg.blob,
      previewUrl: URL.createObjectURL(seg.blob),
      durationSec: seg.durationSec,
    }));
    const firstFile = new File([recorded[0].blob], 'camera_clip.webm', {
      type: recorded[0].blob.type || 'video/webm',
    });
    const { blob: poster } = await captureVideoPosterBlob(firstFile);

    const nextClips = [...clips, ...mapped];
    const sumDur = nextClips.reduce((acc, c) => acc + c.durationSec, 0);
    setClips(nextClips);
    setPosterBlob(poster);
    setPlaybackSpeed(recorded[0].speed || 1);
    setDurationSec(sumDur);
    setTrimStartSec(0);
    setTrimEndSec(sumDur);
    setReelStage('editor');
  };

  const handleStoryFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setError(null);
    if (!picked.type.startsWith('image/') && !picked.type.startsWith('video/')) {
      setError('Choose an image or short video for your 24h Story.');
      return;
    }
    if (picked.size > 60 * 1024 * 1024) {
      setError('Story media must be 60 MB or smaller.');
      return;
    }
    if (storyPreviewUrl) URL.revokeObjectURL(storyPreviewUrl);
    setStoryFile(picked);
    setStoryPreviewUrl(URL.createObjectURL(picked));
  };

  const handleResumeDraft = (draft: VideoDraftRecord) => {
    clips.forEach((c) => URL.revokeObjectURL(c.previewUrl));
    const restoredClips: EditorClip[] = draft.clips.map((b, i) => ({
      id: `draft_${draft.id}_${i}`,
      blob: b,
      previewUrl: URL.createObjectURL(b),
      durationSec: Math.max(1, Math.round(draft.durationSec / Math.max(1, draft.clips.length))),
    }));
    setClips(restoredClips);
    setPosterBlob(draft.posterBlob);
    setCaption(draft.caption);
    setSoundName(draft.soundName);
    setSelectedSoundId(draft.soundId);
    setFilterPreset(draft.filterPreset);
    setPlaybackSpeed(draft.playbackSpeed);
    setDurationSec(draft.durationSec);
    setTrimStartSec(draft.trimStartSec);
    setTrimEndSec(draft.trimEndSec);
    setEffects(draft.editorEffects);
    setOverlays(draft.overlays);
    setTimedCaptions(draft.timedCaptions);
    setActiveDraftId(draft.id);
    setShowDraftsModal(false);
    setCreateTab('reel');
    setReelStage('editor');
  };

  const handleSaveCurrentDraft = async () => {
    if (clips.length === 0) return;
    const draftId = activeDraftId || `dft_${Date.now()}`;
    await saveDraft({
      id: draftId,
      updatedAt: Date.now(),
      caption,
      soundName,
      soundId: selectedSoundId,
      filterPreset,
      playbackSpeed,
      trimStartSec,
      trimEndSec,
      durationSec,
      editorEffects: effects,
      overlays,
      timedCaptions,
      taggedUserIds: taggedUsers.map((u) => u.uid),
      taggedUsernames: taggedUsers.map((u) => u.username),
      clips: clips.map((c) => c.blob),
      posterBlob,
    });
    setActiveDraftId(draftId);
    await refreshDrafts();
  };

  const handlePublishReel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Sign in to publish videos to TIKEO.');
      return;
    }
    if (clips.length === 0) {
      setError('Record or choose a video first.');
      return;
    }

    showcaseAudio.stop();
    setUploading(true);
    setProgress(4);
    setError(null);

    try {
      const processedBlob = await processAndMergeClips({
        clips: clips.map((c) => c.blob),
        filterPreset,
        effects,
        playbackSpeed,
        trimStartSec,
        trimEndSec,
        onProgress: (pct) => setProgress(Math.max(5, Math.min(55, pct))),
      });

      const stamp = Date.now();
      const ext = processedBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const videoUrl = await uploadFileToStorage(
        processedBlob,
        `videos/${currentUser.uid}/${stamp}_reel.${ext}`,
        (pct) => setProgress(Math.max(55, Math.min(92, 55 + Math.round(pct * 0.37)))),
      );

      let posterUrl = '';
      if (posterBlob) {
        try {
          posterUrl = await uploadFileToStorage(
            posterBlob,
            `posters/${currentUser.uid}/${stamp}.jpg`,
          );
        } catch {
          posterUrl = '';
        }
      }
      setProgress(96);

      const hashtags = extractHashtags(caption);
      const effectiveDuration = Math.max(1, trimEndSec - trimStartSec);
      const published = await createVideoPost({
        author: currentUser,
        videoUrl,
        posterUrl,
        caption,
        soundName:
          soundName.trim() || `Original Sound — ${currentUser.displayName}`,
        soundId: selectedSoundId,
        hashtags,
        taggedUserIds: taggedUsers.map((u) => u.uid),
        taggedUsernames: taggedUsers.map((u) => u.username),
        durationSec: effectiveDuration,
        filterPreset,
        playbackSpeed,
        trimStartSec,
        trimEndSec,
        editorEffects: effects,
        overlays,
        timedCaptions,
        duetFromVideoId:
          remixTarget?.mode === 'duet' ? remixTarget.video.id : undefined,
        duetFromUsername:
          remixTarget?.mode === 'duet'
            ? remixTarget.video.authorUsername
            : undefined,
        duetVideoUrl:
          remixTarget?.mode === 'duet'
            ? remixTarget.video.posterUrl || remixTarget.video.videoUrl
            : undefined,
        stitchFromVideoId:
          remixTarget?.mode === 'stitch' ? remixTarget.video.id : undefined,
        stitchFromUsername:
          remixTarget?.mode === 'stitch'
            ? remixTarget.video.authorUsername
            : undefined,
        isAgeRestricted,
      });

      if (activeDraftId) {
        await deleteDraft(activeDraftId).catch(() => undefined);
        await refreshDrafts();
      }

      setProgress(100);
      clearClipsAndReset();
      setCaption('');
      setSoundName('');
      setSelectedSoundId(undefined);
      onClearRemix?.();
      onVideoPublished(published);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Upload failed. Please try again.';
      setError(
        msg.includes('storage/unauthorized')
          ? 'Firebase Storage upload permission is required in your Firebase project Storage rules.'
          : msg,
      );
    } finally {
      setUploading(false);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Sign in to post a 24h Story.');
      return;
    }
    if (!storyFile) {
      setError('Select a photo or video for your Story.');
      return;
    }
    setUploading(true);
    setProgress(10);
    setError(null);
    try {
      const safeName = storyFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const mediaUrl = await uploadFileToStorage(
        storyFile,
        `stories/${currentUser.uid}/${Date.now()}_${safeName}`,
        (pct) => setProgress(Math.max(10, pct)),
      );
      const created = await createStory({
        author: currentUser,
        mediaUrl,
        mediaType: storyFile.type.startsWith('video/') ? 'video' : 'image',
        caption: storyCaption,
      });
      if (storyPreviewUrl) URL.revokeObjectURL(storyPreviewUrl);
      setStoryFile(null);
      setStoryPreviewUrl(null);
      setStoryCaption('');
      onStoryPublished?.(created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to publish Story.',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleTrackPicked = (track: SoundTrack) => {
    setSelectedSoundId(track.id);
    setSoundName(`${track.title} — ${track.artist}`);
  };

  return (
    <div className="w-full h-full bg-black overflow-y-auto">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        onChange={(e) => void handleGalleryFileSelected(e)}
        className="hidden"
      />
      <input
        ref={storyInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleStoryFileSelected}
        className="hidden"
      />

      {createTab === 'reel' && reelStage === 'camera' ? (
        <div className="w-full h-full flex flex-col">
          {remixTarget && (
            <div className="mx-auto mt-2 px-3.5 py-2 rounded-xl bg-[#25F4EE]/15 border border-[#25F4EE]/30 flex items-center gap-3 text-xs text-white z-40">
              <span>
                <strong className="text-[#25F4EE] uppercase">
                  {remixTarget.mode}
                </strong>{' '}
                with @{remixTarget.video.authorUsername}
              </span>
              <button
                type="button"
                onClick={onClearRemix}
                className="text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}
          <div className="flex-1 min-h-0">
            <CameraRecorder
              selectedSoundName={soundName}
              draftCount={drafts.length}
              onOpenSoundLibrary={() => setShowMusicModal(true)}
              onOpenGallery={() => fileInputRef.current?.click()}
              onOpenDrafts={() => setShowDraftsModal(true)}
              onSwitchToStory={() => setCreateTab('story')}
              onOpenLive={onOpenLive}
              onFinishClips={(segs) => void handleCameraFinishClips(segs)}
            />
          </div>
        </div>
      ) : (
        <div className="max-w-4xl mx-auto px-4 pt-5 pb-24 lg:pb-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h1 className="font-display text-xl font-bold text-white">
                {createTab === 'story' ? 'Create 24h Story' : 'TIKEO Pro Studio'}
              </h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                {createTab === 'story'
                  ? 'Share a photo or short clip visible for 24 hours.'
                  : 'Edit clips, filters, beauty, green screen, text, voice FX, and music.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreateTab('reel');
                  setReelStage('camera');
                }}
                className="min-h-[38px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5 text-[#25F4EE]" />
                <span>Camera</span>
              </button>
              <button
                type="button"
                onClick={onOpenLive}
                className="min-h-[38px] px-3 rounded-xl bg-[#FE2C55]/15 border border-[#FE2C55]/40 text-xs font-semibold text-[#FE2C55] flex items-center gap-1.5"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Go LIVE</span>
              </button>
            </div>
          </div>

          {createTab === 'story' ? (
            !storyPreviewUrl ? (
              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth('Sign in to post a 24h Story.');
                    return;
                  }
                  storyInputRef.current?.click();
                }}
                className="w-full min-h-[300px] rounded-3xl border-2 border-dashed border-white/15 hover:border-[#25F4EE]/70 bg-[#0F0F12] flex flex-col items-center justify-center p-8 text-center space-y-4 transition-colors"
              >
                <div className="w-16 h-16 rounded-2xl bg-[#25F4EE]/15 border border-[#25F4EE]/30 flex items-center justify-center">
                  <Sparkles className="w-7 h-7 text-[#25F4EE]" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <p className="font-display text-lg font-bold text-white">
                    Upload a 24h Story
                  </p>
                  <p className="text-xs text-zinc-400">
                    Photo or vertical video · Visible for 24 hours
                  </p>
                </div>
                <span className="min-h-[42px] px-5 rounded-xl bg-[#25F4EE] text-black text-sm font-semibold inline-flex items-center">
                  Choose Photo or Video
                </span>
              </button>
            ) : (
              <form
                onSubmit={(e) => void handlePublishStory(e)}
                className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
              >
                <div className="md:col-span-5 flex justify-center">
                  <div className="relative w-full max-w-[260px] aspect-[9/16] rounded-3xl overflow-hidden bg-zinc-950 border border-white/15">
                    {storyFile?.type.startsWith('video/') ? (
                      <video
                        src={storyPreviewUrl}
                        controls
                        playsInline
                        loop
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={storyPreviewUrl}
                        alt="Story preview"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>
                <div className="md:col-span-7 space-y-4 bg-[#0F0F12] border border-white/10 rounded-3xl p-5">
                  <input
                    type="text"
                    value={storyCaption}
                    onChange={(e) => setStoryCaption(e.target.value)}
                    maxLength={180}
                    placeholder="Add a caption to your story..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                  />
                  {error && <p className="text-xs text-[#FE2C55]">{error}</p>}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={uploading}
                      className="flex-1 min-h-[46px] rounded-xl bg-[#FE2C55] text-white font-semibold text-sm"
                    >
                      {uploading
                        ? `Uploading ${progress}%...`
                        : 'Share to Story'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (storyPreviewUrl)
                          URL.revokeObjectURL(storyPreviewUrl);
                        setStoryFile(null);
                        setStoryPreviewUrl(null);
                      }}
                      className="min-h-[46px] px-4 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-300"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </form>
            )
          ) : (
            <VideoEditorPanel
              currentUser={currentUser}
              clips={clips}
              onUpdateClips={(next) => {
                setClips(next);
                const sumDur = next.reduce((a, b) => a + b.durationSec, 0);
                setDurationSec(sumDur);
                setTrimEndSec(sumDur);
              }}
              posterBlob={posterBlob}
              onPosterChange={setPosterBlob}
              filterPreset={filterPreset}
              onFilterChange={setFilterPreset}
              playbackSpeed={playbackSpeed}
              onSpeedChange={setPlaybackSpeed}
              trimStartSec={trimStartSec}
              trimEndSec={trimEndSec}
              totalDurationSec={durationSec}
              onTrimChange={(s, end) => {
                setTrimStartSec(s);
                setTrimEndSec(end);
              }}
              effects={effects}
              onEffectsChange={(patch) =>
                setEffects((prev) => ({ ...prev, ...patch }))
              }
              overlays={overlays}
              onOverlaysChange={setOverlays}
              timedCaptions={timedCaptions}
              onTimedCaptionsChange={setTimedCaptions}
              caption={caption}
              onCaptionChange={setCaption}
              soundName={soundName}
              onSoundNameChange={setSoundName}
              onOpenSoundLibrary={() => setShowMusicModal(true)}
              taggedUsers={taggedUsers}
              onToggleTaggedUser={(u) =>
                setTaggedUsers((prev) =>
                  prev.some((x) => x.uid === u.uid)
                    ? prev.filter((x) => x.uid !== u.uid)
                    : [...prev, u].slice(0, 10),
                )
              }
              isAgeRestricted={isAgeRestricted}
              onAgeRestrictedChange={setIsAgeRestricted}
              remixTarget={remixTarget}
              uploading={uploading}
              progress={progress}
              error={error}
              onSaveDraft={handleSaveCurrentDraft}
              onPublish={handlePublishReel}
              onDiscard={clearClipsAndReset}
              onAddAnotherClip={() => fileInputRef.current?.click()}
            />
          )}
        </div>
      )}

      {/* Music & Sounds Library Modal */}
      <MusicLibraryModal
        open={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        currentUid={currentUser?.uid || null}
        selectedSoundId={selectedSoundId}
        musicStartSec={effects.musicStartSec}
        musicVolume={effects.musicVolume}
        originalAudioVolume={effects.originalAudioVolume}
        onSelectTrack={handleTrackPicked}
        onAudioConfigChange={(patch) =>
          setEffects((prev) => ({ ...prev, ...patch }))
        }
        feedVideos={feedVideos}
      />

      {/* Saved Drafts Drawer */}
      {showDraftsModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Saved video drafts"
          onClick={() => setShowDraftsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md h-[70dvh] sm:h-[520px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-amber-400" />
                <span>Saved Drafts ({drafts.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowDraftsModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {drafts.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <FolderOpen className="w-8 h-8 text-zinc-600 mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    No saved drafts
                  </p>
                  <p className="text-xs text-zinc-500">
                    Record or import a video and tap Save Draft to continue
                    later.
                  </p>
                </div>
              ) : (
                drafts.map((d) => (
                  <div
                    key={d.id}
                    className="p-3 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleResumeDraft(d)}
                      className="flex-1 text-left min-w-0"
                    >
                      <p className="text-sm font-semibold text-white truncate">
                        {d.caption || 'Untitled TIKEO Draft'}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {d.clips.length} clip(s) ·{' '}
                        {formatDuration(d.durationSec)} ·{' '}
                        {new Date(d.updatedAt).toLocaleDateString()}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteDraft(d.id).then(() => refreshDrafts());
                      }}
                      aria-label="Delete draft"
                      className="w-9 h-9 rounded-xl bg-zinc-900 border border-white/10 text-zinc-400 hover:text-[#FE2C55] flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
