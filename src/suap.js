// src/suap.js
// Autenticação via SUAP OAuth2 (Authorization Code Grant), portada de includes/suap.php

export function suapBaseUrl(env) {
  return String(env.SUAP_BASE_URL || 'https://suap.ifgoiano.edu.br').replace(/\/+$/, '');
}

// Se SUAP_REDIRECT_URI não estiver configurada, usa o endereço atual do site
export function suapRedirectUri(env, request) {
  return env.SUAP_REDIRECT_URI || new URL('/admin/suap_callback.php', request.url).toString();
}

export function suapAuthorizeUrl(env, request, state) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: env.SUAP_CLIENT_ID || '',
    redirect_uri: suapRedirectUri(env, request),
    state,
  });
  return suapBaseUrl(env) + '/o/authorize/?' + params.toString();
}

async function comTempoLimite(url, opcoes) {
  try {
    return await fetch(url, { ...opcoes, signal: AbortSignal.timeout(15000) });
  } catch (e) {
    console.error('SUAP indisponível', e);
    return null;
  }
}

export async function suapExchangeCodeForToken(env, request, code) {
  const resp = await comTempoLimite(suapBaseUrl(env) + '/o/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: suapRedirectUri(env, request),
      client_id: env.SUAP_CLIENT_ID || '',
      client_secret: env.SUAP_CLIENT_SECRET || '',
    }),
  });
  if (!resp || resp.status !== 200) return null;
  try {
    const dados = await resp.json();
    return dados.access_token ?? null;
  } catch {
    return null;
  }
}

export async function suapGetUserInfo(env, accessToken) {
  const resp = await comTempoLimite(suapBaseUrl(env) + '/api/eu/', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp || resp.status !== 200) return null;
  try {
    return await resp.json();
  } catch {
    return null;
  }
}
