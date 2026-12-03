// O relógio do Pomodoro "de verdade": guarda o estado e o faz andar a cada meio segundo.
// Não conhece o Electron: quem usa entrega o relógio do computador, a leitura da configuração e
// o que fazer quando algo muda. Assim os testes usam um relógio falso.

import type { AcaoDoRelogio, EstadoDoRelogio, FocoInterrompido } from '../../shared/relogio'
import type { LembreteDaPausa } from '../../shared/lembretes'
import {
  alternar,
  atualizarConfiguracao,
  avancar,
  novoRelogio,
  pausarPorSono,
  iniciarBloco,
  retomarFocoGuardado,
  voltarAoFoco,
  zerar,
  type ConfiguracaoDoPomodoro,
  type EventoDoRelogio
} from './motor'

const INTERVALO_DO_RELOGIO_MS = 500
// A configuração fica em um arquivo: não precisamos lê-lo a cada meio segundo.
const VALIDADE_DA_CONFIGURACAO_MS = 3000
// O relógio anda a cada meio segundo. Se passou muito mais que isso entre dois passos, o computador
// dormiu (ou o aplicativo ficou parado): o tempo parado não pode contar como foco.
export const LIMITE_DE_SONO_MS = 10_000

export interface OpcoesDoRelogio {
  lerConfiguracao: () => ConfiguracaoDoPomodoro
  aoMudar: (estado: EstadoDoRelogio) => void
  aoAcontecer: (evento: EventoDoRelogio, estado: EstadoDoRelogio) => void
  /** O computador dormiu durante o foco e o relógio foi pausado. */
  aoDormir?: () => void
  /** Os lembretes recorrentes vencidos que devem aparecer na pausa que está começando. */
  lembretesDaPausa?: () => LembreteDaPausa[]
  /** A rotina da manhã foi concluída (botão ou último item marcado): é aqui que toca o sino. */
  aoConcluirARotina?: () => void
  /** O estado com que o relógio começa (o que sobrou da última vez), em vez de parado. */
  estadoInicial?: EstadoDoRelogio | null
  /** O relógio do computador (ms desde 1970). Nos testes, um falso. */
  agora?: () => number
}

function iguais(a: EstadoDoRelogio, b: EstadoDoRelogio): boolean {
  return (
    a.fase === b.fase &&
    a.ciclo === b.ciclo &&
    a.voltas === b.voltas &&
    a.correndo === b.correndo &&
    a.fimEm === b.fimEm &&
    a.restanteMs === b.restanteMs &&
    a.duracaoMs === b.duracaoMs &&
    a.minutosDaFase === b.minutosDaFase &&
    a.pausadoPor === b.pausadoPor &&
    a.bloco === b.bloco &&
    JSON.stringify(a.interrompido ?? null) === JSON.stringify(b.interrompido ?? null) &&
    JSON.stringify(a.lembretes) === JSON.stringify(b.lembretes)
  )
}

export class Relogio {
  private estado: EstadoDoRelogio
  private config: ConfiguracaoDoPomodoro
  private configLidaEm = Number.NEGATIVE_INFINITY
  private ultimoPasso: number
  private intervalo: ReturnType<typeof setInterval> | null = null
  private readonly agora: () => number

  constructor(private readonly opcoes: OpcoesDoRelogio) {
    this.agora = opcoes.agora ?? Date.now
    this.ultimoPasso = this.agora()
    this.config = opcoes.lerConfiguracao()
    this.estado = opcoes.estadoInicial ?? novoRelogio(this.config)
  }

  estadoAtual(): EstadoDoRelogio {
    return this.estado
  }

  /** Começa a fazer o relógio andar. */
  iniciar(): void {
    if (this.intervalo) return
    this.intervalo = setInterval(() => this.andar(), INTERVALO_DO_RELOGIO_MS)
  }

  parar(): void {
    if (this.intervalo) clearInterval(this.intervalo)
    this.intervalo = null
  }

  private configuracao(agora: number): ConfiguracaoDoPomodoro {
    if (agora - this.configLidaEm >= VALIDADE_DA_CONFIGURACAO_MS) {
      this.config = this.opcoes.lerConfiguracao()
      this.configLidaEm = agora
    }
    return this.config
  }

  private mudar(novo: EstadoDoRelogio): void {
    if (iguais(novo, this.estado)) return
    this.estado = novo
    this.opcoes.aoMudar(novo)
  }

  /** Um passo do relógio: atualiza a configuração se está parado e muda de fase se o tempo acabou. */
  andar(): void {
    const agora = this.agora()
    const config = this.configuracao(agora)

    // Passou muito tempo desde o último passo: o computador dormiu. Pausa o foco no ponto em que parou.
    if (agora - this.ultimoPasso > LIMITE_DE_SONO_MS) {
      const dormindo = pausarPorSono(this.estado, this.ultimoPasso)
      if (dormindo !== this.estado) {
        this.mudar(dormindo)
        this.opcoes.aoDormir?.()
      }
    }
    this.ultimoPasso = agora

    const avancou = avancar(atualizarConfiguracao(this.estado, config), config, agora)
    let estado = avancou.estado
    const evento = avancou.evento
    // A pausa que começa traz os lembretes recorrentes que venceram (água, alongar).
    if (evento?.tipo === 'fim-do-ciclo') {
      estado = { ...estado, lembretes: this.opcoes.lembretesDaPausa?.() ?? [] }
    }
    this.mudar(estado)
    if (evento) this.opcoes.aoAcontecer(evento, estado)
  }

  /** Continuar o foco que ficou pendente de ontem: só se o relógio ainda está parado. */
  retomarFoco(foco: FocoInterrompido): void {
    this.mudar(retomarFocoGuardado(this.estado, this.configuracao(this.agora()), foco))
  }

  /** Fim do dia: o relógio para e volta ao começo (25:00, parado, primeiro ciclo), em qualquer fase. */
  reiniciar(): void {
    this.mudar(novoRelogio(this.configuracao(this.agora())))
  }

  /** Um pedido da tela: alternar (Espaço, "Iniciar foco", "Pausar", "Retomar"), "Voltar ao foco" ou zerar (ao concluir ou pular). */
  agir(acao: AcaoDoRelogio): void {
    const agora = this.agora()
    const config = this.configuracao(agora)
    if (acao === 'concluir-rotina') {
      // Só vale dentro do bloco da rotina; o sino toca uma vez, não importa quantos pedidos cheguem.
      if (this.estado.fase !== 'bloco' || this.estado.bloco !== 'rotina') return
      this.mudar(voltarAoFoco(this.estado, config, agora))
      this.opcoes.aoConcluirARotina?.()
    } else if (acao === 'zerar') this.mudar(zerar(this.estado, config))
    else if (acao === 'rotina' || acao === 'lanche' || acao === 'almoco')
      this.mudar(iniciarBloco(this.estado, config, acao, agora))
    else
      this.mudar(
        acao === 'alternar'
          ? alternar(this.estado, config, agora)
          : voltarAoFoco(this.estado, config, agora)
      )
  }
}
