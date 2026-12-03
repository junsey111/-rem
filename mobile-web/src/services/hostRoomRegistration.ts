import { io, type Socket } from 'socket.io-client';
import { SOCKET_BASE } from '@/api/client';
import { parseRoomGiftBroadcast } from '@/services/parsers';
import type { BilldRoom, RoomGiftBroadcast } from '@/types/platform';

export interface HostRegistrationOptions {
  token: string;
  userId: number;
  username: string;
  roomId: string;
  roomName: string;
  roomType: BilldRoom['roomType'];
  welcomeText: string;
  announcementText: string;
  backgroundId: number;
  onGift?: (gift: RoomGiftBroadcast) => void;
  onStatusChange?: (connected: boolean) => void;
}

/**
 * 主播端 Socket.IO 房间登记维护：对齐 BilldRoomRegistration.kt，传入 isAdmin: true 并接收全房礼物广播。
 */
export class HostRoomRegistration {
  private socket: Socket | null = null;
  private currentRoomId = '';

  start(opts: HostRegistrationOptions) {
    this.stop(false);
    this.currentRoomId = opts.roomId;
    const target = SOCKET_BASE || window.location.origin;
    const socket = io(target, {
      auth: { token: opts.token },
      reconnection: true,
      transports: ['websocket', 'polling'],
    });
    this.socket = socket;

    const emitJoin = () => {
      socket.emit('join', {
        roomId: opts.roomId,
        roomName: opts.roomName,
        roomType: opts.roomType,
        welcomeText: opts.welcomeText,
        announcementText: opts.announcementText,
        backgroundId: opts.backgroundId,
        isAdmin: true,
        data: {
          userId: opts.userId,
          username: opts.username,
        },
      });
    };

    socket.on('connect', () => {
      emitJoin();
      opts.onStatusChange?.(true);
    });

    socket.on('disconnect', () => {
      opts.onStatusChange?.(false);
    });

    socket.on('giftAccepted', (raw: unknown) => {
      const parsed = parseRoomGiftBroadcast(raw, opts.roomId);
      if (parsed) opts.onGift?.(parsed);
    });
  }

  stop(sendLeave = true) {
    if (!this.socket) return;
    if (sendLeave && this.socket.connected && this.currentRoomId) {
      try {
        this.socket.emit('leave', { roomId: this.currentRoomId });
      } catch {
        // 忽略退房通知异常
      }
    }
    this.socket.off();
    this.socket.disconnect();
    this.socket = null;
    this.currentRoomId = '';
  }
}
