import { AVAILABLE_GAMES } from './games/almas-malditas.js';
import { LocalTransport, P2PHostTransport, P2PClientTransport } from './network.js';
import { getCardArtSvg } from './card-art.js';

const games = [...AVAILABLE_GAMES];
let transport = null;
let currentView = null;
let myPlayerId = null;
let handHidden = false;
let lastAnimatedRollTs = 0;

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

btnStartLocal.addEventListener('click', () => {
  const names = [...localPlayersInputs.querySelectorAll('input')].map((i) => i.value);
  transport?.destroy();
  transport = new LocalTransport({
    onState: handleStateUpdate,
    onError: showToast,
  });
  transport.startGame(getSelectedGame(), names);
});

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

// Topbar & 3D Deck/Dice Controls
document.getElementById('btn-roll-d6').addEventListener('click', () => {
  transport?.sendAction({ type: 'roll_dice', sides: 6 });
});
document.getElementById('btn-roll-d20').addEventListener('click', () => {
  transport?.sendAction({ type: 'roll_dice', sides: 20 });
});
document.getElementById('dice-3d-stage').addEventListener('click', () => {
  transport?.sendAction({ type: 'roll_dice', sides: 6 });
});
document.getElementById('deck-stack-loot').addEventListener('click', () => {
  transport?.sendAction({ type: 'draw_loot', count: 1 });
});
document.getElementById('deck-stack-treasure').addEventListener('click', () => {
  transport?.sendAction({ type: 'buy_top_treasure' });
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

function createTcgCard({ cardData, variant, tagText, statsText, extraClasses = '', buttons = [] }) {
  const card = document.createElement('div');
  card.className = `tcg-card ${variant} ${extraClasses}`.trim();

  const head = document.createElement('div');
  head.className = 'tcg-head';
  const title = document.createElement('span');
  title.className = 'tcg-title';
  title.textContent = cardData.name;
  const tag = document.createElement('span');
  tag.className = 'card-tag';
  tag.textContent = tagText;
  head.append(title, tag);

  const artBox = document.createElement('div');
  artBox.className = 'tcg-art-box';
  artBox.innerHTML = getCardArtSvg(cardData);

  card.append(head, artBox);

  if (statsText) {
    const stats = document.createElement('div');
    stats.className = 'tcg-stats';
    stats.textContent = statsText;
    card.appendChild(stats);
  }

  const text = document.createElement('p');
  text.className = 'tcg-text';
  text.textContent = cardData.text || '';
  card.appendChild(text);

  if (buttons.length) {
    const actions = document.createElement('div');
    actions.className = 'card-actions';
    buttons.forEach((b) => actions.appendChild(b));
    card.appendChild(actions);
  }

  return card;
}

const DICE_ROTATIONS = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(0deg) rotateY(-90deg)',
  3: 'rotateX(-90deg) rotateY(0deg)',
  4: 'rotateX(90deg) rotateY(0deg)',
  5: 'rotateX(0deg) rotateY(90deg)',
  6: 'rotateX(0deg) rotateY(180deg)',
};

function update3DDice(lastRoll) {
  const cube = document.getElementById('dice-3d');
  const caption = document.getElementById('dice-3d-caption');
  if (!lastRoll) {
    caption.textContent = 'Tirá el dado';
    return;
  }
  caption.textContent = `${lastRoll.by}: ${lastRoll.value} (D${lastRoll.sides})`;
  if (lastRoll.ts !== lastAnimatedRollTs) {
    lastAnimatedRollTs = lastRoll.ts;
    const face = ((lastRoll.value - 1) % 6) + 1;
    const spin = 360;
    const target = DICE_ROTATIONS[face] || DICE_ROTATIONS[1];
    cube.style.transform = `rotateX(${spin}deg) rotateY(${spin}deg) ${target}`;
  }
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

  // Last Roll badge & 3D Dice
  const rollBadge = document.getElementById('last-roll-badge');
  if (view.lastRoll) {
    rollBadge.classList.remove('hidden');
    rollBadge.textContent = `🎲 ${view.lastRoll.value} (D${view.lastRoll.sides}) — ${view.lastRoll.by}`;
  } else {
    rollBadge.classList.add('hidden');
  }
  update3DDice(view.lastRoll);

  // Winner
  const winnerBanner = document.getElementById('winner-banner');
  if (view.winner) {
    winnerBanner.classList.remove('hidden');
    winnerBanner.textContent = `🏆 ¡${view.winner.name} ganó la partida con ${view.winner.souls} almas!`;
  } else {
    winnerBanner.classList.add('hidden');
  }

  // Local switcher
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
  document.getElementById('deck-monsters-count').textContent = view.deckCounts.monsters;
  document.getElementById('deck-treasures-count').textContent = view.deckCounts.treasures;
  document.getElementById('deck-loot-count').textContent = view.deckCounts.loot;

  // Active Monsters (3D Cards)
  const monstersGrid = document.getElementById('monsters-grid');
  monstersGrid.innerHTML = '';
  view.activeMonsters.forEach((mon, idx) => {
    monstersGrid.appendChild(
      createTcgCard({
        cardData: mon,
        variant: 'monster',
        tagText: mon.isBoss ? '👑 JEFE' : 'Monstruo',
        statsText: `❤️ ${mon.hp}/${mon.maxHp}  •  🎲 ${mon.diceToHit}+  •  ⚔️ ${mon.attack}`,
        buttons: [
          makeBtn('⚔️ Atacar', 'btn-danger btn-xs', () =>
            transport.sendAction({ type: 'attack_monster', slotIndex: idx })
          ),
          makeBtn('-1', 'btn-secondary btn-xs', () =>
            transport.sendAction({ type: 'adjust_monster_hp', slotIndex: idx, delta: -1 })
          ),
          makeBtn('+1', 'btn-secondary btn-xs', () =>
            transport.sendAction({ type: 'adjust_monster_hp', slotIndex: idx, delta: 1 })
          ),
          makeBtn('Cambiar', 'btn-secondary btn-xs', () =>
            transport.sendAction({ type: 'replace_monster', slotIndex: idx })
          ),
        ],
      })
    );
  });

  // Shop (3D Cards)
  const shopGrid = document.getElementById('shop-grid');
  shopGrid.innerHTML = '';
  view.shop.forEach((item, idx) => {
    shopGrid.appendChild(
      createTcgCard({
        cardData: item,
        variant: 'treasure',
        tagText: `💰 ${item.cost ?? 10}`,
        buttons: [
          makeBtn(`Comprar (${item.cost ?? 10}💰)`, 'btn-accent btn-xs', () =>
            transport.sendAction({ type: 'buy_shop', slotIndex: idx })
          ),
        ],
      })
    );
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
    document.getElementById('my-char-art').innerHTML = getCardArtSvg(
      me.character || { type: 'character' }
    );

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

    // My Items (3D Cards)
    const itemsList = document.getElementById('my-items-list');
    itemsList.innerHTML = '';
    if (me.items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'No tenés objetos todavía.';
      itemsList.appendChild(empty);
    } else {
      me.items.forEach((item, idx) => {
        itemsList.appendChild(
          createTcgCard({
            cardData: item,
            variant: 'treasure',
            tagText: item.tapped ? 'Girado' : item.activatable ? 'Activo' : 'Pasivo',
            extraClasses: item.tapped ? 'tapped' : '',
            buttons: [
              makeBtn(item.tapped ? '🔋 Recargar' : '⚡ Girar', 'btn-secondary btn-xs', () =>
                transport.sendAction({ type: 'toggle_item', itemIndex: idx })
              ),
            ],
          })
        );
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

  const mid = (me.hand.length - 1) / 2;
  me.hand.forEach((cardData, idx) => {
    const buttons = [];
    if (cardData.quickEffect?.type === 'damage_monster_or_player' && view.activeMonsters.length > 0) {
      view.activeMonsters.forEach((m, mIdx) => {
        buttons.push(
          makeBtn(`💣 A ${m.name}`, 'btn-primary btn-xs', () =>
            transport.sendAction({ type: 'play_loot', cardIndex: idx, targetMonsterIndex: mIdx })
          )
        );
      });
    } else {
      buttons.push(
        makeBtn('✨ Jugar', 'btn-primary btn-xs', () =>
          transport.sendAction({ type: 'play_loot', cardIndex: idx })
        )
      );
    }
    buttons.push(
      makeBtn('Descartar', 'btn-secondary btn-xs', () =>
        transport.sendAction({ type: 'discard_loot', cardIndex: idx })
      )
    );

    const cardEl = createTcgCard({
      cardData,
      variant: 'loot',
      tagText: cardData.subtype || 'Loot',
      buttons,
    });
    const angle = (idx - mid) * 2.2;
    cardEl.style.setProperty('--fan-angle', `${angle}deg`);
    handList.appendChild(cardEl);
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
