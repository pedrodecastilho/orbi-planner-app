// Processo principal (main): roda em Node.js, sem tela.
// É o único lado que vai ler e gravar arquivos, cuidar da bandeja, das notificações e do timer.
// Nesta fatia ele só abre a janela.

import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { is, optimizer } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registrarPedidos } from './ipc'

// Tamanho padrão da janela, igual ao design system (size-window-width x size-window-height).
const LARGURA = 360
const ALTURA = 560

function criarJanela(): void {
  const janela = new BrowserWindow({
    width: LARGURA,
    height: ALTURA,
    // 360 x 560 é o tamanho da ÁREA DA TELA (como no design system), sem contar a barra do Windows.
    useContentSize: true,
    title: 'Orbi',
    show: false, // só mostra quando a tela estiver pronta, para não piscar em branco
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // A tela roda isolada do Node.js: só enxerga o que a ponte (preload) expõe.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Os sons do Pomodoro tocam sem você ter clicado em nada (é o relógio que pede).
      autoplayPolicy: 'no-user-gesture-required'
    }
  })

  janela.on('ready-to-show', () => janela.show())

  // Links externos abrem no navegador, nunca dentro do Orbi.
  janela.webContents.setWindowOpenHandler((detalhes) => {
    shell.openExternal(detalhes.url)
    return { action: 'deny' }
  })

  // Em desenvolvimento a tela vem do servidor do electron-vite (recarrega ao salvar);
  // no app empacotado vem do arquivo.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    janela.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    janela.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  // Identificador do app no Windows (notificações e atalhos dependem dele).
  // Em desenvolvimento o Windows só mostra notificações de um app sem instalar com este identificador.
  app.setAppUserModelId(is.dev ? process.execPath : 'com.orbi.app')

  // Em desenvolvimento, F12 abre as ferramentas do navegador.
  app.on('browser-window-created', (_evento, janela) => {
    optimizer.watchWindowShortcuts(janela)
  })

  registrarPedidos()
  criarJanela()
})

app.on('window-all-closed', () => app.quit())
