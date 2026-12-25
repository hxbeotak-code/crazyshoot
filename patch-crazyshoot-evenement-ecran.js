#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-evenement-ecran.js — L'ÉCRAN ÉVÉNEMENT NE S'AFFICHE PAS
 * =======================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-evenement-ecran.js --dry-run
 *     node patch-crazyshoot-evenement-ecran.js
 *
 * CE QUI SE PASSE
 *   Le game manager envoie la configuration du mode grand événement (ou lance
 *   une partie sur une machine en mode événement) : l'application redémarre
 *   bien, mais l'écran « CHOISIR NOMBRE DE JOUEURS » n'apparaît pas.
 *
 *   Au démarrage, l'écran pose UNE seule question au processus principal :
 *   « la configuration dit-elle eventMode ? ». Si la réponse est « non » —
 *   configuration pas encore écrite, remplacée par un envoi de mode normal
 *   arrivé entre-temps, ou fichier perdu — l'écran repart en mode normal et
 *   rien n'indique pourquoi. Aucun message n'était tracé nulle part.
 *
 * CE QUE FAIT LE CORRECTIF
 *   1. L'écran ne se fie plus à une seule source : si la configuration
 *      enregistrée ne dit pas « mode événement », il regarde celle qui a
 *      déclenché le redémarrage (la configuration « en attente »). Un envoi
 *      de mode événement ouvre donc TOUJOURS l'écran événement.
 *   2. La question et la réponse sont tracées :
 *        terminal        [AMZ] configuration lue par l’écran : true 20s
 *        console Chrome  AMZ — configuration lue à l’ouverture : {...}
 *   3. Si la surcouche #amz-event manque dans index.html (page non mise à
 *      jour), elle est fabriquée à la volée : l'écran existe toujours.
 *   4. Si l'activation échoue, l'erreur est AFFICHÉE à l'écran au lieu de
 *      laisser une borne muette.
 *
 * SÉCURITÉ : sauvegardes *.avant-ecran, fins de ligne respectées (CRLF/LF),
 * écriture tout-ou-rien, reprise possible, node --check après écriture.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — configuration lue à l’ouverture';
const BACKUP_SUFFIX = '.avant-ecran';

/* ------------------------------------------------------------------ */
/* 1. Ouverture : la configuration en attente est aussi une source     */
/* ------------------------------------------------------------------ */

const BOOT_AVANT = [
  '    /* AMZ — mode grand événement : le portail a-t-il laissé une configuration ? */',
  '    var bootEventConfig = null;',
  '    try {',
  '        bootEventConfig = ipcRenderer.sendSync(\'amz-event:get-config\');',
  '    } catch (err) {',
  '        bootEventConfig = null;',
  '    }',
  '    if (bootEventConfig && bootEventConfig.eventMode) {',
  '        amzEventActivate(bootEventConfig);',
  '        return;',
  '    }'
].join('\n');

const BOOT_APRES = [
  '    /* AMZ — mode grand événement : le portail a-t-il laissé une configuration ? */',
  '    var bootEventConfig = null;',
  '    try {',
  '        bootEventConfig = ipcRenderer.sendSync(\'amz-event:get-config\');',
  '    } catch (err) {',
  '        bootEventConfig = null;',
  '    }',
  '    console.log(\'AMZ — configuration lue à l’ouverture :\', JSON.stringify(bootEventConfig));',
  '',
  '    if (bootEventConfig && bootEventConfig.eventMode) {',
  '        try {',
  '            amzEventActivate(bootEventConfig);',
  '        } catch (err) {',
  '            console.log(\'AMZ — activation impossible :\', err && err.message);',
  '            amzEventSignalerErreur(err && err.message);',
  '        }',
  '        return;',
  '    }',
  '',
  '    /* AMZ — repli : l’envoi qui a provoqué ce redémarrage était peut-être un',
  '       envoi du mode grand événement. La configuration en attente le dit, et',
  '       elle est plus récente que le fichier de configuration. */',
  '    var amzEnvoiEvenement = (typeof amzPendingLaunch !== \'undefined\') && amzPendingLaunch &&',
  '        (amzPendingLaunch.eventMode === true || amzPendingLaunch.eventMode === \'true\' ||',
  '         amzPendingLaunch.mode === \'event\');',
  '    if (amzEnvoiEvenement) {',
  '        console.log(\'AMZ — mode grand événement déduit de l’envoi reçu\');',
  '        try {',
  '            amzEventActivate(amzPendingLaunch);',
  '        } catch (err) {',
  '            console.log(\'AMZ — activation impossible :\', err && err.message);',
  '            amzEventSignalerErreur(err && err.message);',
  '        }',
  '        return;',
  '    }'
].join('\n');

