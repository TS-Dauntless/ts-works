'use strict';

const WebSocket = require('ws');
const { parse: parseUrl } = require('url');
const logger = require('../utils/logger');

/**
 * WebSocket connection manager.
 * Handles connection registry, heartbeat, rooms/topics, and graceful shutdown.
 */
class WsManager {
  constructor(options = {}) {
    this.wss = null;
    this.connections = new Map(); // connectionId → { ws, user, channel, metadata }
    this.rooms = new Map();       // roomName → Set<connectionId>
    this.heartbeatInterval = options.heartbeatInterval || 30000;
    this._heartbeatTimer = null;
    this._connectionCounter = 0;
  }

  /**
   * Initialize the WebSocket server on the given HTTP server.
   * Does NOT use the built-in upgrade handling — we route manually.
   */
  init(server) {
    this.wss = new WebSocket.Server({ noServer: true });
    this._startHeartbeat();

    logger.info('WebSocket manager initialized');
    return this;
  }

  /**
   * Generate a unique connection ID.
   */
  nextConnectionId() {
    return `ws_${Date.now()}_${++this._connectionCounter}`;
  }

  /**
   * Register a new connection.
   */
  register(connectionId, ws, user, channel, metadata = {}) {
    this.connections.set(connectionId, {
      ws,
      user,
      channel,
      metadata,
      connectedAt: Date.now(),
      lastPong: Date.now(),
      messageCount: 0,
    });
    ws._connectionId = connectionId;
    ws.isAlive = true;
  }

  /**
   * Unregister a connection and remove from all rooms.
   */
  unregister(connectionId) {
    const conn = this.connections.get(connectionId);
    if (!conn) return;

    // Remove from all rooms
    for (const [roomName, members] of this.rooms) {
      members.delete(connectionId);
      if (members.size === 0) {
        this.rooms.delete(roomName);
      }
    }

    this.connections.delete(connectionId);
  }

  /**
   * Get connection info by ID.
   */
  get(connectionId) {
    return this.connections.get(connectionId);
  }

  /**
   * Join a room.
   */
  joinRoom(connectionId, roomName) {
    if (!this.rooms.has(roomName)) {
      this.rooms.set(roomName, new Set());
    }
    this.rooms.get(roomName).add(connectionId);
  }

  /**
   * Leave a room.
   */
  leaveRoom(connectionId, roomName) {
    const room = this.rooms.get(roomName);
    if (room) {
      room.delete(connectionId);
      if (room.size === 0) {
        this.rooms.delete(roomName);
      }
    }
  }

  /**
   * Broadcast a message to all connections in a room.
   * Optionally exclude a connection.
   */
  broadcastToRoom(roomName, data, excludeId = null) {
    const room = this.rooms.get(roomName);
    if (!room) return 0;

    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    let sent = 0;

    for (const connId of room) {
      if (connId === excludeId) continue;
      const conn = this.connections.get(connId);
      if (conn && conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(payload);
        sent++;
      }
    }
    return sent;
  }

  /**
   * Send to a specific connection by ID.
   */
  sendTo(connectionId, data) {
    const conn = this.connections.get(connectionId);
    if (conn && conn.ws.readyState === WebSocket.OPEN) {
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      conn.ws.send(payload);
      return true;
    }
    return false;
  }

  /**
   * Get all connections for a specific user.
   */
  getConnectionsByUser(userId) {
    const result = [];
    for (const [id, conn] of this.connections) {
      if (conn.user && conn.user.id === userId) {
        result.push({ connectionId: id, ...conn });
      }
    }
    return result;
  }

  /**
   * Get room member count.
   */
  getRoomSize(roomName) {
    const room = this.rooms.get(roomName);
    return room ? room.size : 0;
  }

  /**
   * Heartbeat: ping all connections, terminate unresponsive ones.
   */
  _startHeartbeat() {
    this._heartbeatTimer = setInterval(() => {
      for (const [connId, conn] of this.connections) {
        if (!conn.ws.isAlive) {
          logger.debug({ connectionId: connId }, 'WS connection dead — terminating');
          conn.ws.terminate();
          this.unregister(connId);
          continue;
        }
        conn.ws.isAlive = false;
        conn.ws.ping();
      }
    }, this.heartbeatInterval);
    this._heartbeatTimer.unref();
  }

  /**
   * Get stats for monitoring.
   */
  stats() {
    return {
      connections: this.connections.size,
      rooms: this.rooms.size,
      roomDetails: Object.fromEntries(
        Array.from(this.rooms.entries()).map(([name, members]) => [name, members.size])
      ),
    };
  }

  /**
   * Graceful shutdown — close all connections with a reason.
   */
  shutdown() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
    }

    for (const [connId, conn] of this.connections) {
      try {
        conn.ws.close(1001, 'Server shutting down');
      } catch {
        conn.ws.terminate();
      }
    }
    this.connections.clear();
    this.rooms.clear();

    if (this.wss) {
      this.wss.close();
    }

    logger.info('WebSocket manager shut down');
  }
}

// Singleton instance
const wsManager = new WsManager();

module.exports = wsManager;
