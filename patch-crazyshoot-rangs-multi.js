#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-rangs-multi.js — BARRE DES RANGS POUR 2, 3 ET 4 JOUEURS,
 *                                   ET RETOUR RAPIDE À LA BOÎTE
 * ==================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-rangs-multi.js --dry-run
 *     node patch-crazyshoot-rangs-multi.js
 *
 * LES DEUX CHANGEMENTS
 *
 * 1. La barre verticale de classement et ses numéros de rang reviennent pour
 *    les parties à 2, 3 et 4 joueurs. Le masquage de la partie solo posé en
 *    « !important » n'était jamais levé : une fois une partie à un joueur
 *    jouée, la barre restait invisible pour toutes les parties suivantes.
 *    Elle est maintenant réaffichée au début de chaque partie, avec seulement
 *    les numéros des joueurs présents (1 et 2 pour deux joueurs, etc.).
 *
 * 2. Le retour à la boîte « nombre de joueurs » est aussi rapide qu'en solo
 *    pour 2, 3 et 4 joueurs :
 *      - le dernier tour n'attend plus 7 s mais 2,5 s (AMZ_FIN_PARTIE_MS) ;
 *      - l'envoi réseau vers 192.168.1.157 n'est plus attendu (« await »),
 *        donc une machine absente ne retarde plus la fin de partie.
 *
 * À appliquer après patch-crazyshoot-top4-local.js.
 *
 * SÉCURITÉ : sauvegarde *.avant-rangsmulti, fins de ligne respectées
 * (CRLF/LF), écriture tout-ou-rien, reprise possible, node --check.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — barre verticale des rangs : affichée pour 2, 3 ou 4 joueurs';
const BACKUP_SUFFIX = '.avant-rangsmulti';

