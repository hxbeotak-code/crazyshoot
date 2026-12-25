'use strict';

/**
 * amz-event.js — MODE GRAND ÉVÉNEMENT (AMZ Game Manager)
 * ======================================================
 *
 * Ce module vit dans le processus principal (main.js). Il tient deux fichiers
 * dans le dossier de données de l'application Electron (userData) :
 *
 *   amz-event-config.json  → { eventMode, turnSeconds, source, updatedAt, … }
 *   amz-event-games.json   → { version, games: [ … ] }
 *
 * Il expose aussi les routes HTTP /api/event/* pour que le portail AMZ puisse :
 *   - lire / pousser la configuration du mode événement ;
 *   - récupérer les parties enregistrées et leurs totaux.
 *
 * Aucune dépendance : ni electron, ni express, ici (le dossier est passé en
 * paramètre), ce qui permet de tester le module sans lancer l'application.
 */

const fs = require('fs');
const path = require('path');

const MAX_GAMES = 2000;          // on garde les 2000 dernières parties
const MAX_PLAYERS = 8;
const MAX_TURNS = 12;            // 5 tours utiles + marge

const DEFAULTS = Object.freeze({
  eventMode: false,
  turnSeconds: 0,
  source: null,
  machineId: null,
  gameTitle: null,
  updatedAt: null
});

/* ------------------------------------------------------------------ */
/* Petits utilitaires                                                  */
/* ------------------------------------------------------------------ */

function toBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    return v === '1' || v === 'true' || v === 'oui' || v === 'on' || v === 'yes' || v === 'event';
  }
  return false;
}

function firstDefined(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return undefined;
}

function toSeconds(value) {
  const n = parseInt(String(value).replace(/[^0-9]/g, ''), 10);
  if (!isFinite(n) || n <= 0) return 0;
  return Math.min(3600, n);
}

function clampText(value, max) {
  return String(value === undefined || value === null ? '' : value).slice(0, max);
}

