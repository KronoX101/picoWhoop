const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('activitybandDesktop', {
  platform: () => process.platform, // Use process.platform instead of os.platform()
  send: (channel, payload) => {
    ipcRenderer.send(channel, payload);
  }
});

