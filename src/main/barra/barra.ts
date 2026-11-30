// Aplica o estado do relógio ao botão do Orbi na barra de tarefas do Windows: selo no canto do ícone,
// traço de progresso e dica. Só funciona no Windows; nos outros sistemas não faz nada.
// Hipótese não testada: o Windows aceitar o selo e o progresso no app instalado.

import { nativeImage } from 'electron'
import type { EstadoDoRelogio } from '../../shared/relogio'
import { janelaPrincipal } from '../janela'
import { estadoDaBarra } from './estado'
import { desenharSelo, TAMANHO_DO_SELO } from './selo'

let ultimoSelo: string | null = null
let ultimoProgresso: string | null = null
let ultimaDica: string | null = null

export function atualizarABarra(e: EstadoDoRelogio, titulo: string | null): void {
  if (process.platform !== 'win32') return
  const j = janelaPrincipal()
  if (!j) return
  const novo = estadoDaBarra(e, titulo, Date.now())
  try {
    // Cada parte só é pedida ao Windows quando muda (a dica muda todo segundo; o selo, quase nunca).
    const selo = JSON.stringify([novo.selo, novo.descricaoDoSelo])
    if (selo !== ultimoSelo) {
      ultimoSelo = selo
      if (novo.selo) {
        const imagem = nativeImage.createFromBitmap(desenharSelo(novo.selo.cor, novo.selo.vazado), {
          width: TAMANHO_DO_SELO,
          height: TAMANHO_DO_SELO
        })
        j.setOverlayIcon(imagem, novo.descricaoDoSelo)
      } else {
        j.setOverlayIcon(null, '')
      }
    }
    const progresso = JSON.stringify([novo.modo, novo.progresso])
    if (progresso !== ultimoProgresso) {
      ultimoProgresso = progresso
      j.setProgressBar(novo.modo === 'nenhum' ? -1 : novo.progresso, {
        mode: novo.modo === 'pausado' ? 'paused' : novo.modo === 'normal' ? 'normal' : 'none'
      })
    }
    if (novo.dica !== ultimaDica) {
      ultimaDica = novo.dica
      j.setThumbnailToolTip(novo.dica)
    }
  } catch {
    // o selo e o progresso são enfeite: se o Windows recusar, o Orbi segue funcionando
  }
}
