import { createGameState, getViewForPlayer, applyAction } from './engine.js';

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'TF-';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Transporte Local (Pass & Play / Misma pantalla).
 */
export class LocalTransport {
  constructor({ onState, onError }) {
    this.mode = 'local';
    this.onState = onState;
    this.onError = onError;
    this.state = null;
    this.viewerId = null;
  }

  startGame(gameDef, playerNames) {
    const playersInput = playerNames.map((name, i) => ({
      id: `local-${i + 1}`,
      name: name.trim() || `Jugador ${i + 1}`,
    }));
    this.state = createGameState(gameDef, playersInput);
    this.viewerId = playersInput[0].id;
    this.emit();
  }

  setViewer(playerId) {
    this.viewerId = playerId;
    this.emit();
  }

  sendAction(action) {
    if (!this.state) return;
    const result = applyAction(this.state, {
      ...action,
      playerId: action.playerId || this.viewerId,
    });
    if (result.error) {
      this.onError?.(result.error);
      return;
    }
    this.state = result.state;
    // En Pass & Play, si cambia el turno, cambiamos la vista al jugador activo automáticamente
    const currentTurnPlayer = this.state.players[this.state.turnIndex];
    if (action.type === 'end_turn' || action.type === 'next_phase') {
      if (currentTurnPlayer) this.viewerId = currentTurnPlayer.id;
    }
    this.emit();
  }

  emit() {
    if (!this.state) return;
    const view = getViewForPlayer(this.state, this.viewerId, false);
    this.onState?.(view, this.viewerId);
  }

  destroy() {
    this.state = null;
  }
}

/**
 * Transporte Host P2P (WebRTC vía PeerJS).
 * El navegador del anfitrión corre el motor autoritativo y sincroniza a los clientes.
 */
export class P2PHostTransport {
  constructor({ hostName, onLobby, onState, onError, onStatus }) {
    this.mode = 'host';
    this.hostName = hostName || 'Anfitrión';
    this.onLobby = onLobby;
    this.onState = onState;
    this.onError = onError;
    this.onStatus = onStatus;

    this.roomId = generateRoomCode();
    this.hostId = 'host-player';
    this.peer = null;
    this.connections = new Map(); // peerId -> { conn, playerId, name }
    this.lobbyPlayers = [{ id: this.hostId, name: this.hostName, isHost: true }];
    this.state = null;
  }

  connect() {
    if (!window.Peer) {
      this.onError?.('PeerJS no se pudo cargar. Verificá tu conexión a internet.');
      return;
    }

    this.onStatus?.('Creando sala P2P...');
    this.peer = new window.Peer(this.roomId, { debug: 1 });

    this.peer.on('open', (id) => {
      this.roomId = id;
      this.onStatus?.(`Sala lista: ${id}`);
      this.onLobby?.({ roomId: this.roomId, players: this.lobbyPlayers, isHost: true });
    });

    this.peer.on('connection', (conn) => {
      conn.on('open', () => {
        conn.on('data', (msg) => this.handlePeerMessage(conn, msg));
      });

      conn.on('close', () => {
        const entry = this.connections.get(conn.peer);
        if (entry) {
          this.connections.delete(conn.peer);
          if (!this.state) {
            this.lobbyPlayers = this.lobbyPlayers.filter((p) => p.id !== entry.playerId);
            this.broadcastLobby();
          }
        }
      });
    });

    this.peer.on('error', (err) => {
      this.onError?.(`Error P2P (${err.type}): ${err.message}`);
    });
  }

