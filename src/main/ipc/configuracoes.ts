// Configurações (Configuracoes.md), janela compacta e campos inválidos.

import { app, ipcMain } from 'electron'
import { lerCofreEscolhido } from '../configuracao'
import { camposInvalidos, lerConfiguracoes, salvarConfiguracoes } from '../cofre/configuracoes'
import {
  conferirPedido,
  type Configuracoes,
  type ResultadoDaConfiguracao
} from '../../shared/configuracoes'
import { trocarAtalho } from '../atalho'
import { aplicarOpcoesDaJanela, definirCompacto, estaCompacto } from '../janela'
import { aplicarInicioComWindows } from '../sistema/inicio'

export function registrarAsConfiguracoes(): void {
  // Configurações: a tela lê e grava; quem grava é só este lado (Configuracoes.md).
  ipcMain.handle('configuracoes-ler', (): Configuracoes => {
    return lerConfiguracoes(lerCofreEscolhido(app.getPath('userData')))
  })
  ipcMain.handle('configuracoes-salvar', (_evento, pedido: unknown): ResultadoDaConfiguracao => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
    // O atalho global é testado antes de gravar: outro programa pode já estar usando a combinação.
    const conferido = conferirPedido(pedido)
    const novoAtalho = conferido.ok ? conferido.valor.atalhoDeCaptura : undefined
    const atalhoAnterior = lerConfiguracoes(cofre).atalhoDeCaptura
    if (novoAtalho !== undefined && !trocarAtalho(novoAtalho)) {
      return { ok: false, erro: 'Outro programa já usa essa combinação. Escolha outra.' }
    }
    const resultado = salvarConfiguracoes(cofre, pedido)
    if (!resultado.ok && novoAtalho !== undefined) trocarAtalho(atalhoAnterior)
    if (resultado.ok) {
      aplicarInicioComWindows(resultado.configuracoes.iniciarComWindows)
      aplicarOpcoesDaJanela({
        semprePorCima: resultado.configuracoes.semprePorCima,
        expandirPara: resultado.configuracoes.expandirPara
      })
    }
    return resultado
  })

  // Janela cheia ou barra compacta: quem decide é a tela; aqui só se muda o tamanho.
  ipcMain.handle('compacto-ler', (): boolean => estaCompacto())
  ipcMain.handle('compacto-definir', (_evento, ligado: unknown): void => {
    if (typeof ligado === 'boolean') definirCompacto(ligado)
  })

  // Campos de Configuracoes.md com valor inválido (o Orbi usa o padrão): a tela avisa e diz onde.
  ipcMain.handle('configuracoes-invalidas', (): string[] =>
    camposInvalidos(lerCofreEscolhido(app.getPath('userData')))
  )
}
