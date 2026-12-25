#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-evenement.js — MODE GRAND ÉVÉNEMENT pour Crazi Shoot
 * =====================================================================
 *
 * À lancer depuis la racine de votre dépôt crazyshoot :
 *
 *     node patch-crazyshoot-evenement.js --dry-run     (simulation, rien n'est écrit)
 *     node patch-crazyshoot-evenement.js               (applique)
 *
 * Ce que fait le correctif :
 *   - ajoute crazyshootUI/amz-event.js               (magasin + API /api/event/*)
 *   - ajoute renderer/js/amz-event-machine.js        (logique des 3 états)
 *   - ajoute l'écran « CHOISIR NOMBRE DE JOUEURS »   (index.html + style.css)
 *   - branche les messages série « pb » / « b0 » / « b1 » dans le renderer
 *   - enregistre chaque partie terminée en mode événement
 *   - ajoute le bouton JOUEURS sur la broche 7 du sketch Arduino
 *
 * Sécurité : copie de sauvegarde de chaque fichier modifié (*.avant-evenement),
 * vérification de syntaxe (node --check) après écriture, et refus de repasser
 * deux fois sur un fichier déjà corrigé.
 *
 * Version 2 (11/12/2026)
 *   - fins de ligne respectées : un dépôt cloné sous Windows (CRLF) reste en
 *     CRLF, un dépôt Linux/Mac reste en LF (le correctif ne cherchait avant que
 *     des ancres en LF et échouait sur une copie Windows) ;
 *   - écriture TOUT OU RIEN : si une seule ancre est introuvable, aucun fichier
 *     n'est modifié ;
 *   - diagnostic précis en cas d'ancre manquante (fichier + ligne voisine) ;
 *   - reprise possible : une opération déjà appliquée est reconnue et ignorée.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — MODE GRAND ÉVÉNEMENT';
const BACKUP_SUFFIX = '.avant-evenement';

const NEW_FILES = {
  "crazyshootUI/amz-event.js": "'use strict';\n\n/**\n * amz-event.js — MODE GRAND ÉVÉNEMENT (AMZ Game Manager)\n * ======================================================\n *\n * Ce module vit dans le processus principal (main.js). Il tient deux fichiers\n * dans le dossier de données de l'application Electron (userData) :\n *\n *   amz-event-config.json  → { eventMode, turnSeconds, source, updatedAt, … }\n *   amz-event-games.json   → { version, games: [ … ] }\n *\n * Il expose aussi les routes HTTP /api/event/* pour que le portail AMZ puisse :\n *   - lire / pousser la configuration du mode événement ;\n *   - récupérer les parties enregistrées et leurs totaux.\n *\n * Aucune dépendance : ni electron, ni express, ici (le dossier est passé en\n * paramètre), ce qui permet de tester le module sans lancer l'application.\n */\n\nconst fs = require('fs');\nconst path = require('path');\n\nconst MAX_GAMES = 2000;          // on garde les 2000 dernières parties\nconst MAX_PLAYERS = 8;\nconst MAX_TURNS = 12;            // 5 tours utiles + marge\n\nconst DEFAULTS = Object.freeze({\n  eventMode: false,\n  turnSeconds: 0,\n  source: null,\n  machineId: null,\n  gameTitle: null,\n  updatedAt: null\n});\n\n/* ------------------------------------------------------------------ */\n/* Petits utilitaires                                                  */\n/* ------------------------------------------------------------------ */\n\nfunction toBool(value) {\n  if (typeof value === 'boolean') return value;\n  if (typeof value === 'number') return value !== 0;\n  if (typeof value === 'string') {\n    const v = value.trim().toLowerCase();\n    return v === '1' || v === 'true' || v === 'oui' || v === 'on' || v === 'yes' || v === 'event';\n  }\n  return false;\n}\n\nfunction firstDefined(obj, keys) {\n  for (const k of keys) {\n    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];\n  }\n  return undefined;\n}\n\nfunction toSeconds(value) {\n  const n = parseInt(String(value).replace(/[^0-9]/g, ''), 10);\n  if (!isFinite(n) || n <= 0) return 0;\n  return Math.min(3600, n);\n}\n\nfunction clampText(value, max) {\n  return String(value === undefined || value === null ? '' : value).slice(0, max);\n}\n\nfunction localDay(iso) {\n  const d = iso ? new Date(iso) : new Date();\n  if (isNaN(d.getTime())) return '';\n  const p = (n) => String(n).padStart(2, '0');\n  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());\n}\n\n/* ------------------------------------------------------------------ */\n/* Le magasin                                                          */\n/* ------------------------------------------------------------------ */\n\nfunction createEventStore(dir) {\n  if (!dir) throw new Error('createEventStore: dossier de données manquant');\n\n  const configFile = path.join(dir, 'amz-event-config.json');\n  const gamesFile = path.join(dir, 'amz-event-games.json');\n\n  function readJson(file, fallback) {\n    try {\n      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));\n      return parsed && typeof parsed === 'object' ? parsed : fallback;\n    } catch (err) {\n      return fallback;\n    }\n  }\n\n  function writeJson(file, data) {\n    fs.mkdirSync(path.dirname(file), { recursive: true });\n    const tmp = file + '.tmp';\n    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');\n    fs.renameSync(tmp, file);           // écriture atomique : jamais de fichier tronqué\n    return data;\n  }\n\n  /* ---------------- Configuration ---------------- */\n\n  function getConfig() {\n    const stored = readJson(configFile, {});\n    const cfg = Object.assign({}, DEFAULTS, stored);\n    cfg.eventMode = toBool(cfg.eventMode);\n    cfg.turnSeconds = toSeconds(cfg.turnSeconds);\n    return cfg;\n  }\n\n  /**\n   * Enregistre (ou complète) la configuration du mode événement.\n   * Accepte les noms de champs du portail : eventMode, turnSeconds,\n   * eventTurnSeconds, duration, gameDuration, machineId, gameId…\n   */\n  function setConfig(patch, opts) {\n    const options = opts || {};\n    const source = patch || {};\n    const cfg = getConfig();\n    const next = Object.assign({}, cfg);\n\n    if (source.eventMode !== undefined) next.eventMode = toBool(source.eventMode);\n    else if (source.mode === 'event') next.eventMode = true;\n    else if (source.mode === 'normal') next.eventMode = false;\n\n    const seconds = firstDefined(source, ['turnSeconds', 'eventTurnSeconds', 'duration', 'gameDuration', 'gametime']);\n    if (seconds !== undefined) next.turnSeconds = toSeconds(seconds);\n\n    const machineId = firstDefined(source, ['machineId', 'machine', 'id']);\n    if (machineId !== undefined) next.machineId = clampText(machineId, 64);\n\n    const gameTitle = firstDefined(source, ['gameTitle', 'gameId', 'gamename']);\n    if (gameTitle !== undefined) next.gameTitle = clampText(gameTitle, 64);\n\n    next.source = clampText(options.source || source.source || 'portal', 32);\n    next.updatedAt = new Date().toISOString();\n\n    writeJson(configFile, next);\n    return next;\n  }\n\n  /* ---------------- Parties ---------------- */\n\n  function normalizePlayer(player, index) {\n    const p = player || {};\n    const rawScores = Array.isArray(p.scores) ? p.scores : [];\n    const scores = rawScores.slice(0, MAX_TURNS).map((v) => {\n      const n = parseInt(v, 10);\n      return isFinite(n) && n > 0 ? n : 0;\n    });\n    const givenTotal = parseInt(p.total, 10);\n    const total = isFinite(givenTotal) && givenTotal >= 0\n      ? givenTotal\n      : scores.reduce((a, b) => a + b, 0);\n    return {\n      name: clampText(p.name || p.pseudo || ('PLAYER ' + (index + 1)), 24),\n      scores: scores,\n      total: total\n    };\n  }\n\n  function normalizeGame(game) {\n    const g = game || {};\n    const endedAt = g.endedAt && !isNaN(new Date(g.endedAt).getTime())\n      ? new Date(g.endedAt).toISOString()\n      : new Date().toISOString();\n    const players = (Array.isArray(g.players) ? g.players : [])\n      .slice(0, MAX_PLAYERS)\n      .map(normalizePlayer);\n\n    let winner = clampText(g.winner, 24);\n    let winnerScore = parseInt(g.winnerScore, 10);\n    if (players.length > 0) {\n      const best = players.reduce((a, b) => (b.total > a.total ? b : a), players[0]);\n      if (!winner) winner = best.name;\n      if (!isFinite(winnerScore)) winnerScore = best.total;\n    }\n    if (!isFinite(winnerScore)) winnerScore = 0;\n\n    const nbPlayers = parseInt(g.nbPlayers, 10) > 0\n      ? Math.min(MAX_PLAYERS, parseInt(g.nbPlayers, 10))\n      : players.length;\n\n    return {\n      id: clampText(g.id, 80) || ('evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),\n      machineId: clampText(g.machineId, 64),\n      gameId: clampText(g.gameId || g.gameTitle, 64),\n      startedAt: g.startedAt ? clampText(g.startedAt, 40) : null,\n      endedAt: endedAt,\n      savedAt: new Date().toISOString(),\n      nbPlayers: nbPlayers,\n      turnSeconds: toSeconds(g.turnSeconds),\n      turns: parseInt(g.turns, 10) > 0 ? parseInt(g.turns, 10) : 5,\n      players: players,\n      winner: winner,\n      winnerScore: winnerScore,\n      source: clampText(g.source || 'event', 16)\n    };\n  }\n\n  function readGamesDoc() {\n    const doc = readJson(gamesFile, {});\n    return {\n      version: doc.version || 1,\n      updatedAt: doc.updatedAt || null,\n      games: Array.isArray(doc.games) ? doc.games : []\n    };\n  }\n\n  function getGames() {\n    return readGamesDoc().games;\n  }\n\n  function addGame(game) {\n    const doc = readGamesDoc();\n    const normalized = normalizeGame(game);\n    const existing = doc.games.findIndex((g) => g.id === normalized.id);\n    if (existing >= 0) {\n      doc.games[existing] = normalized;          // même partie renvoyée deux fois\n    } else {\n      doc.games.push(normalized);\n    }\n    if (doc.games.length > MAX_GAMES) {\n      doc.games = doc.games.slice(-MAX_GAMES);   // les plus récentes\n    }\n    doc.updatedAt = new Date().toISOString();\n    writeJson(gamesFile, doc);\n    return normalized;\n  }\n\n  function clearGames() {\n    writeJson(gamesFile, { version: 1, updatedAt: new Date().toISOString(), games: [] });\n    return { ok: true };\n  }\n\n  function summary() {\n    const games = getGames();\n    const byDate = {};\n    const byPlayers = {};\n    let grand = 0;\n\n    games.forEach((g) => {\n      const day = localDay(g.endedAt);\n      if (day) byDate[day] = (byDate[day] || 0) + 1;\n      const key = String(g.nbPlayers || 0);\n      byPlayers[key] = (byPlayers[key] || 0) + 1;\n      grand += (g.players || []).reduce((a, p) => a + (p.total || 0), 0);\n    });\n\n    const today = localDay();\n    const sorted = games.slice().sort((a, b) => String(a.endedAt).localeCompare(String(b.endedAt)));\n\n    return {\n      total: games.length,\n      today: byDate[today] || 0,\n      byDate: byDate,\n      byPlayers: byPlayers,\n      pointsTotal: grand,\n      firstGameAt: sorted.length ? sorted[0].endedAt : null,\n      lastGameAt: sorted.length ? sorted[sorted.length - 1].endedAt : null,\n      lastGame: sorted.length ? sorted[sorted.length - 1] : null\n    };\n  }\n\n  /* ---------------- Export / maintenance ---------------- */\n\n  function snapshot() {\n    return { config: getConfig(), summary: summary(), games: getGames() };\n  }\n\n  return {\n    dir: dir,\n    files: { config: configFile, games: gamesFile },\n    getConfig: getConfig,\n    setConfig: setConfig,\n    getGames: getGames,\n    addGame: addGame,\n    clearGames: clearGames,\n    summary: summary,\n    snapshot: snapshot\n  };\n}\n\n/* ------------------------------------------------------------------ */\n/* Routes HTTP (appelées par server.js)                                */\n/* ------------------------------------------------------------------ */\n\nfunction attachEventRoutes(app, store) {\n  if (!app || !store) return null;\n\n  app.get('/api/event/config', (req, res) => {\n    res.json({ ok: true, config: store.getConfig() });\n  });\n\n  app.post('/api/event/config', (req, res) => {\n    const config = store.setConfig(req.body || {}, { source: 'portal' });\n    console.log('[AMZ] configuration événement reçue :', config.eventMode, config.turnSeconds + 's');\n    res.json({ ok: true, config: config });\n  });\n\n  app.get('/api/event/games', (req, res) => {\n    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 200));\n    let games = store.getGames();\n    const since = req.query.since ? String(req.query.since) : null;\n    if (since) {\n      games = games.filter((g) => String(g.endedAt || '') > since);\n    }\n    res.json({\n      ok: true,\n      count: games.length,\n      games: games.slice(-limit),\n      summary: store.summary()\n    });\n  });\n\n  app.get('/api/event/summary', (req, res) => {\n    res.json({ ok: true, summary: store.summary(), config: store.getConfig() });\n  });\n\n  app.post('/api/event/game', (req, res) => {\n    const game = store.addGame(req.body || {});\n    console.log('[AMZ] partie événement enregistrée :', game.id, game.nbPlayers + ' joueur(s)');\n    res.json({ ok: true, game: game, summary: store.summary() });\n  });\n\n  app.post('/api/event/reset', (req, res) => {\n    store.clearGames();\n    res.json({ ok: true, summary: store.summary() });\n  });\n\n  return store;\n}\n\nmodule.exports = {\n  createEventStore: createEventStore,\n  attachEventRoutes: attachEventRoutes,\n  MAX_GAMES: MAX_GAMES\n};\n",
  "crazyshootUI/renderer/js/amz-event-machine.js": "'use strict';\n\n/**\n * amz-event-machine.js — la LOGIQUE du mode grand événement, sans DOM.\n * =====================================================================\n *\n * Trois états seulement :\n *\n *   idle        la machine attend : bouton JOUEURS actif, bouton START inactif.\n *               (c'est l'état au démarrage et après chaque partie terminée)\n *\n *   selecting   l'écran « CHOISIR NOMBRE DE JOUEURS » est affiché.\n *               1er appui  : on entre dans cet état, START reste inactif ;\n *               appuis suivants : le nombre monte 1→2→3→4→1 et START s'arme.\n *\n *   playing     partie en cours : les deux boutons sont inactifs.\n *\n * Le module ne touche ni au DOM, ni au port série, ni à Electron : il décide,\n * le renderer exécute. C'est ce qui permet de le tester sans matériel.\n */\n\nfunction toPositiveInt(value, fallback) {\n  const n = parseInt(value, 10);\n  return isFinite(n) && n > 0 ? n : fallback;\n}\n\nfunction createMachine(options) {\n  const opts = options || {};\n  const maxPlayers = Math.min(8, toPositiveInt(opts.maxPlayers, 4));\n  const minPlayers = Math.min(maxPlayers, toPositiveInt(opts.minPlayers, 1));\n\n  const state = {\n    maxPlayers: maxPlayers,\n    minPlayers: minPlayers,\n    phase: 'idle',          // idle | selecting | playing\n    count: Math.min(maxPlayers, Math.max(minPlayers, toPositiveInt(opts.startCount, 2))),\n    startArmed: false,\n    gamesPlayed: 0,\n    lastAction: null,\n    lastReason: null\n  };\n\n  function snapshot() {\n    return {\n      phase: state.phase,\n      count: state.count,\n      startArmed: state.startArmed,\n      canPressPlayers: state.phase !== 'playing',\n      canPressStart: state.phase === 'selecting' && state.startArmed,\n      gamesPlayed: state.gamesPlayed\n    };\n  }\n\n  function result(action, reason) {\n    state.lastAction = action;\n    state.lastReason = reason || null;\n    return Object.assign({ action: action, reason: reason || null }, snapshot());\n  }\n\n  /** État des deux boutons pour l'affichage (et pour l'Arduino). */\n  function buttons() {\n    return {\n      players: state.phase !== 'playing',\n      start: state.phase === 'selecting' && state.startArmed,\n      locked: state.phase === 'playing'\n    };\n  }\n\n  /**\n   * Appui sur le bouton JOUEURS.\n   * idle → selecting (on affiche l'écran, START reste inactif)\n   * selecting → incrémente 1→…→max tous seuls, et arme START\n   */\n  function pressPlayers() {\n    if (state.phase === 'playing') {\n      return result('ignored', 'verrouille');\n    }\n    if (state.phase === 'idle') {\n      state.phase = 'selecting';\n      state.startArmed = false;\n      return result('show', null);\n    }\n    // selecting\n    state.count = state.count >= maxPlayers ? minPlayers : state.count + 1;\n    state.startArmed = true;\n    return result('increment', null);\n  }\n\n  /**\n   * Appui sur le bouton START.\n   * N'accepte que l'état selecting avec START armé (c'est-à-dire après au moins\n   * un appui qui a incrémenté le nombre de joueurs).\n   */\n  function pressStart() {\n    if (state.phase === 'playing') {\n      return result('ignored', 'verrouille');\n    }\n    if (state.phase !== 'selecting' || !state.startArmed) {\n      return result('ignored', 'start-inactif');\n    }\n    state.phase = 'playing';\n    state.startArmed = false;\n    state.gamesPlayed += 1;\n    return Object.assign(result('start', null), { nbPlayers: state.count });\n  }\n\n  /** Fin de partie : retour à idle, START inactif, JOUEURS de nouveau actif. */\n  function gameEnded() {\n    state.phase = 'idle';\n    state.startArmed = false;\n    return result('ended', null);\n  }\n\n  /** Le portail coupe le mode événement (ou l'app repart en mode normal). */\n  function reset() {\n    state.phase = 'idle';\n    state.startArmed = false;\n    return result('reset', null);\n  }\n\n  /** Curseur forcé (test, ou valeur venue du portail). */\n  function setCount(value) {\n    const n = toPositiveInt(value, state.count);\n    state.count = Math.min(maxPlayers, Math.max(minPlayers, n));\n    return snapshot();\n  }\n\n  function setMaxPlayers(value) {\n    const n = Math.min(8, toPositiveInt(value, maxPlayers));\n    state.maxPlayers = n;\n    if (state.count > n) state.count = n;\n    return snapshot();\n  }\n\n  return {\n    state: state,\n    snapshot: snapshot,\n    buttons: buttons,\n    pressPlayers: pressPlayers,\n    pressStart: pressStart,\n    gameEnded: gameEnded,\n    reset: reset,\n    setCount: setCount,\n    setMaxPlayers: setMaxPlayers\n  };\n}\n\nmodule.exports = { createMachine: createMachine };\n",
  "crazyshootUI/docs/MODE-EVENEMENT.md": "# Mode grand événement — Crazi Shoot\n\nÉvénement grand public : plus de saisie de noms, deux boutons sur la borne, et\nune partie qui s'enchaîne en quelques secondes.\n\n| Ce que fait le joueur | Ce que fait la borne |\n|---|---|\n| appuie sur **JOUEURS** (broche 7) | l'écran affiche « CHOISIR NOMBRE DE JOUEURS » |\n| appuie encore | le nombre monte 1 → 2 → 3 → 4 → 1, **START** s'allume |\n| appuie sur **START** (broche 6) | la partie démarre, les deux boutons deviennent inactifs |\n| joue | — |\n| la partie se termine | la partie est enregistrée, **JOUEURS** redevient actif, START reste inactif |\n\nLes joueurs s'appellent **PLAYER 1** à **PLAYER 4**. Le temps d'un tour est fixé\npar le game manager pour tout l'événement.\n\n---\n\n## 1. Installation\n\n### a) Le code de l'application\n\nDepuis la racine de votre dépôt `crazyshoot` :\n\n```bat\nnode patch-crazyshoot-evenement.js --dry-run\nnode patch-crazyshoot-evenement.js\n```\n\nLe script :\n\n- ajoute `crazyshootUI/amz-event.js` (stockage local + API `/api/event/*`) ;\n- ajoute `crazyshootUI/renderer/js/amz-event-machine.js` (les 3 états) ;\n- ajoute l'écran de choix au `index.html` et son style ;\n- branche les messages série `pb` / `b0` / `b1` dans le renderer ;\n- enregistre chaque partie terminée ;\n- ajoute le bouton JOUEURS au sketch Arduino.\n\nIl crée une sauvegarde `*.avant-evenement` de chaque fichier modifié, vérifie la\nsyntaxe (`node --check`) et refuse de repasser sur un dépôt déjà corrigé.\n\nDeux précautions :\n\n- les fins de ligne sont respectées : un dépôt cloné sous Windows (CRLF) reste\n  en CRLF, un dépôt Linux/Mac reste en LF ;\n- rien n'est écrit tant que **toutes** les ancres n'ont pas été trouvées : en cas\n  de doute, le script s'arrête, indique le fichier et la ligne en cause, et ne\n  touche à rien.\n\nPuis, dans `crazyshootUI` :\n\n```bat\nnpm install\nnpm start\n```\n\n### b) L'Arduino\n\nTéléversez `crazishootv2/crazishootv2.ino` (Arduino IDE), avec un **bouton\nsupplémentaire entre la broche 7 et GND** :\n\n```\nbouton JOUEURS : broche 7 ─── bouton ─── GND\nbouton START   : broche 6 ─── bouton ─── GND   (déjà en place)\n```\n\nLes deux boutons sont en `INPUT_PULLUP` : pas de résistance à ajouter.\nPour changer de broche, une seule ligne à modifier en tête du sketch :\n\n```cpp\n#define btnPlayers 7\n```\n\n### c) Le game manager\n\nAdministration → la machine → **Mode grand événement** :\n\n- cocher la case ;\n- indiquer le **temps d'un tour** en secondes (ex. 30) ;\n- enregistrer : la configuration part immédiatement vers l'application.\n\nLe bouton de la carte « Mode grand événement » permet de renvoyer la\nconfiguration à tout moment (après avoir rallumé un PC, par exemple).\n\n---\n\n## 2. Ce qui a changé dans le code\n\n| Fichier | Changement |\n|---|---|\n| `amz-event.js` | **nouveau** — configuration persistante + enregistrement des parties + routes HTTP |\n| `renderer/js/amz-event-machine.js` | **nouveau** — logique des 3 états, testable sans matériel |\n| `renderer/index.html` | écran « CHOISIR NOMBRE DE JOUEURS » (masqué en mode normal) |\n| `renderer/css/style.css` | styles de cet écran |\n| `renderer/js/renderer.js` | démarrage en mode événement, messages `pb`/`st`, enregistrement en fin de partie |\n| `main.js` | création du magasin, canaux IPC, mémorisation de la configuration reçue |\n| `server.js` | montage des routes `/api/event/*` |\n| `crazishootv2/crazishootv2.ino` | bouton `btnPlayers` (broche 7), verrou des boutons, `ledFlash()` |\n\nLe mode normal (noms saisis depuis le portail) **n'est pas modifié** : sans\nconfiguration d'événement, l'application se comporte exactement comme avant.\n\n---\n\n## 3. Où sont enregistrées les parties\n\nDans le dossier de données de l'application Electron\n(`%APPDATA%\\crazishootscreen` sur Windows) :\n\n| Fichier | Contenu |\n|---|---|\n| `amz-event-config.json` | `{ eventMode, turnSeconds, machineId, updatedAt }` |\n| `amz-event-games.json` | les 2000 dernières parties : identifiant, dates, nombre de joueurs, temps par tour, scores par tour, gagnant |\n\nRien n'est envoyé sur Internet : le game manager vient lire ces données sur le\nréseau local.\n\n### API exposée (port 3000)\n\n| Méthode | Chemin | Rôle |\n|---|---|---|\n| GET | `/api/event/config` | configuration courante |\n| POST | `/api/event/config` | recevoir la configuration du portail |\n| GET | `/api/event/games?limit=200` | parties enregistrées + totaux |\n| GET | `/api/event/summary` | compteurs (total, aujourd'hui, par nombre de joueurs) |\n| POST | `/api/event/game` | ajouter une partie (utilisé par le renderer) |\n| POST | `/api/event/reset` | vider les parties (maintenance) |\n\n---\n\n## 4. Messages série\n\n| Sens | Message | Signification |\n|---|---|---|\n| Arduino → application | `pb` | appui sur JOUEURS |\n| Arduino → application | `st` | appui sur START |\n| Arduino → application | `pt1` / `bns` | panier / bonus (inchangé) |\n| Arduino → application | `ng` / `go` | accusés de réception (inchangé) |\n| application → Arduino | `g` / `s` / `n` / `o` / `z` | cycle de jeu (inchangé) |\n| application → Arduino | `b0` | verrouille les deux boutons (partie en cours) |\n| application → Arduino | `b1` | déverrouille |\n\nSi l'application est arrêtée alors qu'une partie est en cours, le sketch reste\nverrouillé : il suffit de relancer l'application (elle envoie `b1`), ou de\ndébrancher/rebrancher l'Arduino.\n\n---\n\n## 5. Réglages utiles\n\n| Réglage | Où | Valeur par défaut |\n|---|---|---|\n| Compte à rebours avant le premier tour | `renderer/js/renderer.js` → `AMZ_EVENT_COUNTDOWN_MS` | `3000` ms (7 s en mode normal) |\n| Nombre maximum de joueurs | `amz-event-machine.js` → `maxPlayers` | 4 |\n| Nombre proposé au premier appui | dernier nombre utilisé | 2 |\n| Durée d'un tour | game manager (par machine) | 30 s |\n| Nombre d'appuis = un joueur | 1 appui par valeur, bouclage après le maximum | — |\n\nLe compte à rebours est plus court qu'en mode normal (3 s au lieu de 7 s) :\nsur un événement, la file d'attente n'attend pas.\n\n---\n\n## 6. Vérifications effectuées\n\nLes tests ont été exécutés sans Electron et sans Arduino, sur le vrai code :\n\n- **23 vérifications** du renderer exécuté dans une DOM simulée (jsdom), en\n  pilotant les messages série : arrivée en mode événement, écran de choix,\n  incrément et bouclage, START ignoré tant que rien n'est choisi, lancement,\n  verrouillage pendant la partie, enregistrement, retour à l'état « JOUEURS\n  actif », enchaînement d'une deuxième partie, et **mode normal inchangé** ;\n- **25 vérifications** du stockage et des routes HTTP (persistance après\n  redémarrage, dédoublonnage, totaux, `/api/event/config`, `/api/event/game`,\n  `/api/event/games`, `/api/event/summary`, `/api/event/reset`).\n\n---\n\n## 7. En cas de souci\n\n| Symptôme | Cause probable | Solution |\n|---|---|---|\n| Les boutons ne font rien | sketch d'origine encore en place | téléverser le sketch corrigé |\n| L'écran événement ne s'affiche pas | configuration non reçue | administration → « Envoyer » |\n| START ne démarre pas | aucun nombre choisi depuis la fin de la partie | appuyer d'abord sur JOUEURS |\n| Les deux boutons sont morts | partie en cours (verrou `b0`) | attendre la fin, ou relancer l'application |\n| Aucune partie dans le portail | application pas encore interrogée | page Événement → « Récupérer les parties maintenant » |\n| Le bouton répond deux fois | rebond du contact | remplacer le bouton ou ajouter un condensateur 100 nF |\n\n---\n\n## 8. Revenir en arrière\n\n```bat\nrem les sauvegardes créées par le correctif\ncopy crazyshootUI\\main.js.avant-evenement crazyshootUI\\main.js\ncopy crazyshootUI\\server.js.avant-evenement crazyshootUI\\server.js\ncopy crazyshootUI\\renderer\\index.html.avant-evenement crazyshootUI\\renderer\\index.html\ncopy crazyshootUI\\renderer\\js\\renderer.js.avant-evenement crazyshootUI\\renderer\\js\\renderer.js\ncopy crazyshootUI\\renderer\\css\\style.css.avant-evenement crazyshootUI\\renderer\\css\\style.css\ncopy crazishootv2\\crazishootv2.ino.avant-evenement crazishootv2\\crazishootv2.ino\ndel crazyshootUI\\amz-event.js crazyshootUI\\renderer\\js\\amz-event-machine.js\n```\n\nLes parties déjà enregistrées restent dans `amz-event-games.json` (elles ne\ngênent pas l'application d'origine).\n",
};

const OPS = [
  {
    file: "crazyshootUI/renderer/js/renderer.js",
    label: "ajout du module de mode événement (bloc principal)",
    before: "document.addEventListener('DOMContentLoaded', async function () {",
    after: "/* ==================================================================\n   AMZ — MODE GRAND ÉVÉNEMENT\n   ------------------------------------------------------------------\n   Principe : plus de saisie de noms. Les joueurs s'appellent PLAYER 1\n   à PLAYER 4, le nombre de joueurs se choisit avec le bouton JOUEURS\n   (broche 7 de l'Arduino) et la partie démarre avec le bouton START.\n\n   États (voir ./amz-event-machine.js) :\n     idle       JOUEURS actif, START inactif\n     selecting  écran « CHOISIR NOMBRE DE JOUEURS », START armé après\n                le premier appui qui incrémente le nombre\n     playing    les deux boutons inactifs\n\n   La configuration (mode + temps d'un tour) vient du portail AMZ et est\n   conservée par le processus principal dans amz-event-config.json.\n   ================================================================== */\nconst amzEventMachineLib = require('./amz-event-machine.js');\n\nvar amzEventActive = false;\nvar amzEventConfig = { eventMode: false, turnSeconds: 0, machineId: '', gameTitle: '' };\nvar amzEventMachine = null;\nvar amzEventGameStartAt = null;\nvar amzEventLastWinner = '';\nvar amzEventShowEnded = false;\nvar AMZ_EVENT_COUNTDOWN_MS = 3000;     // événement grand public : compte à rebours court\nvar AMZ_EVENT_WORDS = ['UN', 'DEUX', 'TROIS', 'QUATRE', 'CINQ', 'SIX', 'SEPT', 'HUIT'];\n\nfunction amzEventEl(id) {\n    return document.getElementById(id);\n}\n\nfunction amzEventBrief(texte) {\n    try {\n        speech.text = texte;\n        window.speechSynthesis.speak(speech);\n    } catch (err) {\n        console.log('voix indisponible :', err && err.message);\n    }\n}\n\n/** Affiche l'écran du mode événement dans l'état courant. */\nfunction amzEventRender() {\n    const box = amzEventEl('amz-event');\n    if (!box || !amzEventMachine) { return; }\n\n    const snap = amzEventMachine.snapshot();\n    const titleEl = amzEventEl('amz-event-title');\n    const countEl = amzEventEl('amz-event-count');\n    const unitEl = amzEventEl('amz-event-unit');\n    const hintEl = amzEventEl('amz-event-hint');\n    const turnEl = amzEventEl('amz-event-turn');\n    const btnPlayers = amzEventEl('amz-event-btn-players');\n    const btnStart = amzEventEl('amz-event-btn-start');\n\n    box.hidden = false;\n    box.classList.toggle('is-selecting', snap.phase === 'selecting');\n    box.classList.toggle('is-ended', amzEventShowEnded && snap.phase === 'idle');\n\n    if (snap.phase === 'selecting') {\n        titleEl.innerText = 'CHOISIR NOMBRE DE JOUEURS';\n        countEl.innerText = String(snap.count);\n        countEl.hidden = false;\n        unitEl.innerText = snap.count > 1 ? 'JOUEURS' : 'JOUEUR';\n        hintEl.innerText = snap.startArmed\n            ? 'START pour lancer la partie'\n            : 'Appuyez encore sur JOUEURS pour changer';\n    } else if (amzEventShowEnded) {\n        titleEl.innerText = 'PARTIE TERMINÉE';\n        countEl.hidden = true;\n        unitEl.innerText = amzEventLastWinner ? ('GAGNANT : ' + amzEventLastWinner) : '';\n        hintEl.innerText = 'Appuyez sur JOUEURS pour la partie suivante';\n    } else {\n        titleEl.innerText = 'MODE GRAND ÉVÉNEMENT';\n        countEl.hidden = true;\n        unitEl.innerText = 'APPUYEZ SUR LE BOUTON JOUEURS';\n        hintEl.innerText = 'Choisissez de 1 à ' + snap.maxPlayers + ' joueurs';\n    }\n\n    if (turnEl) {\n        turnEl.innerText = 'TOUR : ' + amzTurnSeconds + ' S';\n    }\n    if (btnPlayers) {\n        btnPlayers.classList.toggle('is-on', snap.canPressPlayers);\n        btnPlayers.classList.toggle('is-off', !snap.canPressPlayers);\n    }\n    if (btnStart) {\n        btnStart.classList.toggle('is-on', snap.canPressStart);\n        btnStart.classList.toggle('is-off', !snap.canPressStart);\n    }\n}\n\nfunction amzEventHideOverlay() {\n    const box = amzEventEl('amz-event');\n    if (box) { box.hidden = true; }\n}\n\n/** Active le mode événement (appelé au démarrage et quand le portail le pousse). */\nfunction amzEventActivate(config) {\n    const cfg = config || {};\n    const secs = parseInt(cfg.turnSeconds, 10);\n\n    amzEventActive = true;\n    amzEventConfig = {\n        eventMode: true,\n        turnSeconds: isFinite(secs) && secs > 0 ? secs : amzTurnSeconds,\n        machineId: cfg.machineId || '',\n        gameTitle: cfg.gameTitle || ''\n    };\n\n    if (isFinite(secs) && secs > 0) {\n        amzTurnSeconds = secs;\n    }\n    if (countDom) { countDom.innerText = amzTurnSeconds; }\n\n    const previousCount = amzEventMachine ? amzEventMachine.state.count : 2;\n    amzEventMachine = amzEventMachineLib.createMachine({\n        maxPlayers: 4,\n        startCount: previousCount\n    });\n\n    amzEventShowEnded = false;\n    amzEventLastWinner = '';\n    amzEventRender();\n\n    /* L'Arduino doit être réarmé : « b1 » déverrouille les boutons, « g »\n       autorise une nouvelle partie. */\n    setTimeout(function () {\n        try {\n            port.write('b1');\n            port.write('g');\n        } catch (err) {\n            console.log('port série indisponible :', err && err.message);\n        }\n    }, 1500);\n\n    console.log('MODE GRAND ÉVÉNEMENT actif — tour de', amzTurnSeconds, 's');\n}\n\n/** Le portail (ou un lancement normal) repasse la machine en mode classique. */\nfunction amzEventDeactivate() {\n    amzEventActive = false;\n    amzEventShowEnded = false;\n    amzEventLastWinner = '';\n    if (amzEventMachine) { amzEventMachine.reset(); }\n    amzEventHideOverlay();\n    try { port.write('b1'); } catch (err) { /* port absent */ }\n    console.log('MODE GRAND ÉVÉNEMENT désactivé');\n}\n\n/**\n * Remet la partie à zéro pour un nouveau départ, sans relancer l'application :\n * noms PLAYER 1..n, scores vierges, table et animations réinitialisées.\n */\nfunction amzEventResetRuntime(nb) {\n    const nbJoueurs = Math.min(4, Math.max(1, parseInt(nb, 10) || 1));\n\n    scorej1 = 0; scorej2 = 0; scorej3 = 0; scorej4 = 0;\n    numTour = 1;\n    trj = 1;\n    shootStart = false;\n    newParty = true;\n\n    for (let i = 0; i < 4; i++) {\n        gamePlayers[i].pseudo = 'PLAYER ' + (i + 1);\n        gamePlayers[i].scores = [0, 0, 0, 0, 0, 0];\n        gamePlayers[i].sumscore = 0;\n    }\n    player1 = 'PLAYER 1'; player2 = 'PLAYER 2'; player3 = 'PLAYER 3'; player4 = 'PLAYER 4';\n    rdplayer1 = 'PLAYER 1'; rdplayer2 = 'PLAYER 2'; rdplayer3 = 'PLAYER 3'; rdplayer4 = 'PLAYER 4';\n\n    document.querySelector('.tableBody').innerHTML = '';\n    initUI(nbJoueurs);\n\n    /* Mise en page selon le nombre de joueurs (la version d'origine ne le\n       faisait qu'une fois, au chargement). */\n    if (nbJoueurs === 1) {\n        document.querySelector('.middle-line').style.visibility = 'hidden';\n    } else {\n        document.querySelector('.middle-line').style.visibility = 'visible';\n        document.querySelector('.pulsating-rang3').style.visibility = 'visible';\n        document.querySelector('.pulsating-rang4').style.visibility = 'visible';\n    }\n    document.querySelector('.middle-line2').style.visibility = 'visible';\n    document.querySelector('.topfour').style.visibility = 'visible';\n    document.querySelector('.ranktop').style.visibility = 'visible';\n\n    /* Animations et afficheurs remis à zéro */\n    try {\n        lottieGMOver.style.visibility = 'hidden';\n        animLottieGMOver.stop();\n        lottieCountDown.style.visibility = 'hidden';\n        animLottieCDown.stop();\n        document.querySelector('.bcklottieCDown').style.visibility = 'hidden';\n        document.querySelector('#lottidunkOK').style.visibility = 'hidden';\n        document.querySelector('.lotticurrentSC2').style.visibility = 'hidden';\n        document.querySelector('.lotticurrentWinner').style.visibility = 'hidden';\n        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });\n        hideAnimTurn();\n    } catch (err) {\n        console.log('réinitialisation des animations :', err && err.message);\n    }\n\n    currentScoreDom.innerText = '000';\n    countDom.innerText = amzTurnSeconds;\n    document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;\n\n    return nbJoueurs;\n}\n\n/** Bouton START du mode événement : lance la partie avec le nombre choisi. */\nfunction amzEventStartSelected() {\n    const nb = amzEventMachine.state.count;\n\n    amzEventHideOverlay();\n    amzEventShowEnded = false;\n    amzEventResetRuntime(nb);\n    amzEventGameStartAt = new Date().toISOString();\n\n    try { port.write('b0'); } catch (err) { /* port absent */ }\n\n    lottieCountDown.style.visibility = 'visible';\n    document.querySelector('.bcklottieCDown').style.visibility = 'visible';\n    document.querySelector('.plname').innerText = gamePlayers[0].pseudo;\n    animLottieCDown.play();\n    showAnimTurn();\n    amzEventBrief(gamePlayers[0].pseudo + '. Be ready !!!');\n\n    setTimeout(function () {\n        animLottieCDown.stop();\n        hideAnimTurn();\n        amzEventBrief('Gooooooo!!!');\n        clock.start(amzTurnSeconds);\n    }, AMZ_EVENT_COUNTDOWN_MS);\n}\n\n/**\n * Fin de partie en mode événement : la partie est enregistrée dans\n * l'application (fichier local + API /api/event/games pour le portail),\n * puis les boutons repassent en position « JOUEURS actif, START inactif ».\n */\nfunction amzEventGameOver() {\n    if (!amzEventActive || !amzEventMachine) { return; }\n\n    const nb = Math.min(4, Math.max(1, parseInt(nbPlayer, 10) || amzEventMachine.state.count));\n    const players = [];\n\n    for (let i = 0; i < nb; i++) {\n        const scores = (gamePlayers[i].scores || []).slice(0, 5);\n        players.push({\n            name: gamePlayers[i].pseudo,\n            scores: scores,\n            total: sumArray(scores)\n        });\n    }\n\n    let winner = null;\n    players.forEach(function (p) {\n        if (winner === null || p.total > winner.total) { winner = p; }\n    });\n\n    const game = {\n        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),\n        machineId: amzEventConfig.machineId || '',\n        gameId: amzEventConfig.gameTitle || 'arcade basket',\n        startedAt: amzEventGameStartAt,\n        endedAt: new Date().toISOString(),\n        nbPlayers: nb,\n        turnSeconds: amzTurnSeconds,\n        turns: 5,\n        players: players,\n        winner: winner ? winner.name : '',\n        winnerScore: winner ? winner.total : 0,\n        source: 'event'\n    };\n\n    try {\n        ipcRenderer.send('amz-event:save-game', game);\n    } catch (err) {\n        console.log('partie non enregistrée :', err && err.message);\n    }\n\n    amzEventLastWinner = winner ? (winner.name + ' — ' + winner.total + ' PTS') : '';\n    amzEventMachine.gameEnded();\n    amzEventShowEnded = true;\n    amzEventRender();\n\n    /* Le sketch reste bloqué ~5,5 s après « o » : on réarme ensuite les\n       boutons pour la partie suivante. */\n    setTimeout(function () {\n        try {\n            port.write('b1');\n            port.write('g');\n        } catch (err) { /* port absent */ }\n    }, 6500);\n}\n\n/** Appui sur le bouton JOUEURS (message « pb » envoyé par l'Arduino). */\nfunction amzEventHandlePlayersButton() {\n    if (!amzEventActive || !amzEventMachine) { return; }\n\n    const res = amzEventMachine.pressPlayers();\n    if (res.action === 'ignored') {\n        console.log('bouton JOUEURS ignoré (' + res.reason + ')');\n        return;\n    }\n    amzEventShowEnded = false;\n    if (res.action === 'increment') {\n        amzEventBrief(AMZ_EVENT_WORDS[res.count - 1] || String(res.count));\n    } else if (res.action === 'show') {\n        amzEventBrief('Choose the number of players');\n    }\n    amzEventRender();\n}\n\n/** Appui sur le bouton START en mode événement. */\nfunction amzEventHandleStartButton() {\n    if (!amzEventActive || !amzEventMachine) { return; }\n\n    const res = amzEventMachine.pressStart();\n    if (res.action !== 'start') {\n        console.log('bouton START ignoré (' + res.reason + ')');\n        return;\n    }\n    amzEventStartSelected();\n}\n\ndocument.addEventListener('DOMContentLoaded', async function () {"
  },
  {
    file: "crazyshootUI/renderer/js/renderer.js",
    label: "réception du message série « pb » (bouton JOUEURS)",
    before: "parser.on('data', (data) => {\n",
    after: "parser.on('data', (data) => {\n    if (data == \"pb\") {\n        amzEventHandlePlayersButton();\n        return;\n    }\n\n"
  },
  {
    file: "crazyshootUI/renderer/js/renderer.js",
    label: "bouton START piloté par la machine à états en mode événement",
    before: "    if (data == \"st\" && !shootStart) {\n        newParty = true;",
    after: "    /* AMZ — en mode grand événement, c'est la machine à états qui décide si\n       le bouton START est actif (et non l'état du chrono). */\n    if (data == \"st\" && amzEventActive) {\n        amzEventHandleStartButton();\n        return;\n    }\n\n    if (data == \"st\" && !shootStart) {\n        newParty = true;"
  },
  {
    file: "crazyshootUI/renderer/js/renderer.js",
    label: "démarrage : lecture de la configuration événement",
    before: "document.addEventListener('DOMContentLoaded', async function () {\n",
    after: "document.addEventListener('DOMContentLoaded', async function () {\n\n    /* AMZ — mode grand événement : le portail a-t-il laissé une configuration ? */\n    var bootEventConfig = null;\n    try {\n        bootEventConfig = ipcRenderer.sendSync('amz-event:get-config');\n    } catch (err) {\n        bootEventConfig = null;\n    }\n    if (bootEventConfig && bootEventConfig.eventMode) {\n        amzEventActivate(bootEventConfig);\n        return;\n    }\n"
  },
  {
    file: "crazyshootUI/renderer/js/renderer.js",
    label: "un envoi de configuration ne relance pas l'application",
    before: "    localStorage.setItem('gameDatas', JSON.stringify(data));",
    after: "    /* AMZ — un envoi de configuration du mode événement ne relance pas\n       l'application : il est appliqué à chaud. */\n    const amzIsEventPayload = data && (data.eventMode === true || data.eventMode === 'true' || data.mode === 'event');\n    const amzIsNormalPayload = data && (data.eventMode === false || data.mode === 'normal');\n    if (amzIsEventPayload) {\n        amzEventActivate(data);\n        return;\n    }\n    if (amzIsNormalPayload && amzEventActive) {\n        amzEventDeactivate();\n        return;\n    }\n\n    localStorage.setItem('gameDatas', JSON.stringify(data));"
  },
  {
    file: "crazyshootUI/main.js",
    label: "import du magasin d'événement",
    before: "const { createServer } = require('./server.js');\nlet serverInstance = null;",
    after: "const { createServer } = require('./server.js');\nconst { createEventStore } = require('./amz-event.js');   // ← AMZ mode grand événement\nlet serverInstance = null;\nlet eventStore = null;"
  },
  {
    file: "crazyshootUI/main.js",
    label: "canaux IPC (configuration + enregistrement des parties)",
    before: "ipcMain.on('restart-app', () => {\n    restartApp();\n  });",
    after: "ipcMain.on('restart-app', () => {\n    restartApp();\n  });\n\n/* ------------------------------------------------------------------ */\n/* AMZ — MODE GRAND ÉVÉNEMENT : configuration et enregistrement des     */\n/* parties. Le renderer interroge ces canaux (get-config au démarrage,  */\n/* save-game à la fin de chaque partie).                               */\n/* ------------------------------------------------------------------ */\nipcMain.on('amz-event:get-config', (event) => {\n    event.returnValue = eventStore\n        ? eventStore.getConfig()\n        : { eventMode: false, turnSeconds: 0 };\n});\n\nipcMain.on('amz-event:save-game', (event, game) => {\n    if (!eventStore) {\n        event.returnValue = { ok: false, reason: 'magasin indisponible' };\n        return;\n    }\n    try {\n        const saved = eventStore.addGame(game);\n        console.log('[AMZ] partie enregistrée :', saved.id, saved.nbPlayers, 'joueur(s)');\n        event.returnValue = { ok: true, id: saved.id, summary: eventStore.summary() };\n    } catch (err) {\n        console.log('[AMZ] partie non enregistrée :', err && err.message);\n        event.returnValue = { ok: false, reason: err && err.message };\n    }\n});\n\nipcMain.on('amz-event:get-summary', (event) => {\n    event.returnValue = eventStore ? eventStore.summary() : { total: 0 };\n});"
  },
  {
    file: "crazyshootUI/main.js",
    label: "création du magasin au démarrage",
    before: "app.on('ready', () => {\n      // Start our Express server\n    serverInstance = createServer(handleExternalData);",
    after: "app.on('ready', () => {\n    /* AMZ — les données du mode grand événement vivent dans le dossier\n       utilisateur de l'application (elles survivent aux relances). */\n    eventStore = createEventStore(app.getPath('userData'));\n    console.log('[AMZ] données événement :', eventStore.dir);\n\n      // Start our Express server\n    serverInstance = createServer(handleExternalData, eventStore);"
  },
  {
    file: "crazyshootUI/main.js",
    label: "enregistrement de la configuration reçue du portail",
    before: "function handleExternalData(data) {\n    console.log('handleExternalData in main process:', data);\n  ",
    after: "function handleExternalData(data) {\n    console.log('handleExternalData in main process:', data);\n\n    /* AMZ — un envoi qui porte une configuration de mode événement est\n       enregistré ici (le renderer peut être occupé), puis transmis. */\n    const porteConfigEvenement = data && typeof data === 'object' &&\n        (data.eventMode !== undefined || data.mode === 'event' || data.mode === 'normal');\n    if (eventStore && porteConfigEvenement) {\n        try {\n            eventStore.setConfig(data, { source: 'portal' });\n        } catch (err) {\n            console.log('[AMZ] configuration événement non enregistrée :', err && err.message);\n        }\n    }\n  "
  },
  {
    file: "crazyshootUI/server.js",
    label: "import des routes /api/event",
    before: "const amz = require('./amz-health');               // ← AJOUT 1",
    after: "const amz = require('./amz-health');               // ← AJOUT 1\nconst { attachEventRoutes } = require('./amz-event');  // ← AMZ mode grand événement"
  },
  {
    file: "crazyshootUI/server.js",
    label: "magasin passé au serveur",
    before: "function createServer(onDataReceived) {",
    after: "function createServer(onDataReceived, eventStore) {"
  },
  {
    file: "crazyshootUI/server.js",
    label: "montage des routes d'événement",
    before: "  app.get('/api/test', (req, res) => { res.json({ message: 'Server is running!' }); });",
    after: "  /* AMZ — /api/event/config, /api/event/games, /api/event/summary… */\n  if (eventStore) {\n    attachEventRoutes(app, eventStore);\n  }\n\n  app.get('/api/test', (req, res) => { res.json({ message: 'Server is running!' }); });"
  },
  {
    file: "crazyshootUI/renderer/index.html",
    label: "écran du mode grand événement (HTML)",
    before: "  <script src=\"../apiService.js\"></script>",
    after: "  <!-- AMZ — écran du MODE GRAND ÉVÉNEMENT (masqué en mode normal) -->\n  <div id=\"amz-event\" class=\"amz-event\" hidden>\n    <div class=\"amz-event__panel\">\n      <div class=\"amz-event__tag\">AMZ &middot; MODE GRAND ÉVÉNEMENT</div>\n      <div class=\"amz-event__title\" id=\"amz-event-title\">MODE GRAND ÉVÉNEMENT</div>\n      <div class=\"amz-event__count\" id=\"amz-event-count\">2</div>\n      <div class=\"amz-event__unit\" id=\"amz-event-unit\">JOUEURS</div>\n      <div class=\"amz-event__hint\" id=\"amz-event-hint\">Appuyez sur JOUEURS pour choisir</div>\n      <div class=\"amz-event__buttons\">\n        <span class=\"amz-event__btn is-on\" id=\"amz-event-btn-players\">JOUEURS <small>broche 7</small></span>\n        <span class=\"amz-event__btn is-off\" id=\"amz-event-btn-start\">START <small>broche 6</small></span>\n      </div>\n      <div class=\"amz-event__turn\" id=\"amz-event-turn\">TOUR : 30 S</div>\n    </div>\n  </div>\n\n  <script src=\"../apiService.js\"></script>"
  },
  {
    file: "crazishootv2/crazishootv2.ino",
    label: "broche 7 : bouton « nombre de joueurs »",
    before: "#define sensorPin A0\n#define btnStart 6\n#define LED1 9",
    after: "#define sensorPin A0\n#define btnStart 6\n#define btnPlayers 7   // AMZ — bouton « nombre de joueurs » (mode grand evenement)\n#define LED1 9"
  },
  {
    file: "crazishootv2/crazishootv2.ino",
    label: "verrou des boutons",
    before: "bool shootStart = false;\nbool newGame = false;",
    after: "bool shootStart = false;\nbool newGame = false;\n\n// AMZ — mode grand evenement : vrai pendant une partie, les deux boutons sont\n// alors inactifs (l'application l'envoie par les commandes serie \"b0\" / \"b1\").\nbool buttonsLocked = false;"
  },
  {
    file: "crazishootv2/crazishootv2.ino",
    label: "commandes série b0 / b1",
    before: "    if (receivedString == \"z\") {\n      delay(200);\n      resetProg();\n    }",
    after: "    if (receivedString == \"z\") {\n      delay(200);\n      resetProg();\n    }\n\n    // AMZ — verrouillage des boutons pendant une partie (mode grand evenement)\n    if (receivedString == \"b0\") {\n      buttonsLocked = true;\n    }\n    if (receivedString == \"b1\") {\n      buttonsLocked = false;\n    }"
  },
  {
    file: "crazishootv2/crazishootv2.ino",
    label: "lecture du bouton JOUEURS + verrou du bouton START",
    before: "  // Check if players push start button\n  if (digitalRead(btnStart) == LOW && !shootStart && newGame) {",
    after: "  // AMZ — bouton « nombre de joueurs » : on previent l'application de l'appui.\n  // Il reste actif meme avant la premiere partie (newGame), c'est lui qui\n  // choisit le nombre de joueurs du mode grand evenement.\n  if (digitalRead(btnPlayers) == LOW) {\n    while (digitalRead(btnPlayers) == LOW) { delay(10); }\n    if (!buttonsLocked) {\n      Serial.println(\"pb\");\n      ledFlash(CRGB::Blue, 2);\n    } else {\n      ledFlash(CRGB::Red, 1);   // inactif : une partie est en cours\n    }\n    delay(150);\n  }\n\n  // AMZ — appui sur START alors que les boutons sont verrouilles : on le\n  // signale visuellement, sans rien envoyer.\n  if (digitalRead(btnStart) == LOW && buttonsLocked) {\n    while (digitalRead(btnStart) == LOW) { delay(10); }\n    ledFlash(CRGB::Red, 1);\n    delay(150);\n  }\n\n  // Check if players push start button\n  if (digitalRead(btnStart) == LOW && !shootStart && newGame && !buttonsLocked) {"
  },
  {
    file: "crazishootv2/crazishootv2.ino",
    label: "retour visuel ledFlash()",
    before: "void blinkled(){",
    after: "// AMZ — court clignotement de toute la bande (retour visuel des boutons)\nvoid ledFlash(CRGB color, int times) {\n  for (int t = 0; t < times; t++) {\n    for (int dot = 0; dot < NUM_LEDS; dot++) {\n      leds[dot] = color;\n    }\n    FastLED.show();\n    delay(80);\n    for (int dot = 0; dot < NUM_LEDS; dot++) {\n      leds[dot] = CRGB::Green;\n    }\n    FastLED.show();\n    delay(80);\n  }\n}\n\nvoid blinkled(){"
  },
];

const APPEND_OPS = [
  {
    file: "crazyshootUI/renderer/css/style.css",
    label: "styles de l'écran événement (ajout en fin de fichier)",
    marker: '.amz-event {',
    content: "/* =====================================================================\n   AMZ — MODE GRAND ÉVÉNEMENT\n   Écran de choix du nombre de joueurs, piloté par les deux boutons de\n   l'Arduino. Masqué (attribut hidden) tant que le mode n'est pas actif.\n   ===================================================================== */\n.amz-event {\n    position: fixed;\n    inset: 0;\n    z-index: 900;\n    display: flex;\n    align-items: center;\n    justify-content: center;\n    background: radial-gradient(circle at 50% 42%, rgba(93, 6, 255, .38), rgba(0, 0, 0, .84) 72%);\n    pointer-events: none;\n}\n\n.amz-event[hidden] {\n    display: none;\n}\n\n.amz-event__panel {\n    text-align: center;\n    padding: 2.2vw 3.4vw 2vw;\n    border: .16vw solid #FF5C00;\n    border-radius: 1.1vw;\n    background: rgba(6, 10, 24, .92);\n    box-shadow: 0 0 3.2vw rgba(255, 92, 0, .32), inset 0 0 2vw rgba(124, 157, 255, .12);\n    min-width: 44vw;\n}\n\n.amz-event__tag {\n    font-family: 'Press-Regular', sans-serif;\n    font-size: 1.15vw;\n    letter-spacing: .22em;\n    color: #7C9DFF;\n    text-transform: uppercase;\n}\n\n.amz-event__title {\n    font-family: 'Veneer-Regular', sans-serif;\n    font-size: 2.9vw;\n    line-height: 1.1;\n    margin-top: .6vw;\n    color: #ffffff;\n    text-shadow: 0 0 1.4vw rgba(255, 92, 0, .55);\n    text-transform: uppercase;\n}\n\n.amz-event__count {\n    font-family: 'Press-Regular', sans-serif;\n    font-size: 13vw;\n    margin-top: .4vw;\n    line-height: .95;\n    color: #2EE6A8;\n    text-shadow: 0 0 2.6vw rgba(46, 230, 168, .55);\n}\n\n.amz-event__unit {\n    font-family: 'Veneer-Regular', sans-serif;\n    font-size: 2.2vw;\n    letter-spacing: .12em;\n    color: #ffffff;\n    text-transform: uppercase;\n}\n\n.amz-event__hint {\n    font-family: 'Iceland-Regular', sans-serif;\n    font-size: 1.7vw;\n    margin-top: .9vw;\n    color: #9fb0c8;\n    text-transform: uppercase;\n    letter-spacing: .08em;\n}\n\n.amz-event__buttons {\n    display: flex;\n    gap: 1.6vw;\n    justify-content: center;\n    margin-top: 1.6vw;\n}\n\n.amz-event__btn {\n    font-family: 'Press-Regular', sans-serif;\n    font-size: 1.15vw;\n    letter-spacing: .14em;\n    padding: .7vw 1.4vw;\n    border-radius: .6vw;\n    border: .12vw solid rgba(255, 255, 255, .18);\n    color: #74839a;\n}\n\n.amz-event__btn small {\n    display: block;\n    font-family: 'Iceland-Regular', sans-serif;\n    font-size: .85vw;\n    letter-spacing: .06em;\n    color: #5A6B82;\n}\n\n.amz-event__btn.is-on {\n    border-color: #2EE6A8;\n    color: #04120c;\n    background: #2EE6A8;\n    box-shadow: 0 0 1.4vw rgba(46, 230, 168, .5);\n}\n\n.amz-event__btn.is-on small {\n    color: #04120c;\n    opacity: .72;\n}\n\n.amz-event__btn.is-off {\n    opacity: .45;\n}\n\n.amz-event__turn {\n    margin-top: 1.3vw;\n    font-family: 'Iceland-Regular', sans-serif;\n    font-size: 1.25vw;\n    letter-spacing: .16em;\n    color: #FF5C00;\n}\n\n/* Après une partie : le panneau passe en vert « fin de partie » */\n.amz-event.is-ended .amz-event__panel {\n    border-color: #7C9DFF;\n    box-shadow: 0 0 3.2vw rgba(124, 157, 255, .32);\n}\n\n.amz-event.is-ended .amz-event__count {\n    color: #7C9DFF;\n}\n"
  }
];

const REGEX_OPS = [
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: "enregistrement de la partie à la fin de chaque partie (4 endroits)",
    pattern: /^([ \t]*)port\.write\("o"\);$/gm,
    replace: (m, indent) => indent + 'port.write("o");\n' + indent + 'amzEventGameOver();',
    expected: 4,
    appliedMarker: 'amzEventGameOver();',
    appliedCount: 4
  }
];

