const { app, BrowserWindow , Menu,  ipcMain, shell} = require('electron');
const url = require('url');
const path = require('path');
const os = require('os');
const fs = require('fs');


const { createServer } = require('./server.js');
const { createEventStore } = require('./amz-event.js');   // ← AMZ mode grand événement
let serverInstance = null;
let eventStore = null;

  /* AMZ — RELANCE APRÈS CONFIGURATION
     ------------------------------------------------------------------
     Quand le AMZ Game Manager envoie une configuration, l'application
     repart de zéro : nouveaux joueurs, nouvelle durée de tour, mode
     normal ou grand événement.

     L'application est complètement relancée (app.relaunch + app.exit),
     comme avant les correctifs : le port série est refermé puis réouvert et
     l'écran repart de zéro avec la nouvelle configuration. */
  /* Redémarrage complet de l'application (et non un simple rechargement de
     l'écran) : app.relaunch() puis app.exit(0), le mécanisme d'origine. */
  var AMZ_REFRESH_DELAY_MS = 1500;      // le portail envoie souvent 2 requêtes d'affilée
  var AMZ_PENDING_MAX_AGE_MS = 300000;  // une configuration en attente expire en 5 min

  var amzRefreshTimer = null;
  var amzPendingFile = null;
  var amzRelaunchEnCours = false;

  /* AMZ — VRAI REDÉMARRAGE : exactement le mécanisme d'origine, celui qui
     fonctionnait avant les correctifs. L'application est relancée en
     entier : app.relaunch() arme la relance, app.exit(0) ferme l'instance
     courante. */
  function restartApp() {
    if (amzRelaunchEnCours) { return; }
    amzRelaunchEnCours = true;
    console.log('[AMZ] redémarrage de l’application…');
    try {
      if (serverInstance && typeof serverInstance.close === 'function') {
        serverInstance.close();          // libère le port 3000 pour la nouvelle instance
      }
    } catch (err) { /* le port est libéré de toute façon à la sortie */ }
    app.relaunch();
    app.exit(0);
  }

  /** Écrit la configuration à appliquer au prochain démarrage. */
  function amzMettreEnAttente(data) {
    if (!amzPendingFile || !data || typeof data !== 'object') { return; }
    try {
      const tmp = amzPendingFile + '.tmp';
      const doc = { savedAt: new Date().toISOString(), data: data };
      fs.writeFileSync(tmp, JSON.stringify(doc, null, 2), 'utf8');
      fs.renameSync(tmp, amzPendingFile);      // écriture atomique
    } catch (err) {
      console.log('[AMZ] configuration non conservée :', err && err.message);
    }
  }

  /** Relit (et consomme) la configuration laissée par un envoi du portail. */
  function amzPrendreEnAttente() {
    if (!amzPendingFile) { return null; }
    let doc = null;
    try {
      doc = JSON.parse(fs.readFileSync(amzPendingFile, 'utf8'));
      fs.unlinkSync(amzPendingFile);
    } catch (err) {
      return null;
    }
    const age = Date.now() - new Date(doc && doc.savedAt ? doc.savedAt : 0).getTime();
    if (!doc || !doc.data || !isFinite(age) || age > AMZ_PENDING_MAX_AGE_MS) { return null; }
    return doc.data;
  }

  /** Programme l'application de la configuration (une seule relance). */
  function amzPlanifierApplication(raison) {
    if (amzRefreshTimer) { clearTimeout(amzRefreshTimer); }
    amzRefreshTimer = setTimeout(function () {
      amzRefreshTimer = null;
      amzAppliquerConfiguration(raison);
    }, AMZ_REFRESH_DELAY_MS);
  }

  function amzAppliquerConfiguration(raison) {
    if (amzRelaunchEnCours) { return; }
    console.log('[AMZ] redémarrage demandé (' + raison + ')');
    restartApp();          // redémarrage complet, jamais un simple rechargement
  }

  /** Appelé par POST /api/event/config quand le portail change le mode ou la durée. */
  function amzSurConfigEvenement(config, corps) {
    const charge = Object.assign({}, corps || {});
    charge.eventMode = !!(config && config.eventMode);
    charge.turnSeconds = config && config.turnSeconds ? config.turnSeconds : charge.turnSeconds;
    amzMettreEnAttente(charge);
    amzPlanifierApplication('configuration du mode grand événement');
  }


process.env.NODE_ENV = "production";

const isMac = process.platform === 'darwin';
const isDev = process.env.NODE_ENV !== "production";

const electronReload = require('electron-reload');
electronReload(__dirname);

let mainWindow;
const MAIN_WINDOWS_WIDTH = 1024;
const MAIN_WINDOWS_HEIGHT = 768;

