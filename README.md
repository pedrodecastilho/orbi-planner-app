# Orbi

Aplicativo de gestão de projetos, tarefas, pomodoro timer e lembretes.
Mostra só a tarefa de agora, cronometra o foco e lembra das pausas. Windows 11.

Feito com Electron + TypeScript, interface em Svelte (electron-vite).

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
