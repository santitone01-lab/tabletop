import { AVAILABLE_GAMES } from './games/almas-malditas.js';
import { LocalTransport, P2PHostTransport, P2PClientTransport } from './network.js';

const games = [...AVAILABLE_GAMES];
let transport = null;
let currentView = null;
let myPlayerId = null;
let handHidden = false;

// DOM refs
const lobbyView = document.getElementById('lobby-view');
const gameView = document.getElementById('game-view');
const gameSelect = document.getElementById('game-select');
const gameDescription = document.getElementById('game-description');
const importJsonInput = document.getElementById('import-json');

const hostNameInput = document.getElementById('host-name');
const btnCreateRoom = document.getElementById('btn-create-room');
const hostLobbyBox = document.getElementById('host-lobby-box');
const hostRoomCode = document.getElementById('host-room-code');
const hostStatus = document.getElementById('host-status');
const hostPlayersList = document.getElementById('host-players-list');
const btnCopyLink = document.getElementById('btn-copy-link');
const btnStartP2p = document.getElementById('btn-start-p2p');

const joinNameInput = document.getElementById('join-name');
const joinCodeInput = document.getElementById('join-code');
const btnJoinRoom = document.getElementById('btn-join-room');
const joinLobbyBox = document.getElementById('join-lobby-box');
const joinStatus = document.getElementById('join-status');
const joinPlayersList = document.getElementById('join-players-list');

const localPlayersInputs = document.getElementById('local-players-inputs');
const btnAddLocalPlayer = document.getElementById('btn-add-local-player');
const btnStartLocal = document.getElementById('btn-start-local');

const toastContainer = document.getElementById('toast-container');

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function getSelectedGame() {
  const id = gameSelect.value;
  return games.find((g) => g.id === id) || games[0];
}

