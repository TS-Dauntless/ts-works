'use strict';

/**
 * WebSocket channel handlers for ws-echo test lab-rat.
 */

const echo = {
  onConnect(ctx) {
    ctx.ws.send(JSON.stringify({ type: 'connected', payload: { channel: 'echo' } }));
  },
  onMessage(ctx, message) {
    // Echo back whatever was received
    if (typeof message === 'object') {
      ctx.ws.send(JSON.stringify({ type: 'echo', payload: message }));
    } else {
      ctx.ws.send(JSON.stringify({ type: 'echo', payload: { raw: message } }));
    }
  },
  onClose(ctx, code, reason) {
    // noop — just for test coverage
  },
};

const private_ = {
  onConnect(ctx) {
    ctx.ws.send(JSON.stringify({
      type: 'connected',
      payload: { channel: 'private', user: ctx.user.username },
    }));
  },
  onMessage(ctx, message) {
    ctx.ws.send(JSON.stringify({
      type: 'private-echo',
      payload: { user: ctx.user.username, message },
    }));
  },
  onClose(ctx, code, reason) {},
};

const admin = {
  onConnect(ctx) {
    ctx.ws.send(JSON.stringify({
      type: 'connected',
      payload: { channel: 'admin', user: ctx.user.username, roles: ctx.user.roles },
    }));
  },
  onMessage(ctx, message) {
    ctx.ws.send(JSON.stringify({ type: 'admin-echo', payload: message }));
  },
  onClose(ctx, code, reason) {},
};

const rooms = {
  onConnect(ctx) {
    ctx.ws.send(JSON.stringify({ type: 'connected', payload: { channel: 'rooms' } }));
  },
  onMessage(ctx, message) {
    if (!message || typeof message !== 'object') {
      ctx.ws.send(JSON.stringify({ type: 'error', payload: { message: 'Expected JSON' } }));
      return;
    }

    switch (message.action) {
      case 'join':
        ctx.room.join(message.room);
        ctx.ws.send(JSON.stringify({ type: 'joined', payload: { room: message.room } }));
        break;
      case 'leave':
        ctx.room.leave(message.room);
        ctx.ws.send(JSON.stringify({ type: 'left', payload: { room: message.room } }));
        break;
      case 'broadcast':
        const sent = ctx.room.broadcast(message.room, {
          type: 'room-message',
          payload: { from: ctx.connectionId, text: message.text },
        }, message.excludeSelf !== false);
        ctx.ws.send(JSON.stringify({ type: 'broadcast-sent', payload: { room: message.room, sent } }));
        break;
      case 'size':
        const size = ctx.room.size(message.room);
        ctx.ws.send(JSON.stringify({ type: 'room-size', payload: { room: message.room, size } }));
        break;
      default:
        ctx.ws.send(JSON.stringify({ type: 'error', payload: { message: `Unknown action: ${message.action}` } }));
    }
  },
  onClose(ctx, code, reason) {},
};

module.exports = {
  echo,
  private: private_,
  admin,
  rooms,
};
