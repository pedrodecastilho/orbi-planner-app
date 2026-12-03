// A janela do Kanban: separada da janela do Orbi, com a moldura normal do Windows (dá para
// redimensionar e fechar de verdade). Só uma por vez: abrir de novo traz a que já existe.

import { BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

let kanban: BrowserWindow | null = null

export function abrirOKanban(): void {
  if (kanban && !kanban.isDestroyed()) {
    if (kanban.isMinimized()) kanban.restore()
    kanban.show()
    kanban.focus()
    return
  }
  const esta = new BrowserWindow({
    width: 960,
    height: 640,
    minWidth: 640,
    minHeight: 420,
    title: 'Orbi · Kanban',
    show: false,
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  kanban = esta
  esta.on('ready-to-show', () => esta.show())
  esta.on('closed', () => {
    kanban = null
  })
  esta.webContents.setWindowOpenHandler((detalhes) => {
    shell.openExternal(detalhes.url)
    return { action: 'deny' }
  })
  // A mesma página da janela do Orbi; o `#kanban` faz a tela mostrar o Kanban.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    esta.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#kanban`)
  } else {
    esta.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'kanban' })
  }
}
