// Processo principal (main): roda em Node.js, sem tela.
// É o único lado que lê arquivos, mostra notificações e roda comandos do Windows.
// Este protótipo NÃO grava nada em lugar nenhum: só lê e mostra.

const { app, BrowserWindow, ipcMain, shell, Notification } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');

// Endereço próprio do protótipo, usado pelos botões da notificação (hipótese 4).
const PROTOCOLO = 'orbi-prototipo';

let janela = null;

// Envia uma linha para o registro que aparece na tela.
function registrar(texto) {
  console.log(texto);
  if (janela) janela.webContents.send('registro', texto);
}

// Só uma cópia do app por vez. Quando o Windows abre "orbi-prototipo://...",
// ele tenta abrir uma segunda cópia; ela entrega o endereço para a primeira e fecha.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_evento, argv) => {
    const endereco = argv.find((a) => a.startsWith(PROTOCOLO + '://'));
    registrar(endereco
      ? `Botão da notificação chegou ao app: ${endereco}`
      : 'Uma segunda cópia foi aberta (sem endereço).');
    if (janela) { janela.show(); janela.focus(); }
  });
}

// Em desenvolvimento o "app" é o electron.exe; registramos o protocolo apontando para esta pasta.
app.setAsDefaultProtocolClient(PROTOCOLO, process.execPath, [path.resolve(__dirname)]);
// O Windows identifica cada app por um "AppUserModelID". Botões em notificações
// só funcionam quando existe um atalho no Menu Iniciar com esse mesmo identificador.
const AUMID = 'com.orbi.prototipo';
app.setAppUserModelId(AUMID);

// Cria (ou atualiza) o atalho "Orbi protótipo" no Menu Iniciar do usuário.
// É só um arquivo .lnk; apague-o para desfazer.
function garantirAtalho() {
  const atalho = path.join(app.getPath('appData'),
    'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Orbi prototipo.lnk');
  const ok = shell.writeShortcutLink(atalho, fs.existsSync(atalho) ? 'update' : 'create', {
    target: process.execPath,
    args: `"${path.resolve(__dirname)}"`,
    cwd: path.resolve(__dirname),
    appUserModelId: AUMID,
    description: 'Protótipo técnico do Orbi',
  });
  registrar(ok ? `Atalho no Menu Iniciar: ok (${atalho})` : 'Atalho no Menu Iniciar: FALHOU');
}

