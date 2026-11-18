// Ponte (preload): a lista curta de funções que a tela pode pedir ao processo principal.
// A tela não acessa o disco nem o Windows diretamente; só chama o que está aqui.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orbi', {
  detectarCofres: () => ipcRenderer.invoke('detectar-cofres'),
  abrirNota: (cofre) => ipcRenderer.invoke('abrir-nota', cofre),
  notificarSilencioso: () => ipcRenderer.invoke('notificar-silencioso'),
  notificarBotoes: () => ipcRenderer.invoke('notificar-botoes'),
  lerNaoIncomodar: () => ipcRenderer.invoke('ler-nao-incomodar'),
  aoRegistrar: (funcao) => ipcRenderer.on('registro', (_e, texto) => funcao(texto)),
});
