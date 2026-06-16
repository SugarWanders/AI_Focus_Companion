const { contextBridge, ipcRenderer } = require('electron');

function on(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('desktopPet', {
  getState: () => ipcRenderer.invoke('app:get-state'),
  setState: (state) => ipcRenderer.invoke('app:set-state', state),
  patchState: (patch) => ipcRenderer.invoke('app:patch-state', patch),
  updatePet: (payload) => ipcRenderer.invoke('app:update-pet', payload),
  generateBriefing: (input) => ipcRenderer.invoke('app:generate-briefing', input),
  testAiConnection: () => ipcRenderer.invoke('app:test-ai-connection'),
  readClipboard: () => ipcRenderer.invoke('app:read-clipboard'),
  readLocalDocument: () => ipcRenderer.invoke('app:read-local-document'),
  addQuickNote: (payload) => ipcRenderer.invoke('app:add-quick-note', payload),
  deleteQuickNote: (noteId) => ipcRenderer.invoke('app:delete-quick-note', noteId),
  clearQuickNotes: () => ipcRenderer.invoke('app:clear-quick-notes'),
  organizeQuickNotes: () => ipcRenderer.invoke('app:organize-quick-notes'),
  processQuickNoteCategory: (payload) => ipcRenderer.invoke('app:process-quick-note-category', payload),
  showPanel: () => ipcRenderer.invoke('app:show-panel'),
  showNoteWindow: () => ipcRenderer.invoke('app:show-note-window'),
  hidePanel: () => ipcRenderer.invoke('app:hide-panel'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  sendCommand: (command, payload) => ipcRenderer.invoke('app:pet-command', { command, payload }),
  onStateChanged: (callback) => on('app:state-changed', callback),
  onPetCommand: (callback) => on('app:pet-command', callback),
  movePetWindow: (x, y) => ipcRenderer.invoke('app:move-pet-window', { x, y }),
  getPetWindowBounds: () => ipcRenderer.invoke('app:get-pet-bounds')
});
