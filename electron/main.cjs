const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

const isDev = process.env.NODE_ENV === 'development';
const preloadPath = path.join(__dirname, 'preload.cjs');
const rendererUrl = isDev
  ? process.env.ELECTRON_START_URL || 'http://localhost:5173'
  : `file://${path.join(__dirname, '..', 'client', 'dist', 'index.html')}`;

/**
 * Creates the main renderer window.
 */
const createWindow = () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#101828',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.removeMenu();
  win.loadURL(rendererUrl);

  if (isDev) {
    win.webContents.openDevTools({ mode: 'detach' });
  }

  // Ensure links with target="_blank" open in the user's browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
};

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