const OPS = [
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "barre des rangs réaffichable (2, 3 et 4 joueurs)",
    "before": "function amzEventMasquerRangsLive() {\n    const cacher = function (selecteur) {\n        const el = document.querySelector(selecteur);\n        if (!el || !el.style || !el.style.setProperty) { return; }\n        /* !important : aucune règle de style ni animation ne peut rallumer\n           la barre ; display:none retire aussi la place qu'elle occupait. */\n        el.style.setProperty('visibility', 'hidden', 'important');\n        el.style.setProperty('display', 'none', 'important');\n    };\n\n    cacher('.middle-line');\n    ['1', '2', '3', '4'].forEach(function (numero) {\n        cacher('.pulsating-rang' + numero);\n    });\n}",
    "after": "function amzEventMasquerRangsLive() {\n    const cacher = function (selecteur) {\n        const el = document.querySelector(selecteur);\n        if (!el || !el.style || !el.style.setProperty) { return; }\n        /* !important : aucune règle de style ni animation ne peut rallumer\n           la barre ; display:none retire aussi la place qu'elle occupait. */\n        el.style.setProperty('visibility', 'hidden', 'important');\n        el.style.setProperty('display', 'none', 'important');\n    };\n\n    cacher('.middle-line');\n    ['1', '2', '3', '4'].forEach(function (numero) {\n        cacher('.pulsating-rang' + numero);\n    });\n}\n\n/**\n * AMZ — barre verticale des rangs : affichée pour 2, 3 ou 4 joueurs, masquée\n * en partie solo. On retire d'abord le masquage posé en !important par\n * amzEventMasquerRangsLive(), sinon une partie solo jouée plus tôt laisserait\n * la barre invisible pour les parties suivantes.\n */\nfunction amzEventAfficherRangsLive(nbJoueurs) {\n    const nb = Math.min(4, Math.max(1, parseInt(nbJoueurs, 10) || 1));\n\n    if (nb === 1) {\n        amzEventMasquerRangsLive();\n        return;\n    }\n\n    const montrer = function (selecteur, visible) {\n        const el = document.querySelector(selecteur);\n        if (!el || !el.style) { return; }\n        el.style.removeProperty('display');            // le masquage du solo est levé\n        el.style.removeProperty('visibility');\n        el.style.setProperty('visibility', visible ? 'visible' : 'hidden', 'important');\n    };\n\n    montrer('.middle-line', true);\n    for (let numero = 1; numero <= 4; numero++) {\n        montrer('.pulsating-rang' + numero, numero <= nb);\n    }\n}"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "début de partie : la barre des rangs suit le nombre de joueurs",
    "before": "    if (nbJoueurs === 1) {\n        /* AMZ — partie solo : la barre verticale de classement en direct et\n           ses numéros de rang (1 à 4) sont masqués, même si une règle de\n           style ou une animation tente de les rallumer. */\n        amzEventMasquerRangsLive();\n    } else {\n        document.querySelector('.middle-line').style.visibility = 'visible';\n        document.querySelector('.pulsating-rang3').style.visibility = 'visible';\n        document.querySelector('.pulsating-rang4').style.visibility = 'visible';\n    }",
    "after": "    /* AMZ — barre verticale de classement en direct : masquée en partie solo,\n       affichée pour 2, 3 ou 4 joueurs (avec uniquement les numéros des joueurs\n       présents). Le masquage du solo est levé, sinon la barre resterait\n       invisible après une partie à un joueur. */\n    amzEventAfficherRangsLive(nbJoueurs);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "gestTwoPlayersMode : dernier tour en 2,5 s",
    "before": "            } else {\n\n                hidePlTurn();\n                hideAnimTurn();\n                clock.start(amzTurnSeconds);\n            }\n\n        }, 7000);",
    "after": "            } else {\n\n                hidePlTurn();\n                hideAnimTurn();\n                clock.start(amzTurnSeconds);\n            }\n\n        }, (numTour >= 5 && trj == 2) ? AMZ_FIN_PARTIE_MS : 7000);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "gestTwoPlayersMode : envoi réseau non bloquant",
    "before": "         document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);*/\n\n        if (numTour < 5) {\n\n            playerTurn(player1,rdplayer1)\n\n        } else {\n            animLottieGMOver.play();\n            lottieGMOver.style.visibility = \"visible\";\n            await sendData({\n                gamestate: \"finish\",\n                gamename: \"arcade basket\",\n                piste: 1\n                },\"192.168.1.157\");",
    "after": "         document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);*/\n\n        if (numTour < 5) {\n\n            playerTurn(player1,rdplayer1)\n\n        } else {\n            animLottieGMOver.play();\n            lottieGMOver.style.visibility = \"visible\";\n            /* AMZ — plus d'attente réseau : la fin de partie ne dépend pas de la\n           machine 192.168.1.157. */\n        sendData({\n                gamestate: \"finish\",\n                gamename: \"arcade basket\",\n                piste: 1\n                },\"192.168.1.157\");"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "gestThreePlayersMode : dernier tour en 2,5 s",
    "before": "            scorej3 = 0;\n            numTour++;\n            document.querySelector('.td1' + numTour).style.visibility = \"visible\";\n            document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;\n            document.querySelector('.current_score').innerText = \"000\";\n\n            if (numTour > 5) {\n                shootStart = false;\n                setTimeout(() => {\n                    port.write(\"o\");\n                    amzEventGameOver();\n                    hideAnimTurn();\n\n                    const  SORTEDPLAYERS = gamePlayers.sort((a, b) => b.sumscore - a.sumscore);\n                    document.querySelector('.player_name').innerHTML = SORTEDPLAYERS[0].pseudo;\n                    document.querySelector('.current_score').innerText = SORTEDPLAYERS[0].sumscore;\n\n                }, 500);\n\n            } else {\n                animLottieCDown.stop();\n                hidePlTurn();\n                hideAnimTurn();\n                clock.start(amzTurnSeconds);\n            }\n\n        }, 7000);",
    "after": "            scorej3 = 0;\n            numTour++;\n            document.querySelector('.td1' + numTour).style.visibility = \"visible\";\n            document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;\n            document.querySelector('.current_score').innerText = \"000\";\n\n            if (numTour > 5) {\n                shootStart = false;\n                setTimeout(() => {\n                    port.write(\"o\");\n                    amzEventGameOver();\n                    hideAnimTurn();\n\n                    const  SORTEDPLAYERS = gamePlayers.sort((a, b) => b.sumscore - a.sumscore);\n                    document.querySelector('.player_name').innerHTML = SORTEDPLAYERS[0].pseudo;\n                    document.querySelector('.current_score').innerText = SORTEDPLAYERS[0].sumscore;\n\n                }, 500);\n\n            } else {\n                animLottieCDown.stop();\n                hidePlTurn();\n                hideAnimTurn();\n                clock.start(amzTurnSeconds);\n            }\n\n        }, (numTour >= 5 && trj == 3) ? AMZ_FIN_PARTIE_MS : 7000);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "gestThreePlayersMode : envoi réseau non bloquant",
    "before": "         document.querySelector('.td36').innerText = padNumber(sumArray(gamePlayers[2].scores), 3);*/\n        if (numTour < 5) {\n\n            playerTurn(player1,rdplayer1)\n\n        } else {\n            animLottieGMOver.play();\n            lottieGMOver.style.visibility = \"visible\";\n            await sendData({\n                gamestate: \"finish\",\n                gamename: \"arcade basket\",\n                piste: 1\n                },\"192.168.1.157\");",
    "after": "         document.querySelector('.td36').innerText = padNumber(sumArray(gamePlayers[2].scores), 3);*/\n        if (numTour < 5) {\n\n            playerTurn(player1,rdplayer1)\n\n        } else {\n            animLottieGMOver.play();\n            lottieGMOver.style.visibility = \"visible\";\n            /* AMZ — plus d'attente réseau : la fin de partie ne dépend pas de la\n           machine 192.168.1.157. */\n        sendData({\n                gamestate: \"finish\",\n                gamename: \"arcade basket\",\n                piste: 1\n                },\"192.168.1.157\");"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "gestFourPlayersMode : dernier tour en 2,5 s",
    "before": "            scorej4 = 0;\n            numTour++;\n            document.querySelector('.td1' + numTour).style.visibility = \"visible\";\n            document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;\n            document.querySelector('.current_score').innerText = \"000\";\n\n            if (numTour > 5) {\n                shootStart = false;\n                setTimeout(() => {\n                    port.write(\"o\");\n                    amzEventGameOver();\n                    hideAnimTurn();\n\n                    const  SORTEDPLAYERS = gamePlayers.sort((a, b) => b.sumscore - a.sumscore);\n                    document.querySelector('.player_name').innerHTML = SORTEDPLAYERS[0].pseudo;\n                    document.querySelector('.current_score').innerText = SORTEDPLAYERS[0].sumscore;\n\n                }, 500);\n\n            } else {\n                animLottieCDown.stop();\n                hidePlTurn();\n                hideAnimTurn();\n                clock.start(amzTurnSeconds);\n            }\n\n        }, 7000);",
    "after": "            scorej4 = 0;\n            numTour++;\n            document.querySelector('.td1' + numTour).style.visibility = \"visible\";\n            document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;\n            document.querySelector('.current_score').innerText = \"000\";\n\n            if (numTour > 5) {\n                shootStart = false;\n                setTimeout(() => {\n                    port.write(\"o\");\n                    amzEventGameOver();\n                    hideAnimTurn();\n\n                    const  SORTEDPLAYERS = gamePlayers.sort((a, b) => b.sumscore - a.sumscore);\n                    document.querySelector('.player_name').innerHTML = SORTEDPLAYERS[0].pseudo;\n                    document.querySelector('.current_score').innerText = SORTEDPLAYERS[0].sumscore;\n\n                }, 500);\n\n            } else {\n                animLottieCDown.stop();\n                hidePlTurn();\n                hideAnimTurn();\n                clock.start(amzTurnSeconds);\n            }\n\n        }, (numTour >= 5 && trj == 4) ? AMZ_FIN_PARTIE_MS : 7000);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "gestFourPlayersMode : envoi réseau non bloquant",
    "before": "            playerTurn(player1,rdplayer1)\n        } else {\n            animLottieGMOver.play();\n            lottieGMOver.style.visibility = \"visible\";\n            await sendData({\n                gamestate: \"finish\",\n                gamename: \"arcade basket\",\n                piste: 1\n                },\"192.168.1.157\");",
    "after": "            playerTurn(player1,rdplayer1)\n        } else {\n            animLottieGMOver.play();\n            lottieGMOver.style.visibility = \"visible\";\n            /* AMZ — plus d'attente réseau : la fin de partie ne dépend pas de la\n           machine 192.168.1.157. */\n        sendData({\n                gamestate: \"finish\",\n                gamename: \"arcade basket\",\n                piste: 1\n                },\"192.168.1.157\");"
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
say('BARRE DES RANGS (2-4 JOUEURS) ET RETOUR RAPIDE — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/index.html'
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
  say('  2. partie à 2, 3 ou 4 joueurs : la barre verticale des rangs est de');
  say('     retour, y compris après une partie à un joueur');
  say('  3. fin de partie à 2, 3 ou 4 joueurs : la boîte de dialogue revient');
  say('     en ~8 s comme en solo');
}
say('');
