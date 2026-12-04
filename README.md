# Orbi

Aplicativo de gestão de projetos, tarefas, pomodoro timer e lembretes.
Mostra só a tarefa de agora, cronometra o foco e lembra das pausas. Windows 11.

Feito com Electron + TypeScript, interface em Svelte (electron-vite).

Versão atual: **1.3.0**.

## O que o Orbi faz

- **Foco**: mostra uma tarefa por vez. Iniciar, Pausar, Retomar, Concluir. As setas `<` e `>` ao lado
  do título trocam de tarefa (`Ctrl+←` e `Ctrl+→`): `>` manda a atual para o fim da fila e `<` volta.
  Ao concluir ou trocar, o relógio zera e a próxima tarefa entra.
- **Pomodoro**: foco e pausas calculados pelo horário de término, com pausa longa opcional
  (desligada por padrão). O relógio sobrevive a fechar e abrir o app (volta pausado).
- **Blocos do dia**: rotina da manhã (com os itens do `Rotina.md`), lanche e almoço, iniciados por você.
- **Captura rápida** de tarefas e **rotina** diária, semanal e mensal.
- **Lembretes** de bem-estar, recorrentes ou em horário fixo, nas notificações do Windows. Os de horário
  fixo têm os botões **Feito** e **Adiar 10 min** na própria notificação.
- **Modo reunião**: silencia sons e lembretes por um tempo escolhido (pela bandeja) e volta sozinho.
- **Captura de qualquer programa**: o atalho global `Ctrl+Alt+O` abre a captura rápida (ajustável ou
  desligável em Configurações).
- **Resumo do dia** e **Diário**: o que foi feito, tempo por tarefa e as tarefas concluídas
  direto no Obsidian. Ao **encerrar o dia**, o relógio para e volta a 25:00.
- **Barra de tarefas**: ícone com selo de estado, barra de progresso e dica.
- **Janela**: sem a moldura do Windows, com barra própria. O botão **—** recolhe a janela na barra
  compacta (animação suave, respeitando "reduzir animações") e o **X** esconde o Orbi na bandeja, com o
  relógio rodando. Opção de ficar sempre por cima e de expandir para cima ou para baixo
  (Configurações, `Ctrl+,`). O rodapé usa ícones: Blocos, Capturar, Encerrar o dia e Configurações.
- **Aparência e sons**: três paletas (Papel e âmbar, Marinho e âmbar, Violeta e menta), em modo claro,
  escuro ou automático (segue o Windows), e quatro famílias de som (Feltro, Madeira, Vidro, Respiro).
- **Backup** em ZIP da pasta `Orbi/`: um por dia, os 7 mais recentes, aviso acima de 20 MB.

Novidades da 1.3: projetos, Kanban, chamados AMS, estimativa em pomodoros, tempo por projeto, rotina
com horário, histórico de dias, resumo semanal e atualização automática.

## Onde ficam os dados

Tudo é Markdown, numa pasta `Orbi/` dentro do cofre do Obsidian (o Obsidian não precisa estar aberto):

| Caminho | O que é |
| --- | --- |
| `Orbi/Tarefas/` | uma nota por tarefa, com frontmatter |
| `Orbi/Rotina.md` | itens da rotina, por frequência |
| `Orbi/Rotinas/` | notas geradas pela rotina |
| `Orbi/Lembretes.md` | lembretes, uma linha cada |
| `Orbi/Diario/AAAA-MM-DD.md` | resumo do dia |
| `Orbi/Configuracoes.md` | configurações |

O Orbi nunca sobrescreve um arquivo que você editou. Os backups ficam numa pasta `Backups` ao lado do cofre.

## Atualização automática

O Orbi instalado procura uma versão nova toda vez que abre, lendo os releases deste repositório. Se achar,
baixa em segundo plano e avisa na tela de foco e em Configurações. O botão **Reiniciar e atualizar** só
funciona com o relógio parado; se você não clicar, a atualização instala quando você fecha o Orbi.

O instalador não é assinado: o SmartScreen do Windows pode avisar na primeira instalação.

### Publicar uma versão

1. Suba o número em `package.json` (`version`), faça o commit e junte na `main`.
2. Crie a tag com o mesmo número, com `v` na frente, e envie: `git tag v1.3.0` e `git push origin v1.3.0`.
3. O GitHub Actions (`.github/workflows/release.yml`) roda lint, testes e build, e publica o instalador e o
   `latest.yml` num release. O repositório precisa ser público para o Orbi ler o release sem login.

## Como rodar em desenvolvimento

Precisa do Node.js instalado. No terminal, na pasta do projeto:

```
npm install
npm run dev
```

A janela abre e recarrega sozinha quando você salva um arquivo.

Em desenvolvimento o Orbi usa uma **pasta de teste** (`C:\Dev\orbi-cofre-teste`) em vez do seu cofre
real do Obsidian. Para usar outra pasta, defina `ORBI_COFRE` antes de rodar:

```
$env:ORBI_COFRE = "D:\minha-pasta-de-teste"
npm run dev
```

## Comandos úteis

| Comando | O que faz |
| --- | --- |
| `npm run dev` | abre o app em modo de desenvolvimento |
| `npm run typecheck` | confere os tipos do TypeScript e do Svelte |
| `npm test` | roda os testes automáticos (Vitest) |
| `npm run lint` | procura erros de estilo e de código |
| `npm run build` | gera o app compilado na pasta `out` |
| `npm run build:win` | gera o instalador em `dist/Orbi-<versão>-setup.exe` |

## Instalar o Orbi no Windows

`npm run build:win` gera `dist\Orbi-1.2.0-setup.exe`. Ao abrir o instalador, o Orbi é instalado só para
o seu usuário (sem pedir administrador) e ganha um atalho no menu Iniciar. O instalador não é
assinado, então o Windows pode avisar "O Windows protegeu o seu PC": clique em **Mais informações**
e depois em **Executar assim mesmo**. Para desinstalar: Configurações do Windows > Aplicativos.

## Onde fica cada coisa

- `src/main/`: processo principal (arquivos, bandeja, timer, notificações)
- `src/preload/`: a ponte, lista curta do que a tela pode pedir ao principal
- `src/renderer/`: as telas (Svelte) e o design system (`styles/`)
- `src/shared/`: tipos usados pelos dois lados
- `tests/`: testes automáticos
