// A atualização automática: ao abrir, o Orbi pergunta ao GitHub (releases do repositório público) se há
// versão mais nova, baixa em segundo plano e avisa a tela. Instalar é com você (botão) ou ao fechar o Orbi.
//
//  - Só no app instalado: em desenvolvimento não há o que atualizar.
//  - Qualquer falha (sem internet, GitHub fora do ar) é só registrada: o Orbi segue normal.
//  - O botão só reinicia com o relógio parado (ver podeInstalarAgora).

import { BrowserWindow, app, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'
import {
  podeInstalarAgora,
  versaoValida,
  type EstadoDaAtualizacao,
  type SituacaoDaAtualizacao
} from '../shared/atualizacao'
import type { ResultadoSimples } from '../shared/tipos'
import { estadoDoRelogioAgora } from './ipc/relogio'

let estado: EstadoDaAtualizacao = { tipo: 'nada' }

function situacao(): SituacaoDaAtualizacao {
  return { versaoAtual: app.getVersion(), estado }
}

function mudarPara(novo: EstadoDaAtualizacao): void {
  estado = novo
  for (const janela of BrowserWindow.getAllWindows()) {
    if (!janela.isDestroyed()) janela.webContents.send('atualizacao-mudou', situacao())
  }
}

/** Os pedidos da tela: ler a situação e reiniciar para atualizar. */
export function registrarAAtualizacao(): void {
  ipcMain.handle('atualizacao-ler', (): SituacaoDaAtualizacao => situacao())

  ipcMain.handle('atualizacao-instalar', (): ResultadoSimples => {
    if (estado.tipo !== 'pronta') return { ok: false, erro: 'Não há atualização pronta.' }
    if (!podeInstalarAgora(estadoDoRelogioAgora())) {
      return { ok: false, erro: 'Termine o foco, a pausa ou o bloco antes de atualizar.' }
    }
    // Silencioso e reabrindo o Orbi depois da instalação.
    autoUpdater.quitAndInstall(true, true)
    return { ok: true }
  })
}

/** Procura uma versão nova, uma vez (chamada ao abrir o Orbi). */
export function procurarAtualizacao(): void {
  if (!app.isPackaged) return

  autoUpdater.autoDownload = true
  // Se você não clicar no botão, a atualização instala quando você fechar o Orbi.
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false

  autoUpdater.on('update-available', (info) => {
    const versao = versaoValida(info.version)
    if (versao) mudarPara({ tipo: 'baixando', versao })
  })
  autoUpdater.on('update-not-available', () => mudarPara({ tipo: 'nada' }))
  autoUpdater.on('update-downloaded', (info) => {
    const versao = versaoValida(info.version)
    if (versao) mudarPara({ tipo: 'pronta', versao })
  })
  autoUpdater.on('error', (erro) => {
    console.warn('Orbi: não consegui checar a atualização:', erro?.message ?? erro)
    mudarPara({ tipo: 'nada' })
  })

  autoUpdater.checkForUpdates().catch((erro) => {
    console.warn('Orbi: não consegui checar a atualização:', erro?.message ?? erro)
  })
}
