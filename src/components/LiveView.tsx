import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  Flag,
  Gift,
  Mic,
  MicOff,
  Radio,
  Send,
  Sparkles,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type {
  LiveChatMessage,
  LiveStreamSession,
  UserProfile,
} from '../types/tikeo';
import { tikeoWs } from '../lib/apiClient';
import {
  endLiveStream,
  sendLiveChatMessage,
  sendLiveGift,
  startLiveStream,
  subscribeToLiveChat,
  subscribeToLiveStreams,
} from '../lib/platformService';
import type { VirtualGiftItem } from '../lib/soundsLibrary';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';
import { GiftSheet } from './GiftSheet';

export function LiveOverlay({
  open,
  onClose,
  currentUser,
  onRequireAuth,
  onOpenWallet,
  onReportLive,
  onUserBalanceDelta,
}: {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onRequireAuth: (reason: string) => void;
  onOpenWallet: () => void;
  onReportLive: (stream: LiveStreamSession) => void;
  onUserBalanceDelta: (coinsDelta: number) => void;
}) {
  const [streams, setStreams] = useState<LiveStreamSession[]>([]);
  const [activeStream, setActiveStream] = useState<LiveStreamSession | null>(
    null,
  );
  const [chatMessages, setChatMessages] = useState<LiveChatMessage[]>([]);
  const [viewerCount, setViewerCount] = useState(1);
  const [chatDraft, setChatDraft] = useState('');
  const [giftBanner, setGiftBanner] = useState<string | null>(null);
  const [showGiftSheet, setShowGiftSheet] = useState(false);

  // Go LIVE setup
  const [showGoLiveSetup, setShowGoLiveSetup] = useState(false);
  const [liveTitle, setLiveTitle] = useState('');
  const [liveCategory, setLiveCategory] = useState('Music & Jam');
  const [startingLive, setStartingLive] = useState(false);

  // Host camera controls
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const [camEnabled, setCamEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const unsub = subscribeToLiveStreams(setStreams);
    return unsub;
  }, [open]);

  const stopHostMedia = () => {
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      stopHostMedia();
      setActiveStream(null);
    }
  }, [open]);

  // Attach WebSocket room + Firestore live chat when watching/hosting a stream
  useEffect(() => {
    if (!activeStream) {
      setChatMessages([]);
      return;
    }
    const room = `live:${activeStream.id}`;
    tikeoWs.joinRoom(room);
    setViewerCount(Math.max(1, activeStream.viewerCount));

    const unsubChat = subscribeToLiveChat(activeStream.id, setChatMessages);
    const unsubWs = tikeoWs.subscribe((msg) => {
      if (msg.room !== room) return;
      if (msg.type === 'live:viewers' && typeof msg.count === 'number') {
        setViewerCount(Math.max(1, msg.count));
      } else if (msg.type === 'live:gift' && typeof msg.giftName === 'string') {
        setGiftBanner(`${String(msg.senderName)} sent ${msg.giftName}!`);
        window.setTimeout(() => setGiftBanner(null), 3500);
      }
    });

    return () => {
      tikeoWs.leaveRoom(room);
      unsubChat();
      unsubWs();
    };
  }, [activeStream?.id]);

  const handleGoLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Sign in to start a TIKEO LIVE broadcast.');
      return;
    }
    setStartingLive(true);
    setCameraError(null);
    try {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        mediaStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setCameraError('Camera unavailable — running LIVE audio/stage mode.');
      }
      const created = await startLiveStream({
        host: currentUser,
        title: liveTitle || `${currentUser.displayName}'s TIKEO LIVE`,
        category: liveCategory,
      });
      setShowGoLiveSetup(false);
      setActiveStream(created);
    } finally {
      setStartingLive(false);
    }
  };

  useEffect(() => {
    if (
      activeStream &&
      currentUser?.uid === activeStream.hostId &&
      videoRef.current &&
      mediaStreamRef.current
    ) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [activeStream, currentUser?.uid]);

  const handleEndBroadcast = async () => {
    if (!activeStream) return;
    stopHostMedia();
    if (currentUser?.uid === activeStream.hostId) {
      await endLiveStream(activeStream.id);
    }
    setActiveStream(null);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStream || !chatDraft.trim()) return;
    if (!currentUser) {
      onRequireAuth('Sign in to chat in LIVE streams.');
      return;
    }
    const txt = chatDraft.trim();
    setChatDraft('');
    await sendLiveChatMessage({
      streamId: activeStream.id,
      sender: currentUser,
      text: txt,
    });
  };

  const handleGift = async (gift: VirtualGiftItem) => {
    if (!activeStream || !currentUser) return;
    await sendLiveGift({
      stream: activeStream,
      sender: currentUser,
      giftName: gift.name,
      coins: gift.coins,
    });
    onUserBalanceDelta(-gift.coins);
    tikeoWs.send({
      type: 'live:gift',
      room: `live:${activeStream.id}`,
      giftName: gift.name,
      senderName: currentUser.displayName,
      coins: gift.coins,
    });
  };

  if (!open) return null;

  const isHosting =
    activeStream && currentUser && activeStream.hostId === currentUser.uid;

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="TIKEO LIVE"
    >
      {activeStream ? (
        <div className="relative flex-1 flex items-center justify-center bg-black overflow-hidden">
          <div className="relative w-full h-full sm:max-w-[480px] sm:h-[92dvh] sm:rounded-3xl overflow-hidden bg-zinc-950 border border-white/10 flex flex-col">
            {/* Background Video / Stage */}
            {isHosting && mediaStreamRef.current ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 w-full h-full object-cover ${
                  !camEnabled ? 'opacity-10' : ''
                }`}
              />
            ) : (
              <div className="absolute inset-0">
                <img
                  src={activeStream.hostPhotoURL}
                  alt={activeStream.hostDisplayName}
                  className="w-full h-full object-cover opacity-55 blur-sm scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/35 to-black/90 flex flex-col items-center justify-center text-center px-6">
                  <Avatar
                    src={activeStream.hostPhotoURL}
                    alt={activeStream.hostDisplayName}
                    size="xl"
                    className="border-2 border-[#FE2C55] shadow-2xl"
                  />
                  <p className="font-display text-lg font-bold text-white mt-3">
                    {activeStream.title}
                  </p>
                  <p className="text-xs text-zinc-300 mt-1">
                    {cameraError || `${activeStream.category} · Live Stage`}
                  </p>
                </div>
              </div>
            )}

            {/* Top LIVE Bar */}
            <div className="relative z-20 p-3 pt-safe flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 to-transparent">
              <div className="flex items-center gap-2 min-w-0">
                <Avatar
                  src={activeStream.hostPhotoURL}
                  alt={activeStream.hostDisplayName}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-bold text-white truncate">
                      @{activeStream.hostUsername}
                    </span>
                    <VerifiedBadge
                      verified={activeStream.hostIsVerified}
                      size="xs"
                    />
                  </div>
                  <p className="text-[11px] text-zinc-300 truncate">
                    {activeStream.title}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="px-2 py-1 rounded-md bg-[#FE2C55] text-[10px] font-bold uppercase tracking-wider text-white">
                  LIVE
                </span>
                <span className="px-2 py-1 rounded-md bg-black/65 border border-white/15 text-[11px] font-mono-nums text-white flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  {viewerCount}
                </span>
                {!isHosting && (
                  <button
                    type="button"
                    onClick={() => onReportLive(activeStream)}
                    aria-label="Report LIVE"
                    className="min-h-[36px] min-w-[36px] rounded-full bg-black/60 text-zinc-300 hover:text-white flex items-center justify-center"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleEndBroadcast()}
                  aria-label={isHosting ? 'End LIVE stream' : 'Leave LIVE stream'}
                  className="min-h-[36px] px-2.5 rounded-full bg-black/65 border border-white/15 text-xs font-semibold text-white flex items-center gap-1"
                >
                  <X className="w-4 h-4" />
                  {isHosting && <span>End</span>}
                </button>
              </div>
            </div>

            {giftBanner && (
              <div className="relative z-20 mx-3 mt-1 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs font-semibold text-amber-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span>{giftBanner}</span>
              </div>
            )}

            {/* Spacer */}
            <div className="flex-1" />

            {/* LIVE Chat Stream */}
            <div className="relative z-20 px-3 pb-2 max-h-56 overflow-y-auto space-y-1.5">
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`px-3 py-1.5 rounded-xl text-xs max-w-[85%] ${
                    m.type === 'gift'
                      ? 'bg-amber-500/25 border border-amber-400/40 text-amber-100'
                      : 'bg-black/55 text-zinc-100'
                  }`}
                >
                  <span className="font-semibold text-[#25F4EE] mr-1.5">
                    @{m.authorUsername}
                  </span>
                  <span>{m.text}</span>
                </div>
              ))}
            </div>

            {/* Bottom Controls */}
            <div className="relative z-20 p-3 pb-safe bg-gradient-to-t from-black via-black/90 to-transparent flex items-center gap-2">
              {isHosting && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !micEnabled;
                      setMicEnabled(next);
                      mediaStreamRef.current
                        ?.getAudioTracks()
                        .forEach((t) => (t.enabled = next));
                    }}
                    className="min-h-[42px] min-w-[42px] rounded-full bg-zinc-900 border border-white/15 text-white flex items-center justify-center"
                    aria-label="Toggle microphone"
                  >
                    {micEnabled ? (
                      <Mic className="w-4 h-4" />
                    ) : (
                      <MicOff className="w-4 h-4 text-[#FE2C55]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !camEnabled;
                      setCamEnabled(next);
                      mediaStreamRef.current
                        ?.getVideoTracks()
                        .forEach((t) => (t.enabled = next));
                    }}
                    className="min-h-[42px] min-w-[42px] rounded-full bg-zinc-900 border border-white/15 text-white flex items-center justify-center"
                    aria-label="Toggle camera"
                  >
                    {camEnabled ? (
                      <Video className="w-4 h-4" />
                    ) : (
                      <VideoOff className="w-4 h-4 text-[#FE2C55]" />
                    )}
                  </button>
                </>
              )}

              <form
                onSubmit={(e) => void handleSendChat(e)}
                className="flex-1 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  maxLength={240}
                  placeholder="Say something in LIVE..."
                  className="flex-1 min-h-[42px] px-3.5 rounded-full bg-zinc-900/90 border border-white/15 text-xs text-white placeholder:text-zinc-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[42px] min-w-[42px] rounded-full bg-[#FE2C55] text-white flex items-center justify-center"
                  aria-label="Send LIVE message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

              {!isHosting && (
                <button
                  type="button"
                  onClick={() => setShowGiftSheet(true)}
                  aria-label="Send LIVE gift"
                  className="min-h-[42px] min-w-[42px] rounded-full bg-amber-500 text-black flex items-center justify-center"
                >
                  <Gift className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <GiftSheet
            open={showGiftSheet}
            onClose={() => setShowGiftSheet(false)}
            recipientLabel={`@${activeStream.hostUsername}`}
            currentUser={currentUser}
            onRequireAuth={onRequireAuth}
            onOpenWallet={onOpenWallet}
            onSendGift={handleGift}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-4 pt-safe pb-12 space-y-6">
            <header className="h-14 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-[#FE2C55]" />
                <h1 className="font-display text-lg font-bold text-white">
                  TIKEO LIVE
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) {
                      onRequireAuth('Sign in to start a LIVE broadcast.');
                      return;
                    }
                    setShowGoLiveSetup(true);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4" />
                  <span>Go LIVE</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close LIVE directory"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {showGoLiveSetup && (
              <form
                onSubmit={(e) => void handleGoLive(e)}
                className="p-5 rounded-3xl bg-[#121216] border border-white/10 space-y-4"
              >
                <h2 className="font-display text-base font-bold text-white">
                  Start LIVE Broadcast
                </h2>
                <input
                  type="text"
                  value={liveTitle}
                  onChange={(e) => setLiveTitle(e.target.value)}
                  maxLength={100}
                  required
                  placeholder="Stream title (e.g., Late night Q&A & music)..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  {[
                    'Just Chatting',
                    'Music & Jam',
                    'Gaming',
                    'Cooking',
                    'Q&A',
                  ].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setLiveCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        liveCategory === cat
                          ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                          : 'bg-black border-white/10 text-zinc-400'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={startingLive}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FE2C55] text-white text-sm font-semibold"
                  >
                    {startingLive ? 'Starting...' : 'Start Streaming Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGoLiveSetup(false)}
                    className="min-h-[44px] px-4 rounded-xl bg-zinc-900 border border-white/10 text-sm text-zinc-300"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {streams.length === 0 ? (
              <div className="py-20 text-center space-y-3 bg-[#0F0F12] border border-white/10 rounded-3xl p-8">
                <Radio className="w-10 h-10 text-zinc-500 mx-auto" />
                <p className="font-display text-base font-bold text-white">
                  No active LIVE rooms right now
                </p>
                <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                  Start your own LIVE session with real-time chat and virtual
                  Coins gifting.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {streams.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveStream(s)}
                    className="group relative aspect-[9/14] rounded-3xl overflow-hidden bg-zinc-900 border border-white/10 text-left"
                  >
                    <img
                      src={s.hostPhotoURL}
                      alt={s.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/40" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#FE2C55] text-[10px] font-bold text-white">
                        LIVE
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-black/60 text-[11px] font-mono-nums text-white">
                        {s.viewerCount} watching
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-3 right-3 space-y-1">
                      <p className="text-sm font-bold text-white line-clamp-2">
                        {s.title}
                      </p>
                      <p className="text-xs text-zinc-300">
                        @{s.hostUsername} · {s.category}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
