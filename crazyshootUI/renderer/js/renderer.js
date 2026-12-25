const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

const { ipcRenderer } = require('electron');
const lottieND = require('lottie-web');
let body = document.getElementById('body');
let currentScoreDom = document.querySelector('.current_score');
let countDom = document.querySelector('.count');

const lottiePlayer = document.getElementById("lottiedunkok");
const lottie = lottiePlayer.getLottie();

var amongTopfour = false;
var NEWSORTEDTOPFOUR = [];

body.classList.add("nocursor");


/*window.addEventListener("load", function() {
    const lottiePlayer = document.getElementById("lottiedunkok");
    const lottie = lottiePlayer.getLottie();
    lottie.goToAndStop(100, true);

   // const button = document.getElementById("button");
    //button.addEventListener("click", function() {
      lottie.playSegments([90, 170], true);
   // });
  });*/

const port = new SerialPort({
    path: 'COM19', //EDIT AS NEEDED
    baudRate: 115200, //EDIT AS NEEDED
    dataBits: 8,
    parity: 'none',
    stopBits: 1,
    flowControl: false
}, function () { })

port.on('error', function (err) { console.log('Error: ', err.message); })

const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }));

/* AMZ — durée d'un tour en secondes, fournie par le portail (15 / 30 / 60). */
var amzTurnSeconds = 60;

countDom.innerText = amzTurnSeconds;
currentScoreDom.innerText = '000';



let step = 1;
let loops = Math.round(100 / step);
let increment = 360 / loops;
let half = Math.round(loops / 2);
let barColor = '#e28800';
let backColor = '#5d06ff';


var nbPlayer;

var numTour = 1;
var trj = 1;



var scorej1 = 0;
var scorej2 = 0;
var scorej3 = 0;
var scorej4 = 0;
var shootStart = false;
var newParty = false;

var player1 = "", player2 = "", player3 = "", player4 = "", gameTime = 0;
var rdplayer1 = "", rdplayer2 = "", rdplayer3 = "", rdplayer4 = "";

var gamePlayers = [
    {
        pseudo: "PLAYER1",
        scores: [0, 0, 0, 0, 0, 0],
        sumscore: 0
    },
    {
        pseudo: "PLAYER2",
        scores: [0, 0, 0, 0, 0, 0],
        sumscore: 0
    },
    {
        pseudo: "PLAYER3",
        scores: [0, 0, 0, 0, 0, 0],
        sumscore: 0
    },
    {
        pseudo: "PLAYER4",
        scores: [0, 0, 0, 0, 0, 0],
        sumscore: 0
    }
]


const lottieCountDown = document.getElementById("lottiecdown");

const animLottieCDown = lottieND.loadAnimation({
    container: lottieCountDown,
    renderer: 'svg',
    loop: true,
    autoplay: false, // Disable autoplay
    path: './assets/lottifiles/countdown2.json'
});

animLottieCDown.setSpeed(1.5);


const lottieGMOver = document.getElementById("lottiegameover");

const animLottieGMOver = lottieND.loadAnimation({
    container: lottieGMOver,
    renderer: 'svg',
    loop: true,
    autoplay: false, // Disable autoplay
    path: './assets/lottifiles/End00.json'
});

animLottieGMOver.setSpeed(1);


function addBorderPulseRK(index) {
    const pulses = document.querySelectorAll(".pulsrk");

    pulses.forEach(p => p.style.border = "none");

    pulses[index].style.border = "15px double rgb(255, 255, 255)";
}



parser.on('data', (data) => {
    if (data == "pb") {
        amzEventHandlePlayersButton();
        return;
    }

   
    
    if (data == "go") {
        console.log('GAME OVER FROM ARDUINO');
    }

    if (data == "ng") {
        console.log('NEW GAME CONFIRM FROM ARDUINO');

    }


    /* AMZ — en mode grand événement, c'est la machine à états qui décide si
       le bouton START est actif (et non l'état du chrono). */
    if (data == "st" && amzEventActive) {
        amzEventHandleStartButton();
        return;
    }

    if (data == "st" && !shootStart) {
        newParty = true;
        lottieCountDown.style.visibility = "visible";
        document.querySelector(".bcklottieCDown").style.visibility = "visible";
        document.querySelector(".plname").innerText = player1;
        animLottieCDown.play();
        speech.text = amzTtsNom(rdplayer1) + " . Be Ready !!!";
        window.speechSynthesis.speak(speech);
        showAnimTurn();
        setTimeout(() => {
            animLottieCDown.stop();
            speech.text = " Gooooooo!!!";
            window.speechSynthesis.speak(speech);
            hideAnimTurn();
            clock.start(amzTurnSeconds);
        }, 7000);

    }

    if (data == "bns" && shootStart) {
        document.querySelector('#lottidunkOK').style.visibility = "visible";
        speech.text = " OOOOOOH !!! YESSS  !!!";
        window.speechSynthesis.speak(speech);

        setTimeout(() => {
            document.querySelector('.lotticurrentSC2').style.visibility = "visible";
        }, 200);

        lottie.goToAndStop(100, true);
        lottie.playSegments([90, 150], true);

        setTimeout(() => {
            if (trj == 1) {
                scorej1 += 5;
                currentScoreDom.innerText = padNumber(scorej1, 3);
                gamePlayers[0].scores[numTour - 1] = scorej1;
                
                document.querySelector('.td1' + numTour).innerText = padNumber(scorej1, 3);
                document.querySelector('.td16').innerText = padNumber(sumArray(gamePlayers[0].scores), 3);



                let somme = sumArray(gamePlayers[0].scores);
                gamePlayers[0].sumscore = somme;

               /* if (nbPlayer == 1) {

                    for (let i = 0; i < 4; i++) {

                        if (somme > SORTEDTOPFOUR[i].score) {

                            const newtop = {
                                pseudo: gamePlayers[0].pseudo,
                                score: somme
                            }

                            if (!amongTopfour) {
                                SORTEDTOPFOUR.pop();
                                SORTEDTOPFOUR.push(newtop);
                                amongTopfour = true;
                                NEWSORTEDTOPFOUR = SORTEDTOPFOUR.sort((a, b) => b.score - a.score);

                                speech.text = " YOU ARE IN TOP FOUR . CONGRATULATION  !!!";
                                window.speechSynthesis.speak(speech);

                            } else {

                                if (gamePlayers[0].pseudo != NEWSORTEDTOPFOUR[i].pseudo) {
                                    const newTOPFOUR = SORTEDTOPFOUR.map(player =>
                                    player.pseudo == gamePlayers[0].pseudo ? { ...player, score: somme } : player
                                );
                                NEWSORTEDTOPFOUR = newTOPFOUR.sort((a, b) => b.score - a.score);

                                speech.text = " NEW POSITION  IN TOP FOUR . CONGRATULATION  !!!";
                                window.speechSynthesis.speak(speech);
                                }

                            }

                            renderTopFour(NEWSORTEDTOPFOUR);
                            addBorderPulseRK(i);
                            break;
                        }

                    }
                }*/


            } else if (trj == 2) {
                scorej2 += 5;
                currentScoreDom.innerText = padNumber(scorej2, 3);
                gamePlayers[1].scores[numTour - 1] = scorej2;
                document.querySelector('.td2' + numTour).innerText = padNumber(scorej2, 3);
                document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);
                let somme = sumArray(gamePlayers[1].scores);
                gamePlayers[1].sumscore = somme;
            } else if (trj == 3) {
                scorej3 += 5;
                currentScoreDom.innerText = padNumber(scorej3, 3);
                gamePlayers[2].scores[numTour - 1] = scorej3;
                document.querySelector('.td3' + numTour).innerText = padNumber(scorej3, 3);
                document.querySelector('.td36').innerText = padNumber(sumArray(gamePlayers[2].scores), 3);
                let somme = sumArray(gamePlayers[2].scores);
                gamePlayers[2].sumscore = somme;
            } else if (trj == 4) {
                scorej4 += 5;
                currentScoreDom.innerText = padNumber(scorej4, 3);
                gamePlayers[3].scores[numTour - 1] = scorej4;
                document.querySelector('.td4' + numTour).innerText = padNumber(scorej4, 3);
                document.querySelector('.td46').innerText = padNumber(sumArray(gamePlayers[3].scores), 3);
                let somme = sumArray(gamePlayers[3].scores);
                gamePlayers[3].sumscore = somme;
            }

            document.querySelector('#lottidunkOK').style.visibility = "hidden";
            setTimeout(() => {
                document.querySelector('.lotticurrentSC2').style.visibility = "hidden";
            }, 700);

            if (nbPlayer != 1) {
                playersRank(nbPlayer);
            }

        }, 1500);




    }

    if (data == "pt1" && shootStart) {
        document.querySelector('.lotticurrentSC').style.visibility = "visible";

        setTimeout(() => {
            if (trj == 1) {
                scorej1++;
                    speech.text = "tir réussi";
                    window.speechSynthesis.speak(speech);
                currentScoreDom.innerText = padNumber(scorej1, 3);
                gamePlayers[0].scores[numTour - 1] = scorej1;
                document.querySelector('.td1' + numTour).innerText = padNumber(scorej1, 3);
                document.querySelector('.td16').innerText = padNumber(sumArray(gamePlayers[0].scores), 3);

                let somme = sumArray(gamePlayers[0].scores);
                gamePlayers[0].sumscore = somme;

                /*if (nbPlayer == 1) {

                    for (let i = 0; i < 4; i++) {

                        if (somme > SORTEDTOPFOUR[i].score) {

                            const newtop = {
                                pseudo: gamePlayers[0].pseudo,
                                score: somme
                            }

                            if (!amongTopfour) {
                                SORTEDTOPFOUR.pop();
                                SORTEDTOPFOUR.push(newtop);
                                amongTopfour = true;
                                NEWSORTEDTOPFOUR = SORTEDTOPFOUR.sort((a, b) => b.score - a.score);

                                speech.text = " YOU ARE IN TOP FOUR . CONGRATULATION  !!!";
                                window.speechSynthesis.speak(speech);

                            } else {
                                if (gamePlayers[0].pseudo != NEWSORTEDTOPFOUR[i].pseudo) {
                                    const newTOPFOUR = SORTEDTOPFOUR.map(player =>
                                    player.pseudo == gamePlayers[0].pseudo ? { ...player, score: somme } : player
                                );
                               // NEWSORTEDTOPFOUR = newTOPFOUR.sort((a, b) => b.score - a.score);

                                speech.text = " NEW POSITION  IN TOP FOUR . CONGRATULATION  !!!";
                                window.speechSynthesis.speak(speech);
                                }

                                NEWSORTEDTOPFOUR = newTOPFOUR.sort((a, b) => b.score - a.score);
                            }

                           

                            renderTopFour(NEWSORTEDTOPFOUR);
                            addBorderPulseRK(i);
                            break;
                        }

                    }
                }*/
            } else if (trj == 2) {
                scorej2++;
                                    speech.text = "tir réussi";
                    window.speechSynthesis.speak(speech);

                currentScoreDom.innerText = padNumber(scorej2, 3);
                gamePlayers[1].scores[numTour - 1] = scorej2;
                document.querySelector('.td2' + numTour).innerText = padNumber(scorej2, 3);
                document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);
                let somme = sumArray(gamePlayers[1].scores);
                gamePlayers[1].sumscore = somme;

            } else if (trj == 3) {
                scorej3++;
                                    speech.text = "tir réussi";
                    window.speechSynthesis.speak(speech);

                currentScoreDom.innerText = padNumber(scorej3, 3);
                gamePlayers[2].scores[numTour - 1] = scorej3;
                document.querySelector('.td3' + numTour).innerText = padNumber(scorej3, 3);
                document.querySelector('.td36').innerText = padNumber(sumArray(gamePlayers[2].scores), 3);
                let somme = sumArray(gamePlayers[1].scores);
                gamePlayers[1].sumscore = somme;
            } else if (trj == 4) {
                scorej4++;
                                    speech.text = "tir réussi";
                    window.speechSynthesis.speak(speech);

                currentScoreDom.innerText = padNumber(scorej4, 3);
                gamePlayers[3].scores[numTour - 1] = scorej4;
                document.querySelector('.td4' + numTour).innerText = padNumber(scorej4, 3);
                document.querySelector('.td46').innerText = padNumber(sumArray(gamePlayers[3].scores), 3);
                let somme = sumArray(gamePlayers[3].scores);
                gamePlayers[3].sumscore = somme;
            }
            document.querySelector('.lotticurrentSC').style.visibility = "hidden";

            if (nbPlayer != 1) {
                playersRank(nbPlayer);
            }

        }, 1000);


    }
})

