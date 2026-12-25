#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-ply-topfour.js — LED DU START, BOUTONS AU RELÂCHEMENT,
 *                                   PLY1…PLY4 ET TOP 4 MASQUÉ
 * ==================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-ply-topfour.js --dry-run
 *     node patch-crazyshoot-ply-topfour.js
 *
 * CE QUE FAIT LE CORRECTIF
 *
 * 1. Sketch Arduino — la LED qui clignotait disparaît
 *    « #define LED1 9 » et la fonction blinkled() sont supprimées : elles
 *    bloquaient la boucle une seconde sur deux, ce qui ralentissait la
 *    réaction des boutons START et JOUEURS. La seule LED pilotée est
 *    maintenant celle du bouton START : elle reste ALLUMÉE pendant toute la
 *    partie, s'éteint à la fin. Aucune attente dans la boucle.
 *
 * 2. Sketch Arduino — les boutons agissent au RELÂCHEMENT
 *    amzBoutonFront() ne rend plus « vrai » à l'appui mais à la REMONTÉE du
 *    bouton : on appuie, on choisit, on relâche, et c'est le relâchement qui
 *    compte. Un appui maintenu n'envoie plus de rafale de messages.
 *    La boucle passe aussi de 100 ms à 25 ms : un appui bref ne peut plus
 *    passer entre deux lectures.
 *    Les 2,4 s d'attente avant l'envoi de « st » (START) sont supprimées.
 *
 * 3. Écran — PLY1…PLY4 affichés, PLAYER 1…PLAYER 4 enregistrés
 *    En grand événement, la table des scores, le joueur en cours et
 *    « Be ready !!! » affichent PLY1, PLY2, PLY3, PLY4. Les parties
 *    enregistrées (portail, exports, classements) gardent PLAYER 1 à
 *    PLAYER 4 : la conversion se fait au moment de l'enregistrement.
 *
 * 4. Écran — le panneau TOP 4 est masqué en grand événement
 *    Il est caché quel que soit le nombre de joueurs, SAUF si l'on joue
 *    seul : il sert alors de repère, avec des valeurs par défaut
 *    volontairement basses — 55, 32, 23 puis 12 points.
 *
 * IMPORTANT : le sketch doit être TÉLÉVERSÉ à nouveau sur l'Arduino
 * (crazishootv2/crazishootv2.ino) pour que la LED et le relâchement
 * prennent effet.
 *
 * SÉCURITÉ : sauvegardes *.avant-ply, fins de ligne respectées (CRLF/LF),
 * écriture tout-ou-rien, reprise possible, node --check après écriture.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — GRAND ÉVÉNEMENT : PLY1…PLY4';
const BACKUP_SUFFIX = '.avant-ply';