/* ------------------------------------------------------------------ */
/* 2. Surcouche fabriquée si elle manque + erreur visible              */
/* ------------------------------------------------------------------ */

const AIDE_AVANT = [
  '/** Affiche l\'écran du mode événement dans l\'état courant. */',
  'function amzEventRender() {',
  '    const box = amzEventEl(\'amz-event\');',
  '    if (!box || !amzEventMachine) { return; }'
].join('\n');

const AIDE_APRES = [
  '/**',
  ' * AMZ — fabrique la surcouche #amz-event si elle manque dans index.html',
  ' * (page non mise à jour, élément supprimé…). L\'écran du mode grand',
  ' * événement existe ainsi dans tous les cas, avec un style minimal.',
  ' */',
  'function amzEventCreerSurcouche() {',
  '    if (amzEventEl(\'amz-event\')) { return; }',
  '',
  '    const box = document.createElement(\'div\');',
  '    box.id = \'amz-event\';',
  '    box.className = \'amz-event\';',
  '    box.setAttribute(\'style\', [',
  '        \'position:fixed\', \'inset:0\', \'z-index:900\', \'display:flex\',',
  '        \'align-items:center\', \'justify-content:center\', \'text-align:center\',',
  '        \'background:radial-gradient(circle at 50% 42%, rgba(93,6,255,.42), rgba(0,0,0,.88) 72%)\',',
  '        \'color:#ffffff\', \'font-family:sans-serif\', \'padding:2vw\'',
  '    ].join(\';\'));',
  '    box.innerHTML = [',
  '        \'<div class="amz-event__panel">\',',
  '        \'  <div class="amz-event__tag">AMZ &middot; MODE GRAND ÉVÉNEMENT</div>\',',
  '        \'  <div class="amz-event__title" id="amz-event-title">MODE GRAND ÉVÉNEMENT</div>\',',
  '        \'  <div class="amz-event__count" id="amz-event-count">2</div>\',',
  '        \'  <div class="amz-event__unit" id="amz-event-unit">JOUEURS</div>\',',
  '        \'  <div class="amz-event__hint" id="amz-event-hint">Appuyez sur JOUEURS pour choisir</div>\',',
  '        \'  <div class="amz-event__buttons">\',',
  '        \'    <span class="amz-event__btn is-on" id="amz-event-btn-players">JOUEURS <small>broche 7</small></span>\',',
  '        \'    <span class="amz-event__btn is-off" id="amz-event-btn-start">START <small>broche 6</small></span>\',',
  '        \'  </div>\',',
  '        \'  <div class="amz-event__turn" id="amz-event-turn">TOUR : 30 S</div>\',',
  '        \'</div>\'',
  '    ].join(\'\');',
  '    document.body.appendChild(box);',
  '    console.log(\'AMZ — surcouche du mode grand événement créée (absente du HTML)\');',
  '}',
  '',
  '/** AMZ — affiche une erreur à l\'écran plutôt que de laisser la borne muette. */',
  'function amzEventSignalerErreur(message) {',
  '    try {',
  '        amzEventCreerSurcouche();',
  '        const box = amzEventEl(\'amz-event\');',
  '        if (!box) { return; }',
  '        box.hidden = false;',
  '        if (box.style) { box.style.display = \'flex\'; }',
  '        const titre = amzEventEl(\'amz-event-title\');',
  '        const indice = amzEventEl(\'amz-event-hint\');',
  '        const compte = amzEventEl(\'amz-event-count\');',
  '        if (titre) { titre.innerText = \'MODE ÉVÉNEMENT — ERREUR\'; }',
  '        if (indice) { indice.innerText = String(message || \'cause inconnue\'); }',
  '        if (compte) { compte.hidden = true; }',
  '    } catch (err) {',
  '        console.log(\'AMZ — affichage de l’erreur impossible :\', err && err.message);',
  '    }',
  '}',
  '',
  '/** Affiche l\'écran du mode événement dans l\'état courant. */',
  'function amzEventRender() {',
  '    amzEventCreerSurcouche();',
  '    const box = amzEventEl(\'amz-event\');',
  '    if (!box || !amzEventMachine) { return; }'
].join('\n');

const AFFICHER_AVANT = [
  '    box.hidden = false;',
  '    box.classList.toggle(\'is-selecting\', snap.phase === \'selecting\');'
].join('\n');

const AFFICHER_APRES = [
  '    box.hidden = false;',
  '    if (box.style) { box.style.display = \'flex\'; }   // surcouche créée à la volée',
  '    box.classList.toggle(\'is-selecting\', snap.phase === \'selecting\');'
].join('\n');