function showCutPseudo(psd){
 if (psd.length > 6) {
    return psd.substring(0,6);
 }else{
    return psd;
 }
}

/* ==================================================================
   AMZ — MODE GRAND ÉVÉNEMENT
   ------------------------------------------------------------------
   Principe : plus de saisie de noms. Les joueurs s'appellent PLAYER 1
   à PLAYER 4, le nombre de joueurs se choisit avec le bouton JOUEURS
   (broche 7 de l'Arduino) et la partie démarre avec le bouton START.

   États (voir ./amz-event-machine.js) :
     idle       JOUEURS actif, START inactif
     selecting  écran « CHOISIR NOMBRE DE JOUEURS », START armé après
                le premier appui qui incrémente le nombre
     playing    les deux boutons inactifs

   La configuration (mode + temps d'un tour) vient du portail AMZ et est
   conservée par le processus principal dans amz-event-config.json.
   ================================================================== */
/* AMZ — chargement du module des boutons (mode grand événement).
   Le module est chargé par <script src="js/amz-event-machine.js"> dans
   index.html : dans un écran Electron, un require relatif part du dossier
   de index.html (renderer\) et non de renderer\js\, ce qui provoquait
   « Cannot find module './amz-event-machine.js' » et tuait tout l'écran.
   Repli sur require si la balise manquait — et surtout : jamais d'exception
   non attrapée, sinon plus aucune configuration n'est reçue. */
var amzEventMachineLib = null;
try {
    if (typeof window !== 'undefined' && window.amzEventMachine) {
        amzEventMachineLib = window.amzEventMachine;
    } else {
        amzEventMachineLib = require('./js/amz-event-machine.js');
    }
} catch (err) {
    amzEventMachineLib = null;
    console.log('AMZ — module des boutons indisponible :', err && err.message);
}

var amzEventActive = false;
var amzEventConfig = { eventMode: false, turnSeconds: 0, machineId: '', gameTitle: '' };
var amzEventMachine = null;
var amzEventGameStartAt = null;
var amzEventLastWinner = '';
var amzEventShowEnded = false;
var AMZ_EVENT_COUNTDOWN_MS = 3000;     // événement grand public : compte à rebours court

/* AMZ — attente après le DERNIER tour d'une partie solo, avant l'écran
   « PARTIE TERMINÉE » (les tours normaux gardent leurs 7 s). */
const AMZ_FIN_PARTIE_MS = 2500;

/* AMZ — délai du retour automatique à la boîte « nombre de joueurs ». */
const AMZ_RETOUR_AUTO_MS = 5000;
var AMZ_EVENT_WORDS = ['UN', 'DEUX', 'TROIS', 'QUATRE', 'CINQ', 'SIX', 'SEPT', 'HUIT'];

function amzEventEl(id) {
    return document.getElementById(id);
}

/* =====================================================================
   AMZ — CE QUI EST AFFICHÉ N'EST PAS CE QUI EST PRONONCÉ
   L'écran écrit PLY1 … PLY4 (court, lisible de loin), mais la voix doit
   dire « PLAYER 1 » … « PLAYER 4 » : « PLY1 » est un mot inconnu, la
   synthèse vocale l'épelle lettre par lettre. On ne change donc pas
   l'affichage : on traduit le texte au dernier moment, juste avant de
   parler. Les données enregistrées, elles, restent PLAYER 1 … PLAYER 4.
   ===================================================================== */
const AMZ_TTS_LU_A_L_ECRAN = /\bPLY\s*([1-4])\b/gi;
const AMZ_TTS_PRONONCE = 'PLAYER $1';

/** « PLY3 » -> « PLAYER 3 » ; tout autre nom est renvoyé tel quel. */
function amzTtsNom(nom) {
    const texte = String(nom === undefined || nom === null ? '' : nom);
    return /^PLY\s*([1-4])$/i.test(texte.trim()) ? texte.replace(AMZ_TTS_LU_A_L_ECRAN, AMZ_TTS_PRONONCE) : texte;
}

/** Remplace « PLY n » par « PLAYER n » dans toute une phrase. */
function amzTtsTexte(texte) {
    return String(texte === undefined || texte === null ? '' : texte).replace(AMZ_TTS_LU_A_L_ECRAN, AMZ_TTS_PRONONCE);
}

/**
 * Filet de sécurité : toute phrase prononcée passe par ici, y compris celles
 * que ce correctif ne modifie pas. La voix ne peut donc jamais épeler
 * « PLY1 » à haute voix.
 */
(function amzTtsInstallerFilet() {
    try {
        const synthese = window.speechSynthesis;
        if (!synthese || typeof synthese.speak !== 'function' || synthese.__amzFiletTts) { return; }
        const parler = synthese.speak.bind(synthese);
        synthese.speak = function (phrase) {
            try {
                if (phrase && typeof phrase.text === 'string') {
                    phrase.text = amzTtsTexte(phrase.text);
                }
            } catch (err) { /* phrase sans texte : on la laisse passer */ }
            return parler(phrase);
        };
        synthese.__amzFiletTts = true;
    } catch (err) {
        console.log('voix : filet de sécurité non installé :', err && err.message);
    }
})();

function amzEventBrief(texte) {
    try {
        speech.text = amzTtsTexte(texte);
        window.speechSynthesis.speak(speech);
    } catch (err) {
        console.log('voix indisponible :', err && err.message);
    }
}

/**
 * AMZ — fabrique la surcouche #amz-event si elle manque dans index.html
 * (page non mise à jour, élément supprimé…). L'écran du mode grand
 * événement existe ainsi dans tous les cas, avec un style minimal.
 */