app.whenReady().then(() => {
  janela = new BrowserWindow({
    width: 520,
    height: 720,
    title: 'Orbi: protótipo técnico',
    webPreferences: {
      // A ponte (preload) é a única coisa que a tela pode chamar.
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  janela.removeMenu();
  janela.loadFile('index.html');
  janela.webContents.once('did-finish-load', garantirAtalho);
});

app.on('window-all-closed', () => app.quit());
// Ao fechar, desfaz o registro do protocolo para não deixar rastro no Windows.
app.on('will-quit', () => {
  app.removeAsDefaultProtocolClient(PROTOCOLO, process.execPath, [path.resolve(__dirname)]);
});

// ---------- Hipótese 1: detectar o cofre pela lista do Obsidian ----------
// O Obsidian guarda os cofres que você já abriu em %APPDATA%\obsidian\obsidian.json.
ipcMain.handle('detectar-cofres', () => {
  const arquivo = path.join(app.getPath('appData'), 'obsidian', 'obsidian.json');
  if (!fs.existsSync(arquivo)) return { ok: false, motivo: `Não achei ${arquivo}` };
  const dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const cofres = Object.values(dados.vaults || {}).map((v) => ({
    caminho: v.path,
    nome: path.basename(v.path),
    aberto: Boolean(v.open),
    existe: fs.existsSync(v.path),
  }));
  return { ok: true, arquivo, cofres };
});

// ---------- Hipótese 2: abrir uma nota no Obsidian via obsidian:// ----------
// Pega a primeira nota .md que encontrar no cofre (só lê, não altera) e pede ao Windows para abri-la.
function primeiraNota(pasta, profundidade = 0) {
  if (profundidade > 3) return null;
  const itens = fs.readdirSync(pasta, { withFileTypes: true })
    .filter((i) => !i.name.startsWith('.'));
  const nota = itens.find((i) => i.isFile() && i.name.endsWith('.md'));
  if (nota) return path.join(pasta, nota.name);
  for (const i of itens.filter((i) => i.isDirectory())) {
    const achou = primeiraNota(path.join(pasta, i.name), profundidade + 1);
    if (achou) return achou;
  }
  return null;
}

ipcMain.handle('abrir-nota', async (_e, cofre) => {
  const nota = primeiraNota(cofre);
  if (!nota) return { ok: false, motivo: 'Nenhuma nota .md encontrada no cofre.' };
  const endereco = 'obsidian://open?path=' + encodeURIComponent(nota);
  await shell.openExternal(endereco);
  return { ok: true, nota, endereco };
});

// ---------- Hipótese 3: notificação silenciosa (o som é tocado pela tela) ----------
ipcMain.handle('notificar-silencioso', () => {
  const n = new Notification({
    title: 'Orbi',
    body: 'Hora de beber água. (Notificação sem o som do Windows.)',
    silent: true,
  });
  n.on('show', () => registrar('Notificação silenciosa: apareceu.'));
  n.on('failed', (_e, erro) => registrar('Notificação silenciosa: falhou: ' + erro));
  n.show();
  return { ok: true };
});

// ---------- Hipótese 4: botões Feito / Adiar na notificação ----------
// No Windows, botões exigem montar a notificação em XML. Testamos dois jeitos:
// "Feito" abre o endereço orbi-prototipo://feito (protocolo);
// "Adiar" tenta avisar o app direto (foreground), que pode ou não funcionar.
ipcMain.handle('notificar-botoes', () => {
  const toastXml = `
<toast activationType="protocol" launch="${PROTOCOLO}://clicou-no-corpo">
  <visual><binding template="ToastGeneric">
    <text>Orbi</text>
    <text>Almoço! Teste dos botões.</text>
  </binding></visual>
  <audio silent="true"/>
  <actions>
    <action content="Feito" activationType="protocol" arguments="${PROTOCOLO}://feito"/>
    <action content="Adiar 10 min" activationType="foreground" arguments="adiar"/>
  </actions>
</toast>`;
  const n = new Notification({ toastXml });
  n.on('show', () => registrar('Notificação com botões: apareceu.'));
  n.on('click', () => registrar('Evento "click" recebido pelo app.'));
  n.on('action', (_e, i) => registrar('Evento "action" recebido: botão ' + i));
  n.on('failed', (_e, erro) => registrar('Notificação com botões: falhou: ' + erro));
  n.show();
  return { ok: true };
});

// ---------- Hipótese 5: detectar o "Não incomodar" ----------
// Duas leituras, para comparar com o "Não incomodar" ligado e desligado:
// (a) a função do Windows SHQueryUserNotificationState, chamada via PowerShell;
// (b) os valores do registro em ...\Notifications\Settings.
const ESTADOS = {
  1: 'NOT_PRESENT (tela bloqueada ou sem usuário)',
  2: 'BUSY (app em tela cheia)',
  3: 'RUNNING_D3D_FULL_SCREEN (jogo em tela cheia)',
  4: 'PRESENTATION_MODE (modo apresentação)',
  5: 'ACCEPTS_NOTIFICATIONS (aceitando notificações)',
  6: 'QUIET_TIME (horário silencioso)',
  7: 'APP (app da Store em tela cheia)',
};

const SCRIPT_PS = `
Add-Type -Namespace Orbi -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'
$s = 0; [void][Orbi.Shell]::SHQueryUserNotificationState([ref]$s); $s`;

function rodar(comando, args) {
  return new Promise((resolve) => {
    execFile(comando, args, { windowsHide: true }, (erro, saida, saidaErro) => {
      resolve(erro ? 'ERRO: ' + (saidaErro || erro.message) : saida.trim());
    });
  });
}

ipcMain.handle('ler-nao-incomodar', async () => {
  const estado = await rodar('powershell.exe', ['-NoProfile', '-Command', SCRIPT_PS]);
  const registro = await rodar('reg.exe', ['query',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings']);
  return {
    estado,
    estadoTexto: ESTADOS[Number(estado)] || 'desconhecido',
    registro,
  };
});
