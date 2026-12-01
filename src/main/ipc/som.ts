// Notificação do Windows e som do Orbi, com o silêncio de 1 hora.

import { BrowserWindow, Notification, app, ipcMain } from 'electron'
import { lerCofreEscolhido } from '../configuracao'
import { lerConfiguracoes } from '../cofre/configuracoes'
import type { Aviso, NomeDoSom } from '../pomodoro/avisos'
import { naoPerturbarLigado } from '../sistema/naoPerturbar'
import { mostrarAJanela } from '../janela'

// Notificação do Windows SEM o som do Windows (`silent`) e, em seguida, o som do Orbi, que a tela
// toca. Com o "Não perturbe" ligado não há som (o visual continua; o Windows decide se mostra).
export async function notificarETocar(aviso: Aviso): Promise<void> {
  if (Notification.isSupported()) {
    const notificacao = new Notification({ title: aviso.titulo, body: aviso.texto, silent: true })
    notificacao.on('click', () => mostrarAJanela())
    notificacao.on('failed', (_evento, erro) => console.error('[orbi] notificação falhou:', erro))
    notificacao.show()
    console.log(`[orbi] notificação: ${aviso.titulo}`)
  }
  await tocarSomDoOrbi(aviso.som)
}

// "Silenciar por 1 hora": só vale enquanto o Orbi está aberto (não é gravado em arquivo).
let silenciadoAte: number | null = null

function silenciadoAgora(): number | null {
  if (silenciadoAte !== null && Date.now() >= silenciadoAte) silenciadoAte = null
  return silenciadoAte
}

// O som do Orbi (a tela toca o WAV). Não toca com o "Não perturbar" do Windows ligado, com o
// silêncio de 1 hora ou com o volume em zero. O volume vem das Configurações.
export async function tocarSomDoOrbi(nome: NomeDoSom): Promise<void> {
  if (silenciadoAgora() !== null) return
  const { volume, familiaDeSom } = lerConfiguracoes(lerCofreEscolhido(app.getPath('userData')))
  if (volume === 0) return
  if (await naoPerturbarLigado()) return
  for (const janela of BrowserWindow.getAllWindows()) {
    if (!janela.isDestroyed())
      janela.webContents.send('tocar-som', nome, volume / 100, familiaDeSom)
  }
}

export function registrarOSom(): void {
  // "Silenciar por 1 hora": devolve até quando está silenciado (ms desde 1970) ou null.
  ipcMain.handle('silenciado-ate', (): number | null => silenciadoAgora())
  ipcMain.handle('silenciar', (_evento, ligar: unknown): number | null => {
    silenciadoAte = ligar === true ? Date.now() + 60 * 60_000 : null
    return silenciadoAte
  })
}
