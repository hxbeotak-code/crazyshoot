#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-top4-solo.js — FIN DE PARTIE SOLO : TOP 4 MIS À JOUR,
 *                                 BARRE DES RANGS MASQUÉE
 * =================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-top4-solo.js --dry-run
 *     node patch-crazyshoot-top4-solo.js
 *
 * LE PROBLÈME
 *   En mode grand événement, une partie à UN joueur se terminait par :
 *
 *     renderer.js:1320 Uncaught (in promise) TypeError:
 *     Cannot read properties of undefined (reading 'score')
 *     at gestOnePlayerMode (renderer.js:1320:46)
 *
 *   Le jeu compare le score du joueur aux quatre lignes du TOP 4. Or, depuis
 *   le correctif PLY, ce classement n'est plus alimenté : il est vide (ou
 *   incomplet), donc « SORTEDTOPFOUR[i] » vaut undefined — et le programme
 *   s'arrête avant d'avoir mis le TOP 4 à jour.
 *
 * CE QUE FAIT LE CORRECTIF
 *   1. En partie solo, le TOP 4 de référence (PLY1 55, PLY2 32, PLY3 23,
 *      PLY4 12) alimente AUSSI le classement utilisé par le jeu : la
 *      comparaison de fin de partie retrouve ses quatre lignes et le TOP 4
 *      se met à jour normalement.
 *   2. Un garde-fou empêche définitivement le plantage : une ligne absente
 *      est ignorée au lieu de faire tomber tout le programme.
 *   3. La barre verticale de classement en direct et ses numéros de rang
 *      (1, 2, 3, 4) sont masqués en partie solo : seuls restent le TOP 4 et
 *      ses points. Le masquage est posé en !important, donc rien ne peut
 *      rallumer cette barre.
 *   4. Le TOP 4 des parties normales (stockage local) n'est plus écrasé par
 *      les valeurs du mode grand événement.
 *
 * À appliquer après patch-crazyshoot-tts.js.
 *
 * SÉCURITÉ : sauvegarde *.avant-top4solo, fins de ligne respectées (CRLF/LF),
 * écriture tout-ou-rien, reprise possible, node --check après écriture.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — le classement de la partie solo';
const BACKUP_SUFFIX = '.avant-top4solo';