function amzEventCreerSurcouche() {
    if (amzEventEl('amz-event')) { return; }

    const box = document.createElement('div');
    box.id = 'amz-event';
    box.className = 'amz-event';
    box.setAttribute('style', [
        'position:fixed', 'inset:0', 'z-index:900', 'display:flex',
        'align-items:center', 'justify-content:center', 'text-align:center',
        'background:radial-gradient(circle at 50% 42%, rgba(93,6,255,.42), rgba(0,0,0,.88) 72%)',
        'color:#ffffff', 'font-family:sans-serif', 'padding:2vw'
    ].join(';'));
    box.innerHTML = [
        '<div class="amz-event__panel">',
        '  <div class="amz-event__tag">AMZ &middot; MODE GRAND ÉVÉNEMENT</div>',
        '  <div class="amz-event__title" id="amz-event-title">MODE GRAND ÉVÉNEMENT</div>',
        '  <div class="amz-event__count" id="amz-event-count">2</div>',
        '  <div class="amz-event__unit" id="amz-event-unit">JOUEURS</div>',
        '  <div class="amz-event__hint" id="amz-event-hint">Appuyez sur JOUEURS pour choisir</div>',
        '  <div class="amz-event__buttons">',
        '    <span class="amz-event__btn is-on" id="amz-event-btn-players">JOUEURS</span>',
        '    <span class="amz-event__btn is-off" id="amz-event-btn-start">START</span>',
        '  </div>',
        '  <div class="amz-event__turn" id="amz-event-turn">TOUR : 30 S</div>',
        '</div>'
    ].join('');
    document.body.appendChild(box);
    console.log('AMZ — surcouche du mode grand événement créée (absente du HTML)');
}

/** AMZ — affiche une erreur à l'écran plutôt que de laisser la borne muette. */
function amzEventSignalerErreur(message) {
    try {
        amzEventCreerSurcouche();
        const box = amzEventEl('amz-event');
        if (!box) { return; }
        box.hidden = false;
        if (box.style) { box.style.display = 'flex'; }
        const titre = amzEventEl('amz-event-title');
        const indice = amzEventEl('amz-event-hint');
        const compte = amzEventEl('amz-event-count');
        if (titre) { titre.innerText = 'MODE ÉVÉNEMENT — ERREUR'; }
        if (indice) { indice.innerText = String(message || 'cause inconnue'); }
        if (compte) { compte.hidden = true; }
    } catch (err) {
        console.log('AMZ — affichage de l’erreur impossible :', err && err.message);
    }
}

/** Affiche l'écran du mode événement dans l'état courant. */
function amzEventRender() {
    amzEventCreerSurcouche();
    const box = amzEventEl('amz-event');
    if (!box || !amzEventMachine) { return; }

    const snap = amzEventMachine.snapshot();
    const titleEl = amzEventEl('amz-event-title');
    const countEl = amzEventEl('amz-event-count');
    const unitEl = amzEventEl('amz-event-unit');
    const hintEl = amzEventEl('amz-event-hint');
    const turnEl = amzEventEl('amz-event-turn');
    const btnPlayers = amzEventEl('amz-event-btn-players');
    const btnStart = amzEventEl('amz-event-btn-start');

    box.hidden = false;
    if (box.style) { box.style.display = 'flex'; }   // surcouche créée à la volée
    box.classList.toggle('is-selecting', snap.phase === 'selecting');
    box.classList.toggle('is-ended', amzEventShowEnded && snap.phase === 'idle');

    if (snap.phase === 'selecting') {
        titleEl.innerText = 'CHOISIR NOMBRE DE JOUEURS';
        countEl.innerText = String(snap.count);
        countEl.hidden = false;
        unitEl.innerText = snap.count > 1 ? 'JOUEURS' : 'JOUEUR';
        hintEl.innerText = snap.startArmed
            ? 'START pour lancer la partie'
            : 'Appuyez encore sur JOUEURS pour changer';
    } else if (amzEventShowEnded) {
        titleEl.innerText = 'PARTIE TERMINÉE';
        countEl.hidden = true;
        unitEl.innerText = amzEventLastWinner ? ('GAGNANT : ' + amzEventLastWinner) : '';
        hintEl.innerText = 'Appuyez sur JOUEURS pour la partie suivante';
    } else {
        titleEl.innerText = 'MODE GRAND ÉVÉNEMENT';
        countEl.hidden = true;
        unitEl.innerText = 'APPUYEZ SUR LE BOUTON JOUEURS';
        hintEl.innerText = 'Choisissez de 1 à ' + snap.maxPlayers + ' joueurs';
    }

    if (turnEl) {
        turnEl.innerText = 'TOUR : ' + amzTurnSeconds + ' S';
    }
    if (btnPlayers) {
        btnPlayers.classList.toggle('is-on', snap.canPressPlayers);
        btnPlayers.classList.toggle('is-off', !snap.canPressPlayers);
    }
    if (btnStart) {
        btnStart.classList.toggle('is-on', snap.canPressStart);
        btnStart.classList.toggle('is-off', !snap.canPressStart);
    }
}

function amzEventHideOverlay() {
    const box = amzEventEl('amz-event');
    if (box) {
        box.hidden = true;
        if (box.style) { box.style.display = 'none'; }   // surcouche créée à la volée
    }
}

/** Active le mode événement (appelé au démarrage et quand le portail le pousse). */
function amzEventActivate(config) {
    if (!amzEventMachineLib) {
        console.log('AMZ — mode grand événement indisponible : module amz-event-machine.js introuvable');
        return;
    }
    const cfg = config || {};
    const secs = parseInt(cfg.turnSeconds, 10);

    amzEventActive = true;
    amzEventConfig = {
        eventMode: true,
        turnSeconds: isFinite(secs) && secs > 0 ? secs : amzTurnSeconds,
        machineId: cfg.machineId || '',
        gameTitle: cfg.gameTitle || ''
    };

    if (isFinite(secs) && secs > 0) {
        amzTurnSeconds = secs;
    }
    if (countDom) { countDom.innerText = amzTurnSeconds; }

    /* AMZ — la boîte de dialogue démarre à 0 joueur ; le bouton JOUEURS fait
       ensuite monter le nombre 1 → 2 → 3 → 4. */
    amzEventMachine = amzEventMachineLib.createMachine({
        maxPlayers: 4,
        startCount: 0
    });

    amzEventShowEnded = false;
    amzEventLastWinner = '';
    amzEventRender();
    amzEventAppliquerTopFour(amzEventMachine.state.count);

    /* L'Arduino doit être réarmé : « b1 » déverrouille les boutons, « g »
       autorise une nouvelle partie. */
    setTimeout(function () {
        try {
            /* AMZ — les deux commandes partent séparément : collées
               (« b1g »), l'Arduino d'origine n'en reconnaissait aucune. */
            port.write('b1');
            setTimeout(function () {
                try { port.write('g'); } catch (err) { /* port absent */ }
            }, 200);
        } catch (err) {
            console.log('port série indisponible :', err && err.message);
        }
    }, 1500);

    console.log('MODE GRAND ÉVÉNEMENT actif — tour de', amzTurnSeconds, 's');
}

/** Le portail (ou un lancement normal) repasse la machine en mode classique. */
function amzEventDeactivate() {
    amzEventActive = false;
    amzEventShowEnded = false;
    amzEventLastWinner = '';
    if (amzEventMachine) { amzEventMachine.reset(); }
    amzEventHideOverlay();
    try { port.write('b1'); } catch (err) { /* port absent */ }
    console.log('MODE GRAND ÉVÉNEMENT désactivé');
}

/**
 * Remet la partie à zéro pour un nouveau départ, sans relancer l'application :
 * noms PLAYER 1..n, scores vierges, table et animations réinitialisées.
 */
/* =====================================================================
   AMZ — GRAND ÉVÉNEMENT : PLY1…PLY4 À L'ÉCRAN, PLAYER 1…4 DANS LES DONNÉES
   L'écran (table des scores, nom du joueur en cours, « Be ready !!! »)
   affiche PLY1 à PLY4, bien plus court lisible de loin. Les enregistrements
   (portail, exports, classements) gardent les noms complets PLAYER 1 à
   PLAYER 4 : la conversion se fait au moment d'enregistrer la partie.
   ===================================================================== */
const AMZ_EVENT_PREFIXE_AFFICHAGE = 'PLY';

function amzEventNomAffiche(index) {
    return AMZ_EVENT_PREFIXE_AFFICHAGE + (index + 1);
}

function amzEventNomSysteme(index) {
    return 'PLAYER ' + (index + 1);
}

/** « PLY2 » -> « PLAYER 2 » ; tout autre nom est renvoyé tel quel. */
function amzEventNomSystemeDepuisAffiche(nom) {
    const trouve = /^PLY([1-4])$/.exec(String(nom || ''));
    return trouve ? amzEventNomSysteme(parseInt(trouve[1], 10) - 1) : String(nom || '');
}

/**
 * AMZ — panneau TOP 4 en grand événement.
 * Il est masqué (titre « TOP4 », noms et scores) quel que soit le nombre de
 * joueurs, SAUF si l'on joue seul : il sert alors de repère, avec des
 * valeurs par défaut volontairement basses — 55, 32, 23 puis 12 points.
 */
