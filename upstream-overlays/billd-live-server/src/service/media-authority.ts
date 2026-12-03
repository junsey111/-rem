import crypto from 'crypto';
import { requireMediaAccess } from '@/service/media-access';
import jwt from 'jsonwebtoken';
import axiosClient from 'axios';
import {
  INTERNAL_SERVICE_KEY,
  LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET,
  REVENUE_API_URL,
} from '@/config/secret';
import axios from '@/utils/request';
import userModel from '@/model/user.model';
import liveModel from '@/model/live.model';
import { managedMediaRoom as managedRoom } from '@/service/media-room-name';
export const mediaSessionHash = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');

let mediaIo: any;
const orphanSessionFirstSeen = new Map<string, number>();
const orphanSessionGraceMs = 30_000;

type OpenRevenueLive = {
  live_session_id: string;
  creator_id: string;
  started_at: string;
};

/** Keep the Socket.IO room and media providers in sync with the revenue state. */
export function attachMediaControl(io: any): void {
  mediaIo = io;
}

export async function closeLiveSessionForHost(roomId: string, token: string): Promise<void> {
  if (!/^[1-9][0-9]{0,19}$/.test(String(roomId)) || !token) return;
  try {
    await axiosClient.post(`${REVENUE_API_URL}/v1/lives/${encodeURIComponent(roomId)}/close`, {}, {
      headers: { Authorization: `Bearer ${token}` }, timeout: 3000,
    });
  } catch (error) {
    if (axiosClient.isAxiosError(error) && [404, 409].includes(error.response?.status || 0)) return;
    throw error;
  }
}

/** Close an orphaned session when its host process disappeared before sending the close request. */
export async function closeLiveSessionInternally(roomId: string, reason: string): Promise<void> {
  if (!/^[1-9][0-9]{0,19}$/.test(String(roomId))) return;
  try {
    await axiosClient.post(`${REVENUE_API_URL}/v1/internal/lives/${encodeURIComponent(roomId)}/close`,
      { reason: reason.slice(0, 200) || '媒体连接已断开' },
      { headers: { 'X-Internal-Key': INTERNAL_SERVICE_KEY }, timeout: 3000 });
  } catch (error) {
    if (axiosClient.isAxiosError(error) && [404, 409].includes(error.response?.status || 0)) return;
    throw error;
  }
}

async function terminateSrsPublisher(roomId: string): Promise<void> {
  const base = process.env.SRS_INTERNAL_API_URL || 'http://srs:1985';
  try {
    const result = await axiosClient.get(`${base}/api/v1/clients?start=0&count=10000`, { timeout: 3000 });
    for (const client of result.data?.clients || []) {
      if (client?.publish && String(client.name) === String(roomId)) {
        await axiosClient.delete(`${base}/api/v1/clients/${encodeURIComponent(String(client.id))}`, { timeout: 3000 });
      }
    }
  } catch {
    // SRS reconciliation retries the same cleanup every five seconds.
  }
}

/** Notify every room client, disconnect media participants, and remove the local directory row. */
export async function terminateLiveRoom(roomId: string, forced = false, reason = '直播已结束'): Promise<void> {
  const room = String(roomId);
  const event = forced ? 'liveForceEnded' : 'liveEnded';
  const payload = { roomId: room, forced, reason: reason.slice(0, 200) || '直播已结束' };
  if (mediaIo) {
    mediaIo.to(room).emit(event, payload);
    mediaIo.in(room).disconnectSockets(true);
  }
  await liveModel.destroy({ where: { roomId: room } });
  try { await liveKitControl('DeleteRoom', room); } catch { /* reconciliation retries */ }
  await terminateSrsPublisher(room);
}

