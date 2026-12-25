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
   
    
    if (data == "go") {
        console.log('GAME OVER FROM ARDUINO');
    }

    if (data == "ng") {
        console.log('NEW GAME CONFIRM FROM ARDUINO');

    }


    if (data == "st" && !shootStart) {
        newParty = true;
        lottieCountDown.style.visibility = "visible";
        document.querySelector(".bcklottieCDown").style.visibility = "visible";
        document.querySelector(".plname").innerText = player1;
        animLottieCDown.play();
        speech.text = rdplayer1 + " . Be Ready !!!";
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
                    speech.text = "GOAL";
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
                                    speech.text = "GOAL";
                    window.speechSynthesis.speak(speech);

                currentScoreDom.innerText = padNumber(scorej2, 3);
                gamePlayers[1].scores[numTour - 1] = scorej2;
                document.querySelector('.td2' + numTour).innerText = padNumber(scorej2, 3);
                document.querySelector('.td26').innerText = padNumber(sumArray(gamePlayers[1].scores), 3);
                let somme = sumArray(gamePlayers[1].scores);
                gamePlayers[1].sumscore = somme;

            } else if (trj == 3) {
                scorej3++;
                                    speech.text = "GOAL";
                    window.speechSynthesis.speak(speech);

                currentScoreDom.innerText = padNumber(scorej3, 3);
                gamePlayers[2].scores[numTour - 1] = scorej3;
                document.querySelector('.td3' + numTour).innerText = padNumber(scorej3, 3);
                document.querySelector('.td36').innerText = padNumber(sumArray(gamePlayers[2].scores), 3);
                let somme = sumArray(gamePlayers[1].scores);
                gamePlayers[1].sumscore = somme;
            } else if (trj == 4) {
                scorej4++;
                                    speech.text = "GOAL";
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

document.addEventListener('DOMContentLoaded', async function () {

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
    speech.text = rdp + " . Be Ready !!!";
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
        await sendData({
            gamestate: "finish",
            gamename: "arcade basket",
            piste: 1
            },"192.168.1.157");

        let somme = sumArray(gamePlayers[0].scores);
        gamePlayers[0].sumscore = somme;
        if (nbPlayer == 1) {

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

                    renderTopFour(NEWSORTEDTOPFOUR);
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

            if (amongTopfour) {
                localStorage.removeItem("topfour");
                localStorage.setItem("topfour", JSON.stringify(NEWSORTEDTOPFOUR));
            }
            setTimeout(() => {
                port.write("o");
                hideAnimTurn();
            }, 500);

        } else {

            hidePlTurn();
            hideAnimTurn();
            clock.start(amzTurnSeconds);
        }

    }, 7000);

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
            await sendData({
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

        }, 7000);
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
            await sendData({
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

        }, 7000);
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
            await sendData({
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

        }, 7000);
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

    localStorage.setItem('gameDatas', JSON.stringify(data));
    port.write('z');
    setTimeout(() => {
        ipcRenderer.send('restart-app');
    }, 3000);
});