/**
 * AMZ — le TOP 4 est enregistré dans le stockage local dès que les rangs
 * changent, comme le faisait l'application d'origine : il est ainsi retrouvé
 * au redémarrage suivant (localStorage « topfour »).
 */
function amzTopFourEnregistrer(classement) {
    try {
        if (!classement || !classement.length) { return; }
        const propre = classement.map(function (p) {
            return { pseudo: p.pseudo, score: p.score };
        });
        const texte = JSON.stringify(propre);
        if (localStorage.getItem('topfour') === texte) { return; }
        localStorage.setItem('topfour', texte);
        console.log('[AMZ] TOP 4 enregistré :', texte);
    } catch (err) {
        console.log('TOP 4 non enregistré :', err && err.message);
    }
}

/** Affiche le TOP 4 et l'enregistre dans la foulée. */
function amzTopFourAfficherEtEnregistrer(classement) {
    renderTopFour(classement);
    amzTopFourEnregistrer(classement);
}

/** AMZ — barre verticale de classement en direct et ses numéros de rang. */
function amzEventMasquerRangsLive() {
    const cacher = function (selecteur) {
        const el = document.querySelector(selecteur);
        if (!el || !el.style || !el.style.setProperty) { return; }
        /* !important : aucune règle de style ni animation ne peut rallumer
           la barre ; display:none retire aussi la place qu'elle occupait. */
        el.style.setProperty('visibility', 'hidden', 'important');
        el.style.setProperty('display', 'none', 'important');
    };

    cacher('.middle-line');
    ['1', '2', '3', '4'].forEach(function (numero) {
        cacher('.pulsating-rang' + numero);
    });
}

/**
 * AMZ — barre verticale des rangs : affichée pour 2, 3 ou 4 joueurs, masquée
 * en partie solo. On retire d'abord le masquage posé en !important par
 * amzEventMasquerRangsLive(), sinon une partie solo jouée plus tôt laisserait
 * la barre invisible pour les parties suivantes.
 */
function amzEventAfficherRangsLive(nbJoueurs) {
    const nb = Math.min(4, Math.max(1, parseInt(nbJoueurs, 10) || 1));

    if (nb === 1) {
        amzEventMasquerRangsLive();
        return;
    }

    const montrer = function (selecteur, visible) {
        const el = document.querySelector(selecteur);
        if (!el || !el.style) { return; }
        el.style.removeProperty('display');            // le masquage du solo est levé
        el.style.removeProperty('visibility');
        el.style.setProperty('visibility', visible ? 'visible' : 'hidden', 'important');
    };

    montrer('.middle-line', true);
    for (let numero = 1; numero <= 4; numero++) {
        montrer('.pulsating-rang' + numero, numero <= nb);
    }
}

/**
 * Les quatre valeurs de référence de la partie solo : 55, 32, 23 et 12.
 * Elles portent les étiquettes TOP1 à TOP4, et non PLY1 à PLY4 : ce sont des
 * cibles à battre, pas des joueurs. Le joueur, lui, s'appelle PLY1 — sans ces
 * étiquettes neutres, son nom apparaîtrait deux fois dans le TOP 4 dès qu'il
 * dépasse l'une des quatre lignes.
 */
/**
 * AMZ — le TOP 4 enregistré dans le stockage local (« topfour »), s'il existe
 * et qu'il est complet (quatre lignes avec un pseudo et un score). Renvoie
 * null sinon : on retombe alors sur les valeurs par défaut.
 */
function amzEventTopFourDuStockage() {
    try {
        const brut = localStorage.getItem('topfour');
        if (!brut) { return null; }
        const board = JSON.parse(brut);
        if (!Array.isArray(board) || board.length !== 4) { return null; }

        const propre = [];
        for (let i = 0; i < board.length; i++) {
            const ligne = board[i];
            if (!ligne || typeof ligne.pseudo !== 'string' || !ligne.pseudo) { return null; }
            const score = parseInt(ligne.score, 10);
            if (!isFinite(score)) { return null; }
            propre.push({ pseudo: ligne.pseudo, score: score });
        }
        return propre.sort(function (a, b) { return b.score - a.score; });
    } catch (err) {
        console.log('TOP 4 du stockage illisible :', err && err.message);
        return null;
    }
}

function amzEventTopFourParDefaut() {
    return [
        { pseudo: 'TOP1', score: 55 },
        { pseudo: 'TOP2', score: 32 },
        { pseudo: 'TOP3', score: 23 },
        { pseudo: 'TOP4', score: 12 }
    ];
}

/**
 * AMZ — le classement de la partie solo (section 13) doit aussi alimenter
 * SORTEDTOPFOUR, le tableau défini dans code.js : c'est lui qui est comparé
 * en fin de partie par gestOnePlayerMode(). Vide, il provoquait :
 *   « TypeError: Cannot read properties of undefined (reading 'score') ».
 * Les quatre entrées de référence (55, 32, 23, 12) servent de cibles : le
 * joueur seul les dépasse facilement, et le TOP 4 se met à jour.
 */
function amzEventAmorcerClassement(defaut) {
    try {
        if (typeof SORTEDTOPFOUR !== 'undefined' && SORTEDTOPFOUR && SORTEDTOPFOUR.splice) {
            SORTEDTOPFOUR.splice(0, SORTEDTOPFOUR.length);
            defaut.forEach(function (p) { SORTEDTOPFOUR.push({ pseudo: p.pseudo, score: p.score }); });
        }
        NEWSORTEDTOPFOUR = defaut.map(function (p) { return { pseudo: p.pseudo, score: p.score }; });
        amongTopfour = false;
    } catch (err) {
        console.log('classement de la partie solo non préparé :', err && err.message);
    }
}

function amzEventAppliquerTopFour(nbJoueurs) {
    const solo = (parseInt(nbJoueurs, 10) === 1);
    const basculer = function (selecteur, visible) {
        const el = document.querySelector(selecteur);
        if (el) { el.style.visibility = visible ? 'visible' : 'hidden'; }
    };

    basculer('.middle-line2', solo);
    basculer('.topfour', solo);
    basculer('.ranktop', solo);

    if (!solo) { return; }

    /* AMZ — la barre verticale de classement en direct (rangs 1 à 4) n'a
       plus lieu d'être en partie solo : seuls le TOP 4 et ses points restent. */
    amzEventMasquerRangsLive();

    /* AMZ — au chargement, si un TOP 4 complet existe dans le stockage local,
       c'est LUI qu'on affiche (et qui sert de cible au joueur) ; les valeurs
       par défaut (55, 32, 23, 12) ne servent que s'il n'y a rien de valide. */
    const classement = amzEventTopFourDuStockage() || amzEventTopFourParDefaut();
    amzEventAmorcerClassement(classement);

    try {
        renderTopFour(classement);
        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });
        console.log('[AMZ] TOP 4 de la partie solo :', JSON.stringify(classement));
    } catch (err) {
        console.log('TOP 4 non affiché :', err && err.message);
    }
}

function amzEventResetRuntime(nb) {
    const nbJoueurs = Math.min(4, Math.max(1, parseInt(nb, 10) || 1));

    scorej1 = 0; scorej2 = 0; scorej3 = 0; scorej4 = 0;
    numTour = 1;
    trj = 1;
    shootStart = false;
    newParty = true;

    /* AMZ — l'écran affiche PLY1…PLY4 ; PLAYER 1…4 ne sert qu'aux données. */
    for (let i = 0; i < 4; i++) {
        gamePlayers[i].pseudo = amzEventNomAffiche(i);
        gamePlayers[i].scores = [0, 0, 0, 0, 0, 0];
        gamePlayers[i].sumscore = 0;
    }
    player1 = amzEventNomAffiche(0); player2 = amzEventNomAffiche(1);
    player3 = amzEventNomAffiche(2); player4 = amzEventNomAffiche(3);
    rdplayer1 = player1; rdplayer2 = player2; rdplayer3 = player3; rdplayer4 = player4;

    document.querySelector('.tableBody').innerHTML = '';
    initUI(nbJoueurs);

    /* Mise en page selon le nombre de joueurs (la version d'origine ne le
       faisait qu'une fois, au chargement). */
    /* AMZ — barre verticale de classement en direct : masquée en partie solo,
       affichée pour 2, 3 ou 4 joueurs (avec uniquement les numéros des joueurs
       présents). Le masquage du solo est levé, sinon la barre resterait
       invisible après une partie à un joueur. */
    amzEventAfficherRangsLive(nbJoueurs);
    /* AMZ — TOP 4 masqué en grand événement, sauf en partie solo. */
    amzEventAppliquerTopFour(nbJoueurs);

    /* Animations et afficheurs remis à zéro */
    try {
        lottieGMOver.style.visibility = 'hidden';
        animLottieGMOver.stop();
        lottieCountDown.style.visibility = 'hidden';
        animLottieCDown.stop();
        document.querySelector('.bcklottieCDown').style.visibility = 'hidden';
        document.querySelector('#lottidunkOK').style.visibility = 'hidden';
        document.querySelector('.lotticurrentSC2').style.visibility = 'hidden';
        document.querySelector('.lotticurrentWinner').style.visibility = 'hidden';
        document.querySelectorAll('.pulsrk').forEach(function (p) { p.style.border = 'none'; });
        hideAnimTurn();
    } catch (err) {
        console.log('réinitialisation des animations :', err && err.message);
    }

    currentScoreDom.innerText = '000';
    countDom.innerText = amzTurnSeconds;
    document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;

    return nbJoueurs;
}

