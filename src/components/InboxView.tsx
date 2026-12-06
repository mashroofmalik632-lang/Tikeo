import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  Gift,
  Heart,
  MessageCircle,
  MessageSquarePlus,
  Mic,
  Phone,
  Repeat2,
  Send,
  ShieldCheck,
  Square,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  Conversation,
  DirectMessage,
  FollowEdge,
  GroupChat,
  GroupMessage,
  NotificationItem,
  UserProfile,
} from '../types/tikeo';
import { formatTimeAgo } from '../lib/formatters';
import {
  acceptFollowRequest,
  declineFollowRequest,
  fetchFollowRequests,
  getOrCreateConversation,
  markNotificationsAsRead,
  searchUsersAndVideos,
  sendDirectMessage,
  subscribeToMessages,
  uploadFileToStorage,
} from '../lib/tikeoService';
import {
  createGroupChat,
  sendGroupMessage,
  subscribeToGroupChats,
  subscribeToGroupMessages,
} from '../lib/platformService';
import { Avatar } from './Avatar';

interface InboxViewProps {
  currentUser: UserProfile | null;
  notifications: NotificationItem[];
  conversations: Conversation[];
  activeConversation: Conversation | null;
  onSelectConversation: (conv: Conversation | null) => void;
  onStartCall: (
    peer: { uid: string; name: string; photo: string },
    callType: 'audio' | 'video',
  ) => void;
  onOpenProfile: (uid: string) => void;
  onRequireAuth: (reason: string) => void;
  onProfileCountRefresh: () => void;
}