export async function mediaAuthority(room: string): Promise<{
  room: string;
  open: boolean;
  directory_open: boolean;
  publishers: string[];
  publish_sources?: Record<string, string[]>;
}> {
  const state: any = await axios.get(
    `${REVENUE_API_URL}/v1/internal/media-rooms/${encodeURIComponent(room)}`,
    {
      headers: { 'X-Internal-Key': INTERNAL_SERVICE_KEY },
      timeout: 3000,
    }
  );
  if (
    state?.room !== room ||
    typeof state.open !== 'boolean' ||
    typeof state.directory_open !== 'boolean' ||
    !Array.isArray(state.publishers) ||
    state.publishers.some(
      (id) => typeof id !== 'string' || !/^[1-9][0-9]*$/.test(id)
    ) ||
    (state.open && !state.publishers.length)
  )
    throw Error('Invalid media authority response');
  if (
    state.publish_sources !== undefined &&
    (!state.publish_sources ||
      typeof state.publish_sources !== 'object' ||
      Array.isArray(state.publish_sources) ||
      Object.entries(state.publish_sources).some(
        ([id, sources]) =>
          !state.publishers.includes(id) ||
          !Array.isArray(sources) ||
          !sources.length ||
          sources.some((source) => !['microphone', 'camera'].includes(source))
      ))
  )
    throw Error('Invalid media source authority');
  return state;
}

export async function liveKitControl(
  method: string,
  room?: string,
  data: object = {}
): Promise<any> {
  // Dedicated internal HTTP endpoint; never send administrator tokens to the public WS URL.
  const url = process.env.LIVEKIT_API_URL || 'http://livekit:7880';
  const token = jwt.sign(
    {
      video: room
        ? {
            room,
            roomAdmin: true,
            ...(['CreateRoom', 'DeleteRoom'].includes(method)
              ? { roomCreate: true }
              : {}),
          }
        : { roomList: true },
    },
    LIVEKIT_API_SECRET,
    { algorithm: 'HS256', issuer: LIVEKIT_API_KEY, expiresIn: 30 }
  );
  try {
    const response = await axiosClient.post(
      `${url}/twirp/livekit.RoomService/${method}`,
      { ...(room ? { room } : {}), ...data },
      {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 3000,
      }
    );
    return response.data;
  } catch (error) {
    if (
      axiosClient.isAxiosError(error) &&
      error.response?.status === 404 &&
      ['DeleteRoom', 'RemoveParticipant'].includes(method)
    )
      return {};
    throw error;
  }
}

async function validSession(
  identity: string,
  metadata: string
): Promise<boolean> {
  if (!/^[1-9][0-9]*$/.test(identity)) return false;
  let proof: any;
  try {
    proof = JSON.parse(metadata);
  } catch {
    return false;
  }
  const user: any = await userModel.findByPk(identity, {
    attributes: ['id', 'status', 'token'],
  });
  if (
    !user ||
    user.status === 2 ||
    !user.token ||
    proof?.session_hash !== mediaSessionHash(user.token)
  )
    return false;
  const claims: any = jwt.decode(user.token);
  return Number(claims?.exp) > Date.now() / 1000;
}

async function listOpenRevenueLives(): Promise<OpenRevenueLive[]> {
  const result: any = await axios.get(`${REVENUE_API_URL}/v1/internal/lives/open`, {
    headers: { 'X-Internal-Key': INTERNAL_SERVICE_KEY },
    timeout: 3000,
  });
  if (!Array.isArray(result?.lives) || result.lives.length > 10000) {
    throw Error('Invalid open live session list');
  }
  return result.lives.map((live: any) => {
    if (
      typeof live?.live_session_id !== 'string' ||
      !/^[1-9][0-9]{0,19}$/.test(live.live_session_id) ||
      typeof live?.creator_id !== 'string' ||
      !/^[1-9][0-9]{0,19}$/.test(live.creator_id) ||
      typeof live?.started_at !== 'string' ||
      !Number.isFinite(Date.parse(live.started_at))
    ) {
      throw Error('Invalid open live session');
    }
    return {
      live_session_id: live.live_session_id,
      creator_id: live.creator_id,
      started_at: live.started_at,
    };
  });
}