/** Bouton START du mode événement : lance la partie avec le nombre choisi. */
function amzEventStartSelected() {
    const nb = amzEventMachine.state.count;

    amzEventHideOverlay();
    amzEventShowEnded = false;
    amzEventResetRuntime(nb);
    amzEventGameStartAt = new Date().toISOString();

    try { port.write('b0'); } catch (err) { /* port absent */ }

    lottieCountDown.style.visibility = 'visible';
    document.querySelector('.bcklottieCDown').style.visibility = 'visible';
    document.querySelector('.plname').innerText = gamePlayers[0].pseudo;
    animLottieCDown.play();
    showAnimTurn();
    amzEventBrief(gamePlayers[0].pseudo + '. Be ready !!!');

    setTimeout(function () {
        animLottieCDown.stop();
        hideAnimTurn();
        amzEventBrief('Gooooooo!!!');
        clock.start(amzTurnSeconds);
    }, AMZ_EVENT_COUNTDOWN_MS);
}

/**
 * Fin de partie en mode événement : la partie est enregistrée dans
 * l'application (fichier local + API /api/event/games pour le portail),
 * puis les boutons repassent en position « JOUEURS actif, START inactif ».
 */
function amzEventGameOver() {
    if (!amzEventActive || !amzEventMachine) { return; }

    const nb = Math.min(4, Math.max(1, parseInt(nbPlayer, 10) || amzEventMachine.state.count));
    const players = [];

    for (let i = 0; i < nb; i++) {
        const scores = (gamePlayers[i].scores || []).slice(0, 5);
        players.push({
            /* PLY1 à l'écran, PLAYER 1 dans les données (portail, exports). */
            name: amzEventNomSystemeDepuisAffiche(gamePlayers[i].pseudo),
            scores: scores,
            total: sumArray(scores)
        });
    }

    let winner = null;
    let winnerIndex = 0;
    players.forEach(function (p, i) {
        if (winner === null || p.total > winner.total) { winner = p; winnerIndex = i; }
    });

    const game = {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        machineId: amzEventConfig.machineId || '',
        gameId: amzEventConfig.gameTitle || 'arcade basket',
        startedAt: amzEventGameStartAt,
        endedAt: new Date().toISOString(),
        nbPlayers: nb,
        turnSeconds: amzTurnSeconds,
        turns: 5,
        players: players,
        winner: winner ? winner.name : '',
        winnerScore: winner ? winner.total : 0,
        source: 'event'
    };

    try {
        ipcRenderer.send('amz-event:save-game', game);
    } catch (err) {
        console.log('partie non enregistrée :', err && err.message);
    }

    /* Le nom affiché reste PLY1…PLY4 (les données, elles, disent PLAYER n). */
    const amzVainqueurAffiche = gamePlayers[winnerIndex] ? gamePlayers[winnerIndex].pseudo : '';
    amzEventLastWinner = winner ? (amzVainqueurAffiche + ' — ' + winner.total + ' PTS') : '';
    amzEventMachine.gameEnded();
    amzEventShowEnded = true;
    amzEventRender();

    /* AMZ — réarmement rapide : l'Arduino n'attend plus 5,5 s après « o »,
       les boutons répondent donc presque tout de suite. */
    setTimeout(function () {
        try {
            /* AMZ — commandes séparées, l'Arduino doit les lire l'une après
               l'autre (voir traiterCommandes dans le sketch). */
            port.write('b1');
            setTimeout(function () {
                try { port.write('g'); } catch (err) { /* port absent */ }
            }, 200);
        } catch (err) { /* port absent */ }
    }, 1000);

    /* AMZ — la boîte de dialogue revient d'elle-même 5 s après la fin de la
       partie, sans appui sur le bouton JOUEURS. Elle repart à 0 joueur ; le
       bouton JOUEURS fait ensuite monter le nombre 1 → 2 → 3 → 4.
       Si l'opérateur a déjà appuyé sur JOUEURS, on ne touche à rien : son
       choix est conservé. */
    setTimeout(function () {
        if (!amzEventActive || !amzEventMachine) { return; }
        if (amzEventMachine.state.phase !== 'idle') { return; }
        amzEventShowEnded = false;
        amzEventMachine.pressPlayers();          // idle -> selecting, 0 joueur
        amzEventRender();
        amzEventBrief('Choisissez le nombre de joueurs pour cette partie');
    }, AMZ_RETOUR_AUTO_MS);
}

/** Appui sur le bouton JOUEURS (message « pb » envoyé par l'Arduino). */
function amzEventHandlePlayersButton() {
    if (!amzEventActive || !amzEventMachine) { return; }

    const res = amzEventMachine.pressPlayers();
    if (res.action === 'ignored') {
        console.log('bouton JOUEURS ignoré (' + res.reason + ')');
        return;
    }
    amzEventShowEnded = false;
    if (res.action === 'increment') {
        amzEventBrief(AMZ_EVENT_WORDS[res.count - 1] || String(res.count));
    } else if (res.action === 'show') {
        amzEventBrief('Choisissez le nombre de joueurs pour cette partie');
    }
    amzEventRender();
}

/** Appui sur le bouton START en mode événement. */
function amzEventHandleStartButton() {
    if (!amzEventActive || !amzEventMachine) { return; }

    const res = amzEventMachine.pressStart();
    if (res.action !== 'start') {
        console.log('bouton START ignoré (' + res.reason + ')');
        return;
    }
    amzEventStartSelected();
}

document.addEventListener('DOMContentLoaded', async function () {

    /* AMZ — configuration envoyée par le portail : le processus principal
       l'a conservée pour la nouvelle instance (l'écriture localStorage de la
       session précédente peut être perdue par la relance). */
    try {
        var amzPendingLaunch = ipcRenderer.sendSync('amz-launch:take');
        if (amzPendingLaunch && amzPendingLaunch.pseudo1 !== undefined) {
            localStorage.setItem('gameDatas', JSON.stringify(amzPendingLaunch));
            console.log('AMZ — configuration récupérée du processus principal');
        }
    } catch (err) {
        console.log('configuration en attente indisponible :', err && err.message);
    }
    /* AMZ — mode grand événement : le portail a-t-il laissé une configuration ? */
    var bootEventConfig = null;
    try {
        bootEventConfig = ipcRenderer.sendSync('amz-event:get-config');
    } catch (err) {
        bootEventConfig = null;
    }
    console.log('AMZ — configuration lue à l’ouverture :', JSON.stringify(bootEventConfig));

    if (bootEventConfig && bootEventConfig.eventMode) {
        try {
            amzEventActivate(bootEventConfig);
        } catch (err) {
            console.log('AMZ — activation impossible :', err && err.message);
            amzEventSignalerErreur(err && err.message);
        }
        return;
    }

    /* AMZ — repli : l’envoi qui a provoqué ce redémarrage était peut-être un
       envoi du mode grand événement. La configuration en attente le dit, et
       elle est plus récente que le fichier de configuration. */
    var amzEnvoiEvenement = (typeof amzPendingLaunch !== 'undefined') && amzPendingLaunch &&
        (amzPendingLaunch.eventMode === true || amzPendingLaunch.eventMode === 'true' ||
         amzPendingLaunch.mode === 'event');
    if (amzEnvoiEvenement) {
        console.log('AMZ — mode grand événement déduit de l’envoi reçu');
        try {
            amzEventActivate(amzPendingLaunch);
        } catch (err) {
            console.log('AMZ — activation impossible :', err && err.message);
            amzEventSignalerErreur(err && err.message);
        }
        return;
    }

    const storedGameDatas = localStorage.getItem('gameDatas');

    if (storedGameDatas) {
        const gamedatas = JSON.parse(storedGameDatas)


        // You can use userData here...
        rdplayer1 = gamedatas.pseudo1;
        rdplayer2 = gamedatas.pseudo2;
        rdplayer3 = gamedatas.pseudo3;
        rdplayer4 = gamedatas.pseudo4;

        player1 = showCutPseudo(gamedatas.pseudo1);
        player2 =  showCutPseudo(gamedatas.pseudo2);
        player3 = showCutPseudo(gamedatas.pseudo3);
        player4 =  showCutPseudo(gamedatas.pseudo4);

        console.log(player1, player2, player3, player4);

        /* AMZ — durée d'un tour transmise par le portail (15 / 30 / 60 s).
           Avant ce correctif, cette valeur n'était jamais lue. */
        var amzDuration = parseInt(gamedatas.duration, 10);
        if (isFinite(amzDuration) && amzDuration > 0) {
            amzTurnSeconds = amzDuration;
        }
        if (countDom) { countDom.innerText = amzTurnSeconds; }

        gamePlayers[0].pseudo = player1;
        gamePlayers[1].pseudo = player2;
        gamePlayers[2].pseudo = player3;
        gamePlayers[3].pseudo = player4;


        localStorage.removeItem('gameDatas');


        if (player2 == "") {
            nbPlayer = 1;
            document.querySelector(".middle-line").style.visibility = "hidden";
            document.querySelector(".middle-line2").style.visibility = "visible";
            document.querySelector(".topfour").style.visibility = "visible";
            document.querySelector(".ranktop").style.visibility = "visible";
        } else if (player3 == "") {
            nbPlayer = 2;
        } else if (player4 == "") {
            nbPlayer = 3;
        } else if (player4 !== "") {
            nbPlayer = 4;
        }

        setTimeout(() => {
            port.write("g");
        }, 2000);

        initUI(nbPlayer);
    } else {
        console.log('waiting.... for new');
        await sendData({
            gamestate: "start",
            gamename: "arcade basket",
            piste: 1
            },"192.168.1.157");
    }

});

