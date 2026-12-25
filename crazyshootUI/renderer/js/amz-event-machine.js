'use strict';

/**
 * amz-event-machine.js — la LOGIQUE du mode grand événement, sans DOM.
 * =====================================================================
 *
 * Trois états seulement :
 *
 *   idle        la machine attend : bouton JOUEURS actif, bouton START inactif.
 *               (c'est l'état au démarrage et après chaque partie terminée)
 *
 *   selecting   l'écran « CHOISIR NOMBRE DE JOUEURS » est affiché.
 *               1er appui  : on entre dans cet état, START reste inactif ;
 *               appuis suivants : le nombre monte 1→2→3→4→1 et START s'arme.
 *
 *   playing     partie en cours : les deux boutons sont inactifs.
 *
 * Le module ne touche ni au DOM, ni au port série, ni à Electron : il décide,
 * le renderer exécute. C'est ce qui permet de le tester sans matériel.
 */

function toPositiveInt(value, fallback) {
  const n = parseInt(value, 10);
  return isFinite(n) && n > 0 ? n : fallback;
}

/** Nombre de joueurs : 0 est valide (« aucun joueur choisi »). */
function toPlayerCount(value, fallback) {
  const n = parseInt(value, 10);
  return isFinite(n) && n >= 0 ? n : fallback;
}

function createMachine(options) {
  const opts = options || {};
  const maxPlayers = Math.min(8, toPositiveInt(opts.maxPlayers, 4));
  const minPlayers = Math.min(maxPlayers, toPositiveInt(opts.minPlayers, 1));

  const state = {
    maxPlayers: maxPlayers,
    minPlayers: minPlayers,
    phase: 'idle',          // idle | selecting | playing
    /* AMZ — la boîte de dialogue démarre à 0 joueur : c'est le bouton
       JOUEURS qui fait ensuite monter le nombre (1, 2, 3, 4). */
    count: Math.min(maxPlayers, Math.max(0, toPlayerCount(opts.startCount, 0))),
    startArmed: false,
    gamesPlayed: 0,
    lastAction: null,
    lastReason: null
  };

  function snapshot() {
    return {
      phase: state.phase,
      count: state.count,
      startArmed: state.startArmed,
      canPressPlayers: state.phase !== 'playing',
      canPressStart: state.phase === 'selecting' && state.startArmed,
      gamesPlayed: state.gamesPlayed
    };
  }

  function result(action, reason) {
    state.lastAction = action;
    state.lastReason = reason || null;
    return Object.assign({ action: action, reason: reason || null }, snapshot());
  }

  /** État des deux boutons pour l'affichage (et pour l'Arduino). */
  function buttons() {
    return {
      players: state.phase !== 'playing',
      start: state.phase === 'selecting' && state.startArmed,
      locked: state.phase === 'playing'
    };
  }

  /**
   * Appui sur le bouton JOUEURS.
   * idle → selecting (on affiche l'écran, START reste inactif)
   * selecting → incrémente 1→…→max tous seuls, et arme START
   */
  function pressPlayers() {
    if (state.phase === 'playing') {
      return result('ignored', 'verrouille');
    }
    if (state.phase === 'idle') {
      state.phase = 'selecting';
      state.count = 0;              // AMZ — rien n'est encore choisi
      state.startArmed = false;
      return result('show', null);
    }
    // selecting
    state.count = state.count >= maxPlayers ? minPlayers : state.count + 1;
    state.startArmed = true;
    return result('increment', null);
  }

  /**
   * Appui sur le bouton START.
   * N'accepte que l'état selecting avec START armé (c'est-à-dire après au moins
   * un appui qui a incrémenté le nombre de joueurs).
   */
  function pressStart() {
    if (state.phase === 'playing') {
      return result('ignored', 'verrouille');
    }
    if (state.phase !== 'selecting' || !state.startArmed) {
      return result('ignored', 'start-inactif');
    }
    state.phase = 'playing';
    state.startArmed = false;
    state.gamesPlayed += 1;
    return Object.assign(result('start', null), { nbPlayers: state.count });
  }

  /** Fin de partie : retour à idle, START inactif, JOUEURS de nouveau actif. */
  function gameEnded() {
    state.phase = 'idle';
    state.startArmed = false;
    return result('ended', null);
  }

  /** Le portail coupe le mode événement (ou l'app repart en mode normal). */
  function reset() {
    state.phase = 'idle';
    state.startArmed = false;
    return result('reset', null);
  }

  /** Curseur forcé (test, ou valeur venue du portail). */
  function setCount(value) {
    const n = toPlayerCount(value, state.count);
    state.count = Math.min(maxPlayers, Math.max(0, n));
    return snapshot();
  }

  function setMaxPlayers(value) {
    const n = Math.min(8, toPositiveInt(value, maxPlayers));
    state.maxPlayers = n;
    if (state.count > n) state.count = n;
    return snapshot();
  }

  return {
    state: state,
    snapshot: snapshot,
    buttons: buttons,
    pressPlayers: pressPlayers,
    pressStart: pressStart,
    gameEnded: gameEnded,
    reset: reset,
    setCount: setCount,
    setMaxPlayers: setMaxPlayers
  };
}

/* Double exposition : chargé par <script> dans l'écran (window.amzEventMachine)
   ou par require dans les tests Node (module.exports). */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createMachine: createMachine };
}
if (typeof window !== 'undefined') {
  window.amzEventMachine = { createMachine: createMachine };
}
