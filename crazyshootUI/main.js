const { app, BrowserWindow , Menu,  ipcMain, shell} = require('electron');
const url = require('url');
const path = require('path');
const os = require('os');
const fs = require('fs');


const { createServer } = require('./server.js');
let serverInstance = null;

  function restartApp() {
    // Relaunch the app
    app.relaunch();
    // Exit the current instance of the app
    app.exit(0);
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


const menu = [
    
    {
        label: 'Toggle Full Screen',
        click: () => { toggleFullscreen();},
        accelerator: 'Ctrl+f'
    }
]

// app is ready
app.on('ready', () => {
      // Start our Express server
    serverInstance = createServer(handleExternalData);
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
  
    // Forward the data to the renderer via IPC
    // We can choose a channel name, e.g. 'externalData'
    if (mainWindow) {
      mainWindow.webContents.send('externalData', data);
    }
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