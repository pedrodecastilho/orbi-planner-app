// Os "pedidos" que a tela pode fazer ao processo principal. Cada um tem um nome (canal);
// a ponte (src/preload) expõe só estes e nada mais.

import { app, dialog, ipcMain } from 'electron'
import { statSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { is } from '@electron-toolkit/utils'
import type {
  EstadoInicial,
  FilaDeFoco,
  ResultadoDaPreparacao,
  ResultadoDoBackup,
  SugestaoDeCofre
} from '../shared/tipos'
import { gravarCofreEscolhido, lerCofreEscolhido } from './configuracao'
import { detectarCofreDoObsidian } from './cofre/detectar'
import { cofreEstaPronto, prepararCofre } from './cofre/estrutura'
import { fazerBackup, temBackupDeHoje, ultimoBackup } from './cofre/backup'
import { montarFilaDeFoco } from './cofre/tarefas'

// Durante o desenvolvimento (npm run dev) o Orbi NÃO sugere o seu cofre real do Obsidian:
// sugere uma pasta de teste. Para usar outra pasta de teste, defina ORBI_COFRE.
const PASTA_DE_TESTE = 'C:\\Dev\\orbi-cofre-teste'

function sugerirCofre(): SugestaoDeCofre | null {
  if (is.dev) {
    return { caminho: process.env['ORBI_COFRE'] ?? PASTA_DE_TESTE, origem: 'teste' }
  }
  const caminho = detectarCofreDoObsidian(app.getPath('appData'))
  return caminho ? { caminho, origem: 'obsidian' } : null
}

function ehPasta(caminho: string): boolean {
  try {
    return statSync(caminho).isDirectory()
  } catch {
    return false
  }
}

export function registrarPedidos(): void {
  // Ao abrir: já existe um cofre escolhido e pronto? Se não, qual pasta sugerir?
  ipcMain.handle('estado-inicial', (): EstadoInicial => {
    const escolhido = lerCofreEscolhido(app.getPath('userData'))
    if (escolhido && ehPasta(escolhido) && cofreEstaPronto(escolhido)) {
      return { cofre: escolhido, sugestao: null }
    }
    return { cofre: null, sugestao: sugerirCofre() }
  })

  // "Escolher outra pasta": abre a janela de escolher pasta do Windows.
  ipcMain.handle('escolher-pasta', async (): Promise<string | null> => {
    const resposta = await dialog.showOpenDialog({
      title: 'Escolher a pasta do cofre',
      properties: ['openDirectory', 'createDirectory']
    })
    return resposta.canceled ? null : (resposta.filePaths[0] ?? null)
  })

  // "Usar este cofre": cria a pasta Orbi e guarda a escolha.
  ipcMain.handle('preparar-cofre', (_evento, caminho: unknown): ResultadoDaPreparacao => {
    // A tela é "de fora": conferimos o que ela manda antes de mexer em disco.
    if (typeof caminho !== 'string' || !isAbsolute(caminho)) {
      throw new Error('Caminho de pasta inválido.')
    }
    const resultado = prepararCofre(caminho)
    gravarCofreEscolhido(app.getPath('userData'), caminho)
    return resultado
  })

  // A fila de tarefas: relida do cofre a cada pedido (o Markdown é a única fonte da verdade).
  ipcMain.handle('ler-fila', (): FilaDeFoco => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { atual: null, proxima: null, naFila: 0, total: 0, ignoradas: 0 }
    return montarFilaDeFoco(cofre)
  })

  // Backup do dia: ao abrir a tela de foco, faz o backup se ainda não houve nenhum hoje.
  ipcMain.handle('backup-do-dia', () => executarBackup(false))

  // "Fazer backup agora": sempre faz um novo.
  ipcMain.handle('fazer-backup', () => executarBackup(true))
}

// Se dois pedidos chegarem juntos, o segundo espera o primeiro em vez de zipar o cofre duas vezes.
let emAndamento: Promise<ResultadoDoBackup> | null = null

function executarBackup(forcar: boolean): Promise<ResultadoDoBackup> {
  if (emAndamento) return emAndamento
  emAndamento = (async (): Promise<ResultadoDoBackup> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ultimo: null, erro: null }
    try {
      if (forcar || !temBackupDeHoje(cofre)) await fazerBackup(cofre)
      return { ultimo: ultimoBackup(cofre), erro: null }
    } catch {
      return { ultimo: ultimoBackup(cofre), erro: 'Não consegui fazer o backup do cofre.' }
    }
  })().finally(() => {
    emAndamento = null
  })
  return emAndamento
}
