# Orbi

Aplicativo de gestão de projetos, tarefas, pomodoro timer e lembretes.
Mostra só a tarefa de agora, cronometra o foco e lembra das pausas. Windows 11.

Feito com Electron + TypeScript, interface em Svelte (electron-vite).

Versão atual: **1.1.0**.

## O que o Orbi faz

- **Foco**: mostra uma tarefa por vez. Iniciar, Pausar, Retomar, Concluir; Pular fica no rodapé.
  Ao concluir ou pular, o relógio zera e a próxima tarefa entra.
- **Pomodoro**: foco e pausas calculados pelo horário de término, com pausa longa opcional
  (desligada por padrão). O relógio sobrevive a fechar e abrir o app (volta pausado).
- **Blocos do dia**: rotina da manhã (com os itens do `Rotina.md`), lanche e almoço, iniciados por você.
- **Captura rápida** de tarefas e **rotina** diária, semanal e mensal.
- **Lembretes** de bem-estar, recorrentes ou em horário fixo, nas notificações do Windows.
- **Resumo do dia** e **Diário**: o que foi feito, tempo por tarefa e as tarefas concluídas
  direto no Obsidian.
- **Barra de tarefas**: ícone com selo de estado, barra de progresso e dica.
- **Janela**: opção de ficar sempre por cima e de expandir para cima ou para baixo
  (Configurações, `Ctrl+,`).
- **Backup** em ZIP da pasta `Orbi/`: um por dia, os 7 mais recentes, aviso acima de 20 MB.

Fica para as próximas versões: projetos, Kanban, chamados AMS, famílias de som, e Feito/Adiar no
aviso do Windows.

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

`npm run build:win` gera `dist\Orbi-1.1.0-setup.exe`. Ao abrir o instalador, o Orbi é instalado só para
o seu usuário (sem pedir administrador) e ganha um atalho no menu Iniciar. O instalador não é
assinado, então o Windows pode avisar "O Windows protegeu o seu PC": clique em **Mais informações**
e depois em **Executar assim mesmo**. Para desinstalar: Configurações do Windows > Aplicativos.

## Onde fica cada coisa

- `src/main/`: processo principal (arquivos, bandeja, timer, notificações)
- `src/preload/`: a ponte, lista curta do que a tela pode pedir ao principal
- `src/renderer/`: as telas (Svelte) e o design system (`styles/`)
- `src/shared/`: tipos usados pelos dois lados
- `tests/`: testes automáticos