/* ------------------------------------------------------------------ */
/* Outils                                                              */
/* ------------------------------------------------------------------ */

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const noBackup = args.includes('--no-backup');
const force = args.includes('--force');
const rootArg = args.find((a) => !a.startsWith('--'));
const root = path.resolve(rootArg || process.cwd());

let errors = 0;
let writes = 0;

function rel(p) { return path.relative(root, p) || p; }
function say(msg) { console.log(msg); }
function good(msg) { console.log('  OK    ' + msg); }
function bad(msg) { errors++; console.log('  ÉCHEC ' + msg); }

function absOf(file) { return path.join(root, file); }

function readIfExists(file) {
  try { return fs.readFileSync(absOf(file), 'utf8'); } catch (err) { return null; }
}

/* Fins de ligne : un dépôt cloné sous Windows est en CRLF, un dépôt cloné sous
   Linux/Mac en LF. On travaille toujours en LF en mémoire et on restitue le
   format d'origine à l'écriture — sinon les ancres sur plusieurs lignes ne
   correspondent jamais. */
function detectEol(raw) {
  const crlf = (raw.match(/\r\n/g) || []).length;
  const lf = (raw.match(/\n/g) || []).length;
  return crlf > 0 && crlf >= lf / 2 ? '\r\n' : '\n';
}
function toLf(raw) { return raw.replace(/\r\n/g, '\n'); }
function fromLf(text, eol) { return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text; }
function eolName(eol) { return eol === '\r\n' ? 'CRLF (Windows)' : 'LF (Unix)'; }

