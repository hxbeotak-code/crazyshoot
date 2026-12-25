#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-top4-local.js — LE TOP 4 ENREGISTRÉ EST RECHARGÉ, ET LE
 *                                  RETOUR À LA BOÎTE VA PLUS VITE
 * =====================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-top4-local.js --dry-run
 *     node patch-crazyshoot-top4-local.js
 *
 * LES DEUX CHANGEMENTS
 *
 * 1. Au chargement d'une partie à UN joueur, l'écran affiche le TOP 4 qui se
 *    trouve dans le stockage local (« topfour ») s'il est complet, au lieu
 *    des valeurs par défaut 55 / 32 / 23 / 12. Ces valeurs par défaut ne
 *    servent plus que s'il n'y a rien de valide en mémoire. C'est aussi ce
 *    TOP 4 enregistré qui sert de cible pendant la partie.
 *
 * 2. Le retour automatique à la boîte « nombre de joueurs » prenait ~12,5 s
 *    après le dernier tour. Deux causes, deux correctifs :
 *      - le dernier tour attendait 7 s comme les autres : 2,5 s désormais ;
 *      - un envoi réseau vers 192.168.1.157 était attendu (« await ») avant
 *        de lancer l'écran de fin : il ne bloque plus la fin de partie.
 *    Total : ~8 s après le dernier tour, dont les 5 s de l'écran
 *    « PARTIE TERMINÉE ».
 *
 * Deux constantes pour régler les délais, en tête de renderer.js :
 *     AMZ_FIN_PARTIE_MS = 2500;     // attente après le dernier tour (solo)
 *     AMZ_RETOUR_AUTO_MS = 5000;    // délai du retour automatique
 *
 * À appliquer après patch-crazyshoot-retour-auto.js.
 *
 * SÉCURITÉ : sauvegarde *.avant-top4local, fins de ligne respectées
 * (CRLF/LF), écriture tout-ou-rien, reprise possible, node --check.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — le TOP 4 enregistré dans le stockage local';
const BACKUP_SUFFIX = '.avant-top4local';