// Enumerate server state each pass, so crashes and failed close requests need no in-memory queue.
// ponytail: sequential requests keep passes disjoint; bound parallelism when room volume requires it.
export async function reconcileMedia(io): Promise<void> {
  let failures = 0;
  let rooms: any[] = [];
  try {
    const result = await liveKitControl('ListRooms');
    if (!Array.isArray(result?.rooms)) throw Error('Invalid LiveKit room list');
    rooms = result.rooms;
  } catch {
    failures++;
  }
  for (const room of rooms) {
    try {
      if (!managedRoom.test(room.name || '')) continue;
      let authority;
      try {
        authority = await mediaAuthority(room.name);
      } catch (error) {
        // Revenue may have removed the session while the media room survived.
        // Treat that 404 as a closed room so it cannot persist forever.
        if (axiosClient.isAxiosError(error) && error.response?.status === 404) {
          await terminateLiveRoom(room.name, false, '直播记录不存在，直播已结束');
          continue;
        }
        throw error;
      }
      if (!authority.open) {
        await liveKitControl('DeleteRoom', room.name);
        continue;
      }
      const participants = await liveKitControl('ListParticipants', room.name);
      if (!Array.isArray(participants?.participants))
        throw Error('Invalid LiveKit participant list');
      for (const participant of participants.participants) {
        if (!(await validSession(participant.identity, participant.metadata))) {
          await liveKitControl('RemoveParticipant', room.name, {
            identity: participant.identity,
          });
        } else {
          try {
            const proof = JSON.parse(participant.metadata);
            if (!/^[1-9][0-9]{0,15}$/.test(proof.live_id || ''))
              throw Error('Missing live binding');
            await requireMediaAccess(
              participant.identity,
              proof.live_id,
              room.name
            );
          } catch {
            await liveKitControl('RemoveParticipant', room.name, {
              identity: participant.identity,
            });
            continue;
          }
          const canPublish = authority.publishers.includes(
            participant.identity
          );
          const sources =
            authority.publish_sources?.[participant.identity]?.map((source) =>
              source === 'microphone' ? 2 : 1
            ) || [];
          const actualSources =
            participant.permission?.can_publish_sources || [];
          if (
            participant.permission?.can_publish === canPublish &&
            !participant.permission?.can_publish_data &&
            !participant.permission?.can_update_metadata &&
            JSON.stringify([...actualSources].sort()) ===
              JSON.stringify([...sources].sort())
          )
            continue;
          await liveKitControl('UpdateParticipant', room.name, {
            identity: participant.identity,
            permission: {
              can_publish: canPublish,
              can_publish_sources: sources,
              can_subscribe: true,
              can_publish_data: false,
              can_update_metadata: false,
            },
          });
        }
      }
    } catch {
      failures++;
    }
  }
  const rows: any[] = await liveModel.findAll();
  const localRoomIds = new Set(
    rows.map((row) => String(row.get?.('roomId') || row.roomId || ''))
      .filter((roomId) => managedRoom.test(roomId))
  );

  // The database-backed directory can disappear before the Revenue close call
  // succeeds (process kill, restart, or a transient network failure). Give a
  // newly observed session one reconciliation interval window to register its
  // socket, then close it as an orphan if it still has no local owner.
  try {
    const openLives = await listOpenRevenueLives();
    const openIds = new Set(openLives.map((live) => live.live_session_id));
    for (const id of orphanSessionFirstSeen.keys()) {
      if (!openIds.has(id) || localRoomIds.has(id)) orphanSessionFirstSeen.delete(id);
    }
    const now = Date.now();
    for (const live of openLives) {
      const id = live.live_session_id;
      if (localRoomIds.has(id)) {
        orphanSessionFirstSeen.delete(id);
        continue;
      }
      const firstSeen = orphanSessionFirstSeen.get(id) ?? now;
      orphanSessionFirstSeen.set(id, firstSeen);
      if (now - firstSeen < orphanSessionGraceMs) continue;
      try {
        await closeLiveSessionInternally(id, '直播目录不存在，直播已结束');
        await terminateLiveRoom(id, false, '直播目录不存在，直播已结束');
        orphanSessionFirstSeen.delete(id);
      } catch {
        failures++;
      }
    }
  } catch {
    // A failed Revenue probe must never make a live room look orphaned.
    failures++;
  }

  for (const row of rows) {
    try {
      if (
        !managedRoom.test(row.roomId || '') ||
        String(row.roomId).startsWith('pk-')
      )
        continue;
      const socket = io.sockets.sockets.get(row.socketId);
      let authority;
      try {
        authority = await mediaAuthority(row.roomId);
      } catch (error) {
        // A local directory row is not proof that the Revenue session exists.
        if (axiosClient.isAxiosError(error) && error.response?.status === 404) {
          await terminateLiveRoom(row.roomId, false, '直播记录不存在，直播已结束');
          continue;
        }
        throw error;
      }
      let owner: string | undefined;
      try {
        owner = String(JSON.parse(row.data)?.data?.userId);
      } catch {
        /* malformed directory row */
      }
      if (!socket?.connected) {
        await closeLiveSessionInternally(row.roomId, '主播连接已断开');
        await terminateLiveRoom(row.roomId, false, '主播连接已断开，直播已结束');
        continue;
      }
      if (!authority.directory_open) {
        await terminateLiveRoom(row.roomId, false, '直播已结束');
        continue;
      }
      const validOwner = authority.publishers.includes(owner || '') && await validSession(
        owner || '',
        JSON.stringify({ session_hash: socket.data?.mediaSessionHash })
      );
      if (!validOwner) {
        await closeLiveSessionInternally(row.roomId, '主播账号或媒体连接已失效');
        await terminateLiveRoom(row.roomId, false, '主播连接已失效，直播已结束');
      }
    } catch {
      failures++;
    }
  }
  if (failures) throw Error('Media reconciliation incomplete');
}

