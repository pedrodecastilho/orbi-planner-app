// O ícone do Orbi na bandeja do Windows (perto do relógio).
//  - Clique esquerdo: mostra ou esconde a janela.
//  - Clique direito: menu com a tarefa de agora e o tempo, e os comandos mais usados.
// O Windows 11 pode guardar o ícone no menu "^" da bandeja; o app não consegue fixá-lo.

import { Menu, Tray, app, nativeImage } from 'electron'
import icon from '../../resources/icon.png?asset'
import { abrirOKanban } from './janela-kanban'
import { alternarAJanela, enviarComando, marcarSaida, mostrarAJanela } from './janela'
import { DURACOES_DA_REUNIAO, horaDoFim, rotuloDaDuracao } from '../shared/reuniao'

export interface OpcoesDaBandeja {
  /** "Revisar relatório · 14:12" ou "Nada em foco", para o topo do menu. */
  descricao: () => string
  /** O texto do comando do relógio: "Iniciar foco", "Pausar" ou "Retomar"; null se não cabe agora. */
  rotuloDoRelogio: () => string | null
  alternarORelogio: () => void
  /** O modo reunião: até quando vale (ms) ou null; e como ligar (30, 60, 120) ou desligar (0). */
  reuniaoAte: () => number | null
  mudarAReuniao: (minutos: number) => void
}

let bandeja: Tray | null = null

/** O texto que aparece ao parar o mouse sobre o ícone. */
export function definirDicaDaBandeja(texto: string): void {
  bandeja?.setToolTip(texto)
}

export function criarBandeja(opcoes: OpcoesDaBandeja): void {
  if (bandeja) return
  bandeja = new Tray(nativeImage.createFromPath(icon).resize({ width: 16, height: 16 }))
  bandeja.setToolTip('Orbi')

  bandeja.on('click', alternarAJanela)

  // O menu é montado na hora do clique, para mostrar a tarefa e o tempo de agora.
  bandeja.on('right-click', () => {
    const rotulo = opcoes.rotuloDoRelogio()
    const reuniao = opcoes.reuniaoAte()
    const menu = Menu.buildFromTemplate([
      { label: opcoes.descricao(), enabled: false },
      { type: 'separator' },
      { label: 'Concluir', click: () => enviarComando('concluir') },
      ...(rotulo ? [{ label: rotulo, click: opcoes.alternarORelogio }] : []),
      { label: 'Capturar tarefa', click: () => enviarComando('capturar') },
      {
        label: reuniao === null ? 'Modo reunião' : `Modo reunião até ${horaDoFim(reuniao)}`,
        submenu: [
          ...DURACOES_DA_REUNIAO.map((minutos) => ({
            label: rotuloDaDuracao(minutos),
            click: () => opcoes.mudarAReuniao(minutos)
          })),
          { type: 'separator' as const },
          { label: 'Desligar', enabled: reuniao !== null, click: () => opcoes.mudarAReuniao(0) }
        ]
      },
      { type: 'separator' as const },
      { label: 'Abrir Orbi', click: () => mostrarAJanela() },
      { label: 'Abrir Kanban', click: () => abrirOKanban() },
      { label: 'Ver resumo de hoje', click: () => enviarComando('resumo') },
      { label: 'Configurações', click: () => enviarComando('configuracoes') },
      { type: 'separator' as const },
      {
        label: 'Sair',
        click: () => {
          marcarSaida()
          app.quit()
        }
      }
    ])
    bandeja?.popUpContextMenu(menu)
  })
}