const OPS = [
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "constante : attente après le dernier tour et délai du retour automatique",
    "before": "var AMZ_EVENT_COUNTDOWN_MS = 3000;     // événement grand public : compte à rebours court",
    "after": "var AMZ_EVENT_COUNTDOWN_MS = 3000;     // événement grand public : compte à rebours court\n\n/* AMZ — attente après le DERNIER tour d'une partie solo, avant l'écran\n   « PARTIE TERMINÉE » (les tours normaux gardent leurs 7 s). */\nconst AMZ_FIN_PARTIE_MS = 2500;\n\n/* AMZ — délai du retour automatique à la boîte « nombre de joueurs ». */\nconst AMZ_RETOUR_AUTO_MS = 5000;"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "retour automatique : délai réglable par la constante",
    "before": "        amzEventBrief('Choose the number of players');\n    }, 5000);",
    "after": "        amzEventBrief('Choose the number of players');\n    }, AMZ_RETOUR_AUTO_MS);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "lecture du TOP 4 enregistré dans le stockage local",
    "before": "function amzEventTopFourParDefaut() {",
    "after": "/**\n * AMZ — le TOP 4 enregistré dans le stockage local (« topfour »), s'il existe\n * et qu'il est complet (quatre lignes avec un pseudo et un score). Renvoie\n * null sinon : on retombe alors sur les valeurs par défaut.\n */\nfunction amzEventTopFourDuStockage() {\n    try {\n        const brut = localStorage.getItem('topfour');\n        if (!brut) { return null; }\n        const board = JSON.parse(brut);\n        if (!Array.isArray(board) || board.length !== 4) { return null; }\n\n        const propre = [];\n        for (let i = 0; i < board.length; i++) {\n            const ligne = board[i];\n            if (!ligne || typeof ligne.pseudo !== 'string' || !ligne.pseudo) { return null; }\n            const score = parseInt(ligne.score, 10);\n            if (!isFinite(score)) { return null; }\n            propre.push({ pseudo: ligne.pseudo, score: score });\n        }\n        return propre.sort(function (a, b) { return b.score - a.score; });\n    } catch (err) {\n        console.log('TOP 4 du stockage illisible :', err && err.message);\n        return null;\n    }\n}\n\nfunction amzEventTopFourParDefaut() {"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "partie solo : le TOP 4 du stockage passe avant les valeurs par défaut",
    "before": "    const defaut = amzEventTopFourParDefaut();\n    amzEventAmorcerClassement(defaut);\n\n    try {\n        renderTopFour(defaut);\n        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });\n    } catch (err) {\n        console.log('TOP 4 par défaut non affiché :', err && err.message);\n    }",
    "after": "    /* AMZ — au chargement, si un TOP 4 complet existe dans le stockage local,\n       c'est LUI qu'on affiche (et qui sert de cible au joueur) ; les valeurs\n       par défaut (55, 32, 23, 12) ne servent que s'il n'y a rien de valide. */\n    const classement = amzEventTopFourDuStockage() || amzEventTopFourParDefaut();\n    amzEventAmorcerClassement(classement);\n\n    try {\n        renderTopFour(classement);\n        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });\n        console.log('[AMZ] TOP 4 de la partie solo :', JSON.stringify(classement));\n    } catch (err) {\n        console.log('TOP 4 non affiché :', err && err.message);\n    }"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "envoi au serveur voisin sans bloquer la fin de partie",
    "before": "        animLottieGMOver.play();\n        lottieGMOver.style.visibility = \"visible\";\n        await sendData({\n            gamestate: \"finish\",\n            gamename: \"arcade basket\",\n            piste: 1\n            },\"192.168.1.157\");",
    "after": "        animLottieGMOver.play();\n        lottieGMOver.style.visibility = \"visible\";\n        /* AMZ — sans « await » : si la machine 192.168.1.157 ne répond pas,\n           l'attente retardait l'écran de fin puis le retour à la boîte de\n           dialogue. La fonction gère elle-même ses erreurs. */\n        sendData({\n            gamestate: \"finish\",\n            gamename: \"arcade basket\",\n            piste: 1\n            },\"192.168.1.157\");"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "dernier tour solo : 2,5 s au lieu de 7 s",
    "before": "        } else {\n\n            hidePlTurn();\n            hideAnimTurn();\n            clock.start(amzTurnSeconds);\n        }\n\n    }, 7000);\n\n}\n\nasync function gestTwoPlayersMode() {",
    "after": "        } else {\n\n            hidePlTurn();\n            hideAnimTurn();\n            clock.start(amzTurnSeconds);\n        }\n\n    /* AMZ — sur le DERNIER tour, la boîte de dialogue doit revenir vite : on\n       n'attend que 2,5 s. Les tours normaux gardent leurs 7 s. */\n    }, numTour >= 5 ? AMZ_FIN_PARTIE_MS : 7000);\n\n}\n\nasync function gestTwoPlayersMode() {"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "commentaire de fin de partie remis à jour",
    "before": "            /* AMZ — en grand événement, le TOP 4 affiché (PLY1…PLY4 et ses\n               valeurs de référence) ne doit pas être recopié dans le stockage\n               local : il ne concerne que les parties normales. */\n            if (amongTopfour) {",
    "after": "            /* AMZ — le TOP 4 est conservé d'une partie à l'autre : il est\n               enregistré dès qu'un rang change (voir\n               amzTopFourAfficherEtEnregistrer). */\n            if (amongTopfour) {"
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
say('TOP 4 DU STOCKAGE LOCAL ET RETOUR ACCÉLÉRÉ — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazyshootUI/renderer/js/renderer.js'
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
  say('  1. relancer l\'application (npm start dans crazyshootUI) ;');
  say('     rien à téléverser sur l\'Arduino');
  say('  2. partie à 1 joueur : l\'écran reprend le TOP 4 enregistré (s\'il');
  say('     existe), sinon 55 / 32 / 23 / 12');
  say('  3. fin de partie : la boîte de dialogue revient en ~8 s au lieu de 12,5 s');
}
say('');
