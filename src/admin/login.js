// src/admin/login.js
// login.php, logout.php, check_auth.php, suap_login.php e suap_callback.php

import { linha } from '../db.js';
import { suapAuthorizeUrl, suapExchangeCodeForToken, suapGetUserInfo } from '../suap.js';
import { logado } from '../sessao.js';
import { h, html, redirecionar } from '../util.js';

const MENSAGENS = {
  suap_negado: 'Login com SUAP cancelado.',
  suap_invalido: 'Sessão de login expirada ou inválida. Tente novamente.',
  suap_token: 'Não foi possível validar sua conta no SUAP. Tente novamente.',
  suap_perfil: 'Não foi possível obter seus dados do SUAP. Tente novamente.',
  suap_nao_autorizado: 'Sua conta do SUAP não tem permissão para acessar este painel.',
};

export function checkAuth({ sessao }) {
  return redirecionar(logado(sessao) ? '/admin/index.php' : '/admin/login.php');
}

export function login({ request, sessao }) {
  if (logado(sessao)) return redirecionar('/admin/index.php');

  const codigo = new URL(request.url).searchParams.get('erro') ?? '';
  const erro = Object.hasOwn(MENSAGENS, codigo) ? MENSAGENS[codigo] : '';

  return html(`
<!DOCTYPE html>
<html lang="pt-BR">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login - Painel Administrativo</title>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700&family=Source+Sans+3:wght@300;400;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../assets/css/ui-base.css?v=20260527">
  <link rel="stylesheet" href="../assets/css/admin-login.css?v=20260527">
</head>

<body>
  <div class="login-card">
    <div class="logo">
      <h1>Entomologia</h1>
      <p>Painel Administrativo</p>
    </div>
    ${erro ? `<div class="alert">${h(erro)}</div>` : ''}
    <p style="text-align: center; color: var(--texto-suave); font-size: 0.95rem; margin-bottom: 20px;">
      Acesse com sua conta institucional do SUAP.
    </p>
    <a href="suap_login.php" class="btn-login" style="display: block; text-align: center; text-decoration: none;">Entrar com SUAP</a>
    <div class="back-link"><a href="../index.php">Voltar ao site</a></div>
  </div>
</body>

</html>
`);
}

export function logout({ sessao }) {
  sessao.destruir();
  return redirecionar('/admin/login.php');
}

export function suapLogin({ request, env, sessao }) {
  if (logado(sessao)) return redirecionar('/admin/index.php');

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const state = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  sessao.dados.suap_oauth_state = state;

  return redirecionar(suapAuthorizeUrl(env, request, state));
}

// Comparação em tempo constante (hash_equals)
function iguais(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

export async function suapCallback({ request, env, sessao, sql }) {
  if (logado(sessao)) return redirecionar('/admin/index.php');

  const expectedState = sessao.dados.suap_oauth_state ?? null;
  delete sessao.dados.suap_oauth_state;

  const params = new URL(request.url).searchParams;
  if (params.has('error')) return redirecionar('/admin/login.php?erro=suap_negado');

  const code = params.get('code') ?? '';
  const state = params.get('state') ?? '';
  if (!code || !expectedState || !iguais(expectedState, state)) {
    return redirecionar('/admin/login.php?erro=suap_invalido');
  }

  const accessToken = await suapExchangeCodeForToken(env, request, code);
  if (!accessToken) return redirecionar('/admin/login.php?erro=suap_token');

  const perfil = await suapGetUserInfo(env, accessToken);
  const email = String(perfil?.email ?? '').trim();
  if (!email) return redirecionar('/admin/login.php?erro=suap_perfil');

  const admin = await linha(sql, 'SELECT * FROM admins WHERE email = $1', [email]);
  if (!admin) return redirecionar('/admin/login.php?erro=suap_nao_autorizado');

  const nomeSuap = String(perfil?.nome ?? '').trim() || admin.nome;
  if (nomeSuap !== admin.nome) {
    await sql.query('UPDATE admins SET nome = $1 WHERE id = $2', [nomeSuap, admin.id]);
  }

  sessao.dados.admin_id = admin.id;
  sessao.dados.admin_nome = nomeSuap;
  return redirecionar('/admin/index.php');
}
