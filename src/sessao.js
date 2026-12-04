// src/sessao.js
// Substitui a $_SESSION do PHP por um cookie assinado com HMAC-SHA256.
// Guarda só admin_id, admin_nome e o state do OAuth do SUAP.

const COOKIE = 'agro_sessao';
const DURACAO_SEGUNDOS = 2 * 60 * 60; // sessão expira após 2h sem uso

const enc = new TextEncoder();

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deB64url(texto) {
  const s = atob(texto.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

async function chave(segredo) {
  return crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function lerCookie(request, nome) {
  const header = request.headers.get('Cookie') || '';
  for (const parte of header.split(';')) {
    const [k, ...resto] = parte.trim().split('=');
    if (k === nome) return resto.join('=');
  }
  return null;
}

export async function abrirSessao(request, env) {
  if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET não configurada');
  const k = await chave(env.SESSION_SECRET);
  let dados = {};

  const bruto = lerCookie(request, COOKIE);
  if (bruto && bruto.includes('.')) {
    const [corpo, assinatura] = bruto.split('.');
    try {
      const ok = await crypto.subtle.verify('HMAC', k, deB64url(assinatura), enc.encode(corpo));
      if (ok) {
        const lido = JSON.parse(new TextDecoder().decode(deB64url(corpo)));
        if (lido && typeof lido === 'object' && lido.exp > Math.floor(Date.now() / 1000)) {
          dados = lido.d || {};
        }
      }
    } catch {
      dados = {};
    }
  }

  const original = JSON.stringify(dados);
  const proto = new URL(request.url).protocol;

  return {
    dados,
    destruida: false,
    destruir() {
      this.dados = {};
      this.destruida = true;
    },
    // Renova o cookie em toda resposta enquanto houver sessão (expiração deslizante)
    async aplicar(resposta) {
      const atual = JSON.stringify(this.dados);
      const temDados = Object.keys(this.dados).length > 0;
      if (!temDados && !this.destruida && atual === original) return resposta;

      const seguro = proto === 'https:' ? '; Secure' : '';
      let valor;
      if (!temDados) {
        valor = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${seguro}`;
      } else {
        const exp = Math.floor(Date.now() / 1000) + DURACAO_SEGUNDOS;
        const corpo = b64url(enc.encode(JSON.stringify({ d: this.dados, exp })));
        const assinatura = b64url(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(corpo))));
        valor = `${COOKIE}=${corpo}.${assinatura}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACAO_SEGUNDOS}${seguro}`;
      }

      const nova = new Response(resposta.body, resposta);
      nova.headers.append('Set-Cookie', valor);
      return nova;
    },
  };
}

// isset($_SESSION['admin_id']): o id 0 é um admin válido
export function logado(sessao) {
  return sessao.dados.admin_id !== undefined && sessao.dados.admin_id !== null;
}