let clock = {
    interval: null,

    init: function () {
        document.querySelector('.input-btn').addEventListener("click", function () {
            let action = this.getAttribute('data-action');
            switch (action) {
                case 'start':
                    clock.stop();
                    clock.start(document.querySelector('.input-num').value);
                    break;
                case 'stop':
                    clock.stop();
                    break;
            }
        });
    },

    start: function (t) {

        /* AMZ — t est désormais une DURÉE EN SECONDES (15 / 30 / 60).
           Avant ce correctif : « let sec = 60 » et t n'était utilisé que
           pour le cadran, donc le tour durait toujours 60 s. */
        clock.stop();
        let sec = parseInt(t, 10);
        if (!isFinite(sec) || sec <= 0) {
            sec = amzTurnSeconds || 60;
        }
        let pie = 0;
        let num = 0;
        let min = sec >= 60 ? Math.round(sec / 60) : 0;
        let lop = sec;

        countDom.innerText = sec;

        if (min > 0) {
            document.querySelector('.count').classList.add('min');
        } else {
            document.querySelector('.count').classList.add('sec');
        }

        shootStart = true;
        port.write("s");

        clock.interval = setInterval(function () {
            sec = sec - 1;

            /* AMZ — le cadran fait 100 % sur la durée totale du tour. */
            pie = pie + (100 / lop);

            if (pie >= 101) {
                pie = 1;
            }

            num = (sec / 60).toFixed(2).slice(0, -3);

            if (num == 0) {
                document.querySelector('.count').classList.remove('min');
                document.querySelector('.count').classList.add('sec');
                document.querySelector('.count').innerText = sec;
            } else {
                document.querySelector('.count').classList.remove('sec');
                document.querySelector('.count').classList.add('min');
                document.querySelector('.count').innerText = num;
            }

            let i = (pie.toFixed(2).slice(0, -3)) - 1;

            if (i < half) {
                let nextdeg = (90 + (increment * i)) + 'deg';
                document.querySelector('.clock').style.backgroundImage =
                    'linear-gradient(90deg, ' + backColor + ' 50%, transparent 50%, transparent), ' +
                    'linear-gradient(' + nextdeg + ', ' + barColor + ' 50%, ' + backColor + ' 50%, ' + backColor + ')';
            } else {
                let nextdeg = (-90 + (increment * (i - half))) + 'deg';
                document.querySelector('.clock').style.backgroundImage =
                    'linear-gradient(' + nextdeg + ', ' + barColor + ' 50%, transparent 50%, transparent), ' +
                    'linear-gradient(270deg, ' + barColor + ' 50%, ' + backColor + ' 50%, ' + backColor + ')';
            }

            if (sec == 0) {
                clearInterval(clock.interval);
                shootStart = false;
                document.querySelector('.count').innerText = 0;
                document.querySelector('.clock').removeAttribute('style');

                port.write("n");

                if (nbPlayer == 1) {
                    gestOnePlayerMode();
                } else if (nbPlayer == 2) {
                    gestTwoPlayersMode();
                } else if (nbPlayer == 3) {
                    gestThreePlayersMode();
                } else if (nbPlayer == 4) {
                    gestFourPlayersMode();
                }

                /*scorej1 = 0;
                scorej2 = 0;
                scorej3 = 0;
                scorej4 = 0; */
                currentScoreDom.innerText = padNumber(0, 3);
               
            }

        }, 1000);
    },

    stop: function () {

        clearInterval(clock.interval);
        document.querySelector('.count').innerText = 0;
        document.querySelector('.clock').removeAttribute('style');


    }
};


function initUI(nbplayer) {
    nbPlayer = nbplayer;

    let trDom = "";
    let j = 0;
    for (let i = 0; i < nbplayer; i++) {

        trDom += `
              <tr>
            <td>  <span class="profil"><img src="assets/videos/avatar${i + 1}.png" alt="profil image"/></span> ${gamePlayers[i].pseudo}</td>
            <td class="td${i + 1}${1}">000</td>
            <td class="td${i + 1}${2}">000</td>
            <td class="td${i + 1}${3}">000</td>
            <td class="td${i + 1}${4}">000</td>
            <td class="td${i + 1}${5}">000</td>
            <td class="td${i + 1}${6}">000</td>
          </tr>
            `

    }


    document.querySelector('.tableBody').innerHTML = trDom;

    if (nbplayer == 1) {
        for (let j = 1; j < 5; j++) {
            document.querySelector(".td1" + (j + 1)).style.visibility = "hidden";

        }

    } else if (nbplayer == 2) {
        for (let j = 1; j < 5; j++) {
            document.querySelector(".td1" + (j + 1)).style.visibility = "hidden";
            document.querySelector(".td2" + j).style.visibility = "hidden";
        }
        document.querySelector(".td25").style.visibility = "hidden";
        document.querySelector(".pulsating-rang3").style.visibility = "hidden";
        document.querySelector(".pulsating-rang4").style.visibility = "hidden";

    } else if (nbplayer == 3) {
        for (let j = 1; j < 5; j++) {
            document.querySelector(".td1" + (j + 1)).style.visibility = "hidden";
            document.querySelector(".td2" + j).style.visibility = "hidden";
            document.querySelector(".td3" + j).style.visibility = "hidden";
        }
        document.querySelector(".td25").style.visibility = "hidden";
        document.querySelector(".td35").style.visibility = "hidden";
        document.querySelector(".pulsating-rang4").style.visibility = "hidden";
    } else if (nbplayer == 4) {
        for (let j = 1; j < 5; j++) {
            document.querySelector(".td1" + (j + 1)).style.visibility = "hidden";
            document.querySelector(".td2" + j).style.visibility = "hidden";
            document.querySelector(".td3" + j).style.visibility = "hidden";
            document.querySelector(".td4" + j).style.visibility = "hidden";
        }
        document.querySelector(".td25").style.visibility = "hidden";
        document.querySelector(".td35").style.visibility = "hidden";
        document.querySelector(".td45").style.visibility = "hidden";
    }

    document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;

}

/*
var playersList = [
    {
        pseudo: "&nbsp;&nbsp;Oyen&nbsp;&nbsp;",
        scores: [45, 0, 13, 0, 0, 585]
    },
    {
        pseudo: "&nbsp;Gildas&nbsp;",
        scores: [65, 28, 0, 0, 0, 202]
    },
    {
        pseudo: "&nbsp;&nbsp;&nbsp;Boni&nbsp;&nbsp;&nbsp;",
        scores: [0, 98, 0, 0, 112, 606]
    },
    {
        pseudo: "&nbsp;Robert&nbsp;",
        scores: [18, 13, 0, 0, 42, 411]
    }
]*/

/*

function sortPlayers(playerlist,nbplayer) {
   
    document.querySelector('.tableBody').innerHTML="";
    let trDom = "";
    let j = 0;
    for (let i = 0; i < nbplayer; i++) {

        trDom += `
              <tr>
            <td>  <span class="profil"><img src="assets/videos/avatar${i + 1}.png" alt="profil image"/></span> ${playerlist[i].pseudo}</td>
            <td class="td${i + 1}${1}">${padNumber(playerlist[i].scores[0],3)}</td>
            <td class="td${i + 1}${2}">${padNumber(playerlist[i].scores[1],3)}</td>
            <td class="td${i + 1}${3}">${padNumber(playerlist[i].scores[2],3)}</td>
            <td class="td${i + 1}${4}">${padNumber(playerlist[i].scores[3],3)}</td>
            <td class="td${i + 1}${5}">${padNumber(playerlist[i].scores[4],3)}</td>
            <td class="td${i + 1}${6}">${padNumber(playerlist[i].scores[5],3)}</td>
          </tr>
            `

    }


    document.querySelector('.tableBody').innerHTML = trDom;

}*/

//initUI(nbPlayer);

function playerTurn(player,rdp) {
    lottieCountDown.style.visibility = "visible";
    document.querySelector(".bcklottieCDown").style.visibility = "visible";
    document.querySelector(".plname").innerText = player;

    animLottieCDown.play();
    showAnimTurn();
    speech.text = amzTtsNom(rdp) + " . Be Ready !!!";
    window.speechSynthesis.speak(speech);
}

function hidePlTurn() {
    animLottieCDown.stop();
    hideAnimTurn();
    speech.text = " Gooooooo!!!";
    window.speechSynthesis.speak(speech);
}

