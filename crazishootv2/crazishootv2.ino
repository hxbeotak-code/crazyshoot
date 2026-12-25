#include <FastLED.h>  // header file

// Define constants
// Pin connected to the basket sensor
#define sensorPin A0
#define btnStart 6
#define btnPlayers 7   // AMZ — bouton « nombre de joueurs » (mode grand evenement)
/* AMZ — la seule LED pilotée est celle du bouton START (broche 9). Elle
   reste allumée pendant toute la partie. Plus de LED clignotante : son
   clignotement bloquait la boucle et ralentissait les boutons. */
#define LED_START 9



#define NUM_LEDS 20  // number of led present in your strip
#define DATA_PIN 8    // digital pin of your arduino

CRGB leds[NUM_LEDS];



int score = 0;                         // Player's score
int count = 0;                         // Count of scores in a short time
unsigned long lastScoreTime = 0;       // Last time a score was made
const unsigned long bonusTime = 5000;  // 5 seconds time window for bonus

String point1 = "pt1";
String bonus = "bns";

bool shootStart = false;
bool newGame = false;

// AMZ — mode grand evenement : vrai pendant une partie, les deux boutons sont
// alors inactifs (l'application l'envoie par les commandes serie "b0" / "b1").
bool buttonsLocked = false;
bool partieEnCours = false;   // AMZ — vrai du START à la fin de la partie (LED START)

/* AMZ — les deux boutons, avec anti-rebond et SANS blocage de la boucle.
   L'ancien « while (digitalRead(...) == LOW) { delay(10); } » gelait tout le
   programme (y compris la lecture de START) dès que la broche n'était pas
   stabilisée. */
struct AmzBouton {
  uint8_t pin;
  bool etat;             // état filtré (true = appuyé)
  bool dernier;          // dernière lecture brute
  unsigned long changeAt;
};

AmzBouton boutonJoueurs = { btnPlayers, false, false, 0 };
AmzBouton boutonStart   = { btnStart,   false, false, 0 };

/**
 * AMZ — true UNE seule fois, au moment où le bouton vient d'être RELÂCHÉ.
 * Le déclenchement se fait à la remontée, comme demandé : on appuie, on
 * choisit, on relâche — le choix n'est validé qu'au relâchement. Un appui
 * maintenu n'envoie donc jamais de rafale de messages.
 */
bool amzBoutonFront(AmzBouton &b) {
  bool brut = (digitalRead(b.pin) == LOW);       // bouton vers GND + INPUT_PULLUP
  unsigned long t = millis();
  if (brut != b.dernier) {                       // ça bouge : on attend que ça se stabilise
    b.dernier = brut;
    b.changeAt = t;
    return false;
  }
  if (t - b.changeAt < 25) { return false; }     // anti-rebond (25 ms)
  if (brut == b.etat) { return false; }          // état stable inchangé : rien à signaler
  b.etat = brut;                                 // l'état stable vient de changer
  return (!brut);                                // vrai uniquement à la remontée
}

/**
 * AMZ — décodage des commandes série, une par une.
 * « b0 » verrouille les boutons, « b1 » les libère, « g » autorise une
 * nouvelle partie, « o » la termine, « s »/« n » le chrono, « z » redémarre.
 */
void traiterCommandes(String s) {
  int i = 0;
  while (i < (int) s.length()) {
    char c = s[i];

    if (c == 'b' && i + 1 < (int) s.length() && (s[i + 1] == '0' || s[i + 1] == '1')) {
      buttonsLocked = (s[i + 1] == '0');
      i += 2;
      continue;
    }
    if (c == 'g') {
      if (!newGame) {
        newGame = true;
        blink();
        delay(1000);
        Serial.println("ng");
      }
      i += 1;
      continue;
    }
    if (c == 'o') {
      if (newGame) {
        count = 0;
        shootStart = false;
        partieEnCours = false;         // AMZ — la partie est finie
        digitalWrite(LED_START, LOW);   // LED START éteinte tout de suite
        newGame = false;
        Serial.println("go");
        /* AMZ — plus d'attente bloquante ici : elle empêchait l'Arduino de
           lire « b1 » et « g », donc les boutons restaient sourds pendant
           tout l'écran de fin de partie. Ils sont de toute façon inactifs
           jusqu'à la commande « b1 » envoyée par l'écran. */
      }
      i += 1;
      continue;
    }
    if (c == 's') {
      if (newGame) {
        count = 0;
        shootStart = true;
        delay(50);
      }
      i += 1;
      continue;
    }
    if (c == 'n') {
      if (newGame) {
        count = 0;
        shootStart = false;
        delay(50);
      }
      i += 1;
      continue;
    }
    if (c == 'z') {
      delay(200);
      resetProg();
      i += 1;
      continue;
    }
    i += 1;                                       // caractère inconnu : ignoré
  }
}

void (*resetFunc)(void) = 0;

void setup() {
  Serial.begin(115200);
  pinMode(sensorPin, INPUT_PULLUP);
  pinMode(btnStart, INPUT_PULLUP);
  /* AMZ — sans cette ligne la broche 7 flotte : elle est lue tantôt
     HIGH tantôt LOW, le bouton se croit appuyé en permanence, l'écran
     incrémente tout seul et la boucle reste bloquée. */
  pinMode(btnPlayers, INPUT_PULLUP);
  pinMode(LED_START, OUTPUT);  

  FastLED.addLeds<NEOPIXEL, DATA_PIN>(leds, NUM_LEDS);
  for (int dot = 0; dot < NUM_LEDS; dot++) {
    leds[dot] = CRGB::Green;
    //leds[dot] = CRGB::Purple;
  }
  //FastLED.setBrightness(200);
  FastLED.show();

  digitalWrite(LED_START, LOW);   // AMZ — éteinte tant qu'aucune partie ne court
  //newGame = true;
}


