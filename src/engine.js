/**
 * Motor de reglas híbrido para Tabletop Forge.
 * Mantiene el estado autoritativo de la partida, aplica acciones automáticas
 * y permite ajustes manuales para resolver efectos complejos entre jugadores.
 */

export function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function pushLog(state, message, kind = 'info') {
  const time = new Date().toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  state.log.unshift({ id: `${Date.now()}-${Math.random()}`, time, message, kind });
  if (state.log.length > 80) state.log.length = 80;
}

function drawFromDeck(deck, discard) {
  if (deck.length === 0 && discard.length > 0) {
    const reshuffled = shuffle(discard);
    deck.push(...reshuffled);
    discard.length = 0;
  }
  return deck.shift() || null;
}

export function createGameState(gameDef, playersInput) {
  const characters = shuffle(gameDef.decks.characters);
  const lootDeck = shuffle(gameDef.decks.loot);
  const treasureDeck = shuffle(gameDef.decks.treasures);
  const monsterDeck = shuffle(gameDef.decks.monsters);

  const players = playersInput.map((p, idx) => {
    const char = characters[idx % characters.length];
    const hand = [];
    for (let i = 0; i < gameDef.playerDefaults.startingHandSize; i++) {
      const card = lootDeck.shift();
      if (card) hand.push(card);
    }

    const items = [];
    if (char.startingItem) {
      items.push({ ...clone(char.startingItem), tapped: false });
    }

    return {
      id: p.id,
      name: p.name,
      character: clone(char),
      hp: char.hp ?? gameDef.playerDefaults.hp,
      maxHp: char.hp ?? gameDef.playerDefaults.maxHp,
      attack: char.attack ?? gameDef.playerDefaults.attack,
      coins: gameDef.playerDefaults.coins,
      souls: gameDef.playerDefaults.souls,
      hand,
      items,
      dead: false,
    };
  });

  const activeMonsters = [];
  for (let i = 0; i < gameDef.tableConfig.activeMonsterSlots; i++) {
    const m = monsterDeck.shift();
    if (m) activeMonsters.push(clone(m));
  }

  const shop = [];
  for (let i = 0; i < gameDef.tableConfig.shopSlots; i++) {
    const t = treasureDeck.shift();
    if (t) shop.push(clone(t));
  }

  const state = {
    gameId: gameDef.id,
    gameName: gameDef.name,
    winCondition: gameDef.winCondition,
    phases: gameDef.phases,
    turnIndex: 0,
    phaseIndex: 0,
    turnNumber: 1,
    players,
    decks: {
      loot: lootDeck,
      treasures: treasureDeck,
      monsters: monsterDeck,
    },
    discards: {
      loot: [],
      treasures: [],
      monsters: [],
    },
    activeMonsters,
    shop,
    lastRoll: null,
    winner: null,
    log: [],
  };

  pushLog(
    state,
    `Partida iniciada (${gameDef.name}). Empieza ${players[0].name} con ${players[0].character.name}.`,
    'system'
  );
  return state;
}

/**
 * Filtra el estado para un jugador específico:
 * oculta las manos de otros jugadores y el orden de los mazos.
 */
export function getViewForPlayer(state, viewerId, revealAllHands = false) {
  return {
    gameId: state.gameId,
    gameName: state.gameName,
    winCondition: state.winCondition,
    phases: state.phases,
    turnIndex: state.turnIndex,
    phaseIndex: state.phaseIndex,
    turnNumber: state.turnNumber,
    activeMonsters: state.activeMonsters,
    shop: state.shop,
    lastRoll: state.lastRoll,
    winner: state.winner,
    log: state.log,
    deckCounts: {
      loot: state.decks.loot.length,
      treasures: state.decks.treasures.length,
      monsters: state.decks.monsters.length,
    },
    discardTops: {
      loot: state.discards.loot[0] || null,
      treasures: state.discards.treasures[0] || null,
      monsters: state.discards.monsters[0] || null,
    },
    players: state.players.map((p) => {
      const canSeeHand = revealAllHands || p.id === viewerId;
      return {
        id: p.id,
        name: p.name,
        character: p.character,
        hp: p.hp,
        maxHp: p.maxHp,
        attack: p.attack,
        coins: p.coins,
        souls: p.souls,
        items: p.items,
        dead: p.dead,
        handCount: p.hand.length,
        hand: canSeeHand ? p.hand : null,
      };
    }),
  };
}

function checkWinner(state) {
  const target = state.winCondition?.target ?? 4;
  const stat = state.winCondition?.stat ?? 'souls';
  const champ = state.players.find((p) => (p[stat] ?? 0) >= target);
  if (champ && !state.winner) {
    state.winner = { id: champ.id, name: champ.name, souls: champ.souls };
    pushLog(state, `🏆 ¡${champ.name} alcanzó ${champ[stat]} almas y ganó la partida!`, 'win');
  }
}

