#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-retour-auto.js — RETOUR AUTOMATIQUE À LA BOÎTE DE DIALOGUE,
 *                                   TOP 4 ENREGISTRÉ, DÉPART À 0 JOUEUR
 * ======================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-retour-auto.js --dry-run
 *     node patch-crazyshoot-retour-auto.js
 *
 * LES QUATRE CHANGEMENTS
 *
 * 1. La boîte « CHOISIR NOMBRE DE JOUEURS » revient TOUTE SEULE 5 secondes
 *    après la fin de la partie, sans appui sur le bouton. Si l'opérateur a
 *    déjà appuyé sur JOUEURS, son choix est conservé.
 *
 * 2. Le TOP 4 est enregistré dans le stockage local (localStorage « topfour »)
 *    dès que les rangs changent, et non plus seulement en fin de partie,
 *    comme le faisait l'application d'origine.
 *
 * 3. La boîte de dialogue démarre à ZÉRO joueur : c'est le bouton JOUEURS qui
 *    fait ensuite monter le nombre 1 → 2 → 3 → 4 → 1… START reste inactif
 *    tant qu'aucun joueur n'a été choisi.
 *
 * 4. Sketch Arduino : l'attente bloquante de 5,5 s après la commande « o »
 *    est supprimée. Elle empêchait l'Arduino de lire « b1 » et « g » : les
 *    boutons restaient sourds pendant tout l'écran de fin de partie. Le
 *    réarmement de l'écran passe de 6,5 s à 1 s, donc les boutons répondent
 *    presque tout de suite.
 *
 * À appliquer après patch-crazyshoot-top4-solo.js.
 *
 * SÉCURITÉ : sauvegardes *.avant-retourauto, fins de ligne respectées
 * (CRLF/LF), écriture tout-ou-rien, reprise possible, node --check.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — la boîte de dialogue revient d\'elle-même';
const BACKUP_SUFFIX = '.avant-retourauto';

