// Detectar o "Não perturbe" do Windows 11.
//
// Descoberto no protótipo (fatia 0): a função oficial do Windows não percebe o Não perturbe, mas
// o perfil ativo fica gravado numa chave do registro: "QuietHoursProfile.Unrestricted" quando está
// desligado e "QuietHoursProfile.PriorityOnly" (ou AlarmsOnly) quando está ligado.
// A chave NÃO é documentada pela Microsoft e pode mudar numa atualização do Windows. Por isso, em
// qualquer dúvida (comando falhou, formato novo), assumimos "desligado": melhor tocar um som a mais
// do que ficar mudo sem motivo. A pessoa ainda pode silenciar pelas Configurações (fatia 7).

import { execFile } from 'node:child_process'

const CHAVE =
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current\\' +
  'default$windows.data.donotdisturb.quiethourssettings\\' +
  'windows.data.donotdisturb.quiethourssettings'

/** O perfil ("Unrestricted", "PriorityOnly"...) dentro da saída do `reg query`; null se não achar. */
export function lerPerfilNaSaidaDoReg(saida: string): string | null {
  const hex = /REG_BINARY\s+([0-9A-Fa-f]+)/.exec(saida)?.[1]
  if (!hex || hex.length % 2 !== 0) return null
  // O texto está em UTF-16 no meio de bytes de controle: tirando os zeros sobra texto simples.
  const texto = Buffer.from(hex, 'hex').toString('latin1').split(String.fromCharCode(0)).join('')
  return /QuietHoursProfile\.([A-Za-z]+)/.exec(texto)?.[1] ?? null
}

/** O Não perturbe está ligado? Só se soubermos o perfil e ele não for "sem restrições". */
export function perfilIndicaNaoPerturbar(perfil: string | null): boolean {
  return perfil !== null && perfil !== 'Unrestricted'
}

const VALIDADE_MS = 3000
let guardado: { quando: number; ligado: boolean } | null = null

/** Pergunta ao Windows (guardando a resposta por poucos segundos). Nunca falha: na dúvida, "desligado". */
export function naoPerturbarLigado(): Promise<boolean> {
  if (guardado && Date.now() - guardado.quando < VALIDADE_MS)
    return Promise.resolve(guardado.ligado)
  if (process.platform !== 'win32') return Promise.resolve(false)
  return new Promise((resolver) => {
    execFile(
      'reg.exe',
      ['query', CHAVE, '/v', 'Data'],
      { windowsHide: true, timeout: 3000 },
      (erro, saida) => {
        const ligado = erro ? false : perfilIndicaNaoPerturbar(lerPerfilNaSaidaDoReg(saida))
        guardado = { quando: Date.now(), ligado }
        resolver(ligado)
      }
    )
  })
}