const OPS = [
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "LED1 devient la LED du bouton START (LED_START)",
    "before": "#define btnPlayers 7   // AMZ — bouton « nombre de joueurs » (mode grand evenement)\n#define LED1 9",
    "after": "#define btnPlayers 7   // AMZ — bouton « nombre de joueurs » (mode grand evenement)\n/* AMZ — la seule LED pilotée est celle du bouton START (broche 9). Elle\n   reste allumée pendant toute la partie. Plus de LED clignotante : son\n   clignotement bloquait la boucle et ralentissait les boutons. */\n#define LED_START 9"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "pinMode de la LED START",
    "before": "  pinMode(LED1, OUTPUT);",
    "after": "  pinMode(LED_START, OUTPUT);"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "LED START éteinte au démarrage",
    "before": "  digitalWrite(LED1,HIGH);\n  //newGame = true;",
    "after": "  digitalWrite(LED_START, LOW);   // AMZ — éteinte tant qu'aucune partie ne court\n  //newGame = true;"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "plus de clignotement dans la boucle : la LED suit l'état de la partie",
    "before": "  if (!shootStart) {\n  blinkled();\n  }else {\n   digitalWrite(LED1,HIGH);\n  }",
    "after": "  /* AMZ — la LED du bouton START reste allumée pendant TOUTE la partie et\n     s'éteint à la fin. L'ancien blinkled() bloquait la boucle une seconde\n     sur deux : les boutons START et JOUEURS paraissaient poussifs. Ici,\n     aucune attente : une simple écriture de broche. */\n  digitalWrite(LED_START, partieEnCours ? HIGH : LOW);"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "drapeau « partie en cours » (LED START allumée)",
    "before": "bool buttonsLocked = false;\n\n/* AMZ — les deux boutons, avec anti-rebond",
    "after": "bool buttonsLocked = false;\nbool partieEnCours = false;   // AMZ — vrai du START à la fin de la partie (LED START)\n\n/* AMZ — les deux boutons, avec anti-rebond"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "boutons : déclenchement au RELÂCHEMENT",
    "before": "/** true UNE seule fois, au moment où le bouton vient d'être pressé. */\nbool amzBoutonFront(AmzBouton &b) {\n  bool brut = (digitalRead(b.pin) == LOW);       // bouton vers GND + INPUT_PULLUP\n  unsigned long t = millis();\n  if (brut != b.dernier) {\n    b.dernier = brut;\n    b.changeAt = t;\n    return false;\n  }\n  if (t - b.changeAt < 25) { return false; }     // anti-rebond\n  if (brut && !b.etat) { b.etat = true; return true; }\n  if (!brut && b.etat) { b.etat = false; }\n  return false;\n}",
    "after": "/**\n * AMZ — true UNE seule fois, au moment où le bouton vient d'être RELÂCHÉ.\n * Le déclenchement se fait à la remontée, comme demandé : on appuie, on\n * choisit, on relâche — le choix n'est validé qu'au relâchement. Un appui\n * maintenu n'envoie donc jamais de rafale de messages.\n */\nbool amzBoutonFront(AmzBouton &b) {\n  bool brut = (digitalRead(b.pin) == LOW);       // bouton vers GND + INPUT_PULLUP\n  unsigned long t = millis();\n  if (brut != b.dernier) {                       // ça bouge : on attend que ça se stabilise\n    b.dernier = brut;\n    b.changeAt = t;\n    return false;\n  }\n  if (t - b.changeAt < 25) { return false; }     // anti-rebond (25 ms)\n  if (brut == b.etat) { return false; }          // état stable inchangé : rien à signaler\n  b.etat = brut;                                 // l'état stable vient de changer\n  return (!brut);                                // vrai uniquement à la remontée\n}"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "START : envoi immédiat de « st » (plus de 2,4 s d'attente)",
    "before": "      for (int dot = 0; dot < 10; dot++) {\n        digitalWrite(LED1, HIGH);\n        delay(200);\n        digitalWrite(LED1, LOW);\n      }\n      delay(400);\n      Serial.println(\"st\");\n      shootStart = true;",
    "after": "      ledFlash(CRGB::Green, 1);        // confirmation brève sur la bande\n      Serial.println(\"st\");\n      shootStart = true;\n      partieEnCours = true;            // la LED du bouton START s'allume (voir loop)"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "fin de partie : la LED START s'éteint",
    "before": "    if (c == 'o') {\n      if (newGame) {\n        count = 0;\n        shootStart = false;\n        newGame = false;\n        Serial.println(\"go\");",
    "after": "    if (c == 'o') {\n      if (newGame) {\n        count = 0;\n        shootStart = false;\n        partieEnCours = false;         // AMZ — la partie est finie\n        digitalWrite(LED_START, LOW);   // LED START éteinte tout de suite (la\n                                       // boucle est bloquée 5,5 s plus bas)\n        newGame = false;\n        Serial.println(\"go\");"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "blinkled() supprimé",
    "before": "void blinkled(){\n   digitalWrite(LED1,HIGH);\n   delay(500);\n    digitalWrite(LED1,LOW);\n     delay(500);\n}\n\n",
    "after": "/* AMZ — blinkled() a été supprimé : il bloquait la boucle une seconde sur\n   deux, ce qui rendait les boutons START et JOUEURS poussifs. La LED du\n   bouton START est désormais pilotée par partieEnCours, sans aucune attente. */\n\n"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "boucle plus réactive (25 ms au lieu de 100 ms)",
    "before": "  delay(100);  // Adjust this if needed for your sensor sensitivity",
    "after": "  /* AMZ — 25 ms au lieu de 100 ms : un appui bref ne passe plus entre deux\n     lectures. L'anti-rebond du capteur de panier est fait plus haut (400 ms). */\n  delay(25);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "noms d'affichage PLY1…PLY4 / noms système PLAYER 1…4",
    "before": "function amzEventResetRuntime(nb) {",
    "after": "/* =====================================================================\n   AMZ — GRAND ÉVÉNEMENT : PLY1…PLY4 À L'ÉCRAN, PLAYER 1…4 DANS LES DONNÉES\n   L'écran (table des scores, nom du joueur en cours, « Be ready !!! »)\n   affiche PLY1 à PLY4, bien plus court lisible de loin. Les enregistrements\n   (portail, exports, classements) gardent les noms complets PLAYER 1 à\n   PLAYER 4 : la conversion se fait au moment d'enregistrer la partie.\n   ===================================================================== */\nconst AMZ_EVENT_PREFIXE_AFFICHAGE = 'PLY';\n\nfunction amzEventNomAffiche(index) {\n    return AMZ_EVENT_PREFIXE_AFFICHAGE + (index + 1);\n}\n\nfunction amzEventNomSysteme(index) {\n    return 'PLAYER ' + (index + 1);\n}\n\n/** « PLY2 » -> « PLAYER 2 » ; tout autre nom est renvoyé tel quel. */\nfunction amzEventNomSystemeDepuisAffiche(nom) {\n    const trouve = /^PLY([1-4])$/.exec(String(nom || ''));\n    return trouve ? amzEventNomSysteme(parseInt(trouve[1], 10) - 1) : String(nom || '');\n}\n\n/**\n * AMZ — panneau TOP 4 en grand événement.\n * Il est masqué (titre « TOP4 », noms et scores) quel que soit le nombre de\n * joueurs, SAUF si l'on joue seul : il sert alors de repère, avec des\n * valeurs par défaut volontairement basses — 55, 32, 23 puis 12 points.\n */\nfunction amzEventAppliquerTopFour(nbJoueurs) {\n    const solo = (parseInt(nbJoueurs, 10) === 1);\n    const basculer = function (selecteur, visible) {\n        const el = document.querySelector(selecteur);\n        if (el) { el.style.visibility = visible ? 'visible' : 'hidden'; }\n    };\n\n    basculer('.middle-line2', solo);\n    basculer('.topfour', solo);\n    basculer('.ranktop', solo);\n\n    if (!solo) { return; }\n\n    const defaut = [\n        { pseudo: amzEventNomAffiche(0), score: 55 },\n        { pseudo: amzEventNomAffiche(1), score: 32 },\n        { pseudo: amzEventNomAffiche(2), score: 23 },\n        { pseudo: amzEventNomAffiche(3), score: 12 }\n    ];\n    try {\n        renderTopFour(defaut);\n        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });\n    } catch (err) {\n        console.log('TOP 4 par défaut non affiché :', err && err.message);\n    }\n}\n\nfunction amzEventResetRuntime(nb) {"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "noms de joueurs affichés en PLY1…PLY4",
    "before": "    for (let i = 0; i < 4; i++) {\n        gamePlayers[i].pseudo = 'PLAYER ' + (i + 1);",
    "after": "    /* AMZ — l'écran affiche PLY1…PLY4 ; PLAYER 1…4 ne sert qu'aux données. */\n    for (let i = 0; i < 4; i++) {\n        gamePlayers[i].pseudo = amzEventNomAffiche(i);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "joueur en cours affiché en PLY",
    "before": "    player1 = 'PLAYER 1'; player2 = 'PLAYER 2'; player3 = 'PLAYER 3'; player4 = 'PLAYER 4';\n    rdplayer1 = 'PLAYER 1'; rdplayer2 = 'PLAYER 2'; rdplayer3 = 'PLAYER 3'; rdplayer4 = 'PLAYER 4';",
    "after": "    player1 = amzEventNomAffiche(0); player2 = amzEventNomAffiche(1);\n    player3 = amzEventNomAffiche(2); player4 = amzEventNomAffiche(3);\n    rdplayer1 = player1; rdplayer2 = player2; rdplayer3 = player3; rdplayer4 = player4;"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "TOP 4 masqué, sauf en partie solo (valeurs par défaut)",
    "before": "    document.querySelector('.middle-line2').style.visibility = 'visible';\n    document.querySelector('.topfour').style.visibility = 'visible';\n    document.querySelector('.ranktop').style.visibility = 'visible';",
    "after": "    /* AMZ — TOP 4 masqué en grand événement, sauf en partie solo. */\n    amzEventAppliquerTopFour(nbJoueurs);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "TOP 4 masqué dès l'ouverture du mode grand événement",
    "before": "    amzEventShowEnded = false;\n    amzEventLastWinner = '';\n    amzEventRender();\n\n    /* L'Arduino doit être réarmé",
    "after": "    amzEventShowEnded = false;\n    amzEventLastWinner = '';\n    amzEventRender();\n    amzEventAppliquerTopFour(amzEventMachine.state.count);\n\n    /* L'Arduino doit être réarmé"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "données enregistrées en PLAYER 1…4",
    "before": "    for (let i = 0; i < nb; i++) {\n        const scores = (gamePlayers[i].scores || []).slice(0, 5);\n        players.push({\n            name: gamePlayers[i].pseudo,",
    "after": "    for (let i = 0; i < nb; i++) {\n        const scores = (gamePlayers[i].scores || []).slice(0, 5);\n        players.push({\n            /* PLY1 à l'écran, PLAYER 1 dans les données (portail, exports). */\n            name: amzEventNomSystemeDepuisAffiche(gamePlayers[i].pseudo),"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "vainqueur : position mémorisée",
    "before": "    let winner = null;\n    players.forEach(function (p) {\n        if (winner === null || p.total > winner.total) { winner = p; }\n    });",
    "after": "    let winner = null;\n    let winnerIndex = 0;\n    players.forEach(function (p, i) {\n        if (winner === null || p.total > winner.total) { winner = p; winnerIndex = i; }\n    });"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "vainqueur annoncé en PLY",
    "before": "    amzEventLastWinner = winner ? (winner.name + ' — ' + winner.total + ' PTS') : '';",
    "after": "    /* Le nom affiché reste PLY1…PLY4 (les données, elles, disent PLAYER n). */\n    const amzVainqueurAffiche = gamePlayers[winnerIndex] ? gamePlayers[winnerIndex].pseudo : '';\n    amzEventLastWinner = winner ? (amzVainqueurAffiche + ' — ' + winner.total + ' PTS') : '';"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "commentaire LED1 du capteur supprimé",
    "before": "    unsigned long currentTime = millis();\n    //digitalWrite(LED1, HIGH);\n    // If it's been less than 5 seconds since the last score",
    "after": "    unsigned long currentTime = millis();\n    // If it's been less than 5 seconds since the last score"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "commentaire LED1 de fin de boucle supprimé",
    "before": "  } else {\n    // digitalWrite(LED1, LOW);\n    /*for (int dot = 0; dot < NUM_LEDS; dot++) {",
    "after": "  } else {\n    /*for (int dot = 0; dot < NUM_LEDS; dot++) {"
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
say('LED DU START, BOUTONS AU RELÂCHEMENT, PLY1…PLY4 ET TOP 4 — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazishootv2/crazishootv2.ino',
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
const inoSrc = readIfExists('crazishootv2/crazishootv2.ino');
const renSrc = readIfExists('crazyshootUI/renderer/js/renderer.js') || '';
if (renSrc.includes(MARKER) && inoSrc.includes('LED_START')) {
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
  say('     (sans cela, ni la LED du START ni le relâchement ne changent)');
  say('  2. npm start dans crazyshootUI puis « Envoyer à l\'application »');
  say('  3. en grand événement : PLY1…PLY4 à l\'écran, aucun panneau TOP 4,');
  say('     sauf en partie à 1 joueur (55, 32, 23, 12 points par défaut)');
  say('  4. la LED du bouton START s\'allume au départ de la partie et');
  say('     s\'éteint à la fin');
}
say('');