function applyQuickEffect(state, actor, effect, targetInfo = {}) {
  if (!effect) return;

  switch (effect.type) {
    case 'gain_coins':
      actor.coins = Math.max(0, actor.coins + effect.amount);
      pushLog(state, `${actor.name} ganó +${effect.amount} moneda(s).`, 'effect');
      break;
    case 'gain_hp':
      actor.hp = Math.min(actor.maxHp + 1, actor.hp + effect.amount);
      pushLog(state, `${actor.name} se curó +${effect.amount} de vida (HP: ${actor.hp}/${actor.maxHp}).`, 'effect');
      break;
    case 'gain_max_hp':
      actor.maxHp += effect.amount;
      actor.hp += effect.amount;
      pushLog(state, `${actor.name} ganó +${effect.amount} de Vida Máxima.`, 'effect');
      break;
    case 'gain_attack':
      actor.attack += effect.amount;
      pushLog(state, `${actor.name} obtuvo +${effect.amount} de Ataque.`, 'effect');
      break;
    case 'gain_souls':
      actor.souls += effect.amount;
      pushLog(state, `✨ ¡${actor.name} ganó +${effect.amount} Alma!`, 'win');
      checkWinner(state);
      break;
    case 'draw_loot': {
      let drawn = 0;
      for (let i = 0; i < effect.amount; i++) {
        const c = drawFromDeck(state.decks.loot, state.discards.loot);
        if (c) {
          actor.hand.push(c);
          drawn++;
        }
      }
      pushLog(state, `${actor.name} robó ${drawn} carta(s) de Loot.`, 'effect');
      break;
    }
    case 'roll_dice': {
      const sides = effect.sides || 6;
      const value = Math.floor(Math.random() * sides) + 1;
      state.lastRoll = { value, sides, by: actor.name, reason: 'Efecto de carta', ts: Date.now() };
      pushLog(state, `🎲 ${actor.name} tiró D${sides} y sacó ${value}.`, 'dice');
      break;
    }
    case 'damage_monster_or_player': {
      const slot = targetInfo.targetMonsterIndex;
      if (typeof slot === 'number' && state.activeMonsters[slot]) {
        const mon = state.activeMonsters[slot];
        mon.hp -= effect.amount;
        pushLog(state, `💣 ${actor.name} infligió ${effect.amount} daño a ${mon.name} (HP: ${Math.max(0, mon.hp)}/${mon.maxHp}).`, 'combat');
        if (mon.hp <= 0) {
          handleMonsterDefeated(state, actor, slot);
        }
      } else {
        pushLog(state, `💣 ${actor.name} usó daño (${effect.amount}) — ajustá el objetivo manualmente si fue contra un jugador.`, 'combat');
      }
      break;
    }
    default:
      break;
  }
}

function handleMonsterDefeated(state, slayer, slotIndex) {
  const mon = state.activeMonsters[slotIndex];
  if (!mon) return;

  pushLog(state, `💀 ¡${slayer.name} derrotó a ${mon.name}!`, 'combat');
  const rw = mon.rewards || {};
  if (rw.coins) slayer.coins += rw.coins;
  if (rw.souls) slayer.souls += rw.souls;
  for (let i = 0; i < (rw.loot || 0); i++) {
    const c = drawFromDeck(state.decks.loot, state.discards.loot);
    if (c) slayer.hand.push(c);
  }
  for (let i = 0; i < (rw.treasure || 0); i++) {
    const t = drawFromDeck(state.decks.treasures, state.discards.treasures);
    if (t) {
      slayer.items.push({ ...t, tapped: false });
      if (!t.activatable && t.quickEffect) {
        applyQuickEffect(state, slayer, t.quickEffect);
      }
    }
  }

  const rewardParts = [];
  if (rw.coins) rewardParts.push(`+${rw.coins}💰`);
  if (rw.loot) rewardParts.push(`+${rw.loot} Loot`);
  if (rw.treasure) rewardParts.push(`+${rw.treasure} Tesoro`);
  if (rw.souls) rewardParts.push(`+${rw.souls} Alma`);
  if (rewardParts.length) {
    pushLog(state, `Recompensa para ${slayer.name}: ${rewardParts.join(', ')}.`, 'effect');
  }

  state.discards.monsters.unshift(mon);
  const nextMon = drawFromDeck(state.decks.monsters, state.discards.monsters);
  if (nextMon) {
    state.activeMonsters[slotIndex] = nextMon;
    pushLog(state, `Aparece un nuevo monstruo: ${nextMon.name}.`, 'info');
  } else {
    state.activeMonsters.splice(slotIndex, 1);
  }

  checkWinner(state);
}