  handlePeerMessage(conn, msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'join') {
      if (this.state) {
        // Reconexión simple por nombre si ya empezó
        const existing = this.state.players.find(
          (p) => p.name.toLowerCase() === String(msg.name || '').trim().toLowerCase()
        );
        if (existing) {
          this.connections.set(conn.peer, { conn, playerId: existing.id, name: existing.name });
          conn.send({
            type: 'state_update',
            playerId: existing.id,
            view: getViewForPlayer(this.state, existing.id),
          });
          return;
        }
        conn.send({ type: 'error_msg', message: 'La partida ya comenzó.' });
        return;
      }

      const playerId = `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const name = String(msg.name || 'Invitado').trim().slice(0, 20) || 'Invitado';
      this.connections.set(conn.peer, { conn, playerId, name });
      this.lobbyPlayers.push({ id: playerId, name, isHost: false });
      conn.send({ type: 'joined', playerId, roomId: this.roomId });
      this.broadcastLobby();
    }

    if (msg.type === 'action' && this.state) {
      const entry = this.connections.get(conn.peer);
      if (!entry) return;
      const result = applyAction(this.state, {
        ...msg.action,
        playerId: entry.playerId,
      });
      if (result.error) {
        conn.send({ type: 'error_msg', message: result.error });
        return;
      }
      this.state = result.state;
      this.broadcastState();
    }
  }

  broadcastLobby() {
    const payload = {
      type: 'lobby_update',
      roomId: this.roomId,
      players: this.lobbyPlayers,
    };
    this.onLobby?.({ roomId: this.roomId, players: this.lobbyPlayers, isHost: true });
    for (const { conn } of this.connections.values()) {
      if (conn.open) conn.send(payload);
    }
  }

  startGame(gameDef) {
    if (this.lobbyPlayers.length < 1) return;
    this.state = createGameState(gameDef, this.lobbyPlayers);
    this.broadcastState();
  }

  sendAction(action) {
    if (!this.state) return;
    const result = applyAction(this.state, {
      ...action,
      playerId: this.hostId,
    });
    if (result.error) {
      this.onError?.(result.error);
      return;
    }
    this.state = result.state;
    this.broadcastState();
  }

  broadcastState() {
    if (!this.state) return;
    this.onState?.(getViewForPlayer(this.state, this.hostId), this.hostId);
    for (const { conn, playerId } of this.connections.values()) {
      if (conn.open) {
        conn.send({
          type: 'state_update',
          playerId,
          view: getViewForPlayer(this.state, playerId),
        });
      }
    }
  }

  destroy() {
    for (const { conn } of this.connections.values()) {
      conn.close();
    }
    this.connections.clear();
    this.peer?.destroy();
    this.peer = null;
  }
}

/**
 * Transporte Cliente P2P (se conecta a una sala existente por código).
 */
export class P2PClientTransport {
  constructor({ roomId, playerName, onLobby, onState, onError, onStatus }) {
    this.mode = 'client';
    this.roomId = roomId.trim().toUpperCase();
    this.playerName = playerName || 'Jugador';
    this.onLobby = onLobby;
    this.onState = onState;
    this.onError = onError;
    this.onStatus = onStatus;

    this.peer = null;
    this.conn = null;
    this.myPlayerId = null;
  }

  connect() {
    if (!window.Peer) {
      this.onError?.('PeerJS no se pudo cargar. Verificá tu conexión a internet.');
      return;
    }

    this.onStatus?.(`Conectando a ${this.roomId}...`);
    this.peer = new window.Peer(undefined, { debug: 1 });

    this.peer.on('open', () => {
      this.conn = this.peer.connect(this.roomId, { reliable: true });

      this.conn.on('open', () => {
        this.onStatus?.(`Conectado a ${this.roomId}`);
        this.conn.send({ type: 'join', name: this.playerName });
      });

      this.conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'joined') {
          this.myPlayerId = msg.playerId;
        } else if (msg.type === 'lobby_update') {
          this.onLobby?.({ roomId: msg.roomId, players: msg.players, isHost: false });
        } else if (msg.type === 'state_update') {
          this.myPlayerId = msg.playerId;
          this.onState?.(msg.view, msg.playerId);
        } else if (msg.type === 'error_msg') {
          this.onError?.(msg.message);
        }
      });

      this.conn.on('close', () => {
        this.onError?.('Se cerró la conexión con el anfitrión.');
      });
    });

    this.peer.on('error', (err) => {
      this.onError?.(`No se pudo conectar (${err.type}): ${err.message}`);
    });
  }

  sendAction(action) {
    if (!this.conn || !this.conn.open) {
      this.onError?.('No estás conectado a la sala.');
      return;
    }
    this.conn.send({ type: 'action', action });
  }

  destroy() {
    this.conn?.close();
    this.peer?.destroy();
  }
}
