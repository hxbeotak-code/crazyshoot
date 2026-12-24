#include <FastLED.h>  // header file

// Define constants
// Pin connected to the basket sensor
#define sensorPin A0
#define btnStart 6
#define LED1 9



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

void (*resetFunc)(void) = 0;

void setup() {
  Serial.begin(115200);
  pinMode(sensorPin, INPUT_PULLUP);
  pinMode(btnStart, INPUT_PULLUP);
  pinMode(LED1, OUTPUT);  

  FastLED.addLeds<NEOPIXEL, DATA_PIN>(leds, NUM_LEDS);
  for (int dot = 0; dot < NUM_LEDS; dot++) {
    leds[dot] = CRGB::Green;
    //leds[dot] = CRGB::Purple;
  }
  //FastLED.setBrightness(200);
  FastLED.show();

  digitalWrite(LED1,HIGH);
  //newGame = true;
}


String receivedString;

void loop() {

  /*Serial.println("digitalRead(sensorPin)");
  Serial.println(digitalRead(sensorPin));
  delay(1000);*/
  if (!shootStart) {
  blinkled();
  }else {
   digitalWrite(LED1,HIGH);
  }

  if (Serial.available() > 0) {

    receivedString = "";

    while (Serial.available() > 0) {
      delay(50);
      receivedString += char(Serial.read());
    }


    if (receivedString == "g" && !newGame) {
      newGame = true;
      // digitalWrite(LED1,HIGH);
      blink();
      delay(1000);
      Serial.println("ng");
    }

    if (receivedString == "o" && newGame) {
      count = 0;
      shootStart = false;
      newGame = false;
      Serial.println("go");
      //digitalWrite(LED1,HIGH);

      delay(5550);
    }


    //Serial.println(receivedString);
    if (receivedString == "s" && newGame) {
      count = 0;
      shootStart = true;
      //digitalWrite(LED1,HIGH);
      delay(50);
    } else if (receivedString == "n" && newGame) {
      count = 0;
      shootStart = false;

      // newGame = false;
      // digitalWrite(LED1,HIGH);
      delay(50);
    }

    if (receivedString == "z") {
      delay(200);
      resetProg();
    }

    // digitalWrite(LED1,LOW);
  }

  // Check if players push start button
  if (digitalRead(btnStart) == LOW && !shootStart && newGame) {
    // wait until the button is released
    while (digitalRead(btnStart) == LOW) { /* do nothing */
    }
    //digitalWrite(LED1, HIGH);
    //for (int dot = 0; dot < NUM_LEDS; dot++) {
    for (int dot = 0; dot < 10; dot++) {
     /*leds[dot] = CRGB::Blue;
      FastLED.show();*/
  digitalWrite(LED1, HIGH);
   delay(200);
  digitalWrite(LED1, LOW);

    }
    delay(400);

    Serial.println("st");
    shootStart = true;
    //digitalWrite(LED1, LOW);
  }


  // Check if ball goes into basket (sensor triggered)
  if (digitalRead(sensorPin) == LOW && shootStart) {
    delay(400);
    // wait until the button is released
    while (digitalRead(sensorPin) == LOW) { /* do nothing */
    }
    unsigned long currentTime = millis();
    //digitalWrite(LED1, HIGH);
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
    // digitalWrite(LED1, LOW);
    /*for (int dot = 0; dot < NUM_LEDS; dot++) {
      leds[dot] = CRGB::WhiteSmoke;
      FastLED.show();
    }*/
  }

  // Debounce delay to avoid multiple triggers for one score
  // delay(100);  // avant cest 10
  delay(100);  // Adjust this if needed for your sensor sensitivity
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
void blinkled(){
   digitalWrite(LED1,HIGH);
   delay(500);
    digitalWrite(LED1,LOW);
     delay(500);
}

void resetProg(){
  resetFunc();
}