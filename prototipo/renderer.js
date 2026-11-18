// Tela (renderer): só chama as funções da ponte (window.orbi) e mostra os resultados.

const $ = (id) => document.getElementById(id);
const mostrar = (id, valor) => {
  $(id).textContent = typeof valor === 'string' ? valor : JSON.stringify(valor, null, 2);
};

function registrar(texto) {
  const hora = new Date().toLocaleTimeString('pt-BR');
  $('registro').textContent = `${hora}  ${texto}\n` + $('registro').textContent;
}
window.orbi.aoRegistrar(registrar);

// 1. Cofres
$('b1').onclick = async () => {
  const r = await window.orbi.detectarCofres();
  mostrar('r1', r);
  if (r.ok) {
    $('cofre').innerHTML = r.cofres
      .map((c) => `<option value="${c.caminho}">${c.nome}${c.aberto ? ' (aberto)' : ''}</option>`)
      .join('');
  }
};

// 2. Abrir nota
$('b2').onclick = async () => {
  const cofre = $('cofre').value;
  if (!cofre) return mostrar('r2', 'Escolha um cofre (rode o teste 1).');
  mostrar('r2', await window.orbi.abrirNota(cofre));
};

// 3. Notificação silenciosa + WAV tocado aqui na tela
$('b3').onclick = async () => {
  await window.orbi.notificarSilencioso();
  $('som').currentTime = 0;
  $('som').play().then(
    () => registrar('Som do Orbi: tocou.'),
    (erro) => registrar('Som do Orbi: falhou: ' + erro.message),
  );
};

// 4. Notificação com botões
$('b4').onclick = () => window.orbi.notificarBotoes();

// 5. Não incomodar
$('b5').onclick = async () => {
  const r = await window.orbi.lerNaoIncomodar();
  mostrar('r5', `Estado do Windows: ${r.estado} = ${r.estadoTexto}\n\nRegistro:\n${r.registro}`);
  registrar(`Não incomodar: estado ${r.estado} (${r.estadoTexto})`);
};
