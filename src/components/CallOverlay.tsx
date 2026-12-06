import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import type { CallSignalPayload, UserProfile } from '../types/tikeo';
import { tikeoWs } from '../lib/apiClient';
import { Avatar } from './Avatar';

export interface ActiveCallState {
  callId: string;
  peerUid: string;
  peerName: string;
  peerPhoto: string;
  callType: 'audio' | 'video';
  direction: 'outgoing' | 'incoming';
  status: 'ringing' | 'connected' | 'ended';
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function CallOverlay({
  call,
  currentUser,
  onUpdateCall,
  onClose,
}: {
  call: ActiveCallState | null;
  currentUser: UserProfile | null;
  onUpdateCall: (next: ActiveCallState | null) => void;
  onClose: () => void;
}) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const cleanupCall = () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
  };

  useEffect(() => {
    if (!call) {
      cleanupCall();
      setElapsedSec(0);
      return;
    }
    if (call.status !== 'connected') return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [call?.status, call?.callId]);

  const initPeerConnection = async (peerUid: string, callId: string, isVideo: boolean) => {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        tikeoWs.send({
          type: 'call:ice',
          toUid: peerUid,
          callId,
          payload: ev.candidate,
        });
      }
    };

    pc.ontrack = (ev) => {
      if (remoteVideoRef.current && ev.streams[0]) {
        remoteVideoRef.current.srcObject = ev.streams[0];
      }
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    } catch {
      setMediaNotice('Microphone/camera permission unavailable — signaling only.');
    }

    return pc;
  };

  useEffect(() => {
    if (!call || !currentUser) return;

    const unsub = tikeoWs.subscribe(async (raw) => {
      const msg = raw as unknown as CallSignalPayload;
      if (!msg.callId || msg.callId !== call.callId) return;

      if (msg.type === 'call:accept') {
        onUpdateCall({ ...call, status: 'connected' });
        const pc = await initPeerConnection(
          call.peerUid,
          call.callId,
          call.callType === 'video',
        );
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        tikeoWs.send({
          type: 'call:offer',
          toUid: call.peerUid,
          callId: call.callId,
          payload: offer,
        });
      } else if (msg.type === 'call:offer' && msg.payload) {
        const pc =
          pcRef.current ||
          (await initPeerConnection(
            call.peerUid,
            call.callId,
            call.callType === 'video',
          ));
        await pc.setRemoteDescription(
          new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit),
        );
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        tikeoWs.send({
          type: 'call:answer',
          toUid: call.peerUid,
          callId: call.callId,
          payload: answer,
        });
      } else if (msg.type === 'call:answer' && msg.payload && pcRef.current) {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit),
        );
      } else if (msg.type === 'call:ice' && msg.payload && pcRef.current) {
        try {
          await pcRef.current.addIceCandidate(
            new RTCIceCandidate(msg.payload as RTCIceCandidateInit),
          );
        } catch {
          // Ignore invalid candidate
        }
      } else if (msg.type === 'call:decline' || msg.type === 'call:end') {
        cleanupCall();
        onClose();
      }
    });

    return unsub;
  }, [call?.callId, call?.status, currentUser?.uid]);

  if (!call) return null;

  const handleAccept = async () => {
    onUpdateCall({ ...call, status: 'connected' });
    await initPeerConnection(
      call.peerUid,
      call.callId,
      call.callType === 'video',
    );
    tikeoWs.send({
      type: 'call:accept',
      toUid: call.peerUid,
      callId: call.callId,
    });
  };

  const handleEndOrDecline = () => {
    tikeoWs.send({
      type: call.direction === 'incoming' && call.status === 'ringing' ? 'call:decline' : 'call:end',
      toUid: call.peerUid,
      callId: call.callId,
    });
    cleanupCall();
    onClose();
  };

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-between p-6 pt-safe pb-safe"
      role="dialog"
      aria-modal="true"
      aria-label="Voice and video call"
    >
      <div className="text-center space-y-2 pt-8">
        <Avatar
          src={call.peerPhoto}
          alt={call.peerName}
          size="xl"
          className="mx-auto border-2 border-white/20"
        />
        <h2 className="font-display text-xl font-bold text-white mt-3">
          {call.peerName}
        </h2>
        <p className="text-xs text-zinc-400 font-mono-nums">
          {call.status === 'ringing'
            ? call.direction === 'incoming'
              ? `Incoming ${call.callType} call...`
              : `Calling (${call.callType})...`
            : `${mins}:${secs.toString().padStart(2, '0')} · Connected`}
        </p>
        {mediaNotice && (
          <p className="text-[11px] text-amber-300">{mediaNotice}</p>
        )}
      </div>

      {call.callType === 'video' && call.status === 'connected' && (
        <div className="relative w-full max-w-sm aspect-[3/4] rounded-3xl overflow-hidden bg-zinc-900 border border-white/15">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="absolute bottom-3 right-3 w-24 h-32 rounded-2xl object-cover border border-white/25 bg-black"
          />
        </div>
      )}

      <div className="flex items-center gap-5 pb-6">
        {call.direction === 'incoming' && call.status === 'ringing' ? (
          <>
            <button
              type="button"
              onClick={handleEndOrDecline}
              aria-label="Decline call"
              className="w-16 h-16 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shadow-lg"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => void handleAccept()}
              aria-label="Accept call"
              className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg"
            >
              <Phone className="w-6 h-6" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                const next = !micOn;
                setMicOn(next);
                localStreamRef.current
                  ?.getAudioTracks()
                  .forEach((t) => (t.enabled = next));
              }}
              aria-label="Toggle mic"
              className="w-14 h-14 rounded-full bg-zinc-800 text-white flex items-center justify-center"
            >
              {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5 text-[#FE2C55]" />}
            </button>

            {call.callType === 'video' && (
              <button
                type="button"
                onClick={() => {
                  const next = !camOn;
                  setCamOn(next);
                  localStreamRef.current
                    ?.getVideoTracks()
                    .forEach((t) => (t.enabled = next));
                }}
                aria-label="Toggle camera"
                className="w-14 h-14 rounded-full bg-zinc-800 text-white flex items-center justify-center"
              >
                {camOn ? (
                  <Video className="w-5 h-5" />
                ) : (
                  <VideoOff className="w-5 h-5 text-[#FE2C55]" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleEndOrDecline}
              aria-label="End call"
              className="w-16 h-16 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shadow-lg"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
