// Processo principal (main): roda em Node.js, sem tela.
// É o único lado que vai ler e gravar arquivos, cuidar da bandeja, das notificações e do timer.

import { app, BrowserWindow } from 'electron'
import { is, optimizer } from '@electron-toolkit/utils'
import { registrarPedidos } from './ipc'
import { criarJanela, marcarSaida, mostrarAJanela } from './janela'
import { lerCofreEscolhido } from './configuracao'
import { lerConfiguracoes } from './cofre/configuracoes'
import { abertoPeloWindows } from './sistema/inicio'
import { soltarOAtalho } from './atalho'
import { procurarAtualizacao } from './atualizacao'

// As opções da janela vêm das Configurações do cofre (ou do padrão, antes de escolher o cofre).
function opcoesDaJanela(): { semprePorCima: boolean; expandirPara: 'cima' | 'baixo' } {
  const c = lerConfiguracoes(lerCofreEscolhido(app.getPath('userData')))
  return { semprePorCima: c.semprePorCima, expandirPara: c.expandirPara }
}

// Uma cópia só do Orbi: abrir de novo (atalho, Iniciar) traz a janela da que já está rodando,
// escondida na bandeja ou não.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => mostrarAJanela())

  app.whenReady().then(() => {
    // Identificador do app no Windows (notificações e atalhos dependem dele).
    // Em desenvolvimento o Windows só mostra notificações de um app sem instalar com este identificador.
    app.setAppUserModelId(is.dev ? process.execPath : 'com.orbi.app')

    // Em desenvolvimento, F12 abre as ferramentas do navegador.
    app.on('browser-window-created', (_evento, janela) => {
      optimizer.watchWindowShortcuts(janela)
    })

    registrarPedidos()
    criarJanela({ recolhida: abertoPeloWindows(), ...opcoesDaJanela() })
    // Ao abrir, procura uma versão mais nova (só no app instalado).
    procurarAtualizacao()
  })

  // Desligar ou reiniciar o Windows com o Orbi aberto: deixa fechar, sem esconder na bandeja.
  app.on('before-quit', marcarSaida)
  app.on('will-quit', soltarOAtalho)

  // A janela é só escondida (X), então isto só acontece ao sair de verdade.
  app.on('window-all-closed', () => app.quit())

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      criarJanela({ recolhida: false, ...opcoesDaJanela() })
    }
  })
}