function createMainWindow() {
     mainWindow = new BrowserWindow({
       /* width: isDev ? 1000 : 700,
        height: 600,*/
        width: MAIN_WINDOWS_WIDTH,
        height: MAIN_WINDOWS_HEIGHT,
        resizable: true,
        backgroundColor: '#fff',
        center: true,
        autoHideMenuBar: true,
       fullscreen: true,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            enableRemoteModule: true,
           // preload: path.join(__dirname, 'preload.js'),
          }
    })

    // open devtools if in dev env
    if(isDev){
        mainWindow.webContents.openDevTools();
    }

    //mainWindow.loadURL(path.join(__dirname, 'renderer/index.html'));
    mainWindow.loadFile('renderer/index.html');
}

function toggleFullscreen() {
    if (mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(false);
    } else {
        mainWindow.setFullScreen(true);
    }
}

ipcMain.on('restart-app', () => {
    restartApp();
  });

/* ------------------------------------------------------------------ */
/* AMZ — MODE GRAND ÉVÉNEMENT : configuration et enregistrement des     */
/* parties. Le renderer interroge ces canaux (get-config au démarrage,  */
/* save-game à la fin de chaque partie).                               */
/* ------------------------------------------------------------------ */
ipcMain.on('amz-event:get-config', (event) => {
    const cfg = eventStore
        ? eventStore.getConfig()
        : { eventMode: false, turnSeconds: 0 };
    /* AMZ — trace utile : c'est cette réponse qui décide de l'écran affiché */
    console.log('[AMZ] configuration lue par l’écran :', cfg.eventMode, (cfg.turnSeconds || 0) + 's');
    event.returnValue = cfg;
});

ipcMain.on('amz-event:save-game', (event, game) => {
    if (!eventStore) {
        event.returnValue = { ok: false, reason: 'magasin indisponible' };
        return;
    }
    try {
        const saved = eventStore.addGame(game);
        console.log('[AMZ] partie enregistrée :', saved.id, saved.nbPlayers, 'joueur(s)');
        event.returnValue = { ok: true, id: saved.id, summary: eventStore.summary() };
    } catch (err) {
        console.log('[AMZ] partie non enregistrée :', err && err.message);
        event.returnValue = { ok: false, reason: err && err.message };
    }
});

ipcMain.on('amz-event:get-summary', (event) => {
    event.returnValue = eventStore ? eventStore.summary() : { total: 0 };
});
/* AMZ — le renderer récupère au démarrage la configuration qu'il n'a pas pu
   enregistrer lui-même (écriture localStorage perdue par la relance). */
ipcMain.on('amz-launch:take', (event) => {
    event.returnValue = amzPrendreEnAttente();
});


const menu = [
    
    {
        label: 'Toggle Full Screen',
        click: () => { toggleFullscreen();},
        accelerator: 'Ctrl+f'
    }
]

// app is ready
app.on('ready', () => {
    /* AMZ — les données du mode grand événement vivent dans le dossier
       utilisateur de l'application (elles survivent aux relances). */
    eventStore = createEventStore(app.getPath('userData'));
    console.log('[AMZ] données événement :', eventStore.dir);
    /* AMZ — configuration en attente d'application : elle survit à la
       relance et le renderer la récupère au démarrage. */
    amzPendingFile = path.join(app.getPath('userData'), 'amz-launch.json');

      // Start our Express server
    serverInstance = createServer(handleExternalData, eventStore, amzSurConfigEvenement);
    createMainWindow();
    const mainMenu = Menu.buildFromTemplate(menu);

    // remove mainWindow from memory on close

    mainWindow.on('closed',()=>(mainWindow = null));

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createMainWindow()
        }
      })
})

// This function receives data from 'server.js'
function handleExternalData(data) {
    console.log('handleExternalData in main process:', data);

    /* AMZ — un envoi qui porte une configuration de mode événement est
       enregistré ici (le renderer peut être occupé), puis transmis. */
    const porteConfigEvenement = data && typeof data === 'object' &&
        (data.eventMode !== undefined || data.mode === 'event' || data.mode === 'normal');
    if (eventStore && porteConfigEvenement) {
        try {
            eventStore.setConfig(data, { source: 'portal' });
        } catch (err) {
            console.log('[AMZ] configuration événement non enregistrée :', err && err.message);
        }
    }
  
    // Forward the data to the renderer via IPC
    // We can choose a channel name, e.g. 'externalData'
    if (mainWindow) {
      mainWindow.webContents.send('externalData', data);
    }
    /* AMZ — la configuration est conservée puis appliquée par un
       rechargement : cela fonctionne même si le renderer est occupé, figé,
       ou ne répond pas du tout (c'était la cause du « rien ne se passe »). */
    amzMettreEnAttente(data);
    amzPlanifierApplication('configuration du portail');
}


app.on('will-quit',function(){
    app.quit();

});

app.on('quit',function(){

    app.quit();

});

app.on('window-all-closed', ()=>{
    if(!isMac){
        app.quit();
    }

    if (serverInstance) {
        serverInstance.close(() => {
          console.log('Server closed');
        });
      }

})