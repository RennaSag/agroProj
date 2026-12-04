// src/worker.js
// Ponto de entrada do Cloudflare Worker. Mantém as mesmas URLs do site em PHP
// (index.php, chave.php, api.php, admin/*.php, uploads/insetos/*).

import { api } from './api.js';
import { chaves } from './admin/chaves.js';
import { familias } from './admin/familias.js';
import { checkAuth, login, logout, suapCallback, suapLogin } from './admin/login.js';
import { ordens } from './admin/ordens.js';
import { admins, configuracoes, dashboard } from './admin/painel.js';
import { getDB, UPLOAD_URL } from './db.js';
import { servirImagem } from './imagens.js';
import { abrirSessao, logado } from './sessao.js';
import { lerFormulario, redirecionar } from './util.js';

// Páginas do painel: [handler, exige login]
const ADMIN = {
  'index.php': [dashboard, true],
  'ordens.php': [ordens, true],
  'familias.php': [familias, true],
  'chaves.php': [chaves, true],
  'admins.php': [admins, true],
  'configuracoes.php': [configuracoes, true],
  'logout.php': [logout, false],
  'check_auth.php': [checkAuth, false],
  'login.php': [login, false],
  'suap_login.php': [suapLogin, false],
  'suap_callback.php': [suapCallback, false],
};

// Páginas estáticas servidas de public/
const ESTATICAS = {
  '/': '/index.html',
  '/index.php': '/index.html',
  '/chave.php': '/chave.html',
};

function arquivoEstatico(request, env, caminho) {
  const url = new URL(request.url);
  url.pathname = caminho;
  return env.ASSETS.fetch(new Request(url, request));
}

async function rotearAdmin(request, env, ctx, pagina) {
  const rota = ADMIN[pagina];
  if (!rota) return null;
  const [handler, exigeLogin] = rota;

  const sessao = await abrirSessao(request, env);
  if (exigeLogin && !logado(sessao)) {
    return redirecionar('/admin/login.php');
  }

  const sql = getDB(env);
  const form = await lerFormulario(request);
  const resposta = await handler({ request, env, ctx, sessao, sql, form });
  return sessao.aplicar(resposta);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const caminho = url.pathname;

    try {
      if (ESTATICAS[caminho]) return arquivoEstatico(request, env, ESTATICAS[caminho]);

      if (caminho === '/api.php') return await api(request, getDB(env));

      if (caminho.startsWith('/' + UPLOAD_URL)) return await servirImagem(request, getDB(env), ctx);

      if (caminho === '/admin') return redirecionar('/admin/', 301);
      if (caminho.startsWith('/admin/')) {
        const pagina = caminho.slice('/admin/'.length) || 'index.php';
        const resposta = await rotearAdmin(request, env, ctx, pagina);
        if (resposta) return resposta;
      }

      // Nenhum outro .php existe; o resto (CSS, JS, 404) vem de public/
      if (caminho.endsWith('.php') || caminho.endsWith('.html')) {
        return arquivoEstatico(request, env, '/404-nao-existe');
      }
      return env.ASSETS.fetch(request);
    } catch (erro) {
      console.error(erro);
      return new Response('Erro interno do servidor', {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
  },
};