// Enumerate database seats as well as LiveKit rooms: a vanished room must not
// leave three permanently occupied seats. Failed probes never report absence.
export async function reconcileCohostSeats(): Promise<void> {
  const headers = { 'X-Internal-Key': INTERNAL_SERVICE_KEY };
  const url = `${REVENUE_API_URL}/v1/internal/cohost-presence`;
  const result = await liveKitControl('ListRooms');
  if (!Array.isArray(result?.rooms)) throw Error('Invalid LiveKit room list');
  const rooms = new Set(result.rooms.map((room) => room.name));
  const participants = new Map<string, any[]>();
  let cursor = '';
  let failures = 0;
  do {
    const page: any = await axios.get(url, {
      headers,
      timeout: 3000,
      params: cursor ? { after_id: cursor } : {},
    });
    if (
      !Array.isArray(page?.seats) ||
      page.seats.length > 100 ||
      typeof page.next_after_id !== 'string' ||
      (page.next_after_id &&
        (!/^[1-9][0-9]*$/.test(page.next_after_id) ||
          BigInt(page.next_after_id) <= BigInt(cursor || '0')))
    )
      throw Error('Invalid cohost seat page');
    for (const seat of page.seats) {
      try {
        if (
          ![seat.cohost_id, seat.live_session_id, seat.user_id].every(
            (id) => typeof id === 'string' && /^[1-9][0-9]*$/.test(id)
          )
        )
          throw Error('Invalid cohost seat');
        const room = seat.live_session_id;
        if (!participants.has(room)) {
          let list: any[] = [];
          if (rooms.has(room)) {
            try {
              const result = await liveKitControl('ListParticipants', room);
              if (!Array.isArray(result?.participants))
                throw Error('Invalid LiveKit participant list');
              list = result.participants;
            } catch (error) {
              if (
                !axiosClient.isAxiosError(error) ||
                error.response?.status !== 404
              )
                throw error;
            }
          }
          participants.set(room, list);
        }
        const participant = participants
          .get(room)!
          .find((p) => p.identity === seat.user_id);
        const online =
          !!participant &&
          (await validSession(participant.identity, participant.metadata)) &&
          String(JSON.parse(participant.metadata).live_id) === room;
        await axios.post(
          url,
          { cohost_id: seat.cohost_id, online },
          { headers, timeout: 3000 }
        );
      } catch {
        failures++;
      }
    }
    cursor = page.next_after_id;
  } while (cursor);
  if (failures) throw Error('Cohost presence reconciliation incomplete');
}

export function startMediaReconciliation(io): () => void {
  attachMediaControl(io);
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const run = async () => {
    try {
      await reconcileMedia(io);
    } catch {
      console.error('Media reconciliation failed; will retry');
    }
    try {
      await reconcileCohostSeats();
    } catch {
      console.error('Cohost presence reconciliation failed; will retry');
    }
    if (!stopped) {
      timer = setTimeout(run, 5000);
      timer.unref();
    }
  };
  void run();
  io.httpServer?.once('close', () => {
    stopped = true;
    clearTimeout(timer);
  });
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