const OPS = [
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "partie solo : TOP 4 amorcé et barre des rangs masquée",
    "before": "function amzEventAppliquerTopFour(nbJoueurs) {\n    const solo = (parseInt(nbJoueurs, 10) === 1);\n    const basculer = function (selecteur, visible) {\n        const el = document.querySelector(selecteur);\n        if (el) { el.style.visibility = visible ? 'visible' : 'hidden'; }\n    };\n\n    basculer('.middle-line2', solo);\n    basculer('.topfour', solo);\n    basculer('.ranktop', solo);\n\n    if (!solo) { return; }\n\n    const defaut = [\n        { pseudo: amzEventNomAffiche(0), score: 55 },\n        { pseudo: amzEventNomAffiche(1), score: 32 },\n        { pseudo: amzEventNomAffiche(2), score: 23 },\n        { pseudo: amzEventNomAffiche(3), score: 12 }\n    ];\n    try {\n        renderTopFour(defaut);\n        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });\n    } catch (err) {\n        console.log('TOP 4 par défaut non affiché :', err && err.message);\n    }\n}",
    "after": "/** AMZ — barre verticale de classement en direct et ses numéros de rang. */\nfunction amzEventMasquerRangsLive() {\n    const cacher = function (selecteur) {\n        const el = document.querySelector(selecteur);\n        if (!el || !el.style || !el.style.setProperty) { return; }\n        /* !important : aucune règle de style ni animation ne peut rallumer\n           la barre ; display:none retire aussi la place qu'elle occupait. */\n        el.style.setProperty('visibility', 'hidden', 'important');\n        el.style.setProperty('display', 'none', 'important');\n    };\n\n    cacher('.middle-line');\n    ['1', '2', '3', '4'].forEach(function (numero) {\n        cacher('.pulsating-rang' + numero);\n    });\n}\n\n/**\n * Les quatre valeurs de référence de la partie solo : 55, 32, 23 et 12.\n * Elles portent les étiquettes TOP1 à TOP4, et non PLY1 à PLY4 : ce sont des\n * cibles à battre, pas des joueurs. Le joueur, lui, s'appelle PLY1 — sans ces\n * étiquettes neutres, son nom apparaîtrait deux fois dans le TOP 4 dès qu'il\n * dépasse l'une des quatre lignes.\n */\nfunction amzEventTopFourParDefaut() {\n    return [\n        { pseudo: 'TOP1', score: 55 },\n        { pseudo: 'TOP2', score: 32 },\n        { pseudo: 'TOP3', score: 23 },\n        { pseudo: 'TOP4', score: 12 }\n    ];\n}\n\n/**\n * AMZ — le classement de la partie solo (section 13) doit aussi alimenter\n * SORTEDTOPFOUR, le tableau défini dans code.js : c'est lui qui est comparé\n * en fin de partie par gestOnePlayerMode(). Vide, il provoquait :\n *   « TypeError: Cannot read properties of undefined (reading 'score') ».\n * Les quatre entrées de référence (55, 32, 23, 12) servent de cibles : le\n * joueur seul les dépasse facilement, et le TOP 4 se met à jour.\n */\nfunction amzEventAmorcerClassement(defaut) {\n    try {\n        if (typeof SORTEDTOPFOUR !== 'undefined' && SORTEDTOPFOUR && SORTEDTOPFOUR.splice) {\n            SORTEDTOPFOUR.splice(0, SORTEDTOPFOUR.length);\n            defaut.forEach(function (p) { SORTEDTOPFOUR.push({ pseudo: p.pseudo, score: p.score }); });\n        }\n        NEWSORTEDTOPFOUR = defaut.map(function (p) { return { pseudo: p.pseudo, score: p.score }; });\n        amongTopfour = false;\n    } catch (err) {\n        console.log('classement de la partie solo non préparé :', err && err.message);\n    }\n}\n\nfunction amzEventAppliquerTopFour(nbJoueurs) {\n    const solo = (parseInt(nbJoueurs, 10) === 1);\n    const basculer = function (selecteur, visible) {\n        const el = document.querySelector(selecteur);\n        if (el) { el.style.visibility = visible ? 'visible' : 'hidden'; }\n    };\n\n    basculer('.middle-line2', solo);\n    basculer('.topfour', solo);\n    basculer('.ranktop', solo);\n\n    if (!solo) { return; }\n\n    /* AMZ — la barre verticale de classement en direct (rangs 1 à 4) n'a\n       plus lieu d'être en partie solo : seuls le TOP 4 et ses points restent. */\n    amzEventMasquerRangsLive();\n\n    const defaut = amzEventTopFourParDefaut();\n    amzEventAmorcerClassement(defaut);\n\n    try {\n        renderTopFour(defaut);\n        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });\n    } catch (err) {\n        console.log('TOP 4 par défaut non affiché :', err && err.message);\n    }\n}"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "début de partie solo : barre des rangs masquée (styles prioritaires)",
    "before": "    if (nbJoueurs === 1) {\n        document.querySelector('.middle-line').style.visibility = 'hidden';\n    } else {",
    "after": "    if (nbJoueurs === 1) {\n        /* AMZ — partie solo : la barre verticale de classement en direct et\n           ses numéros de rang (1 à 4) sont masqués, même si une règle de\n           style ou une animation tente de les rallumer. */\n        amzEventMasquerRangsLive();\n    } else {"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "fin de partie solo : plus de plantage si le classement est incomplet",
    "before": "            for (let i = 0; i < 4; i++) {\n\n                if (somme > SORTEDTOPFOUR[i].score) {",
    "after": "            /* AMZ — un classement incomplet (ou vide) ne doit plus faire\n               planter la fin de partie : « Cannot read properties of\n               undefined (reading 'score') ». Les entrées manquantes sont\n               simplement ignorées. */\n            for (let i = 0; i < 4; i++) {\n\n                if (!SORTEDTOPFOUR[i]) { continue; }\n\n                if (somme > SORTEDTOPFOUR[i].score) {"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "le TOP 4 des parties normales n'est pas écrasé par le mode grand événement",
    "before": "            if (amongTopfour) {\n                localStorage.removeItem(\"topfour\");\n                localStorage.setItem(\"topfour\", JSON.stringify(NEWSORTEDTOPFOUR));\n            }",
    "after": "            /* AMZ — en grand événement, le TOP 4 affiché (PLY1…PLY4 et ses\n               valeurs de référence) ne doit pas être recopié dans le stockage\n               local : il ne concerne que les parties normales. */\n            if (amongTopfour && !amzEventActive) {\n                localStorage.removeItem(\"topfour\");\n                localStorage.setItem(\"topfour\", JSON.stringify(NEWSORTEDTOPFOUR));\n            }"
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
say('FIN DE PARTIE SOLO ET BARRE DES RANGS — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/js/code.js'
];
let missing = 0;
required.forEach((file) => {
  if (readIfExists(file) === null) { bad('fichier introuvable : ' + file); missing++; }
});
if (missing === 0) { good(required.length + ' fichiers attendus sont là'); }
if (missing > 0) {
  say('');
  say('Abandon : lancez le script depuis la racine du dépôt crazyshoot.');
  process.exit(1);
}

say('');
say('2. État du dépôt');
const renSrc = readIfExists('crazyshootUI/renderer/js/renderer.js') || '';
if (renSrc.includes(MARKER)) {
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
  say('Rien n\'a été touché : envoyez la ligne indiquée pour que l\'ancre soit adaptée.');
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
const jsFiles = ['crazyshootUI/renderer/js/renderer.js'];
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
  say('  (le sketch Arduino se vérifie à la compilation dans l\'IDE)');
}

say('');
if (errors > 0) {
  say('TERMINÉ AVEC ' + errors + ' ERREUR(S). Sauvegardes *.avant-ply disponibles.');
  process.exit(1);
}
if (dryRun) {
  say('SIMULATION RÉUSSIE — ' + writes + ' écriture(s) auraient été faites, aucune erreur.');
  say('Relancez sans --dry-run pour appliquer.');
} else {
  say('CORRECTIF APPLIQUÉ — ' + writes + ' fichier(s) écrit(s).');
  say('');
  say('À faire ensuite :');
  say('  1. redémarrer l\'application (npm start dans crazyshootUI) ;');
  say('     rien à téléverser sur l\'Arduino');
  say('  2. grand événement, 1 joueur : à la fin de la partie, le TOP 4 se met');
  say('     à jour sans erreur dans la console');
  say('  3. la barre verticale de classement (rangs 1 à 4) n\'apparaît plus');
  say('     pendant une partie solo');
}
say('');
