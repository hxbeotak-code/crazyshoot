#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-tts.js — LA VOIX DIT « PLAYER 1 », L'ÉCRAN ÉCRIT « PLY1 »
 * =========================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-tts.js --dry-run
 *     node patch-crazyshoot-tts.js
 *
 * LE PROBLÈME
 *   Depuis le correctif PLY (section 13), l'écran affiche PLY1 … PLY4. Or la
 *   synthèse vocale ne CONNAÎT pas le mot « PLY1 » : elle l'épelle lettre par
 *   lettre — « P, L, Y, un ». Ce n'est pas ce que l'on veut entendre.
 *
 * CE QUE FAIT LE CORRECTIF
 *   1. Le texte prononcé est traduit au dernier moment : « PLY3 » devient
 *      « PLAYER 3 ». L'affichage, lui, ne change pas : l'écran écrit toujours
 *      PLY1 … PLY4, et les données enregistrées restent PLAYER 1 … PLAYER 4.
 *   2. Un filet de sécurité intercepte TOUTE phrase avant qu'elle soit
 *      prononcée : même une annonce écrite plus tard ailleurs ne pourra plus
 *      faire épeler « PLY1 ».
 *   3. Les quatre « GOAL » (un par joueur) sont remplacés par « tir réussi ».
 *
 * SÉCURITÉ : sauvegarde *.avant-tts, fins de ligne respectées (CRLF/LF),
 * écriture tout-ou-rien, reprise possible, node --check après écriture.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — CE QUI EST AFFICHÉ N\'EST PAS CE QUI EST PRONONCÉ';
const BACKUP_SUFFIX = '.avant-tts';

const OPS = [
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "la voix dit « PLAYER n », l'écran continue d'afficher « PLYn »",
    "before": "function amzEventBrief(texte) {",
    "after": "/* =====================================================================\n   AMZ — CE QUI EST AFFICHÉ N'EST PAS CE QUI EST PRONONCÉ\n   L'écran écrit PLY1 … PLY4 (court, lisible de loin), mais la voix doit\n   dire « PLAYER 1 » … « PLAYER 4 » : « PLY1 » est un mot inconnu, la\n   synthèse vocale l'épelle lettre par lettre. On ne change donc pas\n   l'affichage : on traduit le texte au dernier moment, juste avant de\n   parler. Les données enregistrées, elles, restent PLAYER 1 … PLAYER 4.\n   ===================================================================== */\nconst AMZ_TTS_LU_A_L_ECRAN = /\\bPLY\\s*([1-4])\\b/gi;\nconst AMZ_TTS_PRONONCE = 'PLAYER $1';\n\n/** « PLY3 » -> « PLAYER 3 » ; tout autre nom est renvoyé tel quel. */\nfunction amzTtsNom(nom) {\n    const texte = String(nom === undefined || nom === null ? '' : nom);\n    return /^PLY\\s*([1-4])$/i.test(texte.trim()) ? texte.replace(AMZ_TTS_LU_A_L_ECRAN, AMZ_TTS_PRONONCE) : texte;\n}\n\n/** Remplace « PLY n » par « PLAYER n » dans toute une phrase. */\nfunction amzTtsTexte(texte) {\n    return String(texte === undefined || texte === null ? '' : texte).replace(AMZ_TTS_LU_A_L_ECRAN, AMZ_TTS_PRONONCE);\n}\n\n/**\n * Filet de sécurité : toute phrase prononcée passe par ici, y compris celles\n * que ce correctif ne modifie pas. La voix ne peut donc jamais épeler\n * « PLY1 » à haute voix.\n */\n(function amzTtsInstallerFilet() {\n    try {\n        const synthese = window.speechSynthesis;\n        if (!synthese || typeof synthese.speak !== 'function' || synthese.__amzFiletTts) { return; }\n        const parler = synthese.speak.bind(synthese);\n        synthese.speak = function (phrase) {\n            try {\n                if (phrase && typeof phrase.text === 'string') {\n                    phrase.text = amzTtsTexte(phrase.text);\n                }\n            } catch (err) { /* phrase sans texte : on la laisse passer */ }\n            return parler(phrase);\n        };\n        synthese.__amzFiletTts = true;\n    } catch (err) {\n        console.log('voix : filet de sécurité non installé :', err && err.message);\n    }\n})();\n\nfunction amzEventBrief(texte) {"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "le texte parlé de la boîte de dialogue passe par la traduction",
    "before": "function amzEventBrief(texte) {\n    try {\n        speech.text = texte;",
    "after": "function amzEventBrief(texte) {\n    try {\n        speech.text = amzTtsTexte(texte);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "« Be Ready » (départ de partie) : PLAYER n prononcé",
    "before": "        speech.text = rdplayer1 + \" . Be Ready !!!\";",
    "after": "        speech.text = amzTtsNom(rdplayer1) + \" . Be Ready !!!\";"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "« Be Ready » (changement de joueur) : PLAYER n prononcé",
    "before": "    speech.text = rdp + \" . Be Ready !!!\";",
    "after": "    speech.text = amzTtsNom(rdp) + \" . Be Ready !!!\";"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "« GOAL » devient « tir réussi » (joueur 1)",
    "before": "            if (trj == 1) {\n                scorej1++;\n                    speech.text = \"GOAL\";",
    "after": "            if (trj == 1) {\n                scorej1++;\n                    speech.text = \"tir réussi\";"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "« GOAL » devient « tir réussi » (joueur 2)",
    "before": "            } else if (trj == 2) {\n                scorej2++;\n                                    speech.text = \"GOAL\";",
    "after": "            } else if (trj == 2) {\n                scorej2++;\n                                    speech.text = \"tir réussi\";"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "« GOAL » devient « tir réussi » (joueur 3)",
    "before": "            } else if (trj == 3) {\n                scorej3++;\n                                    speech.text = \"GOAL\";",
    "after": "            } else if (trj == 3) {\n                scorej3++;\n                                    speech.text = \"tir réussi\";"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "« GOAL » devient « tir réussi » (joueur 4)",
    "before": "            } else if (trj == 4) {\n                scorej4++;\n                                    speech.text = \"GOAL\";",
    "after": "            } else if (trj == 4) {\n                scorej4++;\n                                    speech.text = \"tir réussi\";"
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
say('VOIX ET AFFICHAGE — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/js/text-to-speech.js'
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
  say('  2. en grand événement, l\'écran affiche PLY1 … PLY4 et la voix dit');
  say('     « PLAYER 1 » … « PLAYER 4 »');
  say('  3. chaque panier est annoncé par « tir réussi »');
}
say('');