function renderGameSelector() {
  gameSelect.innerHTML = '';
  games.forEach((g) => {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.name} (v${g.version || '1.0'})`;
    gameSelect.appendChild(opt);
  });
  gameDescription.textContent = getSelectedGame().description || '';
}

gameSelect.addEventListener('change', () => {
  gameDescription.textContent = getSelectedGame().description || '';
});

// Import custom JSON game/expansion
importJsonInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed.id || !parsed.name || !parsed.decks?.characters || !parsed.decks?.loot) {
      showToast('JSON inválido: falta id, name o decks.');
      return;
    }
    const existingIdx = games.findIndex((g) => g.id === parsed.id);
    if (existingIdx >= 0) games[existingIdx] = parsed;
    else games.push(parsed);
    renderGameSelector();
    gameSelect.value = parsed.id;
    gameDescription.textContent = parsed.description || '';
    showToast(`Juego "${parsed.name}" cargado.`);
  } catch {
    showToast('No se pudo leer el archivo JSON.');
  } finally {
    importJsonInput.value = '';
  }
});

// Lobby Tabs
function activateTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-content').forEach((c) => {
    c.classList.toggle('active', c.id === `tab-${tabId}`);
  });
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => activateTab(btn.dataset.tab));
});

// Add local player input
btnAddLocalPlayer.addEventListener('click', () => {
  const count = localPlayersInputs.querySelectorAll('input').length;
  if (count >= 6) {
    showToast('Máximo 6 jugadores en modo local.');
    return;
  }
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'local-player-name';
  input.value = `Jugador ${count + 1}`;
  input.placeholder = `Jugador ${count + 1}`;
  localPlayersInputs.appendChild(input);
});

// Start Local Game
btnStartLocal.addEventListener('click', () => {
  const names = [...localPlayersInputs.querySelectorAll('input')].map((i) => i.value);
  transport?.destroy();
  transport = new LocalTransport({
    onState: handleStateUpdate,
    onError: showToast,
  });
  transport.startGame(getSelectedGame(), names);
});

// Host P2P
btnCreateRoom.addEventListener('click', () => {
  transport?.destroy();
  btnCreateRoom.disabled = true;
  transport = new P2PHostTransport({
    hostName: hostNameInput.value.trim() || 'Anfitrión',
    onLobby: ({ roomId, players }) => {
      hostLobbyBox.classList.remove('hidden');
      hostRoomCode.textContent = roomId;
      hostPlayersList.innerHTML = '';
      players.forEach((p) => {
        const li = document.createElement('li');
        li.textContent = p.isHost ? `${p.name} (Anfitrión)` : p.name;
        hostPlayersList.appendChild(li);
      });
    },
    onState: handleStateUpdate,
    onError: (msg) => {
      showToast(msg);
      btnCreateRoom.disabled = false;
    },
    onStatus: (txt) => {
      hostStatus.textContent = txt;
    },
  });
  transport.connect();
});

btnCopyLink.addEventListener('click', async () => {
  const code = hostRoomCode.textContent;
  const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Link de invitación copiado.');
  } catch {
    showToast(`Código: ${code}`);
  }
});

btnStartP2p.addEventListener('click', () => {
  if (transport?.mode === 'host') {
    transport.startGame(getSelectedGame());
  }
});

// Join P2P
btnJoinRoom.addEventListener('click', () => {
  const code = joinCodeInput.value.trim();
  const name = joinNameInput.value.trim() || 'Jugador';
  if (!code) {
    showToast('Ingresá el código de la sala.');
    return;
  }
  transport?.destroy();
  transport = new P2PClientTransport({
    roomId: code,
    playerName: name,
    onLobby: ({ players }) => {
      joinLobbyBox.classList.remove('hidden');
      joinPlayersList.innerHTML = '';
      players.forEach((p) => {
        const li = document.createElement('li');
        li.textContent = p.isHost ? `${p.name} (Anfitrión)` : p.name;
        joinPlayersList.appendChild(li);
      });
    },
    onState: handleStateUpdate,
    onError: showToast,
    onStatus: (txt) => {
      joinLobbyBox.classList.remove('hidden');
      joinStatus.textContent = txt;
    },
  });
  transport.connect();
});

// Topbar controls
document.getElementById('btn-roll-d6').addEventListener('click', () => {
  transport?.sendAction({ type: 'roll_dice', sides: 6 });
});
document.getElementById('btn-roll-d20').addEventListener('click', () => {
  transport?.sendAction({ type: 'roll_dice', sides: 20 });
});
document.getElementById('btn-next-phase').addEventListener('click', () => {
  transport?.sendAction({ type: 'next_phase' });
});
document.getElementById('btn-end-turn').addEventListener('click', () => {
  transport?.sendAction({ type: 'end_turn' });
});
document.getElementById('btn-buy-top-treasure').addEventListener('click', () => {
  transport?.sendAction({ type: 'buy_top_treasure' });
});
document.getElementById('btn-draw-loot').addEventListener('click', () => {
  transport?.sendAction({ type: 'draw_loot', count: 1 });
});

document.getElementById('btn-toggle-hand-privacy').addEventListener('click', (e) => {
  handHidden = !handHidden;
  e.target.textContent = handHidden ? 'Mostrar' : 'Ocultar';
  if (currentView) renderMyHand(currentView);
});

document.getElementById('btn-leave-game').addEventListener('click', () => {
  transport?.destroy();
  transport = null;
  currentView = null;
  gameView.classList.add('hidden');
  lobbyView.classList.remove('hidden');
  btnCreateRoom.disabled = false;
});

document.getElementById('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  if (!input.value.trim()) return;
  transport?.sendAction({ type: 'send_chat', text: input.value });
  input.value = '';
});

function handleStateUpdate(view, viewerId) {
  currentView = view;
  myPlayerId = viewerId;
  lobbyView.classList.add('hidden');
  gameView.classList.remove('hidden');
  renderGameView(view);
}

function makeBtn(label, cls, onClick) {
  const b = document.createElement('button');
  b.className = `btn ${cls}`;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function renderGameView(view) {
  const activePlayer = view.players[view.turnIndex];
  document.getElementById('topbar-game-name').textContent = view.gameName;
  document.getElementById('topbar-turn-badge').textContent = `Turno #${view.turnNumber}`;
  document.getElementById('topbar-active-player').textContent = `Turno de: ${activePlayer?.name || '-'}`;

  // Phases
  const stepper = document.getElementById('phase-stepper');
  stepper.innerHTML = '';
  view.phases.forEach((ph, idx) => {
    const span = document.createElement('span');
    span.className = `phase-pill ${idx === view.phaseIndex ? 'active' : ''}`;
    span.textContent = ph.name;
    span.title = ph.hint || '';
    stepper.appendChild(span);
  });

  // Last Roll
  const rollBadge = document.getElementById('last-roll-badge');
  if (view.lastRoll) {
    rollBadge.classList.remove('hidden');
    rollBadge.textContent = `🎲 ${view.lastRoll.value} (D${view.lastRoll.sides}) — ${view.lastRoll.by}`;
  } else {
    rollBadge.classList.add('hidden');
  }

  // Winner
  const winnerBanner = document.getElementById('winner-banner');
  if (view.winner) {
    winnerBanner.classList.remove('hidden');
    winnerBanner.textContent = `🏆 ¡${view.winner.name} ganó la partida con ${view.winner.souls} almas!`;
  } else {
    winnerBanner.classList.add('hidden');
  }

  // Local mode player switcher
  const switcher = document.getElementById('local-switcher-bar');
  if (transport?.mode === 'local') {
    switcher.classList.remove('hidden');
    switcher.innerHTML = '<span class="muted">Ver tablero de:</span>';
    view.players.forEach((p) => {
      const btn = makeBtn(
        p.id === myPlayerId ? `👁️ ${p.name}` : p.name,
        p.id === myPlayerId ? 'btn-primary btn-xs' : 'btn-secondary btn-xs',
        () => transport.setViewer(p.id)
      );
      switcher.appendChild(btn);
    });
  } else {
    switcher.classList.add('hidden');
  }

  // Deck counts
  document.getElementById('deck-monsters-count').textContent = `Mazo: ${view.deckCounts.monsters}`;
  document.getElementById('deck-treasures-count').textContent = `Tesoros: ${view.deckCounts.treasures}`;
  document.getElementById('deck-loot-count').textContent = `Loot: ${view.deckCounts.loot}`;

  // Active Monsters
  const monstersGrid = document.getElementById('monsters-grid');
  monstersGrid.innerHTML = '';
  view.activeMonsters.forEach((mon, idx) => {
    const card = document.createElement('div');
    card.className = 'game-card monster';

    const head = document.createElement('div');
    head.className = 'card-title-row';
    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = mon.name;
    const tag = document.createElement('span');
    tag.className = 'card-tag';
    tag.textContent = mon.isBoss ? 'JEFE' : 'Monstruo';
    head.append(title, tag);

    const stats = document.createElement('div');
    stats.className = 'card-stats-row';
    stats.textContent = `❤️ ${mon.hp}/${mon.maxHp}  •  🎲 ${mon.diceToHit}+  •  ⚔️ ${mon.attack}`;

    const text = document.createElement('p');
    text.className = 'card-text';
    text.textContent = mon.text || '';

    const actions = document.createElement('div');
    actions.className = 'card-actions';
    actions.append(
      makeBtn('⚔️ Atacar', 'btn-danger btn-xs', () =>
        transport.sendAction({ type: 'attack_monster', slotIndex: idx })
      ),
      makeBtn('-1 HP', 'btn-secondary btn-xs', () =>
        transport.sendAction({ type: 'adjust_monster_hp', slotIndex: idx, delta: -1 })
      ),
      makeBtn('+1 HP', 'btn-secondary btn-xs', () =>
        transport.sendAction({ type: 'adjust_monster_hp', slotIndex: idx, delta: 1 })
      ),
      makeBtn('Cambiar', 'btn-secondary btn-xs', () =>
        transport.sendAction({ type: 'replace_monster', slotIndex: idx })
      )
    );

    card.append(head, stats, text, actions);
    monstersGrid.appendChild(card);
  });

  // Shop
  const shopGrid = document.getElementById('shop-grid');
  shopGrid.innerHTML = '';
  view.shop.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'game-card treasure';

    const head = document.createElement('div');
    head.className = 'card-title-row';
    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = item.name;
    const tag = document.createElement('span');
    tag.className = 'card-tag';
    tag.textContent = `💰 ${item.cost ?? 10}`;
    head.append(title, tag);

    const text = document.createElement('p');
    text.className = 'card-text';
    text.textContent = item.text || '';

    const actions = document.createElement('div');
    actions.className = 'card-actions';
    actions.append(
      makeBtn(`Comprar (${item.cost ?? 10}💰)`, 'btn-accent btn-xs', () =>
        transport.sendAction({ type: 'buy_shop', slotIndex: idx })
      )
    );

    card.append(head, text, actions);
    shopGrid.appendChild(card);
  });

  // Players overview
  const overview = document.getElementById('players-overview');
  overview.innerHTML = '';
  view.players.forEach((p, idx) => {
    const box = document.createElement('div');
    box.className = `player-mini ${idx === view.turnIndex ? 'active-turn' : ''}`;

    const head = document.createElement('div');
    head.className = 'player-mini-head';
    const nameEl = document.createElement('strong');
    nameEl.textContent = p.id === myPlayerId ? `${p.name} (Vos)` : p.name;
    const charTag = document.createElement('span');
    charTag.className = 'card-tag';
    charTag.textContent = p.character?.name || '';
    head.append(nameEl, charTag);

    const stats = document.createElement('div');
    stats.className = 'player-mini-stats';
    stats.textContent = `❤️ ${p.hp}/${p.maxHp}  ⚔️ ${p.attack}  💰 ${p.coins}  👻 ${p.souls}  🃏 ${p.handCount}`;

    const itemsLine = document.createElement('div');
    itemsLine.className = 'muted';
    itemsLine.textContent = p.items.length
      ? `Ítems: ${p.items.map((it) => (it.tapped ? `${it.name} (girado)` : it.name)).join(', ')}`
      : 'Sin ítems aún';

    box.append(head, stats, itemsLine);
    overview.appendChild(box);
  });

  // My Board
  const me = view.players.find((p) => p.id === myPlayerId);
  if (me) {
    document.getElementById('my-name').textContent = `${me.name}${me.dead ? ' (☠️ Muerto)' : ''}`;
    document.getElementById('my-char-name').textContent = me.character?.name || '';
    document.getElementById('my-char-text').textContent = me.character?.text || '';

    // Stats with hybrid +/- controls
    const statsGrid = document.getElementById('my-stats-grid');
    statsGrid.innerHTML = '';
    const statDefs = [
      { key: 'hp', label: `❤️ Vida (/${me.maxHp})`, val: me.hp },
      { key: 'attack', label: '⚔️ Ataque', val: me.attack },
      { key: 'coins', label: '💰 Monedas', val: me.coins },
      { key: 'souls', label: '👻 Almas', val: me.souls },
    ];
    statDefs.forEach((st) => {
      const box = document.createElement('div');
      box.className = 'stat-box';
      const lbl = document.createElement('span');
      lbl.className = 'stat-label';
      lbl.textContent = st.label;

      const ctrls = document.createElement('div');
      ctrls.className = 'stat-controls';
      const val = document.createElement('strong');
      val.textContent = st.val;
      ctrls.append(
        makeBtn('-', 'btn-secondary btn-xs', () =>
          transport.sendAction({ type: 'adjust_stat', targetPlayerId: me.id, stat: st.key, delta: -1 })
        ),
        val,
        makeBtn('+', 'btn-secondary btn-xs', () =>
          transport.sendAction({ type: 'adjust_stat', targetPlayerId: me.id, stat: st.key, delta: 1 })
        )
      );
      box.append(lbl, ctrls);
      statsGrid.appendChild(box);
    });

    // My Items
    const itemsList = document.getElementById('my-items-list');
    itemsList.innerHTML = '';
    if (me.items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'No tenés objetos todavía.';
      itemsList.appendChild(empty);
    } else {
      me.items.forEach((item, idx) => {
        const card = document.createElement('div');
        card.className = `game-card treasure ${item.tapped ? 'tapped' : ''}`;

        const head = document.createElement('div');
        head.className = 'card-title-row';
        const title = document.createElement('span');
        title.className = 'card-title';
        title.textContent = item.name;
        const tag = document.createElement('span');
        tag.className = 'card-tag';
        tag.textContent = item.tapped ? 'Girado' : item.activatable ? 'Listo' : 'Pasivo';
        head.append(title, tag);

        const text = document.createElement('p');
        text.className = 'card-text';
        text.textContent = item.text || '';

        const actions = document.createElement('div');
        actions.className = 'card-actions';
        actions.append(
          makeBtn(item.tapped ? '🔋 Recargar' : '⚡ Activar / Girar', 'btn-secondary btn-xs', () =>
            transport.sendAction({ type: 'toggle_item', itemIndex: idx })
          )
        );
        card.append(head, text, actions);
        itemsList.appendChild(card);
      });
    }

    renderMyHand(view);
  }

  // Log
  const logEl = document.getElementById('game-log');
  logEl.innerHTML = '';
  view.log.forEach((entry) => {
    const row = document.createElement('div');
    row.className = `log-entry ${entry.kind || ''}`;
    row.textContent = `[${entry.time}] ${entry.message}`;
    logEl.appendChild(row);
  });
}