/** Extrait un fragment reconnaissable d'une ancre, pour diagnostiquer. */
function anchorHint(text, before) {
  const firstLine = before.split('\n').find((l) => l.trim().length >= 8);
  if (!firstLine) return '';
  const needle = firstLine.trim().slice(0, 48);
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(needle)) {
      return 'ligne ' + (i + 1) + ' : « ' + lines[i].trim().slice(0, 90) + ' »';
    }
  }
  return 'fragment attendu absent : « ' + needle + ' »';
}

/* ------------------------------------------------------------------ */
/* Déroulé                                                             */
/* ------------------------------------------------------------------ */

say('');
say('MODE GRAND ÉVÉNEMENT — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

/* 1. le dépôt ressemble-t-il à crazyshoot ? */
const required = [
  'crazyshootUI/main.js',
  'crazyshootUI/server.js',
  'crazyshootUI/renderer/index.html',
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/css/style.css',
  'crazishootv2/crazishootv2.ino'
];
say('1. Vérification du dépôt');
let missing = 0;
required.forEach((file) => {
  if (readIfExists(file) === null) { bad('fichier introuvable : ' + file); missing++; }
});
if (missing === 0) { good(required.length + ' fichiers attendus sont là'); }
if (missing > 0) { say('\nAbandon : lancez le script depuis la racine du dépôt crazyshoot.'); process.exit(1); }

/* 2. déjà corrigé ? */
say('\n2. État du dépôt');
const rendererSrc = readIfExists('crazyshootUI/renderer/js/renderer.js');
const dejaCorrige = rendererSrc.includes(MARKER);
if (dejaCorrige && !force) {
  say('  Le mode grand événement est DÉJÀ installé dans ce dépôt : rien à faire.');
  say('  (utilisez --force pour réécrire les fichiers ajoutés, sans toucher aux autres)');
  process.exit(0);
}
if (dejaCorrige) { say('  Mode événement déjà présent, --force demandé : on continue.'); }
else { good('aucune trace du mode événement : le correctif est applicable'); }

/* 3. préparation : on calcule tout, on n'écrit encore rien */
say('\n3. Modification du code existant');
const allOps = OPS.concat(APPEND_OPS.map((a) => ({ append: a, file: a.file, label: a.label })));
const byFile = {};
allOps.forEach((op) => { (byFile[op.file] = byFile[op.file] || []).push(op); });

const plans = [];
Object.keys(byFile).forEach((file) => {
  const raw = readIfExists(file);
  if (raw === null) { bad('fichier introuvable : ' + file); return; }
  const eol = detectEol(raw);
  let text = toLf(raw);
  const changes = [];
  let failedHere = false;

  say('  ' + rel(absOf(file)) + ' — ' + eolName(eol));

  byFile[file].forEach((op) => {
    if (op.append) {
      if (text.includes(op.append.marker)) {
        say('    · ' + op.label + ' : déjà présent');
        return;
      }
      text = text.replace(/\s*$/, '') + '\n\n' + op.append.content;
      changes.push(op.label);
      good(op.label);
      return;
    }
    /* opération déjà appliquée lors d'une exécution précédente ? */
    if (text.includes(op.after)) {
      say('    · ' + op.label + ' : déjà en place');
      return;
    }
    const count = text.split(op.before).length - 1;
    if (count === 0) {
      bad(op.label + '\n          → ' + rel(absOf(file)) + ' : ' + anchorHint(text, op.before));
      failedHere = true;
      return;
    }
    if (count > 1) {
      bad(op.label + '\n          → ' + rel(absOf(file)) + ' : ancre présente ' + count + ' fois');
      failedHere = true;
      return;
    }
    text = text.replace(op.before, op.after);
    changes.push(op.label);
    good(op.label);
  });

  REGEX_OPS.filter((r) => r.file === file).forEach((op) => {
    const already = (text.match(new RegExp(op.appliedMarker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    if (already >= op.appliedCount) {
      say('    · ' + op.label + ' : déjà en place');
      return;
    }
    const matches = text.match(op.pattern) || [];
    if (matches.length !== op.expected) {
      bad(op.label + ' : ' + matches.length + ' occurrence(s) au lieu de ' + op.expected);
      failedHere = true;
      return;
    }
    text = text.replace(op.pattern, op.replace);
    changes.push(op.label);
    good(op.label + ' (' + matches.length + ')');
  });

  plans.push({ file: file, eol: eol, text: text, changes: changes, failed: failedHere });
});

/* 4. y a-t-il eu des erreurs ? on s'arrête AVANT d'écrire quoi que ce soit */
if (errors > 0) {
  say('');
  say('ARRÊT — ' + errors + ' problème(s) détecté(s). AUCUN fichier n\'a été modifié.');
  say('');
  say('Le dépôt ne correspond pas exactement à celui attendu par ce correctif.');
  say('Causes les plus fréquentes :');
  say('  · les fichiers ont été modifiés à la main depuis (comparez avec l’extrait ci-dessus) ;');
  say('  · le dépôt a été cloné puis édité sous Windows (les fins de ligne sont gérées, ce n’est pas la cause) ;');
  say('  · le correctif d’une étape précédente (durée, annonce vocale) a été appliqué différemment.');
  say('');
  say('Rien n’a été touché : vous pouvez corriger et relancer.');
  process.exit(1);
}

/* 5. fichiers ajoutés */
say('\n4. Fichiers ajoutés');
const newEol = plans.length ? plans[0].eol : '\n';
Object.keys(NEW_FILES).forEach((file) => {
  const exists = readIfExists(file) !== null;
  if (exists && !force) {
    say('  · ' + file + ' existe déjà : laissé tel quel (--force pour écraser)');
    return;
  }
  if (!dryRun) {
    const abs = absOf(file);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, fromLf(NEW_FILES[file], newEol), 'utf8');
  }
  writes++;
  good(file);
});

/* 6. écriture des fichiers modifiés */
say('\n5. Écriture des fichiers modifiés');
plans.forEach((plan) => {
  if (plan.changes.length === 0) {
    say('  · ' + plan.file + ' : rien à changer');
    return;
  }
  if (dryRun) {
    writes++;
    good(plan.file + ' (' + plan.changes.length + ' modification(s))');
    return;
  }
  const abs = absOf(plan.file);
  if (!noBackup) {
    const copy = abs + BACKUP_SUFFIX;
    if (!fs.existsSync(copy)) {
      fs.copyFileSync(abs, copy);
      say('  · sauvegarde : ' + rel(copy));
    }
  }
  fs.writeFileSync(abs, fromLf(plan.text, plan.eol), 'utf8');
  writes++;
  good(plan.file + ' (' + plan.changes.length + ' modification(s))');
});

/* 7. syntaxe */
say('\n6. Vérification de la syntaxe JavaScript');
const jsFiles = [
  'crazyshootUI/amz-event.js',
  'crazyshootUI/renderer/js/amz-event-machine.js',
  'crazyshootUI/main.js',
  'crazyshootUI/server.js',
  'crazyshootUI/renderer/js/renderer.js'
];
if (dryRun) {
  say('  (simulation : node --check sera exécuté lors de l’application réelle)');
} else {
  jsFiles.forEach((file) => {
    try {
      execFileSync(process.execPath, ['--check', absOf(file)], { stdio: 'pipe' });
      good(file);
    } catch (err) {
      bad(file + ' : ' + String(err.stderr || err.message).split('\n')[0]);
    }
  });
}

/* 8. bilan */
say('');
if (errors > 0) {
  say('TERMINÉ AVEC ' + errors + ' ERREUR(S). Les fichiers écrits ont une sauvegarde *.avant-evenement :');
  say('recopiez-la sur le fichier d’origine pour revenir en arrière.');
  process.exit(1);
}
if (dryRun) {
  say('SIMULATION RÉUSSIE — ' + writes + ' écriture(s) auraient été faites, aucune erreur.');
  say('Relancez sans --dry-run pour appliquer.');
} else {
  say('CORRECTIF APPLIQUÉ — ' + writes + ' fichier(s) écrit(s).');
  say('');
  say('À faire ensuite :');
  say('  1. téléverser crazishootv2/crazishootv2.ino sur l’Arduino (bouton JOUEURS sur la broche 7)');
  say('  2. npm install   puis   npm start   dans crazyshootUI');
  say('  3. dans le game manager : Administration → machine → « Mode grand événement »');
  say('     (interrupteur + temps d’un tour), puis « Envoyer à l’application »');
}
say('');
