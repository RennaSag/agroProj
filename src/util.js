// src/util.js
// Funções auxiliares que reproduzem o comportamento das funções do PHP usadas nas páginas.

// htmlspecialchars() do PHP 8 (ENT_QUOTES): escapa & < > " '
export function h(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }[c]));
}

// Equivalente a <?= $valor ?>: null vira string vazia, booleanos viram '1' ou ''.
export function v(valor) {
  if (valor === null || valor === undefined || valor === false) return '';
  if (valor === true) return '1';
  return String(valor);
}

// empty() do PHP para os valores que aparecem aqui
export function vazio(valor) {
  return valor === null || valor === undefined || valor === '' || valor === '0' || valor === 0 || valor === false;
}

// (int) do PHP
export function intval(valor) {
  if (valor === null || valor === undefined) return 0;
  if (typeof valor === 'number') return Math.trunc(valor);
  const n = parseInt(String(valor).trim(), 10);
  return Number.isNaN(n) ? 0 : n;
}

// trim() do PHP sobre um campo de formulário
export function campo(form, nome) {
  const valor = form.get(nome);
  return typeof valor === 'string' ? valor.trim() : '';
}

// mb_strimwidth($texto, 0, $largura, '…')
export function cortar(texto, largura) {
  const chars = Array.from(String(texto ?? ''));
  if (chars.length <= largura) return chars.join('');
  return chars.slice(0, largura - 1).join('') + '…';
}

// basename() do PHP
export function basename(caminho) {
  const partes = String(caminho ?? '').split('/');
  return partes[partes.length - 1];
}

// date('d/m/Y', strtotime($timestamp)) para timestamps do PostgreSQL ("2026-08-16 03:52:04.788")
export function dataBr(timestamp) {
  const m = String(timestamp ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// uniqid() do PHP: 8 dígitos hex de segundos + 5 de microssegundos
export function uniqid() {
  const agora = Date.now();
  const segundos = Math.floor(agora / 1000);
  const micro = (agora % 1000) * 1000 + Math.floor(Math.random() * 1000);
  return segundos.toString(16).padStart(8, '0') + micro.toString(16).padStart(5, '0');
}

export function html(corpo, status = 200, headers = {}) {
  return new Response(corpo, {
    status,
    headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store', ...headers },
  });
}

export function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    },
  });
}

export function redirecionar(destino, status = 302) {
  return new Response(null, { status, headers: { Location: destino, 'Cache-Control': 'no-store' } });
}

// Lê o corpo de um POST (multipart ou urlencoded). Retorna FormData vazio se não houver corpo.
export async function lerFormulario(request) {
  if (request.method !== 'POST') return new FormData();
  try {
    return await request.formData();
  } catch {
    return new FormData();
  }
}