function renderMyHand(view) {
  const me = view.players.find((p) => p.id === myPlayerId);
  const handList = document.getElementById('my-hand-list');
  handList.innerHTML = '';
  if (!me || !me.hand) return;

  if (handHidden) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = `Mano oculta (${me.hand.length} cartas). Tocá "Mostrar" para verla.`;
    handList.appendChild(p);
    return;
  }

  if (me.hand.length === 0) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = 'Sin cartas en la mano.';
    handList.appendChild(p);
    return;
  }

  me.hand.forEach((cardData, idx) => {
    const card = document.createElement('div');
    card.className = 'game-card loot';

    const head = document.createElement('div');
    head.className = 'card-title-row';
    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = cardData.name;
    const tag = document.createElement('span');
    tag.className = 'card-tag';
    tag.textContent = cardData.subtype || 'Loot';
    head.append(title, tag);

    const text = document.createElement('p');
    text.className = 'card-text';
    text.textContent = cardData.text || '';

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    if (cardData.quickEffect?.type === 'damage_monster_or_player' && view.activeMonsters.length > 0) {
      view.activeMonsters.forEach((m, mIdx) => {
        actions.append(
          makeBtn(`💣 A ${m.name}`, 'btn-primary btn-xs', () =>
            transport.sendAction({ type: 'play_loot', cardIndex: idx, targetMonsterIndex: mIdx })
          )
        );
      });
    } else {
      actions.append(
        makeBtn('✨ Jugar', 'btn-primary btn-xs', () =>
          transport.sendAction({ type: 'play_loot', cardIndex: idx })
        )
      );
    }

    actions.append(
      makeBtn('Descartar', 'btn-secondary btn-xs', () =>
        transport.sendAction({ type: 'discard_loot', cardIndex: idx })
      )
    );

    card.append(head, text, actions);
    handList.appendChild(card);
  });
}

// Init
renderGameSelector();
const urlParams = new URLSearchParams(window.location.search);
const roomParam = urlParams.get('room');
if (roomParam) {
  activateTab('p2p-join');
  joinCodeInput.value = roomParam.toUpperCase();
}