function localDay(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/* ------------------------------------------------------------------ */
/* Le magasin                                                          */
/* ------------------------------------------------------------------ */

function createEventStore(dir) {
  if (!dir) throw new Error('createEventStore: dossier de données manquant');

  const configFile = path.join(dir, 'amz-event-config.json');
  const gamesFile = path.join(dir, 'amz-event-games.json');

  function readJson(file, fallback) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJson(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, file);           // écriture atomique : jamais de fichier tronqué
    return data;
  }

  /* ---------------- Configuration ---------------- */

  function getConfig() {
    const stored = readJson(configFile, {});
    const cfg = Object.assign({}, DEFAULTS, stored);
    cfg.eventMode = toBool(cfg.eventMode);
    cfg.turnSeconds = toSeconds(cfg.turnSeconds);
    return cfg;
  }

  /**
   * Enregistre (ou complète) la configuration du mode événement.
   * Accepte les noms de champs du portail : eventMode, turnSeconds,
   * eventTurnSeconds, duration, gameDuration, machineId, gameId…
   */
  function setConfig(patch, opts) {
    const options = opts || {};
    const source = patch || {};
    const cfg = getConfig();
    const next = Object.assign({}, cfg);

    if (source.eventMode !== undefined) next.eventMode = toBool(source.eventMode);
    else if (source.mode === 'event') next.eventMode = true;
    else if (source.mode === 'normal') next.eventMode = false;

    const seconds = firstDefined(source, ['turnSeconds', 'eventTurnSeconds', 'duration', 'gameDuration', 'gametime']);
    if (seconds !== undefined) next.turnSeconds = toSeconds(seconds);

    const machineId = firstDefined(source, ['machineId', 'machine', 'id']);
    if (machineId !== undefined) next.machineId = clampText(machineId, 64);

    const gameTitle = firstDefined(source, ['gameTitle', 'gameId', 'gamename']);
    if (gameTitle !== undefined) next.gameTitle = clampText(gameTitle, 64);

    next.source = clampText(options.source || source.source || 'portal', 32);
    next.updatedAt = new Date().toISOString();

    writeJson(configFile, next);
    return next;
  }

  /* ---------------- Parties ---------------- */

  function normalizePlayer(player, index) {
    const p = player || {};
    const rawScores = Array.isArray(p.scores) ? p.scores : [];
    const scores = rawScores.slice(0, MAX_TURNS).map((v) => {
      const n = parseInt(v, 10);
      return isFinite(n) && n > 0 ? n : 0;
    });
    const givenTotal = parseInt(p.total, 10);
    const total = isFinite(givenTotal) && givenTotal >= 0
      ? givenTotal
      : scores.reduce((a, b) => a + b, 0);
    return {
      name: clampText(p.name || p.pseudo || ('PLAYER ' + (index + 1)), 24),
      scores: scores,
      total: total
    };
  }

  function normalizeGame(game) {
    const g = game || {};
    const endedAt = g.endedAt && !isNaN(new Date(g.endedAt).getTime())
      ? new Date(g.endedAt).toISOString()
      : new Date().toISOString();
    const players = (Array.isArray(g.players) ? g.players : [])
      .slice(0, MAX_PLAYERS)
      .map(normalizePlayer);

    let winner = clampText(g.winner, 24);
    let winnerScore = parseInt(g.winnerScore, 10);
    if (players.length > 0) {
      const best = players.reduce((a, b) => (b.total > a.total ? b : a), players[0]);
      if (!winner) winner = best.name;
      if (!isFinite(winnerScore)) winnerScore = best.total;
    }
    if (!isFinite(winnerScore)) winnerScore = 0;

    const nbPlayers = parseInt(g.nbPlayers, 10) > 0
      ? Math.min(MAX_PLAYERS, parseInt(g.nbPlayers, 10))
      : players.length;

    return {
      id: clampText(g.id, 80) || ('evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
      machineId: clampText(g.machineId, 64),
      gameId: clampText(g.gameId || g.gameTitle, 64),
      startedAt: g.startedAt ? clampText(g.startedAt, 40) : null,
      endedAt: endedAt,
      savedAt: new Date().toISOString(),
      nbPlayers: nbPlayers,
      turnSeconds: toSeconds(g.turnSeconds),
      turns: parseInt(g.turns, 10) > 0 ? parseInt(g.turns, 10) : 5,
      players: players,
      winner: winner,
      winnerScore: winnerScore,
      source: clampText(g.source || 'event', 16)
    };
  }

  function readGamesDoc() {
    const doc = readJson(gamesFile, {});
    return {
      version: doc.version || 1,
      updatedAt: doc.updatedAt || null,
      games: Array.isArray(doc.games) ? doc.games : []
    };
  }

  function getGames() {
    return readGamesDoc().games;
  }

  function addGame(game) {
    const doc = readGamesDoc();
    const normalized = normalizeGame(game);
    const existing = doc.games.findIndex((g) => g.id === normalized.id);
    if (existing >= 0) {
      doc.games[existing] = normalized;          // même partie renvoyée deux fois
    } else {
      doc.games.push(normalized);
    }
    if (doc.games.length > MAX_GAMES) {
      doc.games = doc.games.slice(-MAX_GAMES);   // les plus récentes
    }
    doc.updatedAt = new Date().toISOString();
    writeJson(gamesFile, doc);
    return normalized;
  }

  function clearGames() {
    writeJson(gamesFile, { version: 1, updatedAt: new Date().toISOString(), games: [] });
    return { ok: true };
  }

  function summary() {
    const games = getGames();
    const byDate = {};
    const byPlayers = {};
    let grand = 0;

    games.forEach((g) => {
      const day = localDay(g.endedAt);
      if (day) byDate[day] = (byDate[day] || 0) + 1;
      const key = String(g.nbPlayers || 0);
      byPlayers[key] = (byPlayers[key] || 0) + 1;
      grand += (g.players || []).reduce((a, p) => a + (p.total || 0), 0);
    });

    const today = localDay();
    const sorted = games.slice().sort((a, b) => String(a.endedAt).localeCompare(String(b.endedAt)));

    return {
      total: games.length,
      today: byDate[today] || 0,
      byDate: byDate,
      byPlayers: byPlayers,
      pointsTotal: grand,
      firstGameAt: sorted.length ? sorted[0].endedAt : null,
      lastGameAt: sorted.length ? sorted[sorted.length - 1].endedAt : null,
      lastGame: sorted.length ? sorted[sorted.length - 1] : null
    };
  }

  /* ---------------- Export / maintenance ---------------- */

  function snapshot() {
    return { config: getConfig(), summary: summary(), games: getGames() };
  }

  return {
    dir: dir,
    files: { config: configFile, games: gamesFile },
    getConfig: getConfig,
    setConfig: setConfig,
    getGames: getGames,
    addGame: addGame,
    clearGames: clearGames,
    summary: summary,
    snapshot: snapshot
  };
}

/* ------------------------------------------------------------------ */
/* Routes HTTP (appelées par server.js)                                */
/* ------------------------------------------------------------------ */

function attachEventRoutes(app, store, hooks) {
  if (!app || !store) return null;
  const h = hooks || {};

  app.get('/api/event/config', (req, res) => {
    res.json({ ok: true, config: store.getConfig() });
  });

  app.post('/api/event/config', (req, res) => {
    const corps = req.body || {};
    const config = store.setConfig(corps, { source: 'portal' });
    console.log('[AMZ] configuration événement reçue :', config.eventMode, config.turnSeconds + 's');
    res.json({ ok: true, config: config });

    /* AMZ — prévenir l'application : elle se recharge pour prendre en compte
       le mode et la durée (la réponse part d'abord, pour que le portail
       n'attende pas le rechargement). */
    if (typeof h.onConfig === 'function') {
      try {
        h.onConfig(config, corps);
      } catch (err) {
        console.log('[AMZ] rechargement non déclenché :', err && err.message);
      }
    }
  });

  app.get('/api/event/games', (req, res) => {
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 200));
    let games = store.getGames();
    const since = req.query.since ? String(req.query.since) : null;
    if (since) {
      games = games.filter((g) => String(g.endedAt || '') > since);
    }
    res.json({
      ok: true,
      count: games.length,
      games: games.slice(-limit),
      summary: store.summary()
    });
  });

  app.get('/api/event/summary', (req, res) => {
    res.json({ ok: true, summary: store.summary(), config: store.getConfig() });
  });

  app.post('/api/event/game', (req, res) => {
    const game = store.addGame(req.body || {});
    console.log('[AMZ] partie événement enregistrée :', game.id, game.nbPlayers + ' joueur(s)');
    res.json({ ok: true, game: game, summary: store.summary() });
  });

  app.post('/api/event/reset', (req, res) => {
    store.clearGames();
    res.json({ ok: true, summary: store.summary() });
  });

  return store;
}

module.exports = {
  createEventStore: createEventStore,
  attachEventRoutes: attachEventRoutes,
  MAX_GAMES: MAX_GAMES
};
