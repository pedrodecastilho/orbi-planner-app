// Notificação do Windows e som do Orbi. No modo reunião, nenhum dos dois.

import { BrowserWindow, Notification, app } from 'electron'
import { lerCofreEscolhido } from '../configuracao'
import { lerConfiguracoes } from '../cofre/configuracoes'
import type { Aviso, NomeDoSom } from '../pomodoro/avisos'
import { naoPerturbarLigado } from '../sistema/naoPerturbar'
import { mostrarAJanela } from '../janela'
import { reuniaoAte } from './reuniao'

// Notificação do Windows SEM o som do Windows (`silent`) e, em seguida, o som do Orbi, que a tela
// toca. Com o "Não perturbe" ligado não há som (o visual continua; o Windows decide se mostra).
// No modo reunião não há notificação nem som: o aviso fica só dentro da janela.
// `botoes` (opcional): botões na própria notificação; `aoApertar` recebe a posição do botão.
export interface BotoesDoAviso {
  textos: string[]
  aoApertar: (posicao: number) => void
}

// O Windows só entrega o clique dos botões enquanto o objeto da notificação existe: guardamos
// uma referência até o aviso ser fechado ou respondido.
const notificacoesVivas = new Set<Notification>()

export async function notificarETocar(aviso: Aviso, botoes?: BotoesDoAviso): Promise<void> {
  if (reuniaoAte() !== null) return
  if (Notification.isSupported()) {
    const notificacao = new Notification({
      title: aviso.titulo,
      body: aviso.texto,
      silent: true,
      ...(botoes
        ? { actions: botoes.textos.map((text) => ({ type: 'button' as const, text })) }
        : {})
    })
    notificacoesVivas.add(notificacao)
    const soltar = (): void => void notificacoesVivas.delete(notificacao)
    notificacao.on('close', soltar)
    notificacao.on('failed', soltar)
    notificacao.on('click', () => {
      soltar()
      mostrarAJanela()
    })
    if (botoes) {
      notificacao.on('action', (detalhes) => {
        soltar()
        botoes.aoApertar(detalhes.actionIndex)
      })
    }
    notificacao.on('failed', (_evento, erro) => console.error('[orbi] notificação falhou:', erro))
    notificacao.show()
    console.log(`[orbi] notificação: ${aviso.titulo}`)
  }
  await tocarSomDoOrbi(aviso.som)
}

// O som do Orbi (a tela toca o WAV). Não toca com o "Não perturbar" do Windows ligado, com o
// modo reunião ou com o volume em zero. O volume vem das Configurações.
export async function tocarSomDoOrbi(nome: NomeDoSom): Promise<void> {
  if (reuniaoAte() !== null) return
  const { volume, familiaDeSom } = lerConfiguracoes(lerCofreEscolhido(app.getPath('userData')))
  if (volume === 0) return
  if (await naoPerturbarLigado()) return
  for (const janela of BrowserWindow.getAllWindows()) {
    if (!janela.isDestroyed())
      janela.webContents.send('tocar-som', nome, volume / 100, familiaDeSom)
  }
}