const CACHER_AVANT = [
  'function amzEventHideOverlay() {',
  '    const box = amzEventEl(\'amz-event\');',
  '    if (box) { box.hidden = true; }',
  '}'
].join('\n');

const CACHER_APRES = [
  'function amzEventHideOverlay() {',
  '    const box = amzEventEl(\'amz-event\');',
  '    if (box) {',
  '        box.hidden = true;',
  '        if (box.style) { box.style.display = \'none\'; }   // surcouche créée à la volée',
  '    }',
  '}'
].join('\n');

/* ------------------------------------------------------------------ */
/* 3. Tracer la réponse côté processus principal                       */
/* ------------------------------------------------------------------ */

const MAIN_AVANT = [
  'ipcMain.on(\'amz-event:get-config\', (event) => {',
  '    event.returnValue = eventStore',
  '        ? eventStore.getConfig()',
  '        : { eventMode: false, turnSeconds: 0 };',
  '});'
].join('\n');

const MAIN_APRES = [
  'ipcMain.on(\'amz-event:get-config\', (event) => {',
  '    const cfg = eventStore',
  '        ? eventStore.getConfig()',
  '        : { eventMode: false, turnSeconds: 0 };',
  '    /* AMZ — trace utile : c\'est cette réponse qui décide de l\'écran affiché */',
  '    console.log(\'[AMZ] configuration lue par l’écran :\', cfg.eventMode, (cfg.turnSeconds || 0) + \'s\');',
  '    event.returnValue = cfg;',
  '});'
].join('\n');

const OPS = [
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: 'ouverture : l’envoi reçu compte autant que le fichier de configuration',
    before: BOOT_AVANT,
    after: BOOT_APRES
  },
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: 'surcouche fabriquée si absente + erreur affichée à l’écran',
    before: AIDE_AVANT,
    after: AIDE_APRES
  },
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: 'affichage forcé de la surcouche',
    before: AFFICHER_AVANT,
    after: AFFICHER_APRES
  },
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: 'masquage de la surcouche créée à la volée',
    before: CACHER_AVANT,
    after: CACHER_APRES
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'trace de la configuration renvoyée à l’écran',
    before: MAIN_AVANT,
    after: MAIN_APRES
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

function detectEol(raw) {
  const crlf = (raw.match(/\r\n/g) || []).length;
  const lf = (raw.match(/\n/g) || []).length;
  return crlf > 0 && crlf >= lf / 2 ? '\r\n' : '\n';
}
function toLf(raw) { return raw.replace(/\r\n/g, '\n'); }
function fromLf(text, eol) { return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text; }
function eolName(eol) { return eol === '\r\n' ? 'CRLF (Windows)' : 'LF (Unix)'; }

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
say('ÉCRAN DU MODE GRAND ÉVÉNEMENT — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazyshootUI/main.js',
  'crazyshootUI/renderer/index.html',
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/js/amz-event-machine.js'
];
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

say('');
say('2. État du dépôt');
const rendererSrc = readIfExists('crazyshootUI/renderer/js/renderer.js');
if (rendererSrc.includes(MARKER)) {
  if (!force) {
    say('  Ce correctif est DÉJÀ installé : rien à faire.');
    process.exit(0);
  }
  say('  Correctif déjà présent, --force demandé : on continue.');
} else {
  good('correctif absent : le script est applicable');
}

say('');
say('3. Analyse des modifications');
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

if (errors > 0) {
  say('');
  say('ARRÊT — ' + errors + ' problème(s) détecté(s). AUCUN fichier n\'a été modifié.');
  process.exit(1);
}

say('');
say('4. Écriture des fichiers modifiés');
plans.forEach((plan) => {
  if (plan.changes.length === 0) { say('  · ' + plan.file + ' : rien à changer'); return; }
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

say('');
say('5. Vérification de la syntaxe JavaScript');
const jsFiles = ['crazyshootUI/main.js', 'crazyshootUI/renderer/js/renderer.js'];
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

say('');
if (errors > 0) {
  say('TERMINÉ AVEC ' + errors + ' ERREUR(S). Sauvegardes *.avant-ecran disponibles.');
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
  say('  2. game manager → machine en mode grand événement → « Envoyer à l\'application »');
  say('     le terminal doit afficher :');
  say('         [AMZ] configuration lue par l’écran : true 20s');
  say('         [AMZ] redémarrage demandé (configuration du mode grand événement)');
  say('         [AMZ] redémarrage de l’application…');
  say('     puis, au redémarrage : « MODE GRAND ÉVÉNEMENT » à l\'écran et');
  say('     « Appuyez sur le bouton JOUEURS » (broche 7).');
  say('  3. si l\'écran affiche « MODE ÉVÉNEMENT — ERREUR », le message indique');
  say('     la cause exacte : envoyez-le.');
}
say('');
