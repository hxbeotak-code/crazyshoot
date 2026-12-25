#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-redemarrage.js — L'ÉCRAN NE RÉAGISSAIT PLUS DU TOUT
 * ====================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-redemarrage.js --dry-run   (simulation)
 *     node patch-crazyshoot-redemarrage.js             (applique)
 *
 * LES DEUX PROBLÈMES CORRIGÉS
 *
 * 1. L'écran est mort au chargement (cause principale)
 *    Dans la console de l'application :
 *
 *        Uncaught Error: Cannot find module './amz-event-machine.js'
 *        Require stack: …\crazyshootUI\renderer\index.html
 *            at renderer.js:421:28
 *
 *    renderer.js faisait require('./amz-event-machine.js'). Or, dans un
 *    écran Electron chargé par <script src="js/renderer.js">, un require
 *    relatif part du dossier de index.html (renderer\), pas du dossier du
 *    script (renderer\js\) : le module cherché était
 *    renderer\amz-event-machine.js, qui n'existe pas. L'exception coupait
 *    renderer.js AVANT la ligne qui écoute les envois du portail : plus
 *    aucune configuration n'était reçue, et aucune relance n'était demandée.
 *
 *    Correctif : le module est chargé par une balise
 *    <script src="js/amz-event-machine.js"> dans index.html (il s'expose
 *    aussi sur window.amzEventMachine), et renderer.js ne l'appelle
 *    qu'enveloppé dans un try/catch. Même si le module disparaissait, le
 *    reste de l'application continuerait de fonctionner.
 *
 * 2. Relance : un vrai redémarrage, pas un rechargement
 *    Le correctif précédent rechargeait la page (webContents.reload). Le
 *    mécanisme d'origine — celui qui fonctionnait — est app.relaunch() suivi
 *    de app.exit(0) : l'application redémarre entièrement. C'est ce
 *    mécanisme qui est rétabli ici, à l'identique, à chaque configuration
 *    reçue du AMZ Game Manager (mode normal comme mode grand événement).
 *
 * SÉCURITÉ
 *   - sauvegardes *.avant-redemarrage, fins de ligne respectées (CRLF/LF),
 *     écriture tout-ou-rien, reprise possible, node --check après écriture ;
 *   - les modifications du point 2 sont IGNORÉES (sans erreur) si le
 *     correctif de relance n'est pas installé : l'ancien mécanisme est alors
 *     déjà celui du dépôt.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — VRAI REDÉMARRAGE';
const BACKUP_SUFFIX = '.avant-redemarrage';

/* ------------------------------------------------------------------ */
/* Chargeur sûr du module des boutons                                  */
/* ------------------------------------------------------------------ */

const CHARGEUR = [
  '/* AMZ — chargement du module des boutons (mode grand événement).',
  '   Le module est chargé par <script src="js/amz-event-machine.js"> dans',
  '   index.html : dans un écran Electron, un require relatif part du dossier',
  '   de index.html (renderer\\) et non de renderer\\js\\, ce qui provoquait',
  '   « Cannot find module \'./amz-event-machine.js\' » et tuait tout l\'écran.',
  '   Repli sur require si la balise manquait — et surtout : jamais d\'exception',
  '   non attrapée, sinon plus aucune configuration n\'est reçue. */',
  'var amzEventMachineLib = null;',
  'try {',
  '    if (typeof window !== \'undefined\' && window.amzEventMachine) {',
  '        amzEventMachineLib = window.amzEventMachine;',
  '    } else {',
  '        amzEventMachineLib = require(\'./js/amz-event-machine.js\');',
  '    }',
  '} catch (err) {',
  '    amzEventMachineLib = null;',
  '    console.log(\'AMZ — module des boutons indisponible :\', err && err.message);',
  '}'
].join('\n');

const GARDE_ACTIVATE = [
  'function amzEventActivate(config) {',
  '    if (!amzEventMachineLib) {',
  '        console.log(\'AMZ — mode grand événement indisponible : module amz-event-machine.js introuvable\');',
  '        return;',
  '    }',
  ''
].join('\n');

