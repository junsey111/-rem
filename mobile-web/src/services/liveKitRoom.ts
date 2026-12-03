import { ref, shallowRef } from 'vue';
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type LocalVideoTrack,
  type RemoteParticipant,
  type RemoteTrack,
} from 'livekit-client';

export interface LiveKitControllerOptions {
  /** 仅启用音视频，不依赖服务端已开启的轨道自动订阅失败时静默处理 */
  autoAttachAudio?: boolean;
}

/**
 * 创建可在 Vue 组件内复用的 LiveKit WebRTC 会话控制器（支持主播推流、1v1 通话、连麦与 PK 合流订阅）。
 */
export function useLiveKitRoom() {
  const roomRef = shallowRef<Room | null>(null);
  const connected = ref(false);
  const connecting = ref(false);
  const errorText = ref<string | null>(null);
  const micEnabled = ref(false);
  const cameraEnabled = ref(false);
  const facingMode = ref<'user' | 'environment'>('user');
  const remoteIdentities = ref<string[]>([]);
  const remoteVideoIdentities = ref<string[]>([]);

  const remoteVideoTracks = new Map<string, RemoteTrack>();
  const remoteAudioElements = new Map<string, HTMLMediaElement>();
  let localVideoTrack: LocalVideoTrack | null = null;
  let localVideoTarget: HTMLVideoElement | null = null;
  const remoteVideoTargets = new Map<string, HTMLVideoElement>();
  let audioSinkEl: HTMLElement | null = null;

  function syncRemoteState(room: Room | null) {
    if (!room) {
      remoteIdentities.value = [];
      remoteVideoIdentities.value = [];
      return;
    }
    remoteIdentities.value = Array.from(room.remoteParticipants.values()).map((p) => p.identity);
    remoteVideoIdentities.value = Array.from(remoteVideoTracks.keys());
  }

  function bindAudioElement(track: RemoteTrack, key: string) {
    const existing = remoteAudioElements.get(key);
    if (existing) {
      track.detach(existing);
      existing.remove();
      remoteAudioElements.delete(key);
    }
    const el = track.attach() as HTMLAudioElement;
    el.autoplay = true;
    el.setAttribute('playsinline', '');
    el.style.display = 'none';
    (audioSinkEl || document.body).appendChild(el);
    remoteAudioElements.set(key, el);
    void el.play().catch(() => {});
  }

  function unbindAudioKey(key: string) {
    const el = remoteAudioElements.get(key);
    if (el) {
      el.pause();
      el.srcObject = null;
      el.remove();
      remoteAudioElements.delete(key);
    }
  }

  function attachLocalVideo(el: HTMLVideoElement | null) {
    if (localVideoTarget && localVideoTrack && localVideoTarget !== el) {
      localVideoTrack.detach(localVideoTarget);
    }
    localVideoTarget = el;
    if (el && localVideoTrack) {
      el.muted = true;
      el.playsInline = true;
      localVideoTrack.attach(el);
      void el.play().catch(() => {});
    }
  }

  function attachRemoteVideo(identity: string, el: HTMLVideoElement | null) {
    const prev = remoteVideoTargets.get(identity);
    const track = remoteVideoTracks.get(identity);
    if (prev && prev !== el && track) {
      track.detach(prev);
    }
    if (el) {
      remoteVideoTargets.set(identity, el);
      if (track) {
        el.playsInline = true;
        track.attach(el);
        void el.play().catch(() => {});
      }
    } else {
      remoteVideoTargets.delete(identity);
    }
  }

  function setAudioSinkContainer(el: HTMLElement | null) {
    audioSinkEl = el;
    if (el) {
      for (const audioEl of remoteAudioElements.values()) {
        if (audioEl.parentElement !== el) {
          el.appendChild(audioEl);
        }
      }
    }
  }

  function handleTrackSubscribed(
    track: RemoteTrack,
    participant: RemoteParticipant,
    room: Room,
  ) {
    const id = participant.identity;
    if (track.kind === Track.Kind.Video) {
      remoteVideoTracks.set(id, track);
      const target = remoteVideoTargets.get(id);
      if (target) {
        target.playsInline = true;
        track.attach(target);
        void target.play().catch(() => {});
      }
    } else if (track.kind === Track.Kind.Audio) {
      bindAudioElement(track, `${id}:${track.sid || 'audio'}`);
    }
    syncRemoteState(room);
  }

  function handleTrackUnsubscribed(
    track: RemoteTrack,
    participant: RemoteParticipant,
    room: Room,
  ) {
    const id = participant.identity;
    if (track.kind === Track.Kind.Video) {
      const prev = remoteVideoTargets.get(id);
      if (prev) track.detach(prev);
      if (remoteVideoTracks.get(id) === track) {
        remoteVideoTracks.delete(id);
      }
    } else if (track.kind === Track.Kind.Audio) {
      const key = `${id}:${track.sid || 'audio'}`;
      track.detach();
      unbindAudioKey(key);
    }
    syncRemoteState(room);
  }

  function refreshLocalVideoTrack(room: Room) {
    const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const track = (pub?.track as LocalVideoTrack | undefined) || null;
    if (localVideoTrack && localVideoTrack !== track && localVideoTarget) {
      localVideoTrack.detach(localVideoTarget);
    }
    localVideoTrack = track;
    if (localVideoTrack && localVideoTarget) {
      localVideoTarget.muted = true;
      localVideoTarget.playsInline = true;
      localVideoTrack.attach(localVideoTarget);
      void localVideoTarget.play().catch(() => {});
    }
  }

  async function connect(
    url: string,
    token: string,
    options: { publishVideo?: boolean; publishAudio?: boolean; facing?: 'user' | 'environment' } = {},
  ) {
    await disconnect();
    connecting.value = true;
    errorText.value = null;
    facingMode.value = options.facing || 'user';

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        facingMode: facingMode.value,
        resolution: VideoPresets.h720.resolution,
      },
    });
    roomRef.value = room;

    room.on(RoomEvent.ConnectionStateChanged, (state) => {
      connected.value = state === ConnectionState.Connected;
    });
    room.on(RoomEvent.ParticipantConnected, () => syncRemoteState(room));
    room.on(RoomEvent.ParticipantDisconnected, (p) => {
      remoteVideoTracks.delete(p.identity);
      for (const key of Array.from(remoteAudioElements.keys())) {
        if (key.startsWith(`${p.identity}:`)) {
          unbindAudioKey(key);
        }
      }
      syncRemoteState(room);
    });
    room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
      handleTrackSubscribed(track, participant, room);
    });
    room.on(RoomEvent.TrackUnsubscribed, (track, _pub, participant) => {
      handleTrackUnsubscribed(track, participant, room);
    });
    room.on(RoomEvent.LocalTrackPublished, () => {
      refreshLocalVideoTrack(room);
    });
    room.on(RoomEvent.Disconnected, () => {
      connected.value = false;
      syncRemoteState(null);
    });

    try {
      await room.connect(url, token);
      connected.value = true;

      if (options.publishAudio) {
        await room.localParticipant.setMicrophoneEnabled(true);
        micEnabled.value = true;
      }
      if (options.publishVideo) {
        await room.localParticipant.setCameraEnabled(true, {
          facingMode: facingMode.value,
          resolution: VideoPresets.h720.resolution,
        });
        cameraEnabled.value = true;
        refreshLocalVideoTrack(room);
      }

      // 处理入房前远端已发布并完成订阅的轨道
      for (const participant of room.remoteParticipants.values()) {
        for (const pub of participant.trackPublications.values()) {
          if (pub.isSubscribed && pub.track) {
            handleTrackSubscribed(pub.track as RemoteTrack, participant, room);
          }
        }
      }
      syncRemoteState(room);
    } catch (err) {
      errorText.value = err instanceof Error ? err.message : '音视频房间连接失败';
      await disconnect();
      throw err;
    } finally {
      connecting.value = false;
    }
  }

  async function setMicEnabled(enabled: boolean) {
    const room = roomRef.value;
    if (!room) return;
    await room.localParticipant.setMicrophoneEnabled(enabled);
    micEnabled.value = enabled;
  }

  async function setCameraEnabled(enabled: boolean) {
    const room = roomRef.value;
    if (!room) return;
    await room.localParticipant.setCameraEnabled(
      enabled,
      enabled
        ? { facingMode: facingMode.value, resolution: VideoPresets.h720.resolution }
        : undefined,
    );
    cameraEnabled.value = enabled;
    refreshLocalVideoTrack(room);
  }

  async function switchCamera() {
    const next = facingMode.value === 'user' ? 'environment' : 'user';
    facingMode.value = next;
    if (localVideoTrack) {
      await localVideoTrack.restartTrack({
        facingMode: next,
        resolution: VideoPresets.h720.resolution,
      });
    } else if (cameraEnabled.value && roomRef.value) {
      await setCameraEnabled(true);
    }
  }

  async function disconnect() {
    const room = roomRef.value;
    roomRef.value = null;
    connected.value = false;
    micEnabled.value = false;
    cameraEnabled.value = false;
    if (localVideoTrack && localVideoTarget) {
      localVideoTrack.detach(localVideoTarget);
    }
    localVideoTrack = null;
    for (const [identity, track] of remoteVideoTracks.entries()) {
      const target = remoteVideoTargets.get(identity);
      if (target) track.detach(target);
    }
    remoteVideoTracks.clear();
    for (const key of Array.from(remoteAudioElements.keys())) {
      unbindAudioKey(key);
    }
    syncRemoteState(null);
    if (room) {
      try {
        await room.disconnect(true);
      } catch {
        // 忽略断开过程中的网络错误
      }
    }
  }

  return {
    room: roomRef,
    connected,
    connecting,
    errorText,
    micEnabled,
    cameraEnabled,
    facingMode,
    remoteIdentities,
    remoteVideoIdentities,
    connect,
    disconnect,
    setMicEnabled,
    setCameraEnabled,
    switchCamera,
    attachLocalVideo,
    attachRemoteVideo,
    setAudioSinkContainer,
  };
}
