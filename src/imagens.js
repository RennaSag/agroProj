// src/imagens.js
// Serve /uploads/insetos/<arquivo> a partir da tabela uploads do Neon.
// Os nomes têm um id único (uniqid), então o conteúdo de uma URL nunca muda e pode ficar em cache.

import { linha, UPLOAD_URL } from './db.js';

const CACHE_CONTROL = 'public, max-age=31536000, immutable';

function deBase64(texto) {
  const s = atob(texto);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

export async function servirImagem(request, sql, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Método não permitido', { status: 405 });
  }

  const url = new URL(request.url);
  const cacheKey = new Request(url.origin + url.pathname, { method: 'GET' });
  const cache = caches.default;

  let resposta = await cache.match(cacheKey);
  if (!resposta) {
    const caminho = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const nome = caminho.slice(UPLOAD_URL.length);
    if (!caminho.startsWith(UPLOAD_URL) || nome === '' || nome.includes('/')) {
      return new Response('Not Found', { status: 404 });
    }

    const row = await linha(sql, "SELECT tipo, encode(dados, 'base64') AS b64 FROM uploads WHERE caminho = $1", [caminho]);
    if (!row) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

    resposta = new Response(deBase64(row.b64.replace(/\s/g, '')), {
      headers: { 'Content-Type': row.tipo, 'Cache-Control': CACHE_CONTROL },
    });
    ctx.waitUntil(cache.put(cacheKey, resposta.clone()));
  }

  if (request.method === 'HEAD') return new Response(null, resposta);
  return resposta;
}

// Remove do cache da borda uma imagem apagada pelo painel
export function limparCacheImagem(request) {
  const origem = new URL(request.url).origin;
  return caminho => caches.default.delete(new Request(origem + caminho, { method: 'GET' }));
}
