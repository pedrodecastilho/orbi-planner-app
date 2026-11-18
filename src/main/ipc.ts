// Os "pedidos" que a tela pode fazer ao processo principal. Cada um tem um nome (canal);
// a ponte (src/preload) expõe só estes e nada mais.

import { app, dialog, ipcMain } from 'electron'
import { statSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { is } from '@electron-toolkit/utils'
import type { EstadoInicial, ResultadoDaPreparacao, SugestaoDeCofre } from '../shared/tipos'
import { gravarCofreEscolhido, lerCofreEscolhido } from './configuracao'
import { detectarCofreDoObsidian } from './cofre/detectar'
import { cofreEstaPronto, prepararCofre } from './cofre/estrutura'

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
}
