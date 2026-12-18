const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('skyblockDesktop', {
  isElectron: true,
  platform: process.platform,
  syncDesktopSettings: (payload) => {
    ipcRenderer.send('desktop:settings-changed', payload);
  },
  showNotification: (payload) => ipcRenderer.invoke('desktop:show-notification', payload),
  setCompactMode: (compact) => {
    ipcRenderer.send('desktop:set-compact', compact);
  },
  setTrayTooltip: (tooltip) => {
    ipcRenderer.send('desktop:tray-tooltip', tooltip);
  },
  getAppVersion: () => ipcRenderer.invoke('desktop:get-app-version'),
  getUpdateStatus: () => ipcRenderer.invoke('desktop:get-update-status'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  quitAndInstall: () => ipcRenderer.invoke('desktop:quit-and-install'),
  onUpdateStatus: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('desktop:update-status', handler);
    return () => ipcRenderer.removeListener('desktop:update-status', handler);
  },
});
