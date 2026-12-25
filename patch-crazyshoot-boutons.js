#!/usr/bin/env node
'use strict';

/**
 * patch-crazyshoot-boutons.js — LES BOUTONS DE LA BORNE NE RÉPONDENT PAS
 * ======================================================================
 *
 * À lancer depuis la racine du dépôt crazyshoot :
 *
 *     node patch-crazyshoot-boutons.js --dry-run
 *     node patch-crazyshoot-boutons.js
 *
 * LES TROIS SYMPTÔMES (et leurs causes)
 *
 * 1. « Les chiffres s'incrémentent tout seuls »
 *    Le sketch ajoutait la broche 7 au mode grand événement, mais SANS
 *    pinMode(btnPlayers, INPUT_PULLUP). La broche flottait : elle était lue
 *    tantôt HIGH tantôt LOW, le bouton se croyait appuyé sans arrêt, et
 *    l'application recevait « pb » en continu — donc 1 → 2 → 3 → 4 → 1…
 *
 * 2. « L'appui sur le bouton 7 ne déclenche rien »
 *    Même cause : le sketch était déjà en train d'envoyer « pb ». Et la
 *    lecture bloquante « while (digitalRead(...) == LOW) { delay(10); } »
 *    pouvait geler la boucle, donc la lecture de START aussi.
 *
 * 3. « START ne démarre pas »
 *    Deux causes cumulées : la boucle gelée ci-dessus, et les commandes
 *    envoyées collées. L'application écrivait « b1 » puis « g » d'un seul
 *    trait ; l'Arduino les recevait comme la chaîne « b1g », ne reconnaissait
 *    ni l'une ni l'autre, restait verrouillé et sans nouvelle partie : START
 *    n'envoyait jamais « st ».
 *
 * CE QUE FAIT LE CORRECTIF
 *   Sketch Arduino
 *     - pinMode(btnPlayers, INPUT_PULLUP) : la broche 7 est stabilisée ;
 *     - lecture anti-rebond non bloquante (un appui = un message) ;
 *     - décodage des commandes série une par une (« b1g » fonctionne).
 *   Application
 *     - « b1 » puis « g » sont envoyés séparément (200 ms d'écart) ;
 *     - la boîte de dialogue utilise les polices de l'application (Veneer,
 *       celle des noms de joueurs et des scores) ;
 *     - plus aucun numéro de broche affiché à l'écran.
 *
 * IMPORTANT : le sketch doit être TÉLÉVERSÉ à nouveau sur l'Arduino
 * (crazishootv2/crazishootv2.ino) pour que les boutons répondent.
 *
 * SÉCURITÉ : sauvegardes *.avant-boutons, fins de ligne respectées (CRLF/LF),
 * écriture tout-ou-rien, reprise possible, node --check après écriture.
 *
 * Version 1 (24/12/2026)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = 'AMZ — les deux boutons, avec anti-rebond';
const BACKUP_SUFFIX = '.avant-boutons';

const OPS = [
  {
    "file": "crazyshootUI/renderer/index.html",
    "label": "plus de numéro de broche dans la boîte de dialogue",
    "before": "        <span class=\"amz-event__btn is-on\" id=\"amz-event-btn-players\">JOUEURS <small>broche 7</small></span>\n        <span class=\"amz-event__btn is-off\" id=\"amz-event-btn-start\">START <small>broche 6</small></span>",
    "after": "        <span class=\"amz-event__btn is-on\" id=\"amz-event-btn-players\">JOUEURS</span>\n        <span class=\"amz-event__btn is-off\" id=\"amz-event-btn-start\">START</span>"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "plus de numéro de broche dans la surcouche créée à la volée",
    "before": "        '    <span class=\"amz-event__btn is-on\" id=\"amz-event-btn-players\">JOUEURS <small>broche 7</small></span>',\n        '    <span class=\"amz-event__btn is-off\" id=\"amz-event-btn-start\">START <small>broche 6</small></span>',",
    "after": "        '    <span class=\"amz-event__btn is-on\" id=\"amz-event-btn-players\">JOUEURS</span>',\n        '    <span class=\"amz-event__btn is-off\" id=\"amz-event-btn-start\">START</span>',"
  },
  {
    "file": "crazyshootUI/renderer/css/style.css",
    "label": "boîte de dialogue aux polices de l’application (Veneer)",
    "before": "/* =====================================================================\n   AMZ — MODE GRAND ÉVÉNEMENT\n   Écran de choix du nombre de joueurs, piloté par les deux boutons de\n   l'Arduino. Masqué (attribut hidden) tant que le mode n'est pas actif.\n   ===================================================================== */\n.amz-event {\n    position: fixed;\n    inset: 0;\n    z-index: 900;\n    display: flex;\n    align-items: center;\n    justify-content: center;\n    background: radial-gradient(circle at 50% 42%, rgba(93, 6, 255, .38), rgba(0, 0, 0, .84) 72%);\n    pointer-events: none;\n}\n\n.amz-event[hidden] {\n    display: none;\n}\n\n.amz-event__panel {\n    text-align: center;\n    padding: 2.2vw 3.4vw 2vw;\n    border: .16vw solid #FF5C00;\n    border-radius: 1.1vw;\n    background: rgba(6, 10, 24, .92);\n    box-shadow: 0 0 3.2vw rgba(255, 92, 0, .32), inset 0 0 2vw rgba(124, 157, 255, .12);\n    min-width: 44vw;\n}\n\n.amz-event__tag {\n    font-family: 'Press-Regular', sans-serif;\n    font-size: 1.15vw;\n    letter-spacing: .22em;\n    color: #7C9DFF;\n    text-transform: uppercase;\n}\n\n.amz-event__title {\n    font-family: 'Veneer-Regular', sans-serif;\n    font-size: 2.9vw;\n    line-height: 1.1;\n    margin-top: .6vw;\n    color: #ffffff;\n    text-shadow: 0 0 1.4vw rgba(255, 92, 0, .55);\n    text-transform: uppercase;\n}\n\n.amz-event__count {\n    font-family: 'Press-Regular', sans-serif;\n    font-size: 13vw;\n    margin-top: .4vw;\n    line-height: .95;\n    color: #2EE6A8;\n    text-shadow: 0 0 2.6vw rgba(46, 230, 168, .55);\n}\n\n.amz-event__unit {\n    font-family: 'Veneer-Regular', sans-serif;\n    font-size: 2.2vw;\n    letter-spacing: .12em;\n    color: #ffffff;\n    text-transform: uppercase;\n}\n\n.amz-event__hint {\n    font-family: 'Iceland-Regular', sans-serif;\n    font-size: 1.7vw;\n    margin-top: .9vw;\n    color: #9fb0c8;\n    text-transform: uppercase;\n    letter-spacing: .08em;\n}\n\n.amz-event__buttons {\n    display: flex;\n    gap: 1.6vw;\n    justify-content: center;\n    margin-top: 1.6vw;\n}\n\n.amz-event__btn {\n    font-family: 'Press-Regular', sans-serif;\n    font-size: 1.15vw;\n    letter-spacing: .14em;\n    padding: .7vw 1.4vw;\n    border-radius: .6vw;\n    border: .12vw solid rgba(255, 255, 255, .18);\n    color: #74839a;\n}\n\n.amz-event__btn small {\n    display: block;\n    font-family: 'Iceland-Regular', sans-serif;\n    font-size: .85vw;\n    letter-spacing: .06em;\n    color: #5A6B82;\n}\n\n.amz-event__btn.is-on {\n    border-color: #2EE6A8;\n    color: #04120c;\n    background: #2EE6A8;\n    box-shadow: 0 0 1.4vw rgba(46, 230, 168, .5);\n}\n\n.amz-event__btn.is-on small {\n    color: #04120c;\n    opacity: .72;\n}\n\n.amz-event__btn.is-off {\n    opacity: .45;\n}\n\n.amz-event__turn {\n    margin-top: 1.3vw;\n    font-family: 'Iceland-Regular', sans-serif;\n    font-size: 1.25vw;\n    letter-spacing: .16em;\n    color: #FF5C00;\n}\n\n/* Après une partie : le panneau passe en vert « fin de partie » */\n.amz-event.is-ended .amz-event__panel {\n    border-color: #7C9DFF;\n    box-shadow: 0 0 3.2vw rgba(124, 157, 255, .32);\n}\n\n.amz-event.is-ended .amz-event__count {\n    color: #7C9DFF;\n}\n",
    "after": "/* =====================================================================\n   AMZ — MODE GRAND ÉVÉNEMENT\n   Écran de choix du nombre de joueurs, piloté par les deux boutons de\n   l'Arduino. Masqué (attribut hidden) tant que le mode n'est pas actif.\n   Polices : celles de l'application (Veneer, comme les noms de joueurs et\n   les scores), et aucun numéro de broche à l'écran.\n   ===================================================================== */\n.amz-event {\n    position: fixed;\n    inset: 0;\n    z-index: 900;\n    display: flex;\n    align-items: center;\n    justify-content: center;\n    background: radial-gradient(circle at 50% 42%, rgba(93, 6, 255, .38), rgba(0, 0, 0, .84) 72%);\n    pointer-events: none;\n}\n\n.amz-event[hidden] {\n    display: none;\n}\n\n.amz-event,\n.amz-event * {\n    font-family: 'Veneer-Regular', sans-serif;\n}\n\n.amz-event__panel {\n    text-align: center;\n    padding: 2.2vw 3.4vw 2vw;\n    border: .16vw solid #FF5C00;\n    border-radius: 1.1vw;\n    background: rgba(6, 10, 24, .92);\n    box-shadow: 0 0 3.2vw rgba(255, 92, 0, .32), inset 0 0 2vw rgba(124, 157, 255, .12);\n    min-width: 44vw;\n}\n\n.amz-event__tag {\n    font-size: 1.15vw;\n    letter-spacing: .22em;\n    color: #7C9DFF;\n    text-transform: uppercase;\n}\n\n.amz-event__title {\n    font-size: 2.9vw;\n    line-height: 1.1;\n    margin-top: .6vw;\n    color: #ffffff;\n    text-shadow: 0 0 1.4vw rgba(255, 92, 0, .55);\n    text-transform: uppercase;\n}\n\n.amz-event__count {\n    font-size: 13vw;\n    margin-top: .4vw;\n    line-height: .95;\n    color: #2EE6A8;\n    text-shadow: 0 0 2.6vw rgba(46, 230, 168, .55);\n}\n\n.amz-event__unit {\n    font-size: 2.2vw;\n    letter-spacing: .12em;\n    color: #ffffff;\n    text-transform: uppercase;\n}\n\n.amz-event__hint {\n    font-size: 1.7vw;\n    margin-top: .9vw;\n    color: #9fb0c8;\n    text-transform: uppercase;\n    letter-spacing: .08em;\n}\n\n.amz-event__buttons {\n    display: flex;\n    gap: 1.6vw;\n    justify-content: center;\n    margin-top: 1.6vw;\n}\n\n.amz-event__btn {\n    font-size: 1.15vw;\n    letter-spacing: .14em;\n    padding: .7vw 1.4vw;\n    border-radius: .6vw;\n    border: .12vw solid rgba(255, 255, 255, .18);\n    color: #74839a;\n}\n\n.amz-event__btn.is-on {\n    border-color: #2EE6A8;\n    color: #04120c;\n    background: #2EE6A8;\n    box-shadow: 0 0 1.4vw rgba(46, 230, 168, .5);\n}\n\n.amz-event__btn.is-off {\n    opacity: .45;\n}\n\n.amz-event__turn {\n    margin-top: 1.3vw;\n    font-size: 1.25vw;\n    letter-spacing: .16em;\n    color: #FF5C00;\n}\n\n/* Après une partie : le panneau passe en bleu « fin de partie » */\n.amz-event.is-ended .amz-event__panel {\n    border-color: #7C9DFF;\n    box-shadow: 0 0 3.2vw rgba(124, 157, 255, .32);\n}\n\n.amz-event.is-ended .amz-event__count {\n    color: #7C9DFF;\n}\n"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "réarmement Arduino : « b1 » puis « g » séparément",
    "before": "    setTimeout(function () {\n        try {\n            port.write('b1');\n            port.write('g');\n        } catch (err) {\n            console.log('port série indisponible :', err && err.message);\n        }\n    }, 1500);",
    "after": "    setTimeout(function () {\n        try {\n            /* AMZ — les deux commandes partent séparément : collées\n               (« b1g »), l'Arduino d'origine n'en reconnaissait aucune. */\n            port.write('b1');\n            setTimeout(function () {\n                try { port.write('g'); } catch (err) { /* port absent */ }\n            }, 200);\n        } catch (err) {\n            console.log('port série indisponible :', err && err.message);\n        }\n    }, 1500);"
  },
  {
    "file": "crazyshootUI/renderer/js/renderer.js",
    "label": "fin de partie : « b1 » puis « g » séparément",
    "before": "    setTimeout(function () {\n        try {\n            port.write('b1');\n            port.write('g');\n        } catch (err) { /* port absent */ }\n    }, 6500);",
    "after": "    setTimeout(function () {\n        try {\n            /* AMZ — commandes séparées, l'Arduino doit les lire l'une après\n               l'autre (voir traiterCommandes dans le sketch). */\n            port.write('b1');\n            setTimeout(function () {\n                try { port.write('g'); } catch (err) { /* port absent */ }\n            }, 200);\n        } catch (err) { /* port absent */ }\n    }, 6500);"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "broche 7 en INPUT_PULLUP (elle « flottait » et se croyait appuyée)",
    "before": "  pinMode(sensorPin, INPUT_PULLUP);\n  pinMode(btnStart, INPUT_PULLUP);",
    "after": "  pinMode(sensorPin, INPUT_PULLUP);\n  pinMode(btnStart, INPUT_PULLUP);\n  /* AMZ — sans cette ligne la broche 7 flotte : elle est lue tantôt\n     HIGH tantôt LOW, le bouton se croit appuyé en permanence, l'écran\n     incrémente tout seul et la boucle reste bloquée. */\n  pinMode(btnPlayers, INPUT_PULLUP);"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "boutons anti-rebond + décodage des commandes collées",
    "before": "bool buttonsLocked = false;",
    "after": "bool buttonsLocked = false;\n\n/* AMZ — les deux boutons, avec anti-rebond et SANS blocage de la boucle.\n   L'ancien « while (digitalRead(...) == LOW) { delay(10); } » gelait tout le\n   programme (y compris la lecture de START) dès que la broche n'était pas\n   stabilisée. */\nstruct AmzBouton {\n  uint8_t pin;\n  bool etat;             // état filtré (true = appuyé)\n  bool dernier;          // dernière lecture brute\n  unsigned long changeAt;\n};\n\nAmzBouton boutonJoueurs = { btnPlayers, false, false, 0 };\nAmzBouton boutonStart   = { btnStart,   false, false, 0 };\n\n/** true UNE seule fois, au moment où le bouton vient d'être pressé. */\nbool amzBoutonFront(AmzBouton &b) {\n  bool brut = (digitalRead(b.pin) == LOW);       // bouton vers GND + INPUT_PULLUP\n  unsigned long t = millis();\n  if (brut != b.dernier) {\n    b.dernier = brut;\n    b.changeAt = t;\n    return false;\n  }\n  if (t - b.changeAt < 25) { return false; }     // anti-rebond\n  if (brut && !b.etat) { b.etat = true; return true; }\n  if (!brut && b.etat) { b.etat = false; }\n  return false;\n}\n\n/**\n * AMZ — décodage des commandes série, une par une.\n * « b0 » verrouille les boutons, « b1 » les libère, « g » autorise une\n * nouvelle partie, « o » la termine, « s »/« n » le chrono, « z » redémarre.\n */\nvoid traiterCommandes(String s) {\n  int i = 0;\n  while (i < (int) s.length()) {\n    char c = s[i];\n\n    if (c == 'b' && i + 1 < (int) s.length() && (s[i + 1] == '0' || s[i + 1] == '1')) {\n      buttonsLocked = (s[i + 1] == '0');\n      i += 2;\n      continue;\n    }\n    if (c == 'g') {\n      if (!newGame) {\n        newGame = true;\n        blink();\n        delay(1000);\n        Serial.println(\"ng\");\n      }\n      i += 1;\n      continue;\n    }\n    if (c == 'o') {\n      if (newGame) {\n        count = 0;\n        shootStart = false;\n        newGame = false;\n        Serial.println(\"go\");\n        delay(5550);\n      }\n      i += 1;\n      continue;\n    }\n    if (c == 's') {\n      if (newGame) {\n        count = 0;\n        shootStart = true;\n        delay(50);\n      }\n      i += 1;\n      continue;\n    }\n    if (c == 'n') {\n      if (newGame) {\n        count = 0;\n        shootStart = false;\n        delay(50);\n      }\n      i += 1;\n      continue;\n    }\n    if (c == 'z') {\n      delay(200);\n      resetProg();\n      i += 1;\n      continue;\n    }\n    i += 1;                                       // caractère inconnu : ignoré\n  }\n}"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "réception série : commandes décodées une par une",
    "before": "  if (Serial.available() > 0) {\n\n    receivedString = \"\";\n\n    while (Serial.available() > 0) {\n      delay(50);\n      receivedString += char(Serial.read());\n    }\n\n\n    if (receivedString == \"g\" && !newGame) {\n      newGame = true;\n      // digitalWrite(LED1,HIGH);\n      blink();\n      delay(1000);\n      Serial.println(\"ng\");\n    }\n\n    if (receivedString == \"o\" && newGame) {\n      count = 0;\n      shootStart = false;\n      newGame = false;\n      Serial.println(\"go\");\n      //digitalWrite(LED1,HIGH);\n\n      delay(5550);\n    }\n\n\n    //Serial.println(receivedString);\n    if (receivedString == \"s\" && newGame) {\n      count = 0;\n      shootStart = true;\n      //digitalWrite(LED1,HIGH);\n      delay(50);\n    } else if (receivedString == \"n\" && newGame) {\n      count = 0;\n      shootStart = false;\n\n      // newGame = false;\n      // digitalWrite(LED1,HIGH);\n      delay(50);\n    }\n\n    if (receivedString == \"z\") {\n      delay(200);\n      resetProg();\n    }\n\n    // AMZ — verrouillage des boutons pendant une partie (mode grand evenement)\n    if (receivedString == \"b0\") {\n      buttonsLocked = true;\n    }\n    if (receivedString == \"b1\") {\n      buttonsLocked = false;\n    }\n\n    // digitalWrite(LED1,LOW);\n  }\n",
    "after": "  if (Serial.available() > 0) {\n\n    receivedString = \"\";\n\n    while (Serial.available() > 0) {\n      delay(20);\n      receivedString += char(Serial.read());\n    }\n\n    /* AMZ — plusieurs commandes peuvent arriver collées (« b1g ») : on les\n       décode une par une. Avant, la comparaison portait sur la chaîne\n       entière, donc aucune n'était reconnue : les boutons restaient\n       verrouillés et START ne répondait plus. */\n    traiterCommandes(receivedString);\n  }"
  },
  {
    "file": "crazishootv2/crazishootv2.ino",
    "label": "boutons JOUEURS et START : lecture non bloquante",
    "before": "  // AMZ — bouton « nombre de joueurs » : on previent l'application de l'appui.\n  // Il reste actif meme avant la premiere partie (newGame), c'est lui qui\n  // choisit le nombre de joueurs du mode grand evenement.\n  if (digitalRead(btnPlayers) == LOW) {\n    while (digitalRead(btnPlayers) == LOW) { delay(10); }\n    if (!buttonsLocked) {\n      Serial.println(\"pb\");\n      ledFlash(CRGB::Blue, 2);\n    } else {\n      ledFlash(CRGB::Red, 1);   // inactif : une partie est en cours\n    }\n    delay(150);\n  }\n\n  // AMZ — appui sur START alors que les boutons sont verrouilles : on le\n  // signale visuellement, sans rien envoyer.\n  if (digitalRead(btnStart) == LOW && buttonsLocked) {\n    while (digitalRead(btnStart) == LOW) { delay(10); }\n    ledFlash(CRGB::Red, 1);\n    delay(150);\n  }\n\n  // Check if players push start button\n  if (digitalRead(btnStart) == LOW && !shootStart && newGame && !buttonsLocked) {\n    // wait until the button is released\n    while (digitalRead(btnStart) == LOW) { /* do nothing */\n    }\n    //digitalWrite(LED1, HIGH);\n    //for (int dot = 0; dot < NUM_LEDS; dot++) {\n    for (int dot = 0; dot < 10; dot++) {\n     /*leds[dot] = CRGB::Blue;\n      FastLED.show();*/\n  digitalWrite(LED1, HIGH);\n   delay(200);\n  digitalWrite(LED1, LOW);\n\n    }\n    delay(400);\n\n    Serial.println(\"st\");\n    shootStart = true;\n    //digitalWrite(LED1, LOW);\n  }\n",
    "after": "  // AMZ — bouton « nombre de joueurs » (broche 7) : un appui = un message.\n  // Lecture non bloquante : un appui, même bref, est toujours vu.\n  if (amzBoutonFront(boutonJoueurs)) {\n    if (!buttonsLocked) {\n      Serial.println(\"pb\");\n      ledFlash(CRGB::Blue, 2);\n    } else {\n      ledFlash(CRGB::Red, 1);          // inactif : une partie est en cours\n    }\n  }\n\n  // AMZ — bouton START (broche 6), même lecture que JOUEURS.\n  if (amzBoutonFront(boutonStart)) {\n    if (buttonsLocked || shootStart || !newGame) {\n      ledFlash(CRGB::Red, 1);          // bouton inactif : retour visuel\n    } else {\n      for (int dot = 0; dot < 10; dot++) {\n        digitalWrite(LED1, HIGH);\n        delay(200);\n        digitalWrite(LED1, LOW);\n      }\n      delay(400);\n      Serial.println(\"st\");\n      shootStart = true;\n    }\n  }"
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
say('BOUTONS DE LA BORNE + BOÎTE DE DIALOGUE — correctif Crazi Shoot');
say('dépôt : ' + root);
say(dryRun ? 'mode : SIMULATION (aucun fichier ne sera écrit)' : 'mode : application réelle');
say('');

say('1. Vérification du dépôt');
const required = [
  'crazishootv2/crazishootv2.ino',
  'crazyshootUI/renderer/index.html',
  'crazyshootUI/renderer/js/renderer.js',
  'crazyshootUI/renderer/css/style.css'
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
if (inoSrc.includes(MARKER)) {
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
  say('TERMINÉ AVEC ' + errors + ' ERREUR(S). Sauvegardes *.avant-boutons disponibles.');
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
  say('     (sans cela, le bouton de la broche 7 ne peut pas répondre)');
  say('  2. câblage : bouton entre la broche 7 et GND (comme celui de la broche 6)');
  say('  3. npm start dans crazyshootUI, puis « Envoyer à l\'application »');
  say('  4. l\'écran affiche MODE GRAND ÉVÉNEMENT, sans numéro de broche ;');
  say('     chaque appui sur le bouton compte un joueur de plus, dans la police');
  say('     de l\'application ; START lance la partie.');
}
say('');
