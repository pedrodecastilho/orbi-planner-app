// Os "pedidos" que a tela pode fazer ao processo principal. Cada um tem um nome (canal);
// a ponte (src/preload) expõe só estes e nada mais. Cada arquivo desta pasta cuida de um assunto.

import { app } from 'electron'
import { lerCofreEscolhido } from '../configuracao'
import { lerConfiguracoes } from '../cofre/configuracoes'
import { aplicarInicioComWindows } from '../sistema/inicio'
import { trocarAtalho } from '../atalho'
import { registrarAAtualizacao } from '../atualizacao'
import { registrarOBackup } from './backup'
import { registrarOCofre } from './cofre'
import { registrarAsConfiguracoes } from './configuracoes'
import { registrarABarraDeTitulo } from './janela'
import { registrarOsLembretesFixos } from './lembretes'
import { registrarORelogio } from './relogio'
import { registrarOResumo } from './resumo'
import { registrarOHistorico } from './historico'
import { registrarAReuniao } from './reuniao'
import { registrarOKanban } from './kanban'
import { registrarAsTarefas } from './tarefas'

export function registrarPedidos(): void {
  // "Iniciar com o Windows" segue o que está nas Configurações (só vale no app instalado).
  const cofreAtual = lerCofreEscolhido(app.getPath('userData'))
  if (cofreAtual) aplicarInicioComWindows(lerConfiguracoes(cofreAtual).iniciarComWindows)
  // O atalho global de captura (padrão Ctrl+Alt+O). Se outro programa já usa, fica sem atalho.
  trocarAtalho(lerConfiguracoes(cofreAtual).atalhoDeCaptura)

  registrarORelogio()
  registrarOsLembretesFixos()
  registrarOCofre()
  registrarAsTarefas()
  registrarOKanban()
  registrarOBackup()
  registrarAsConfiguracoes()
  registrarAReuniao()
  registrarOResumo()
  registrarOHistorico()
  registrarABarraDeTitulo()
  registrarAAtualizacao()
}