export function applyAction(prevState, action) {
  const state = clone(prevState);
  const actor = state.players.find((p) => p.id === action.playerId);
  if (!actor) return { state: prevState, error: 'Jugador no encontrado' };

  switch (action.type) {
    case 'roll_dice': {
      const sides = Number(action.sides) || 6;
      const value = Math.floor(Math.random() * sides) + 1;
      state.lastRoll = { value, sides, by: actor.name, reason: 'Tirada libre', ts: Date.now() };
      pushLog(state, `🎲 ${actor.name} tiró D${sides}: sacó ${value}.`, 'dice');
      return { state };
    }

    case 'draw_loot': {
      const count = Math.min(5, Math.max(1, Number(action.count) || 1));
      let drawn = 0;
      for (let i = 0; i < count; i++) {
        const card = drawFromDeck(state.decks.loot, state.discards.loot);
        if (card) {
          actor.hand.push(card);
          drawn++;
        }
      }
      pushLog(state, `🃏 ${actor.name} robó ${drawn} carta(s) de Loot.`, 'info');
      return { state };
    }

    case 'play_loot': {
      const idx = action.cardIndex;
      const card = actor.hand[idx];
      if (!card) return { state: prevState, error: 'Carta no encontrada' };
      actor.hand.splice(idx, 1);
      state.discards.loot.unshift(card);
      pushLog(state, `✨ ${actor.name} jugó "${card.name}": ${card.text}`, 'effect');
      if (card.quickEffect) {
        applyQuickEffect(state, actor, card.quickEffect, {
          targetMonsterIndex: action.targetMonsterIndex,
        });
      }
      return { state };
    }

    case 'discard_loot': {
      const idx = action.cardIndex;
      const card = actor.hand[idx];
      if (!card) return { state: prevState, error: 'Carta no encontrada' };
      actor.hand.splice(idx, 1);
      state.discards.loot.unshift(card);
      pushLog(state, `🗑️ ${actor.name} descartó "${card.name}".`, 'info');
      return { state };
    }

    case 'buy_shop': {
      const slot = action.slotIndex;
      const item = state.shop[slot];
      if (!item) return { state: prevState, error: 'Slot de tienda vacío' };
      const cost = item.cost ?? 10;
      if (actor.coins < cost) {
        return { state: prevState, error: `Necesitás ${cost} monedas (tenés ${actor.coins}).` };
      }
      actor.coins -= cost;
      actor.items.push({ ...item, tapped: false });
      pushLog(state, `🛒 ${actor.name} compró "${item.name}" por ${cost} monedas.`, 'effect');
      if (!item.activatable && item.quickEffect) {
        applyQuickEffect(state, actor, item.quickEffect);
      }
      const nextItem = drawFromDeck(state.decks.treasures, state.discards.treasures);
      if (nextItem) {
        state.shop[slot] = nextItem;
      } else {
        state.shop.splice(slot, 1);
      }
      return { state };
    }

    case 'buy_top_treasure': {
      const cost = 10;
      if (actor.coins < cost) {
        return { state: prevState, error: `Necesitás ${cost} monedas para comprar del mazo.` };
      }
      const item = drawFromDeck(state.decks.treasures, state.discards.treasures);
      if (!item) return { state: prevState, error: 'No quedan tesoros en el mazo.' };
      actor.coins -= cost;
      actor.items.push({ ...item, tapped: false });
      pushLog(state, `🎁 ${actor.name} compró un Tesoro del mazo: "${item.name}".`, 'effect');
      if (!item.activatable && item.quickEffect) {
        applyQuickEffect(state, actor, item.quickEffect);
      }
      return { state };
    }

    case 'toggle_item': {
      const item = actor.items[action.itemIndex];
      if (!item) return { state: prevState, error: 'Objeto no encontrado' };
      item.tapped = !item.tapped;
      if (item.tapped) {
        pushLog(state, `⚡ ${actor.name} activó "${item.name}".`, 'effect');
        if (item.quickEffect) {
          applyQuickEffect(state, actor, item.quickEffect);
        }
      } else {
        pushLog(state, `🔋 ${actor.name} recargó "${item.name}".`, 'info');
      }
      return { state };
    }

    case 'attack_monster': {
      const slot = action.slotIndex;
      const mon = state.activeMonsters[slot];
      if (!mon) return { state: prevState, error: 'Monstruo no encontrado' };
      if (actor.dead) return { state: prevState, error: 'Estás muerto este turno.' };

      const roll = Math.floor(Math.random() * 6) + 1;
      state.lastRoll = { value: roll, sides: 6, by: actor.name, reason: `Ataque a ${mon.name}`, ts: Date.now() };

      if (roll >= mon.diceToHit) {
        mon.hp -= actor.attack;
        pushLog(
          state,
          `⚔️ ${actor.name} sacó ${roll} (necesitaba ${mon.diceToHit}+) y golpeó a ${mon.name} por ${actor.attack} daño (HP: ${Math.max(0, mon.hp)}/${mon.maxHp}).`,
          'combat'
        );
        if (mon.hp <= 0) {
          handleMonsterDefeated(state, actor, slot);
        }
      } else {
        actor.hp -= mon.attack;
        pushLog(
          state,
          `🩸 ${actor.name} sacó ${roll} (necesitaba ${mon.diceToHit}+) y falló: ${mon.name} le hizo ${mon.attack} daño (HP: ${Math.max(0, actor.hp)}/${actor.maxHp}).`,
          'combat'
        );
        if (actor.hp <= 0) {
          actor.hp = 0;
          actor.dead = true;
          actor.coins = Math.max(0, actor.coins - 1);
          if (actor.hand.length > 0) {
            const lost = actor.hand.shift();
            state.discards.loot.unshift(lost);
          }
          actor.items.forEach((it) => {
            it.tapped = true;
          });
          pushLog(state, `☠️ ¡${actor.name} murió! Perdió 1 moneda, 1 carta de Loot y giró sus objetos.`, 'combat');
        }
      }
      return { state };
    }

    case 'adjust_stat': {
      const target = state.players.find((p) => p.id === action.targetPlayerId) || actor;
      const allowed = ['hp', 'maxHp', 'attack', 'coins', 'souls'];
      if (!allowed.includes(action.stat)) return { state: prevState, error: 'Stat inválido' };
      const delta = Number(action.delta) || 0;
      target[action.stat] = Math.max(0, (target[action.stat] ?? 0) + delta);
      if (action.stat === 'hp' && target.hp > 0) target.dead = false;
      pushLog(
        state,
        `🛠️ ${actor.name} ajustó ${action.stat} de ${target.name} (${delta >= 0 ? '+' : ''}${delta} → ${target[action.stat]}).`,
        'info'
      );
      checkWinner(state);
      return { state };
    }

    case 'adjust_monster_hp': {
      const mon = state.activeMonsters[action.slotIndex];
      if (!mon) return { state: prevState, error: 'Monstruo no encontrado' };
      const delta = Number(action.delta) || 0;
      mon.hp = Math.max(0, mon.hp + delta);
      pushLog(state, `🛠️ ${actor.name} ajustó vida de ${mon.name} (${delta >= 0 ? '+' : ''}${delta} → ${mon.hp}/${mon.maxHp}).`, 'combat');
      if (mon.hp <= 0) {
        handleMonsterDefeated(state, actor, action.slotIndex);
      }
      return { state };
    }

    case 'replace_monster': {
      const mon = state.activeMonsters[action.slotIndex];
      if (!mon) return { state: prevState, error: 'Monstruo no encontrado' };
      state.discards.monsters.unshift(mon);
      const nextMon = drawFromDeck(state.decks.monsters, state.discards.monsters);
      if (nextMon) {
        state.activeMonsters[action.slotIndex] = nextMon;
        pushLog(state, `🔄 ${actor.name} reemplazó a ${mon.name} por ${nextMon.name}.`, 'info');
      } else {
        state.activeMonsters.splice(action.slotIndex, 1);
      }
      return { state };
    }

    case 'next_phase': {
      if (state.phaseIndex < state.phases.length - 1) {
        state.phaseIndex += 1;
        return { state };
      }
      // Pasar al siguiente turno
      return applyAction(state, { type: 'end_turn', playerId: actor.id });
    }

    case 'end_turn': {
      state.phaseIndex = 0;
      state.turnIndex = (state.turnIndex + 1) % state.players.length;
      if (state.turnIndex === 0) state.turnNumber += 1;

      const nextPlayer = state.players[state.turnIndex];
      nextPlayer.dead = false;
      nextPlayer.hp = nextPlayer.maxHp;
      nextPlayer.items.forEach((it) => {
        it.tapped = false;
      });
      pushLog(state, `⏭️ Turno #${state.turnNumber}: ahora juega ${nextPlayer.name} (ítems recargados y vida restaurada).`, 'system');
      return { state };
    }

    case 'send_chat': {
      const text = String(action.text || '').trim();
      if (!text) return { state: prevState };
      pushLog(state, `💬 ${actor.name}: ${text}`, 'chat');
      return { state };
    }

    default:
      return { state: prevState, error: 'Acción desconocida' };
  }
}