const EXPORT_DOUBLE = [
  '/* Double exposition : chargé par <script> dans l\'écran (window.amzEventMachine)',
  '   ou par require dans les tests Node (module.exports). */',
  'if (typeof module !== \'undefined\' && module.exports) {',
  '  module.exports = { createMachine: createMachine };',
  '}',
  'if (typeof window !== \'undefined\') {',
  '  window.amzEventMachine = { createMachine: createMachine };',
  '}'
].join('\n');

/* ------------------------------------------------------------------ */
/* Redémarrage complet (mécanisme d'origine)                           */
/* ------------------------------------------------------------------ */

const MAIN_MODE_AVANT = [
  '  var AMZ_REFRESH_MODE = \'reload\';',
  '  var AMZ_REFRESH_DELAY_MS = 1200;      // le portail envoie souvent 2 requêtes d\'affilée'
].join('\n');

const MAIN_MODE_APRES = [
  '  /* Redémarrage complet de l\'application (et non un simple rechargement de',
  '     l\'écran) : app.relaunch() puis app.exit(0), le mécanisme d\'origine. */',
  '  var AMZ_REFRESH_DELAY_MS = 1500;      // le portail envoie souvent 2 requêtes d\'affilée'
].join('\n');

const MAIN_RESTART_AVANT = [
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
  '  }'
].join('\n');

const MAIN_RESTART_APRES = [
  '  /* AMZ — VRAI REDÉMARRAGE : exactement le mécanisme d\'origine, celui qui',
  '     fonctionnait avant les correctifs. L\'application est relancée en',
  '     entier : app.relaunch() arme la relance, app.exit(0) ferme l\'instance',
  '     courante. */',
  '  function restartApp() {',
  '    if (amzRelaunchEnCours) { return; }',
  '    amzRelaunchEnCours = true;',
  '    console.log(\'[AMZ] redémarrage de l’application…\');',
  '    try {',
  '      if (serverInstance && typeof serverInstance.close === \'function\') {',
  '        serverInstance.close();          // libère le port 3000 pour la nouvelle instance',
  '      }',
  '    } catch (err) { /* le port est libéré de toute façon à la sortie */ }',
  '    app.relaunch();',
  '    app.exit(0);',
  '  }'
].join('\n');

const MAIN_APPLIQUER_AVANT = [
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
  '  }'
].join('\n');

const MAIN_APPLIQUER_APRES = [
  '  function amzAppliquerConfiguration(raison) {',
  '    if (amzRelaunchEnCours) { return; }',
  '    console.log(\'[AMZ] redémarrage demandé (\' + raison + \')\');',
  '    restartApp();          // redémarrage complet, jamais un simple rechargement',
  '  }'
].join('\n');

const MAIN_COMMENTAIRE_AVANT = [
  '     Par défaut on recharge simplement la page : environ 0,5 s, et le port',
  '     série / l\'Arduino restent ouverts. Passez AMZ_REFRESH_MODE à',
  '     \'restart\' pour relancer complètement Electron (environ 3 s : le port',
  '     COM est refermé puis réouvert, ce qui réinitialise la carte). */'
].join('\n');

const MAIN_COMMENTAIRE_APRES = [
  '     L\'application est complètement relancée (app.relaunch + app.exit),',
  '     comme avant les correctifs : le port série est refermé puis réouvert et',
  '     l\'écran repart de zéro avec la nouvelle configuration. */'
].join('\n');

/* ------------------------------------------------------------------ */
/* Les opérations                                                      */
/* ------------------------------------------------------------------ */