export function InboxView({
  currentUser,
  notifications,
  conversations,
  activeConversation,
  onSelectConversation,
  onStartCall,
  onOpenProfile,
  onRequireAuth,
  onProfileCountRefresh,
}: InboxViewProps) {
  const [subTab, setSubTab] = useState<'activity' | 'messages' | 'groups'>(
    activeConversation ? 'messages' : 'activity',
  );
  const [followRequests, setFollowRequests] = useState<FollowEdge[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // Group chats
  const [groupChats, setGroupChats] = useState<GroupChat[]>([]);
  const [activeGroup, setActiveGroup] = useState<GroupChat | null>(null);
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([]);
  const [groupDraft, setGroupDraft] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(
    new Set(),
  );
  const [groupError, setGroupError] = useState<string | null>(null);

  const [showNewChat, setShowNewChat] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [availableUsers, setAvailableUsers] = useState<UserProfile[]>([]);

  // Voice Message Recorder state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceStartMsRef = useRef<number>(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeConversation) {
      setActiveGroup(null);
      setSubTab('messages');
    }
  }, [activeConversation]);

  // Mark notifications read when viewing Activity tab
  useEffect(() => {
    if (currentUser && subTab === 'activity' && notifications.length > 0) {
      void markNotificationsAsRead(notifications);
    }
  }, [currentUser, subTab, notifications]);

  // Load follow requests & subscribe to group chats
  useEffect(() => {
    if (!currentUser) {
      setFollowRequests([]);
      setGroupChats([]);
      return;
    }
    void fetchFollowRequests(currentUser.uid).then(setFollowRequests);
    return subscribeToGroupChats(currentUser.uid, setGroupChats);
  }, [currentUser, notifications.length]);

  // Subscribe to 1:1 messages
  useEffect(() => {
    if (!activeConversation) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToMessages(activeConversation.id, setMessages);
    return unsub;
  }, [activeConversation]);

  // Subscribe to group messages
  useEffect(() => {
    if (!activeGroup) {
      setGroupMessages([]);
      return;
    }
    const unsub = subscribeToGroupMessages(activeGroup.id, setGroupMessages);
    return unsub;
  }, [activeGroup]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, groupMessages.length]);

  useEffect(() => {
    if ((!showNewChat && !showNewGroup) || !currentUser) return;
    void searchUsersAndVideos(userSearch).then((res) => {
      setAvailableUsers(
        res.users.filter(
          (u) => u.uid !== currentUser.uid && !u.isShowcaseCreator,
        ),
      );
    });
  }, [showNewChat, showNewGroup, userSearch, currentUser]);

  if (!currentUser) {
    return (
      <div className="w-full h-full bg-black flex flex-col items-center justify-center px-6 text-center pb-16">
        <div className="max-w-sm w-full bg-[#0F0F12] border border-white/10 rounded-3xl p-7 space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FE2C55]/15 border border-[#FE2C55]/30 flex items-center justify-center">
            <Bell className="w-6 h-6 text-[#FE2C55]" />
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            Notifications, Groups & Calls
          </h2>
          <p className="text-sm text-zinc-400">
            Sign in to view activity alerts, direct messages, group chats, and
            voice or video calls.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to access your Inbox.')}
            className="w-full min-h-[46px] rounded-xl bg-[#FE2C55] text-white font-semibold text-sm active:scale-[0.98] transition-transform"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  const handleAccept = async (req: FollowEdge) => {
    await acceptFollowRequest(req, currentUser);
    setFollowRequests((prev) => prev.filter((r) => r.userId !== req.userId));
    onProfileCountRefresh();
  };

  const handleDecline = async (requesterUid: string) => {
    await declineFollowRequest(requesterUid, currentUser.uid);
    setFollowRequests((prev) => prev.filter((r) => r.userId !== requesterUid));
  };

  const handleStartChatWith = async (target: UserProfile) => {
    const conv = await getOrCreateConversation(currentUser, target);
    setShowNewChat(false);
    setActiveGroup(null);
    onSelectConversation(conv);
    setSubTab('messages');
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !draft.trim() || sending) return;
    setSending(true);
    try {
      await sendDirectMessage(activeConversation, currentUser, draft);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupError(null);
    const members = availableUsers.filter((u) => selectedMemberIds.has(u.uid));
    try {
      const grp = await createGroupChat({
        creator: currentUser,
        name: groupName,
        members,
      });
      setShowNewGroup(false);
      setGroupName('');
      setSelectedMemberIds(new Set());
      onSelectConversation(null);
      setActiveGroup(grp);
      setSubTab('groups');
    } catch (err) {
      setGroupError(
        err instanceof Error ? err.message : 'Unable to create group.',
      );
    }
  };

  const cleanupVoiceRecorder = () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
    voiceRecorderRef.current = null;
    setIsRecordingVoice(false);
    setVoiceSec(0);
  };

  useEffect(() => {
    return () => cleanupVoiceRecorder();
  }, []);

  const handleStartVoiceRecord = async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError('Microphone is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const rec = new MediaRecorder(stream, { mimeType });
      voiceRecorderRef.current = rec;
      voiceStartMsRef.current = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.start(200);
      setIsRecordingVoice(true);
      setVoiceSec(0);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSec((s) => s + 1);
      }, 1000);
    } catch {
      setVoiceError('Microphone permission denied.');
    }
  };

  const handleSendVoiceNote = (target: 'dm' | 'group') => {
    const rec = voiceRecorderRef.current;
    if (!rec || !currentUser) return;
    const duration = Math.max(
      1,
      Math.round((Date.now() - voiceStartMsRef.current) / 1000),
    );
    const mimeType = rec.mimeType || 'audio/webm';
    rec.onstop = async () => {
      const blob = new Blob(voiceChunksRef.current, { type: mimeType });
      cleanupVoiceRecorder();
      if (blob.size === 0) return;
      setSending(true);
      try {
        const audioUrl = await uploadFileToStorage(
          blob,
          `voiceMessages/${currentUser.uid}/${Date.now()}.webm`,
        );
        if (target === 'dm' && activeConversation) {
          await sendDirectMessage(activeConversation, currentUser, 'Voice message', {
            audioUrl,
            audioDurationSec: duration,
          });
        } else if (target === 'group' && activeGroup) {
          await sendGroupMessage({
            groupId: activeGroup.id,
            sender: currentUser,
            text: 'Voice message',
            audioUrl,
            audioDurationSec: duration,
          });
        }
      } catch (err) {
        setVoiceError(
          err instanceof Error ? err.message : 'Could not upload voice note.',
        );
      } finally {
        setSending(false);
      }
    };
    rec.stop();
  };

  const handleSendGroupMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !groupDraft.trim() || sending) return;
    setSending(true);
    try {
      await sendGroupMessage({
        groupId: activeGroup.id,
        sender: currentUser,
        text: groupDraft,
      });
      setGroupDraft('');
    } finally {
      setSending(false);
    }
  };

  const getPeer = (conv: Conversation) => {
    const isP1 = conv.p1Id === currentUser.uid;
    return {
      uid: isP1 ? conv.p2Id : conv.p1Id,
      name: isP1 ? conv.p2Name : conv.p1Name,
      username: isP1 ? conv.p2Username : conv.p1Username,
      photo: isP1 ? conv.p2Photo : conv.p1Photo,
    };
  };

  // Active 1:1 Chat Thread View (with Voice & Video Call triggers)
  if (activeConversation) {
    const peer = getPeer(activeConversation);
    return (
      <div className="w-full h-full bg-black flex flex-col pb-16 lg:pb-0">
        <header className="pt-safe border-b border-white/10 bg-black px-3 h-14 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onSelectConversation(null)}
              aria-label="Back to inbox"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white hover:bg-white/10"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenProfile(peer.uid)}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <Avatar src={peer.photo} alt={peer.name} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {peer.name}
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  @{peer.username}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                onStartCall(
                  { uid: peer.uid, name: peer.name, photo: peer.photo },
                  'audio',
                )
              }
              aria-label="Start voice call"
              className="min-h-[40px] min-w-[40px] rounded-full bg-zinc-900 border border-white/10 text-zinc-200 hover:text-white flex items-center justify-center"
            >
              <Phone className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onStartCall(
                  { uid: peer.uid, name: peer.name, photo: peer.photo },
                  'video',
                )
              }
              aria-label="Start video call"
              className="min-h-[40px] min-w-[40px] rounded-full bg-zinc-900 border border-white/10 text-[#25F4EE] hover:bg-zinc-800 flex items-center justify-center"
            >
              <Video className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10">
              <Avatar src={peer.photo} alt={peer.name} size="lg" />
              <p className="text-sm font-semibold text-white mt-3">
                {peer.name}
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Say hello or start a voice/video call on TIKEO.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isMine = m.senderId === currentUser.uid;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    isMine ? 'items-end' : 'items-start'
                  }`}
                >
                    <div
                      className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                        isMine
                          ? 'bg-[#FE2C55] text-white rounded-br-sm'
                          : 'bg-[#16161B] border border-white/10 text-zinc-100 rounded-bl-sm'
                      }`}
                    >
                      {m.audioUrl ? (
                        <div className="space-y-1.5 min-w-[200px]">
                          <audio
                            controls
                            src={m.audioUrl}
                            className="w-full h-8"
                          />
                          <p className="text-[11px] opacity-85 font-mono-nums">
                            Voice note · {m.audioDurationSec || 1}s
                          </p>
                        </div>
                      ) : (
                        m.text
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-500 mt-1 px-1">
                      {formatTimeAgo(m.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {voiceError && (
            <p className="px-4 py-1 text-xs text-[#FE2C55]">{voiceError}</p>
          )}

          {isRecordingVoice ? (
            <div className="p-3 border-t border-white/10 bg-black flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FE2C55]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FE2C55] animate-pulse" />
                <span className="font-mono-nums">
                  Recording voice note... {voiceSec}s
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    voiceRecorderRef.current?.stop();
                    cleanupVoiceRecorder();
                  }}
                  aria-label="Cancel voice recording"
                  className="min-h-[40px] px-3 rounded-full bg-zinc-900 border border-white/10 text-xs text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => handleSendVoiceNote('dm')}
                  className="min-h-[40px] px-4 rounded-full bg-[#FE2C55] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Send Voice</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSendMessage(e)}
              className="p-3 border-t border-white/10 bg-black flex items-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => void handleStartVoiceRecord()}
                aria-label="Record voice message"
                className="min-h-[44px] min-w-[44px] rounded-full bg-zinc-900 border border-white/10 text-[#25F4EE] flex items-center justify-center shrink-0"
              >
                <Mic className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1000}
                placeholder="Send a message..."
                className="flex-1 min-h-[44px] px-4 rounded-full bg-zinc-900 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] rounded-full bg-[#FE2C55] disabled:bg-zinc-800 disabled:text-zinc-500 text-white flex items-center justify-center active:scale-95 transition-transform"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      );
    }

  // Active Group Chat Thread View
  if (activeGroup) {
    return (
      <div className="w-full h-full bg-black flex flex-col pb-16 lg:pb-0">
        <header className="pt-safe border-b border-white/10 bg-black px-3 h-14 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveGroup(null)}
              aria-label="Back to groups"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white hover:bg-white/10"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-9 h-9 rounded-full bg-[#FE2C55]/20 border border-[#FE2C55]/40 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-[#FE2C55]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {activeGroup.name}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                {activeGroup.memberIds.length} members
              </p>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {groupMessages.map((m) => {
            const isMine = m.senderId === currentUser.uid;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${
                  isMine ? 'items-end' : 'items-start'
                }`}
              >
                {!isMine && (
                  <span className="text-[11px] text-zinc-400 mb-0.5 px-1">
                    @{m.senderUsername}
                  </span>
                )}
                <div
                  className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                    isMine
                      ? 'bg-[#FE2C55] text-white rounded-br-sm'
                      : 'bg-[#16161B] border border-white/10 text-zinc-100 rounded-bl-sm'
                  }`}
                >
                  {m.audioUrl ? (
                    <div className="space-y-1.5 min-w-[200px]">
                      <audio controls src={m.audioUrl} className="w-full h-8" />
                      <p className="text-[11px] opacity-85 font-mono-nums">
                        Voice note · {m.audioDurationSec || 1}s
                      </p>
                    </div>
                  ) : (
                    m.text
                  )}
                </div>
                <span className="text-[10px] text-zinc-500 mt-1 px-1">
                  {formatTimeAgo(m.createdAt)}
                </span>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {voiceError && (
          <p className="px-4 py-1 text-xs text-[#FE2C55]">{voiceError}</p>
        )}

        {isRecordingVoice ? (
          <div className="p-3 border-t border-white/10 bg-black flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#FE2C55]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FE2C55] animate-pulse" />
              <span className="font-mono-nums">
                Recording voice note... {voiceSec}s
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  voiceRecorderRef.current?.stop();
                  cleanupVoiceRecorder();
                }}
                className="min-h-[40px] px-3 rounded-full bg-zinc-900 border border-white/10 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => handleSendVoiceNote('group')}
                className="min-h-[40px] px-4 rounded-full bg-[#FE2C55] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Send Voice</span>
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSendGroupMessage(e)}
            className="p-3 border-t border-white/10 bg-black flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => void handleStartVoiceRecord()}
              aria-label="Record voice message"
              className="min-h-[44px] min-w-[44px] rounded-full bg-zinc-900 border border-white/10 text-[#25F4EE] flex items-center justify-center shrink-0"
            >
              <Mic className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={groupDraft}
              onChange={(e) => setGroupDraft(e.target.value)}
              maxLength={1000}
              placeholder="Message group..."
              className="flex-1 min-h-[44px] px-4 rounded-full bg-zinc-900 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !groupDraft.trim()}
              aria-label="Send group message"
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#FE2C55] disabled:bg-zinc-800 text-white flex items-center justify-center"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    );
  }

  const renderNotifIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'like':
        return <Heart className="w-3.5 h-3.5 text-[#FE2C55] fill-[#FE2C55]" />;
      case 'comment':
        return <MessageCircle className="w-3.5 h-3.5 text-[#25F4EE]" />;
      case 'follow':
      case 'follow_request':
        return <UserPlus className="w-3.5 h-3.5 text-emerald-400" />;
      case 'message':
        return <Send className="w-3.5 h-3.5 text-white" />;
      case 'gift':
        return <Gift className="w-3.5 h-3.5 text-amber-400" />;
      case 'repost':
        return <Repeat2 className="w-3.5 h-3.5 text-emerald-400" />;
      case 'system':
        return <ShieldCheck className="w-3.5 h-3.5 text-[#25F4EE]" />;
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-black pb-24 lg:pb-8">
      <div className="max-w-3xl mx-auto px-4 pt-safe">
        <div className="h-14 flex items-center justify-between border-b border-white/10">
          <h1 className="font-display text-xl font-bold text-white">Inbox</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewGroup(true)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 hover:bg-zinc-800"
            >
              <Users className="w-4 h-4 text-[#25F4EE]" />
              <span className="hidden sm:inline">New Group</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewChat(true)}
              aria-label="New direct message"
              className="min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 hover:bg-zinc-800"
            >
              <MessageSquarePlus className="w-4 h-4 text-[#FE2C55]" />
              <span>New DM</span>
            </button>
          </div>
        </div>

        {/* 3-Tab Segmented Sub-tabs: Activity | Messages | Groups */}
        <div className="grid grid-cols-3 border-b border-white/10">
          {(
            [
              ['activity', 'Activity'],
              ['messages', 'Messages'],
              ['groups', `Groups (${groupChats.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[46px] text-sm font-semibold relative ${
                subTab === id ? 'text-white' : 'text-zinc-500'
              }`}
            >
              {label}
              {subTab === id && (
                <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-white rounded-full" />
              )}
            </button>
          ))}
        </div>

        {subTab === 'activity' ? (
          <div className="py-4 space-y-6">
            {followRequests.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="font-display text-xs font-bold text-zinc-400">
                  Follow requests ({followRequests.length})
                </h2>
                <div className="space-y-2">
                  {followRequests.map((req) => (
                    <div
                      key={req.userId}
                      className="p-3 rounded-2xl bg-[#0F0F12] border border-white/10 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(req.userId)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <Avatar
                          src={req.photoURL}
                          alt={req.displayName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {req.displayName}
                          </p>
                          <p className="text-xs text-zinc-400 truncate">
                            @{req.username} requested to follow you
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleAccept(req)}
                          aria-label="Accept follow request"
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDecline(req.userId)}
                          aria-label="Decline follow request"
                          className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {notifications.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <Bell className="w-8 h-8 text-zinc-600 mx-auto" />
                <p className="text-sm font-semibold text-white">
                  All caught up
                </p>
                <p className="text-xs text-zinc-500">
                  Likes, comments, gifts, reposts, and followers appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onOpenProfile(n.actorId)}
                    className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/5 rounded-xl px-2 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="relative shrink-0">
                        <Avatar
                          src={n.actorPhotoURL}
                          alt={n.actorDisplayName}
                          size="md"
                        />
                        <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-zinc-900 border border-white/15 flex items-center justify-center">
                          {renderNotifIcon(n.type)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm text-zinc-200 leading-snug">
                          <span className="font-semibold text-white">
                            {n.actorDisplayName}
                          </span>{' '}
                          {n.text}
                        </p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          @{n.actorUsername} · {formatTimeAgo(n.createdAt)}
                        </p>
                      </div>
                    </div>
                    {n.videoPosterUrl && (
                      <img
                        src={n.videoPosterUrl}
                        alt="Video thumbnail"
                        referrerPolicy="no-referrer"
                        className="w-10 h-14 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : subTab === 'messages' ? (
          <div className="py-4">
            {conversations.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm font-semibold text-white">
                  No direct messages yet
                </p>
                <p className="text-xs text-zinc-500">
                  Start a conversation or voice/video call with any creator on
                  TIKEO.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="min-h-[44px] px-5 rounded-xl bg-[#FE2C55] text-white text-sm font-semibold"
                >
                  Start a Chat
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {conversations.map((c) => {
                  const peer = getPeer(c);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectConversation(c)}
                      className="w-full py-3.5 px-2 flex items-center gap-3 text-left hover:bg-white/5 rounded-xl transition-colors"
                    >
                      <Avatar src={peer.photo} alt={peer.name} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-white truncate">
                            {peer.name}
                          </p>
                          <span className="text-[11px] text-zinc-500 shrink-0">
                            {formatTimeAgo(c.updatedAt)}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 truncate mt-0.5">
                          {c.lastMessage || `@${peer.username}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="py-4">
            {groupChats.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <Users className="w-8 h-8 text-zinc-600 mx-auto" />
                <p className="text-sm font-semibold text-white">
                  No group chats yet
                </p>
                <p className="text-xs text-zinc-500">
                  Create a group chat to collaborate and share reels together.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewGroup(true)}
                  className="min-h-[44px] px-5 rounded-xl bg-[#25F4EE] text-black text-sm font-bold"
                >
                  Create Group Chat
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {groupChats.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setActiveGroup(g)}
                    className="w-full py-3.5 px-2 flex items-center gap-3 text-left hover:bg-white/5 rounded-xl transition-colors"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#FE2C55]/20 border border-[#FE2C55]/40 flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5 text-[#FE2C55]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-white truncate">
                          {g.name}
                        </p>
                        <span className="text-[11px] text-zinc-500 shrink-0">
                          {g.memberIds.length} members
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {g.lastMessage}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* New Message User Picker Modal */}
      {showNewChat && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="New message"
          onClick={() => setShowNewChat(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md h-[70dvh] sm:h-[520px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                New Message
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChat(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 border-b border-white/5">
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search creators..."
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-2 divide-y divide-white/5">
              {availableUsers.length === 0 ? (
                <p className="text-center text-sm text-zinc-500 py-10">
                  No other registered users found yet. Invite friends to sign in
                  to TIKEO!
                </p>
              ) : (
                availableUsers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => void handleStartChatWith(u)}
                    className="w-full py-3 px-2 flex items-center gap-3 text-left hover:bg-white/5 rounded-xl"
                  >
                    <Avatar src={u.photoURL} alt={u.displayName} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {u.displayName}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        @{u.username}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Group Chat Modal */}
      {showNewGroup && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="New group chat"
          onClick={() => setShowNewGroup(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateGroup(e)}
            className="w-full sm:max-w-md h-[76dvh] sm:h-[560px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Create Group Chat
              </h3>
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 space-y-2 border-b border-white/5">
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                maxLength={50}
                placeholder="Group name (e.g., Video Crew)"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter members..."
                className="w-full min-h-[38px] px-3.5 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-2 divide-y divide-white/5">
              {availableUsers.map((u) => {
                const selected = selectedMemberIds.has(u.uid);
                return (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      setSelectedMemberIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(u.uid)) next.delete(u.uid);
                        else next.add(u.uid);
                        return next;
                      });
                    }}
                    className="w-full py-2.5 px-2 flex items-center justify-between gap-3 text-left hover:bg-white/5 rounded-xl"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={u.photoURL} alt={u.displayName} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-zinc-400 truncate">
                          @{u.username}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                        selected
                          ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                          : 'border-white/25'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {groupError && (
              <p className="px-4 py-2 text-xs text-[#FE2C55]">{groupError}</p>
            )}

            <div className="p-3 border-t border-white/10">
              <button
                type="submit"
                disabled={selectedMemberIds.size === 0}
                className="w-full min-h-[44px] rounded-xl bg-[#FE2C55] disabled:bg-zinc-800 text-white text-sm font-semibold"
              >
                Create Group ({selectedMemberIds.size} selected)
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