const OPS = [
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "sketch : plus d'attente de 5,5 s après « o » (les commandes sont lues tout de suite)",
    "before": "        digitalWrite(LED_START, LOW);   // LED START éteinte tout de suite (la\n                                       // boucle est bloquée 5,5 s plus bas)\n        newGame = false;\n        Serial.println(\"go\");\n        delay(5550);",
    "after": "        digitalWrite(LED_START, LOW);   // LED START éteinte tout de suite\n        newGame = false;\n        Serial.println(\"go\");\n        /* AMZ — plus d'attente bloquante ici : elle empêchait l'Arduino de\n           lire « b1 » et « g », donc les boutons restaient sourds pendant\n           tout l'écran de fin de partie. Ils sont de toute façon inactifs\n           jusqu'à la commande « b1 » envoyée par l'écran. */"
  },
  {
    "file": "crazyshootUI/renderer/js/amz-event-machine.js",
    "label": "machine : 0 joueur est un nombre valide",
    "before": "function toPositiveInt(value, fallback) {\n  const n = parseInt(value, 10);\n  return isFinite(n) && n > 0 ? n : fallback;\n}",
    "after": "function toPositiveInt(value, fallback) {\n  const n = parseInt(value, 10);\n  return isFinite(n) && n > 0 ? n : fallback;\n}\n\n/** Nombre de joueurs : 0 est valide (« aucun joueur choisi »). */\nfunction toPlayerCount(value, fallback) {\n  const n = parseInt(value, 10);\n  return isFinite(n) && n >= 0 ? n : fallback;\n}"
  },
  {
    "file": "crazyshootUI/renderer/js/amz-event-machine.js",
    "label": "machine : la boîte démarre à 0 joueur",
    "before": "    count: Math.min(maxPlayers, Math.max(minPlayers, toPositiveInt(opts.startCount, 2))),",
    "after": "    /* AMZ — la boîte de dialogue démarre à 0 joueur : c'est le bouton\n       JOUEURS qui fait ensuite monter le nombre (1, 2, 3, 4). */\n    count: Math.min(maxPlayers, Math.max(0, toPlayerCount(opts.startCount, 0))),"
  },
  {
    "file": "crazyshootUI/renderer/js/amz-event-machine.js",
    "label": "machine : ouverture de la boîte = 0 joueur",
    "before": "    if (state.phase === 'idle') {\n      state.phase = 'selecting';\n      state.startArmed = false;\n      return result('show', null);\n    }",
    "after": "    if (state.phase === 'idle') {\n      state.phase = 'selecting';\n      state.count = 0;              // AMZ — rien n'est encore choisi\n      state.startArmed = false;\n      return result('show', null);\n    }"
  },
  {
    "file": "crazyshootUI/renderer/js/amz-event-machine.js",
    "label": "machine : curseur forcé, 0 accepté",
    "before": "  function setCount(value) {\n    const n = toPositiveInt(value, state.count);\n    state.count = Math.min(maxPlayers, Math.max(minPlayers, n));\n    return snapshot();\n  }",
    "after": "  function setCount(value) {\n    const n = toPlayerCount(value, state.count);\n    state.count = Math.min(maxPlayers, Math.max(0, n));\n    return snapshot();\n  }"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "écran : la machine est créée avec 0 joueur",
    "before": "    const previousCount = amzEventMachine ? amzEventMachine.state.count : 2;\n    amzEventMachine = amzEventMachineLib.createMachine({\n        maxPlayers: 4,\n        startCount: previousCount\n    });",
    "after": "    /* AMZ — la boîte de dialogue démarre à 0 joueur ; le bouton JOUEURS fait\n       ensuite monter le nombre 1 → 2 → 3 → 4. */\n    amzEventMachine = amzEventMachineLib.createMachine({\n        maxPlayers: 4,\n        startCount: 0\n    });"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "helpers : enregistrer le TOP 4 dès que les rangs changent",
    "before": "/** AMZ — barre verticale de classement en direct et ses numéros de rang. */",
    "after": "/**\n * AMZ — le TOP 4 est enregistré dans le stockage local dès que les rangs\n * changent, comme le faisait l'application d'origine : il est ainsi retrouvé\n * au redémarrage suivant (localStorage « topfour »).\n */\nfunction amzTopFourEnregistrer(classement) {\n    try {\n        if (!classement || !classement.length) { return; }\n        const propre = classement.map(function (p) {\n            return { pseudo: p.pseudo, score: p.score };\n        });\n        const texte = JSON.stringify(propre);\n        if (localStorage.getItem('topfour') === texte) { return; }\n        localStorage.setItem('topfour', texte);\n        console.log('[AMZ] TOP 4 enregistré :', texte);\n    } catch (err) {\n        console.log('TOP 4 non enregistré :', err && err.message);\n    }\n}\n\n/** Affiche le TOP 4 et l'enregistre dans la foulée. */\nfunction amzTopFourAfficherEtEnregistrer(classement) {\n    renderTopFour(classement);\n    amzTopFourEnregistrer(classement);\n}\n\n/** AMZ — barre verticale de classement en direct et ses numéros de rang. */"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "changement de rang : le TOP 4 est affiché et enregistré",
    "before": "                    renderTopFour(NEWSORTEDTOPFOUR);\n                    addBorderPulseRK(i);\n                    break;\n                }\n\n            }",
    "after": "                    /* AMZ — les rangs viennent de changer : on affiche le\n                       TOP 4 et on l'enregistre tout de suite en local. */\n                    amzTopFourAfficherEtEnregistrer(NEWSORTEDTOPFOUR);\n                    addBorderPulseRK(i);\n                    break;\n                }\n\n            }"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "le TOP 4 du mode grand événement est enregistré lui aussi",
    "before": "            if (amongTopfour && !amzEventActive) {",
    "after": "            if (amongTopfour) {"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "réarmement rapide et retour automatique à la boîte 5 s après la partie",
    "before": "    /* Le sketch reste bloqué ~5,5 s après « o » : on réarme ensuite les\n       boutons pour la partie suivante. */\n    setTimeout(function () {\n        try {\n            /* AMZ — commandes séparées, l'Arduino doit les lire l'une après\n               l'autre (voir traiterCommandes dans le sketch). */\n            port.write('b1');\n            setTimeout(function () {\n                try { port.write('g'); } catch (err) { /* port absent */ }\n            }, 200);\n        } catch (err) { /* port absent */ }\n    }, 6500);\n}",
    "after": "    /* AMZ — réarmement rapide : l'Arduino n'attend plus 5,5 s après « o »,\n       les boutons répondent donc presque tout de suite. */\n    setTimeout(function () {\n        try {\n            /* AMZ — commandes séparées, l'Arduino doit les lire l'une après\n               l'autre (voir traiterCommandes dans le sketch). */\n            port.write('b1');\n            setTimeout(function () {\n                try { port.write('g'); } catch (err) { /* port absent */ }\n            }, 200);\n        } catch (err) { /* port absent */ }\n    }, 1000);\n\n    /* AMZ — la boîte de dialogue revient d'elle-même 5 s après la fin de la\n       partie, sans appui sur le bouton JOUEURS. Elle repart à 0 joueur ; le\n       bouton JOUEURS fait ensuite monter le nombre 1 → 2 → 3 → 4.\n       Si l'opérateur a déjà appuyé sur JOUEURS, on ne touche à rien : son\n       choix est conservé. */\n    setTimeout(function () {\n        if (!amzEventActive || !amzEventMachine) { return; }\n        if (amzEventMachine.state.phase !== 'idle') { return; }\n        amzEventShowEnded = false;\n        amzEventMachine.pressPlayers();          // idle -> selecting, 0 joueur\n        amzEventRender();\n        amzEventBrief('Choose the number of players');\n    }, 5000);\n}"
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
say('RETOUR AUTOMATIQUE, TOP 4 ENREGISTRÉ, DÉPART À 0 JOUEUR — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazishootv2/crazishootv2.ino',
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
  say('  1. TÉLÉVERSER crazishootv2/crazishootv2.ino sur l\'Arduino');
  say('     (sans cela, les boutons resteraient sourds après la partie)');
  say('  2. relancer l\'application (npm start dans crazyshootUI)');
  say('  3. fin de partie : la boîte revient seule au bout de 5 s, à 0 joueur ;');
  say('     chaque appui sur JOUEURS monte le nombre (1, 2, 3, 4)');
  say('  4. le TOP 4 est enregistré dès qu\'un rang change');
}
say('');