/* Groupe 1 — l'écran doit cesser de mourir au chargement (toujours requis). */
const OPS_REQUISES = [
  {
    file: 'crazyshootUI/renderer/index.html',
    label: 'chargement du module des boutons par une balise <script>',
    before: '  <script src="js/renderer.js"></script>',
    after: [
      '  <!-- AMZ — module du mode grand événement (exposé sur window.amzEventMachine) -->',
      '  <script src="js/amz-event-machine.js"></script>',
      '  <script src="js/renderer.js"></script>'
    ].join('\n')
  },
  {
    file: 'crazyshootUI/renderer/js/amz-event-machine.js',
    label: 'module utilisable par <script> ET par require',
    before: 'module.exports = { createMachine: createMachine };',
    after: EXPORT_DOUBLE
  },
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: 'plus de require non protégé (l\'écran ne meurt plus au chargement)',
    before: 'const amzEventMachineLib = require(\'./amz-event-machine.js\');',
    after: CHARGEUR
  },
  {
    file: 'crazyshootUI/renderer/js/renderer.js',
    label: 'mode grand événement : abandon propre si le module manque',
    before: 'function amzEventActivate(config) {\n    const cfg = config || {};',
    after: GARDE_ACTIVATE + '    const cfg = config || {};'
  }
];

/* Groupe 2 — remplacer le rechargement par un vrai redémarrage.
   Ignoré sans erreur si le correctif de relance n'est pas installé. */
