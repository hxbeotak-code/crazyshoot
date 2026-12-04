// Initialize new SpeechSynthesisUtterance object
let speech = new SpeechSynthesisUtterance();

// Set Speech Language
speech.lang = "en";

let voices = []; // global array of available voices

window.speechSynthesis.onvoiceschanged = () => {
    // Get List of Voices
    voices = window.speechSynthesis.getVoices();
    voices.forEach((voice,index) => {
        console.log(voice.name)
        if (voice.name == "Microsoft Julie - French (France)") {
            speech.voice = voices[index];
        }
    });


    // Microsoft Julie - French (France)

    // Initially set the First Voice in the Array.
    //speech.voice = voices[4];

    //[Hortense-french,Marc-english,Zira-english,David-english,Julie-french,Paul-french]

    // Set the Voice Select List. (Set the Index as the value, which we'll use later when the user updates the Voice using the Select Menu.)
    /*let voiceSelect = document.querySelector("#voices");
    voices.forEach((voice, i) => (voiceSelect.options[i] = new Option(voice.name, i)));*/
};

speech.rate = 1;
speech.volume = 1;
speech.pitch = 1;
// speech.text = document.querySelector("textarea").value;
//window.speechSynthesis.speak(speech);

//window.speechSynthesis.pause();



// Resume the paused speechSynthesis instance
// window.speechSynthesis.resume();

// Cancel the speechSynthesis instance
// window.speechSynthesis.cancel();

