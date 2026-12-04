const padNumber = (n, l) => `${n}`.padStart(l, '0');

function sumArray(array){
    const sum = array.reduce((acc, current) => acc + current, 0);
    return sum;
}


function hideAnimTurn () {
    document.querySelector(".anim").classList.remove("show");
    document.querySelector(".anim0").classList.remove("show");
    document.querySelector(".anim").classList.add("hide");
    document.querySelector(".anim0").classList.add("hide");

  }


  function showAnimTurn () {
    document.querySelector(".anim").classList.remove("hide");
    document.querySelector(".anim0").classList.remove("hide");
    document.querySelector(".anim").classList.add("show");
    document.querySelector(".anim0").classList.add("show");
  }

 /*const topFourPlayers = [
      {
          pseudo: "Angela",
          score: 18
      },
      {
          pseudo: "Dorian",
          score: 39
      },
      {
          pseudo: "Eusebe",
          score: 41
      },
      {
          pseudo: "Prisca",
          score: 7
      }
  ]

  localStorage.setItem("topfour", JSON.stringify(topFourPlayers));*/

  const TOPFOUR = JSON.parse(localStorage.getItem("topfour") || "[]");
  

  const pulsa1 = document.querySelector(".pulsating-rangx1");
  const pulsa2 = document.querySelector(".pulsating-rangx2");
  const pulsa3 = document.querySelector(".pulsating-rangx3");
  const pulsa4 = document.querySelector(".pulsating-rangx4");

  const sc1 = document.querySelector(".scline1");
  const sc2 = document.querySelector(".scline2");
  const sc3 = document.querySelector(".scline3");
  const sc4 = document.querySelector(".scline4");

  function renderTopFour(ar) {
    if(ar.length == 4){
     pulsa1.setAttribute("data-text",ar[0].pseudo.toUpperCase());
     pulsa2.setAttribute("data-text",ar[1].pseudo.toUpperCase());
     pulsa3.setAttribute("data-text",ar[2].pseudo.toUpperCase());
     pulsa4.setAttribute("data-text",ar[3].pseudo.toUpperCase());

     sc1.innerText = ar[0].score;
     sc2.innerText = ar[1].score;
     sc3.innerText = ar[2].score;
     sc4.innerText = ar[3].score;
    }

  }

 
  

 const  SORTEDTOPFOUR = TOPFOUR.sort((a, b) => b.score - a.score);
 
 renderTopFour(SORTEDTOPFOUR);