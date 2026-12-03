import { io, type Socket } from 'socket.io-client';
import { SOCKET_BASE } from '@/api/client';
import { parseRoomGiftBroadcast } from '@/services/parsers';
import type { RoomGiftBroadcast } from '@/types/platform';

/** 监听直播间 giftAccepted 礼物广播（观众端不传 isAdmin，绝不覆盖主播登记状态） */
export class RoomGiftChannel {
  private socket: Socket | null = null;

  listen(token: string, roomId: string, onGift: (gift: RoomGiftBroadcast) => void) {
    this.close();
    const target = SOCKET_BASE || window.location.origin;
    const socket = io(target, {
      auth: { token },
      reconnection: true,
      transports: ['websocket', 'polling'],
    });
    this.socket = socket;

    socket.on('connect', () => {
      socket.emit('join', {
        roomId,
        roomName: '',
        data: {},
      });
    });

    socket.on('giftAccepted', (raw: unknown) => {
      const parsed = parseRoomGiftBroadcast(raw, roomId);
      if (parsed) onGift(parsed);
    });
  }

  close() {
    if (this.socket) {
      this.socket.off();
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
