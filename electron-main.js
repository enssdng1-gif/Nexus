const { app, BrowserWindow } = require('electron');
const path = require('path');

// Nexus sunucusunu (Express + Socket.io) başlat
require('./server.js');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        title: 'Nexus Platform',
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: false
        }
    });

    // Sunucunun ayağa kalkması için 1 saniye bekleyip sayfayı yüklüyoruz
    setTimeout(() => {
        mainWindow.loadURL('http://localhost:3000');
    }, 1000);

    mainWindow.on('closed', function () {
        mainWindow = null;
    });
}

// Uygulama hazır olduğunda pencereyi oluştur
app.on('ready', createWindow);

// Bütün pencereler kapandığında çıkış yap
app.on('window-all-closed', function () {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', function () {
    if (mainWindow === null) {
        createWindow();
    }
});