async function gestOnePlayerMode() {

    /* gamePlayers[0].scores[numTour - 1] = scorej1;
     document.querySelector('.td1' + numTour).innerText = padNumber(scorej1, 3);
     document.querySelector('.td16').innerText = padNumber(sumArray(gamePlayers[0].scores), 3);*/

    if (numTour < 5) {

        playerTurn(player1,rdplayer1)

    } else {
        animLottieGMOver.play();
        lottieGMOver.style.visibility = "visible";
        /* AMZ — sans « await » : si la machine 192.168.1.157 ne répond pas,
           l'attente retardait l'écran de fin puis le retour à la boîte de
           dialogue. La fonction gère elle-même ses erreurs. */
        sendData({
            gamestate: "finish",
            gamename: "arcade basket",
            piste: 1
            },"192.168.1.157");

        let somme = sumArray(gamePlayers[0].scores);
        gamePlayers[0].sumscore = somme;
        if (nbPlayer == 1) {

            /* AMZ — un classement incomplet (ou vide) ne doit plus faire
               planter la fin de partie : « Cannot read properties of
               undefined (reading 'score') ». Les entrées manquantes sont
               simplement ignorées. */
            for (let i = 0; i < 4; i++) {

                if (!SORTEDTOPFOUR[i]) { continue; }

                if (somme > SORTEDTOPFOUR[i].score) {

                    const newtop = {
                        pseudo: gamePlayers[0].pseudo,
                        score: somme
                    }

                    if (!amongTopfour) {
                        SORTEDTOPFOUR.pop();
                        SORTEDTOPFOUR.push(newtop);
                        amongTopfour = true;
                        NEWSORTEDTOPFOUR = SORTEDTOPFOUR.sort((a, b) => b.score - a.score);

                        if (i == 0) {
                            speech.text = "CONGRATULATION  !!! . YOU ARE NOW THE LEADER !!! .";
                            window.speechSynthesis.speak(speech); 
                        }else{
                        speech.text = " YOU ARE IN TOP FOUR . CONGRATULATION  !!!";
                        window.speechSynthesis.speak(speech);
                        }



                    } /*else {

                        if (gamePlayers[0].pseudo != NEWSORTEDTOPFOUR[i].pseudo) {
                            const newTOPFOUR = SORTEDTOPFOUR.map(player =>
                            player.pseudo == gamePlayers[0].pseudo ? { ...player, score: somme } : player
                        );
                        NEWSORTEDTOPFOUR = newTOPFOUR.sort((a, b) => b.score - a.score);

                        speech.text = " NEW POSITION  IN TOP FOUR . CONGRATULATION  !!!";
                        window.speechSynthesis.speak(speech);
                        }

                    }*/

                    /* AMZ — les rangs viennent de changer : on affiche le
                       TOP 4 et on l'enregistre tout de suite en local. */
                    amzTopFourAfficherEtEnregistrer(NEWSORTEDTOPFOUR);
                    addBorderPulseRK(i);
                    break;
                }

            }
        }

    }

    setTimeout(() => {

        scorej1 = 0;
        numTour++;
        document.querySelector('.td1' + numTour).style.visibility = "visible";
        document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;
        document.querySelector('.current_score').innerText = "000";

        if (numTour > 5) {
            console.log("GAME OOOOOOVER");
            shootStart = false;

            /* AMZ — le TOP 4 est conservé d'une partie à l'autre : il est
               enregistré dès qu'un rang change (voir
               amzTopFourAfficherEtEnregistrer). */
            if (amongTopfour) {
                localStorage.removeItem("topfour");
                localStorage.setItem("topfour", JSON.stringify(NEWSORTEDTOPFOUR));
            }
            setTimeout(() => {
                port.write("o");
                amzEventGameOver();
                hideAnimTurn();
            }, 500);

        } else {

            hidePlTurn();
            hideAnimTurn();
            clock.start(amzTurnSeconds);
        }

    /* AMZ — sur le DERNIER tour, la boîte de dialogue doit revenir vite : on
       n'attend que 2,5 s. Les tours normaux gardent leurs 7 s. */
    }, numTour >= 5 ? AMZ_FIN_PARTIE_MS : 7000);

}

