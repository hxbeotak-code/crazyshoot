#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-relance.js — RELANCE APRÈS CONFIGURATION (AMZ Game Manager)
 * ===========================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot (celui du correctif « mode
 * grand événement ») :
 *
 *     node patch-crazyshoot-relance.js --dry-run      (simulation, rien n'est écrit)
 *     node patch-crazyshoot-relance.js                (applique)
 *
 * PROBLÈME CORRIGÉ
 *   Quand le AMZ Game Manager envoie la configuration d'une machine
 *   (joueurs + durée d'un tour, mode normal ou mode grand événement),
 *   l'application Electron ne réagissait pas : l'écran restait tel quel et
 *   l'ancienne partie continuait. Deux causes distinctes :
 *
 *   1. Mode grand événement — la route /api/event/config se contentait
 *      d'écrire amz-event-config.json : rien ne prévenait l'écran, rien ne le
 *      rechargeait. La configuration n'était prise en compte qu'après un
 *      arrêt/relance manuel de l'application.
 *   2. Mode normal — la relance dépendait entièrement du renderer (message
 *      IPC « externalData », puis « restart-app » 3 s plus tard). Si ce
 *      message n'aboutissait pas (écran occupé, erreur silencieuse), rien ne
 *      se passait : le processus principal n'avait aucun moyen de relancer.
 *
 * CE QUE FAIT LE CORRECTIF
 *   - le processus principal (main.js) devient responsable de l'application
 *     de la configuration : il conserve la charge utile reçue dans
 *     <userData>/amz-launch.json, puis recharge la page (par défaut) ou
 *     relance Electron (AMZ_REFRESH_MODE = 'restart') ;
 *   - la route POST /api/event/config prévient le processus principal
 *     (mode grand événement : la page se recharge et le mode s'affiche) ;
 *   - au démarrage, le renderer récupère la configuration en attente auprès
 *     du processus principal : même si l'écriture localStorage de la session
 *     précédente a été perdue par la relance, les joueurs et la durée sont
 *     repris ;
 *   - le serveur HTTP réessaie de prendre le port 3000 s'il est encore tenu
 *     par l'instance précédente (au lieu de mourir silencieusement) ;
 *   - tout est tracé dans le terminal : « [AMZ] application de la
 *     configuration reçue (…) », « [AMZ] relance complète… ».
 *
 * SÉCURITÉ
 *   - copie de sauvegarde de chaque fichier modifié (*.avant-relance) ;
 *   - fins de ligne respectées (CRLF Windows / LF Unix) ;
 *   - écriture TOUT OU RIEN : si une seule ancre manque, aucun fichier n'est
 *     touché et le message indique le fichier + la ligne voisine ;
 *   - reprise possible : une opération déjà appliquée est reconnue et ignorée ;
 *   - node --check après écriture.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — RELANCE APRÈS CONFIGURATION';
const BACKUP_SUFFIX = '.avant-relance';

/* ------------------------------------------------------------------ */
/* Le code inséré                                                      */
/* ------------------------------------------------------------------ */

const MAIN_RESTART_BLOC = [
  '  /* AMZ — RELANCE APRÈS CONFIGURATION',
  '     ------------------------------------------------------------------',
  '     Quand le AMZ Game Manager envoie une configuration, l\'application',
  '     repart de zéro : nouveaux joueurs, nouvelle durée de tour, mode',
  '     normal ou grand événement.',
  '',
  '     Par défaut on recharge simplement la page : environ 0,5 s, et le port',
  '     série / l\'Arduino restent ouverts. Passez AMZ_REFRESH_MODE à',
  '     \'restart\' pour relancer complètement Electron (environ 3 s : le port',
  '     COM est refermé puis réouvert, ce qui réinitialise la carte). */',
  '  var AMZ_REFRESH_MODE = \'reload\';',
  '  var AMZ_REFRESH_DELAY_MS = 1200;      // le portail envoie souvent 2 requêtes d\'affilée',
  '  var AMZ_PENDING_MAX_AGE_MS = 300000;  // une configuration en attente expire en 5 min',
  '',
  '  var amzRefreshTimer = null;',
  '  var amzPendingFile = null;',
  '  var amzRelaunchEnCours = false;',
  '',
  '  function restartApp() {',
  '    if (amzRelaunchEnCours) { return; }',
  '    amzRelaunchEnCours = true;',
  '    console.log(\'[AMZ] relance complète de l’application…\');',
  '    try {',
  '      if (serverInstance && typeof serverInstance.close === \'function\') {',
  '        serverInstance.close();',
  '      }',
  '    } catch (err) { /* le port est libéré à la sortie du processus */ }',
  '    setTimeout(function () {',
  '      try {',
  '        app.relaunch({ execPath: process.execPath, args: process.argv.slice(1) });',
  '        console.log(\'[AMZ] relance demandée — fermeture de l’instance courante\');',
  '      } catch (err) {',
  '        console.log(\'[AMZ] relance impossible :\', err && err.message);',
  '      }',
  '      app.exit(0);',
  '    }, 250);',
  '  }',
  '',
  '  /** Écrit la configuration à appliquer au prochain démarrage. */',
  '  function amzMettreEnAttente(data) {',
  '    if (!amzPendingFile || !data || typeof data !== \'object\') { return; }',
  '    try {',
  '      const tmp = amzPendingFile + \'.tmp\';',
  '      const doc = { savedAt: new Date().toISOString(), data: data };',
  '      fs.writeFileSync(tmp, JSON.stringify(doc, null, 2), \'utf8\');',
  '      fs.renameSync(tmp, amzPendingFile);      // écriture atomique',
  '    } catch (err) {',
  '      console.log(\'[AMZ] configuration non conservée :\', err && err.message);',
  '    }',
  '  }',
  '',
  '  /** Relit (et consomme) la configuration laissée par un envoi du portail. */',
  '  function amzPrendreEnAttente() {',
  '    if (!amzPendingFile) { return null; }',
  '    let doc = null;',
  '    try {',
  '      doc = JSON.parse(fs.readFileSync(amzPendingFile, \'utf8\'));',
  '      fs.unlinkSync(amzPendingFile);',
  '    } catch (err) {',
  '      return null;',
  '    }',
  '    const age = Date.now() - new Date(doc && doc.savedAt ? doc.savedAt : 0).getTime();',
  '    if (!doc || !doc.data || !isFinite(age) || age > AMZ_PENDING_MAX_AGE_MS) { return null; }',
  '    return doc.data;',
  '  }',
  '',
  '  /** Programme l\'application de la configuration (une seule relance). */',
  '  function amzPlanifierApplication(raison) {',
  '    if (amzRefreshTimer) { clearTimeout(amzRefreshTimer); }',
  '    amzRefreshTimer = setTimeout(function () {',
  '      amzRefreshTimer = null;',
  '      amzAppliquerConfiguration(raison);',
  '    }, AMZ_REFRESH_DELAY_MS);',
  '  }',
  '',
  '  function amzAppliquerConfiguration(raison) {',
  '    if (amzRelaunchEnCours) { return; }',
  '    console.log(\'[AMZ] application de la configuration reçue (\' + raison + \')\');',
  '    if (AMZ_REFRESH_MODE === \'restart\') { restartApp(); return; }',
  '    try {',
  '      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {',
  '        mainWindow.webContents.reload();',
  '        console.log(\'[AMZ] écran rechargé\');',
  '        return;',
  '      }',
  '    } catch (err) {',
  '      console.log(\'[AMZ] rechargement impossible :\', err && err.message);',
  '    }',
  '    restartApp();          // filet de sécurité : plus de fenêtre → relance complète',
  '  }',
  '',
  '  /** Appelé par POST /api/event/config quand le portail change le mode ou la durée. */',
  '  function amzSurConfigEvenement(config, corps) {',
  '    const charge = Object.assign({}, corps || {});',
  '    charge.eventMode = !!(config && config.eventMode);',
  '    charge.turnSeconds = config && config.turnSeconds ? config.turnSeconds : charge.turnSeconds;',
  '    amzMettreEnAttente(charge);',
  '    amzPlanifierApplication(\'configuration du mode grand événement\');',
  '  }'
].join('\n');

const MAIN_ANCIEN_RESTART = [
  '  function restartApp() {',
  '    // Relaunch the app',
  '    app.relaunch();',
  '    // Exit the current instance of the app',
  '    app.exit(0);',
  '  }'
].join('\n');

const MAIN_READY_BLOCK = [
  '',
  '    /* AMZ — configuration en attente d\'application : elle survit à la',
  '       relance et le renderer la récupère au démarrage. */',
  '    amzPendingFile = path.join(app.getPath(\'userData\'), \'amz-launch.json\');'
].join('\n');

const MAIN_HANDLE_BLOCK = [
  '',
  '    /* AMZ — la configuration est conservée puis appliquée par un',
  '       rechargement : cela fonctionne même si le renderer est occupé, figé,',
  '       ou ne répond pas du tout (c\'était la cause du « rien ne se passe »). */',
  '    amzMettreEnAttente(data);',
  '    amzPlanifierApplication(\'configuration du portail\');'
].join('\n');

const MAIN_IPC_BLOCK = [
  '',
  '/* AMZ — le renderer récupère au démarrage la configuration qu\'il n\'a pas pu',
  '   enregistrer lui-même (écriture localStorage perdue par la relance). */',
  'ipcMain.on(\'amz-launch:take\', (event) => {',
  '    event.returnValue = amzPrendreEnAttente();',
  '});'
].join('\n');

const SERVER_RETRY_BLOCK = [
  '',
  '  /* AMZ — après une relance, l\'ancienne instance peut tenir le port quelques',
  '     instants : on réessaie au lieu de laisser le processus mourir. */',
  '  let amzEssaisPort = 0;',
  '  serverInstance.on(\'error\', (err) => {',
  '    if (err && err.code === \'EADDRINUSE\' && amzEssaisPort < 24) {',
  '      amzEssaisPort += 1;',
  '      setTimeout(() => { serverInstance.listen(port, \'0.0.0.0\'); }, 250);',
  '      return;',
  '    }',
  '    console.log(\'serveur : \' + (err && err.message));',
  '  });'
].join('\n');

const EVENT_ROUTE_AVANT = [
  '  app.post(\'/api/event/config\', (req, res) => {',
  '    const config = store.setConfig(req.body || {}, { source: \'portal\' });',
  '    console.log(\'[AMZ] configuration événement reçue :\', config.eventMode, config.turnSeconds + \'s\');',
  '    res.json({ ok: true, config: config });',
  '  });'
].join('\n');

const EVENT_ROUTE_APRES = [
  '  app.post(\'/api/event/config\', (req, res) => {',
  '    const corps = req.body || {};',
  '    const config = store.setConfig(corps, { source: \'portal\' });',
  '    console.log(\'[AMZ] configuration événement reçue :\', config.eventMode, config.turnSeconds + \'s\');',
  '    res.json({ ok: true, config: config });',
  '',
  '    /* AMZ — prévenir l\'application : elle se recharge pour prendre en compte',
  '       le mode et la durée (la réponse part d\'abord, pour que le portail',
  '       n\'attende pas le rechargement). */',
  '    if (typeof h.onConfig === \'function\') {',
  '      try {',
  '        h.onConfig(config, corps);',
  '      } catch (err) {',
  '        console.log(\'[AMZ] rechargement non déclenché :\', err && err.message);',
  '      }',
  '    }',
  '  });'
].join('\n');

const RENDERER_BLOCK = [
  '    /* AMZ — configuration envoyée par le portail : le processus principal',
  '       l\'a conservée pour la nouvelle instance (l\'écriture localStorage de la',
  '       session précédente peut être perdue par la relance). */',
  '    try {',
  '        var amzPendingLaunch = ipcRenderer.sendSync(\'amz-launch:take\');',
  '        if (amzPendingLaunch && amzPendingLaunch.pseudo1 !== undefined) {',
  '            localStorage.setItem(\'gameDatas\', JSON.stringify(amzPendingLaunch));',
  '            console.log(\'AMZ — configuration récupérée du processus principal\');',
  '        }',
  '    } catch (err) {',
  '        console.log(\'configuration en attente indisponible :\', err && err.message);',
  '    }',
  ''
].join('\n');

/* Les ancres sont décrites en LF ; le script restitue les fins de ligne du
   dépôt (CRLF sous Windows) au moment d'écrire. */
const OPS = [
  {
    file: 'crazyshootUI/main.js',
    label: 'relance / rechargement piloté par le processus principal',
    before: MAIN_ANCIEN_RESTART,
    after: MAIN_RESTART_BLOC
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'chemin du fichier de configuration en attente',
    before: [
      '    eventStore = createEventStore(app.getPath(\'userData\'));',
      '    console.log(\'[AMZ] données événement :\', eventStore.dir);'
    ].join('\n'),
    after: [
      '    eventStore = createEventStore(app.getPath(\'userData\'));',
      '    console.log(\'[AMZ] données événement :\', eventStore.dir);'
    ].join('\n') + MAIN_READY_BLOCK
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'le serveur reçoit le rappel de configuration',
    before: '    serverInstance = createServer(handleExternalData, eventStore);',
    after: '    serverInstance = createServer(handleExternalData, eventStore, amzSurConfigEvenement);'
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'application de la configuration reçue sur /api/data',
    before: [
      '    // Forward the data to the renderer via IPC',
      '    // We can choose a channel name, e.g. \'externalData\'',
      '    if (mainWindow) {',
      '      mainWindow.webContents.send(\'externalData\', data);',
      '    }'
    ].join('\n'),
    after: [
      '    // Forward the data to the renderer via IPC',
      '    // We can choose a channel name, e.g. \'externalData\'',
      '    if (mainWindow) {',
      '      mainWindow.webContents.send(\'externalData\', data);',
      '    }'
    ].join('\n') + MAIN_HANDLE_BLOCK
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'canal IPC de récupération de la configuration en attente',
    before: [
      'ipcMain.on(\'amz-event:get-summary\', (event) => {',
      '    event.returnValue = eventStore ? eventStore.summary() : { total: 0 };',
      '});'
    ].join('\n'),
    after: [
      'ipcMain.on(\'amz-event:get-summary\', (event) => {',
      '    event.returnValue = eventStore ? eventStore.summary() : { total: 0 };',
      '});'
    ].join('\n') + MAIN_IPC_BLOCK
  },
  {
    file: 'crazyshootUI/server.js',
    label: 'rappel de configuration passé aux routes d\'événement',
    before: 'function createServer(onDataReceived, eventStore) {',
    after: 'function createServer(onDataReceived, eventStore, onEventConfig) {'
  },
  {
    file: 'crazyshootUI/server.js',
    label: 'montage des routes avec le rappel de configuration',
    before: [
      '  if (eventStore) {',
      '    attachEventRoutes(app, eventStore);',
      '  }'
    ].join('\n'),
    after: [
      '  if (eventStore) {',
      '    attachEventRoutes(app, eventStore, { onConfig: onEventConfig });',
      '  }'
    ].join('\n')
  },
  {
    file: 'crazyshootUI/server.js',
    label: 'reprise si le port 3000 est encore tenu par l\'instance précédente',
    before: [
      '  const serverInstance = app.listen(port, \'0.0.0.0\', () => {   // ← AJOUT 3',
      '    console.log(`Server running on port ${port}`);',
      '  });'
    ].join('\n'),
    after: [
      '  const serverInstance = app.listen(port, \'0.0.0.0\', () => {   // ← AJOUT 3',
      '    console.log(`Server running on port ${port}`);',
      '  });'
    ].join('\n') + SERVER_RETRY_BLOCK
  },
  {
    file: 'crazyshootUI/amz-event.js',
    label: 'routes d\'événement : rappel onConfig',
    before: [
      'function attachEventRoutes(app, store) {',
      '  if (!app || !store) return null;'
    ].join('\n'),
    after: [
      'function attachEventRoutes(app, store, hooks) {',
      '  if (!app || !store) return null;',
      '  const h = hooks || {};'
    ].join('\n')
  },
  {
    file: 'crazyshootUI/amz-event.js',
    label: 'POST /api/event/config prévient l\'application',
    before: EVENT_ROUTE_AVANT,
    after: EVENT_ROUTE_APRES
  },
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: 'démarrage : récupération de la configuration en attente',
    before: [
      '    /* AMZ — mode grand événement : le portail a-t-il laissé une configuration ? */',
      '    var bootEventConfig = null;'
    ].join('\n'),
    after: RENDERER_BLOCK + [
      '    /* AMZ — mode grand événement : le portail a-t-il laissé une configuration ? */',
      '    var bootEventConfig = null;'
    ].join('\n')
  }
];

/* ------------------------------------------------------------------ */
/* Outils                                                             */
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
/* Déroulé                                                            */
/* ------------------------------------------------------------------ */

say('');
say('RELANCE APRÈS CONFIGURATION — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

/* 1. le dépôt ressemble-t-il à crazyshoot ? */
const required = [
  'crazyshootUI/main.js',
  'crazyshootUI/server.js',
  'crazyshootUI/amz-event.js',
  'crazyshootUI/renderer/js/renderer.js'
];
say('1. Vérification du dépôt');
let missing = 0;
required.forEach((file) => {
  if (readIfExists(file) === null) { bad('fichier introuvable : ' + file); missing++; }
});
if (missing === 0) { good(required.length + ' fichiers attendus sont là'); }
if (missing > 0) {
  say('');
  say('Abandon : lancez le script depuis la racine du dépôt crazyshoot,');
  say('après avoir appliqué le correctif « mode grand événement ».');
  process.exit(1);
}

/* 2. déjà corrigé ? */
say('');
say('2. État du dépôt');
const mainSrc = readIfExists('crazyshootUI/main.js');
if (mainSrc.includes(MARKER)) {
  if (!force) {
    say('  Le correctif de relance est DÉJÀ installé : rien à faire.');
    say('  (utilisez --force pour le réécrire par-dessus, sans toucher au reste)');
    process.exit(0);
  }
  say('  Correctif déjà présent, --force demandé : on continue.');
} else {
  good('correctif de relance absent : le script est applicable');
}

/* 3. préparation : on calcule tout, on n'écrit encore rien */
say('');
say('3. Modification du code existant');
const byFile = {};
OPS.forEach((op) => { (byFile[op.file] = byFile[op.file] || []).push(op); });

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

  plans.push({ file: file, eol: eol, text: text, changes: changes, failed: failedHere });
});

/* 4. y a-t-il eu des erreurs ? on s'arrête AVANT d'écrire quoi que ce soit */
if (errors > 0) {
  say('');
  say('ARRÊT — ' + errors + ' problème(s) détecté(s). AUCUN fichier n\'a été modifié.');
  say('');
  say('Le dépôt ne correspond pas exactement à celui attendu par ce correctif.');
  say('Causes les plus fréquentes :');
  say('  · le correctif « mode grand événement » n\'a pas encore été appliqué ;');
  say('  · les fichiers ont été modifiés à la main depuis (comparez avec l\'extrait ci-dessus) ;');
  say('  · une autre version du mode événement a été installée.');
  say('');
  say('Rien n\'a été touché : vous pouvez corriger et relancer.');
  process.exit(1);
}

/* 5. écriture des fichiers modifiés */
say('');
say('4. Écriture des fichiers modifiés');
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

/* 6. syntaxe */
say('');
say('5. Vérification de la syntaxe JavaScript');
const jsFiles = [
  'crazyshootUI/main.js',
  'crazyshootUI/server.js',
  'crazyshootUI/amz-event.js',
  'crazyshootUI/renderer/js/renderer.js'
];
if (dryRun) {
  say('  (simulation : node --check sera exécuté lors de l\'application réelle)');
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

/* 7. bilan */
say('');
if (errors > 0) {
  say('TERMINÉ AVEC ' + errors + ' ERREUR(S). Les fichiers écrits ont une sauvegarde *.avant-relance :');
  say('recopiez-la sur le fichier d\'origine pour revenir en arrière.');
  process.exit(1);
}
if (dryRun) {
  say('SIMULATION RÉUSSIE — ' + writes + ' écriture(s) auraient été faites, aucune erreur.');
  say('Relancez sans --dry-run pour appliquer.');
} else {
  say('CORRECTIF APPLIQUÉ — ' + writes + ' fichier(s) écrit(s).');
  say('');
  say('À faire ensuite :');
  say('  1. dans crazyshootUI : npm start');
  say('  2. dans le game manager : « Envoyer à l\'application » (mode normal ou');
  say('     grand événement) — le terminal doit afficher, dans l\'ordre :');
  say('         handleExternalData in main process: { … }');
  say('         [AMZ] application de la configuration reçue (configuration du portail)');
  say('         [AMZ] écran rechargé');
  say('  3. l\'écran repart sur le nouvel envoi (joueurs et durée du tour).');
  say('     Pour une relance Electron complète (port COM refermé), ouvrez');
  say('     crazyshootUI/main.js et passez AMZ_REFRESH_MODE à \'restart\'.');
}
say('');