const OPS_REDEMARRAGE = [
  {
    file: 'crazyshootUI/main.js',
    label: 'commentaire : redémarrage complet',
    before: MAIN_COMMENTAIRE_AVANT,
    after: MAIN_COMMENTAIRE_APRES
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'suppression de l\'option de rechargement',
    before: MAIN_MODE_AVANT,
    after: MAIN_MODE_APRES
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'restartApp : app.relaunch() + app.exit(0) comme à l\'origine',
    before: MAIN_RESTART_AVANT,
    after: MAIN_RESTART_APRES
  },
  {
    file: 'crazyshootUI/main.js',
    label: 'application de la configuration = redémarrage complet',
    before: MAIN_APPLIQUER_AVANT,
    after: MAIN_APPLIQUER_APRES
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
let ignores = 0;

function rel(p) { return path.relative(root, p) || p; }
function say(msg) { console.log(msg); }
function good(msg) { console.log('  OK    ' + msg); }
function bad(msg) { errors++; console.log('  ÉCHEC ' + msg); }
function skip(msg) { ignores++; console.log('  —     ' + msg); }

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
say('ÉCRAN MUET + VRAI REDÉMARRAGE — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

/* 1. dépôt attendu */
const required = [
  'crazyshootUI/main.js',
  'crazyshootUI/renderer/index.html',
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/js/amz-event-machine.js'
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
  if (readIfExists('crazyshootUI/renderer/js/amz-event-machine.js') === null) {
    say('');
    say('  → le module renderer/js/amz-event-machine.js manque : réinstallez');
    say('    d\'abord le correctif du mode grand événement (patch-crazyshoot-evenement.js).');
  }
  process.exit(1);
}

/* 2. déjà corrigé ? */
say('');
say('2. État du dépôt');
const rendererSrc = readIfExists('crazyshootUI/renderer/js/renderer.js');
const dejaCorrige = rendererSrc.includes("require('./js/amz-event-machine.js')");
if (dejaCorrige) {
  if (!force) {
    say('  Ce correctif est DÉJÀ installé : rien à faire.');
    process.exit(0);
  }
  say('  Correctif déjà présent, --force demandé : on continue.');
} else {
  good('correctif absent : le script est applicable');
}

/* 3. préparation (rien n'est écrit) */
say('');
say('3. Analyse des modifications');
const groupes = [
  { titre: 'a) l\'écran ne meurt plus au chargement', ops: OPS_REQUISES, optionnel: false },
  { titre: 'b) redémarrage complet au lieu d\'un rechargement', ops: OPS_REDEMARRAGE, optionnel: true }
];

const plans = {};

groupes.forEach((groupe) => {
  say('  ' + groupe.titre);

  /* le groupe est-il applicable ? (au moins une ancre présente, ou déjà fait) */
  const parFichier = {};
  groupe.ops.forEach((op) => { (parFichier[op.file] = parFichier[op.file] || []).push(op); });

  const etat = {};
  Object.keys(parFichier).forEach((file) => {
    const raw = readIfExists(file);
    if (raw === null) { etat[file] = null; return; }
    etat[file] = { raw: raw, eol: detectEol(raw), text: toLf(raw) };
  });

  const dejaFait = groupe.ops.every((op) => {
    const e = etat[op.file];
    return e && e.text.includes(op.after);
  });
  if (dejaFait) {
    say('    · déjà en place');
    return;
  }

  if (groupe.optionnel) {
    const auMoinsUne = groupe.ops.some((op) => {
      const e = etat[op.file];
      return e && e.text.includes(op.before);
    });
    if (!auMoinsUne) {
      skip('ignoré : le correctif de relance n\'est pas installé,');
      skip('        l\'ancien mécanisme de redémarrage est déjà en place.');
      return;
    }
  }

  Object.keys(parFichier).forEach((file) => {
    const e = etat[file];
    if (!e) { bad('fichier introuvable : ' + file); return; }
    if (!plans[file]) { plans[file] = { eol: e.eol, text: e.text, changes: [] }; }
    const plan = plans[file];

    say('    ' + rel(absOf(file)) + ' — ' + eolName(plan.eol));

    parFichier[file].forEach((op) => {
      if (plan.text.includes(op.after)) {
        say('      · ' + op.label + ' : déjà en place');
        return;
      }
      const count = plan.text.split(op.before).length - 1;
      if (count === 0) {
        if (groupe.optionnel) { skip(op.label + ' : ancre absente, ignoré'); return; }
        bad(op.label + '\n          → ' + rel(absOf(file)) + ' : ' + anchorHint(plan.text, op.before));
        return;
      }
      if (count > 1) {
        bad(op.label + '\n          → ' + rel(absOf(file)) + ' : ancre présente ' + count + ' fois');
        return;
      }
      plan.text = plan.text.replace(op.before, op.after);
      plan.changes.push(op.label);
      good(op.label);
    });
  });
});

/* 4. erreurs ? on s'arrête avant d'écrire */
if (errors > 0) {
  say('');
  say('ARRÊT — ' + errors + ' problème(s) détecté(s). AUCUN fichier n\'a été modifié.');
  say('Rien n\'a été touché : vous pouvez corriger et relancer.');
  process.exit(1);
}

/* 5. écriture */
say('');
say('4. Écriture des fichiers modifiés');
let ecrit = 0;
Object.keys(plans).forEach((file) => {
  const plan = plans[file];
  if (plan.changes.length === 0) { say('  · ' + file + ' : rien à changer'); return; }
  if (dryRun) {
    writes++;
    ecrit++;
    good(file + ' (' + plan.changes.length + ' modification(s))');
    return;
  }
  const abs = absOf(file);
  if (!noBackup) {
    const copy = abs + BACKUP_SUFFIX;
    if (!fs.existsSync(copy)) {
      fs.copyFileSync(abs, copy);
      say('  · sauvegarde : ' + rel(copy));
    }
  }
  fs.writeFileSync(abs, fromLf(plan.text, plan.eol), 'utf8');
  writes++;
  ecrit++;
  good(file + ' (' + plan.changes.length + ' modification(s))');
});
if (ecrit === 0) { say('  · aucun fichier à modifier'); }

/* 6. syntaxe */
say('');
say('5. Vérification de la syntaxe JavaScript');
const jsFiles = [
  'crazyshootUI/main.js',
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/js/amz-event-machine.js'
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
  say('TERMINÉ AVEC ' + errors + ' ERREUR(S). Les fichiers écrits ont une sauvegarde *.avant-redemarrage.');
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
  say('     la console ne doit plus afficher « Cannot find module \'./amz-event-machine.js\' »');
  say('  2. game manager → « Envoyer à l\'application » :');
  say('       handleExternalData in main process: { … }');
  say('       [AMZ] redémarrage demandé (configuration du portail)');
  say('       [AMZ] redémarrage de l’application…');
  say('     puis la fenêtre se ferme, se rouvre, et l\'écran part sur la');
  say('     configuration envoyée (joueurs + durée du tour, ou mode événement).');
}
say('');