async function gestTwoPlayersMode() {

    if (trj == 1) {

        /*gamePlayers[0].scores[numTour - 1] = scorej1;
        document.querySelector('.td1' + numTour).innerText = padNumber(scorej1, 3);
        document.querySelector('.td16').innerText = padNumber(sumArray(gamePlayers[0].scores), 3);*/

        playerTurn(player2,rdplayer2)

        setTimeout(() => {
            trj = 2;
            scorej1 = 0;
            document.querySelector('.td2' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[1].pseudo;
            document.querySelector('.current_score').innerText = "000";

            hidePlTurn();

            clock.start(amzTurnSeconds);
        }, 7000);
    } else if (trj == 2) {
        /* gamePlayers[1].scores[numTour - 1] = scorej2;
         document.querySelector('.td2' + numTour).innerText = padNumber(scorej2, 3);
         document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);*/

        if (numTour < 5) {

            playerTurn(player1,rdplayer1)

        } else {
            animLottieGMOver.play();
            lottieGMOver.style.visibility = "visible";
            /* AMZ — plus d'attente réseau : la fin de partie ne dépend pas de la
           machine 192.168.1.157. */
        sendData({
                gamestate: "finish",
                gamename: "arcade basket",
                piste: 1
                },"192.168.1.157");
        }

        setTimeout(() => {
            trj = 1;
            scorej2 = 0;
            numTour++;
            document.querySelector('.td1' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;
            document.querySelector('.current_score').innerText = "000";

            if (numTour > 5) {
                console.log("GAME OOOOOOVER");
                shootStart = false;
                setTimeout(() => {
                    port.write("o");
                    amzEventGameOver();
                    hideAnimTurn();

                    const  SORTEDPLAYERS = gamePlayers.sort((a, b) => b.sumscore - a.sumscore);
                    document.querySelector('.player_name').innerHTML = SORTEDPLAYERS[0].pseudo;
                    document.querySelector('.current_score').innerText = SORTEDPLAYERS[0].sumscore;
                }, 500);

            } else {

                hidePlTurn();
                hideAnimTurn();
                clock.start(amzTurnSeconds);
            }

        }, (numTour >= 5 && trj == 2) ? AMZ_FIN_PARTIE_MS : 7000);
    }

    //playersRank(2);

}

async function gestThreePlayersMode() {

    if (trj == 1) {

        /* gamePlayers[0].scores[numTour - 1] = scorej1;
         document.querySelector('.td1' + numTour).innerText = padNumber(scorej1, 3);
         document.querySelector('.td16').innerText = padNumber(sumArray(gamePlayers[0].scores), 3);*/
        playerTurn(player2,rdplayer2);
        setTimeout(() => {
            trj = 2;
            scorej1 = 0;
            document.querySelector('.td2' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[1].pseudo;
            document.querySelector('.current_score').innerText = "000";
            hidePlTurn();
            clock.start(amzTurnSeconds);
        }, 7000);
    } else if (trj == 2) {
        /*gamePlayers[1].scores[numTour - 1] = scorej2;
        document.querySelector('.td2' + numTour).innerText = padNumber(scorej2, 3);
        document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);*/
        playerTurn(player3,rdplayer3);
        setTimeout(() => {
            trj = 3;
            scorej2 = 0;
            hidePlTurn();
            document.querySelector('.td3' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[2].pseudo;
            document.querySelector('.current_score').innerText = "000";
            clock.start(amzTurnSeconds);


        }, 7000);
    } else if (trj == 3) {
        /* gamePlayers[2].scores[numTour - 1] = scorej3;
         document.querySelector('.td3' + numTour).innerText = padNumber(scorej3, 3);
         document.querySelector('.td36').innerText = padNumber(sumArray(gamePlayers[2].scores), 3);*/
        if (numTour < 5) {

            playerTurn(player1,rdplayer1)

        } else {
            animLottieGMOver.play();
            lottieGMOver.style.visibility = "visible";
            /* AMZ — plus d'attente réseau : la fin de partie ne dépend pas de la
           machine 192.168.1.157. */
        sendData({
                gamestate: "finish",
                gamename: "arcade basket",
                piste: 1
                },"192.168.1.157");

        }
        setTimeout(() => {
            trj = 1;
            scorej3 = 0;
            numTour++;
            document.querySelector('.td1' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;
            document.querySelector('.current_score').innerText = "000";

            if (numTour > 5) {
                shootStart = false;
                setTimeout(() => {
                    port.write("o");
                    amzEventGameOver();
                    hideAnimTurn();

                    const  SORTEDPLAYERS = gamePlayers.sort((a, b) => b.sumscore - a.sumscore);
                    document.querySelector('.player_name').innerHTML = SORTEDPLAYERS[0].pseudo;
                    document.querySelector('.current_score').innerText = SORTEDPLAYERS[0].sumscore;

                }, 500);

            } else {
                animLottieCDown.stop();
                hidePlTurn();
                hideAnimTurn();
                clock.start(amzTurnSeconds);
            }

        }, (numTour >= 5 && trj == 3) ? AMZ_FIN_PARTIE_MS : 7000);
    }

    //playersRank(3);


}

async function gestFourPlayersMode() {

    if (trj == 1) {


        /* gamePlayers[0].scores[numTour - 1] = scorej1;
         document.querySelector('.td1' + numTour).innerText = padNumber(scorej1, 3);
         document.querySelector('.td16').innerText = padNumber(sumArray(gamePlayers[0].scores), 3);*/

        playerTurn(player2,rdplayer2);

        setTimeout(() => {

            trj = 2;
            scorej1 = 0;
            document.querySelector('.td2' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[1].pseudo;
            document.querySelector('.current_score').innerText = "000";
            hidePlTurn();
            clock.start(amzTurnSeconds);
        }, 7000);
    } else if (trj == 2) {
        /* gamePlayers[1].scores[numTour - 1] = scorej2;
         document.querySelector('.td2' + numTour).innerText = padNumber(scorej2, 3);
         document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);*/

        playerTurn(player3,rdplayer3);

        setTimeout(() => {
            trj = 3;
            scorej2 = 0;

            document.querySelector('.td3' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[2].pseudo;
            document.querySelector('.current_score').innerText = "000";

            hidePlTurn();

            clock.start(amzTurnSeconds);


        }, 7000);
    } else if (trj == 3) {
        /* gamePlayers[2].scores[numTour - 1] = scorej3;
         // on met le score dans la cellule en cours
         document.querySelector('.td3' + numTour).innerText = padNumber(scorej3, 3);
         // on calcule la somme des scores des cellules et le resultat dans la cellule du Total
         document.querySelector('.td36').innerText = padNumber(sumArray(gamePlayers[2].scores), 3);*/
        playerTurn(player4,rdplayer4);
        setTimeout(() => {
            trj = 4;
            scorej3 = 0;
            document.querySelector('.td4' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[3].pseudo;
            document.querySelector('.current_score').innerText = "000";
            hidePlTurn();
            clock.start(amzTurnSeconds);

        }, 7000);
    } else if (trj == 4) {
        /*gamePlayers[3].scores[numTour - 1] = scorej4;
        document.querySelector('.td4' + numTour).innerText = padNumber(scorej4, 3);
        document.querySelector('.td46').innerText = padNumber(sumArray(gamePlayers[3].scores), 3);*/

        if (numTour < 5) {
            playerTurn(player1,rdplayer1)
        } else {
            animLottieGMOver.play();
            lottieGMOver.style.visibility = "visible";
            /* AMZ — plus d'attente réseau : la fin de partie ne dépend pas de la
           machine 192.168.1.157. */
        sendData({
                gamestate: "finish",
                gamename: "arcade basket",
                piste: 1
                },"192.168.1.157");

        }
        setTimeout(() => {
            trj = 1;
            scorej4 = 0;
            numTour++;
            document.querySelector('.td1' + numTour).style.visibility = "visible";
            document.querySelector('.player_name').innerHTML = gamePlayers[0].pseudo;
            document.querySelector('.current_score').innerText = "000";

            if (numTour > 5) {
                shootStart = false;
                setTimeout(() => {
                    port.write("o");
                    amzEventGameOver();
                    hideAnimTurn();

                    const  SORTEDPLAYERS = gamePlayers.sort((a, b) => b.sumscore - a.sumscore);
                    document.querySelector('.player_name').innerHTML = SORTEDPLAYERS[0].pseudo;
                    document.querySelector('.current_score').innerText = SORTEDPLAYERS[0].sumscore;

                }, 500);

            } else {
                animLottieCDown.stop();
                hidePlTurn();
                hideAnimTurn();
                clock.start(amzTurnSeconds);
            }

        }, (numTour >= 5 && trj == 4) ? AMZ_FIN_PARTIE_MS : 7000);
    }
    // playersRank(4);
}

function sortedObject(obj) {
    return Object.keys(obj).sort(function (a, b) { return obj[a] - obj[b] })
}

function playersRank(nbplayer) {
    let ttscPl1 = sumArray(gamePlayers[0].scores); // total score player 1
    let ttscPl2 = sumArray(gamePlayers[1].scores); //2
    let ttscPl3 = sumArray(gamePlayers[2].scores); //3
    let ttscPl4 = sumArray(gamePlayers[3].scores); //4
    let scoresTotal;
    let pos;

    if (nbplayer == 2) {
        scoresTotal = {
            "t1": ttscPl1,
            "t2": ttscPl2,
        }
        pos = ["13%", "31.5%"];
    } else if (nbplayer === 3) {
        scoresTotal = {
            "t1": ttscPl1,
            "t2": ttscPl2,
            "t3": ttscPl3,
        }
        pos = ["13%", "31.5%", "65.5%"];
    } else if (nbplayer === 4) {

        scoresTotal = {
            "t1": ttscPl1,
            "t2": ttscPl2,
            "t3": ttscPl3,
            "t4": ttscPl4,
        }

        pos = ["13%", "31.5%", "65.5%", "84%"];
    }


    var keystores = sortedObject(scoresTotal);
    console.log(keystores);
    /* console.log(keystores[3].charAt(1));*/

    if (nbplayer == 2) {
        /* if (ttscPl1 >= ttscPl2) {
             document.querySelector('.pulsating-rang1').style.top = "13%";
             document.querySelector('.pulsating-rang2').style.top = "31.5%";
         } else {
             document.querySelector('.pulsating-rang1').style.top = "31.5%";
             document.querySelector('.pulsating-rang2').style.top = "13%";
         }*/

        document.querySelector('.pulsating-rang1').style.top = pos[keystores[1].charAt(1) - 1];
        document.querySelector('.pulsating-rang2').style.top = pos[keystores[0].charAt(1) - 1];

        /*
   document.querySelector('.pulsating-rang' + keystores[3].charAt(1)).style.top = "13%";
   document.querySelector('.pulsating-rang' + keystores[2].charAt(1)).style.top = "31.5%";*/

        if (keystores[1].charAt(1) == 1) {
            document.querySelector('.lotticurrentWinner').style.top = "13.5em";
        } else if (keystores[1].charAt(1) == 2) {
            document.querySelector('.lotticurrentWinner').style.top = "28.5em";
        }

    } else if (nbplayer == 3) {
        // place chaque rectangle animé au rang correspondant
        document.querySelector('.pulsating-rang1').style.top = pos[keystores[2].charAt(1) - 1];
        document.querySelector('.pulsating-rang2').style.top = pos[keystores[1].charAt(1) - 1];
        document.querySelector('.pulsating-rang3').style.top = pos[keystores[0].charAt(1) - 1];
        /*document.querySelector('.pulsating-rang' + keystores[3].charAt(1)).style.top = "13%";
        document.querySelector('.pulsating-rang' + keystores[2].charAt(1)).style.top = "31.5%";
        document.querySelector('.pulsating-rang' + keystores[1].charAt(1)).style.top = "65.5%";*/


        if (keystores[2].charAt(1) == 1) {
            document.querySelector('.lotticurrentWinner').style.top = "13.5em";
        } else if (keystores[2].charAt(1) == 2) {
            document.querySelector('.lotticurrentWinner').style.top = "28.5em";
        } else if (keystores[2].charAt(1) == 3) {
            document.querySelector('.lotticurrentWinner').style.top = "36.5em";
        }

    } else if (nbplayer == 4) {
        // place chaque rectangle animé au rang correspondant
        document.querySelector('.pulsating-rang1').style.top = pos[keystores[3].charAt(1) - 1];
        document.querySelector('.pulsating-rang2').style.top = pos[keystores[2].charAt(1) - 1];
        document.querySelector('.pulsating-rang3').style.top = pos[keystores[1].charAt(1) - 1];
        document.querySelector('.pulsating-rang4').style.top = pos[keystores[0].charAt(1) - 1];


        if (keystores[3].charAt(1) == 1) {
            document.querySelector('.lotticurrentWinner').style.top = "13.5em";
        } else if (keystores[3].charAt(1) == 2) {
            document.querySelector('.lotticurrentWinner').style.top = "28.5em";
        } else if (keystores[3].charAt(1) == 3) {
            document.querySelector('.lotticurrentWinner').style.top = "36.5em";
        } else if (keystores[3].charAt(1) == 4) {
            document.querySelector('.lotticurrentWinner').style.top = "51.5em";
        }

    }
    document.querySelector('.lotticurrentWinner').style.visibility = "visible";
}
//sortPlayers(playersList,4);

ipcRenderer.on('externalData', (event, data) => {
    console.log('Renderer received data:', data);

    // Update the DOM, or do whatever you want with "data"
    // document.getElementById('status').innerText = JSON.stringify(data);

    /* AMZ — un envoi de configuration du mode événement ne relance pas
       l'application : il est appliqué à chaud. */
    const amzIsEventPayload = data && (data.eventMode === true || data.eventMode === 'true' || data.mode === 'event');
    const amzIsNormalPayload = data && (data.eventMode === false || data.mode === 'normal');
    if (amzIsEventPayload) {
        amzEventActivate(data);
        return;
    }
    if (amzIsNormalPayload && amzEventActive) {
        amzEventDeactivate();
        return;
    }

    localStorage.setItem('gameDatas', JSON.stringify(data));
    port.write('z');
    setTimeout(() => {
        ipcRenderer.send('restart-app');
    }, 3000);
});