String receivedString;

void loop() {

  /*Serial.println("digitalRead(sensorPin)");
  Serial.println(digitalRead(sensorPin));
  delay(1000);*/
  /* AMZ — la LED du bouton START reste allumée pendant TOUTE la partie et
     s'éteint à la fin. L'ancien blinkled() bloquait la boucle une seconde
     sur deux : les boutons START et JOUEURS paraissaient poussifs. Ici,
     aucune attente : une simple écriture de broche. */
  digitalWrite(LED_START, partieEnCours ? HIGH : LOW);

  if (Serial.available() > 0) {

    receivedString = "";

    while (Serial.available() > 0) {
      delay(20);
      receivedString += char(Serial.read());
    }

    /* AMZ — plusieurs commandes peuvent arriver collées (« b1g ») : on les
       décode une par une. Avant, la comparaison portait sur la chaîne
       entière, donc aucune n'était reconnue : les boutons restaient
       verrouillés et START ne répondait plus. */
    traiterCommandes(receivedString);
  }
  // AMZ — bouton « nombre de joueurs » (broche 7) : un appui = un message.
  // Lecture non bloquante : un appui, même bref, est toujours vu.
  if (amzBoutonFront(boutonJoueurs)) {
    if (!buttonsLocked) {
      Serial.println("pb");
      ledFlash(CRGB::Blue, 2);
    } else {
      ledFlash(CRGB::Red, 1);          // inactif : une partie est en cours
    }
  }

  // AMZ — bouton START (broche 6), même lecture que JOUEURS.
  if (amzBoutonFront(boutonStart)) {
    if (buttonsLocked || shootStart || !newGame) {
      ledFlash(CRGB::Red, 1);          // bouton inactif : retour visuel
    } else {
      ledFlash(CRGB::Green, 1);        // confirmation brève sur la bande
      Serial.println("st");
      shootStart = true;
      partieEnCours = true;            // la LED du bouton START s'allume (voir loop)
    }
  }

  // Check if ball goes into basket (sensor triggered)
  if (digitalRead(sensorPin) == LOW && shootStart) {
    delay(400);
    // wait until the button is released
    while (digitalRead(sensorPin) == LOW) { /* do nothing */
    }
    unsigned long currentTime = millis();
    // If it's been less than 5 seconds since the last score
    if (currentTime - lastScoreTime <= bonusTime) {
      count++;  // Increment the score count
    } else {
      // If more than 5 seconds have passed, reset count
      count = 1;
    }

    lastScoreTime = currentTime;  // Update last score time

    // If player scores 3 times in less than 5 seconds
    if (count == 3) {

      Serial.println(bonus);
      for (int dot = 0; dot < NUM_LEDS; dot++) {
        leds[dot] = CRGB::Green;
      }
      FastLED.show();
      delay(250);
      for (int dot = 0; dot < NUM_LEDS; dot++) {
        leds[dot] = CRGB::Black;
      }
        FastLED.show();
        delay(250);
      for (int dot = 0; dot < NUM_LEDS; dot++) {
        leds[dot] = CRGB::Green;
      }
      FastLED.show();
      //blink();
      //delay(500);
      count = 0;  // Reset the count after giving the bonus
    } else {

      Serial.println(point1);
      for (int dot = 0; dot < NUM_LEDS; dot++) {
        leds[dot] = CRGB::Red;
      }
      FastLED.show();
      delay(250);
        for (int dot = 0; dot < NUM_LEDS; dot++) {
        leds[dot] = CRGB::Black;
      }
        FastLED.show();
        delay(250);
      for (int dot = 0; dot < NUM_LEDS; dot++) {
        leds[dot] = CRGB::Green;
      }
      FastLED.show();
      // blink();
      // delay(500);
      //delay(200);
    }


    //} else if(newGame) {
  } else {
    /*for (int dot = 0; dot < NUM_LEDS; dot++) {
      leds[dot] = CRGB::WhiteSmoke;
      FastLED.show();
    }*/
  }

  // Debounce delay to avoid multiple triggers for one score
  // delay(100);  // avant cest 10
  /* AMZ — 25 ms au lieu de 100 ms : un appui bref ne passe plus entre deux
     lectures. L'anti-rebond du capteur de panier est fait plus haut (400 ms). */
  delay(25);
}


void blink() {
  for (int i = 0; i < 5; i++) {

    for (int dot = 0; dot < NUM_LEDS; dot++) {
      leds[dot] = CRGB::Blue;
    }
    FastLED.show();
    delay(50);

    for (int dot = 0; dot < NUM_LEDS; dot++) {
      leds[dot] = CRGB::Black;
    }
    FastLED.show();
    delay(50);
  }

  for (int dot = 0; dot < NUM_LEDS; dot++) {
    leds[dot] = CRGB::Red;
  }
  FastLED.show();
}
// AMZ — court clignotement de toute la bande (retour visuel des boutons)
void ledFlash(CRGB color, int times) {
  for (int t = 0; t < times; t++) {
    for (int dot = 0; dot < NUM_LEDS; dot++) {
      leds[dot] = color;
    }
    FastLED.show();
    delay(80);
    for (int dot = 0; dot < NUM_LEDS; dot++) {
      leds[dot] = CRGB::Green;
    }
    FastLED.show();
    delay(80);
  }
}

/* AMZ — blinkled() a été supprimé : il bloquait la boucle une seconde sur
   deux, ce qui rendait les boutons START et JOUEURS poussifs. La LED du
   bouton START est désormais pilotée par partieEnCours, sans aucune attente. */

void resetProg(){
  resetFunc();
}