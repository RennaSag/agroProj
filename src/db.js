// src/db.js
// Conexão com o PostgreSQL (Neon) e funções auxiliares, portadas de includes/db.php.

import { neon, types } from '@neondatabase/serverless';
import { uniqid } from './util.js';

const OID_INT8 = 20;
const OID_TIMESTAMP = 1114;
const OID_TIMESTAMPTZ = 1184;

// Mantém os tipos como o PDO do PHP entregava: COUNT(*) como número e timestamps como texto.
const tiposPdo = {
  getTypeParser(oid, formato) {
    if (oid === OID_INT8) return valor => Number(valor);
    if (oid === OID_TIMESTAMP || oid === OID_TIMESTAMPTZ) return valor => valor;
    return types.getTypeParser(oid, formato);
  },
};

export function getDB(env) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL não configurada');
  // A opção types só tem efeito quando passada em cada consulta (o construtor a ignora)
  const sql = neon(env.DATABASE_URL);
  const consultar = sql.query.bind(sql);
  sql.query = (texto, params = [], opcoes = {}) => consultar(texto, params, { types: tiposPdo, ...opcoes });
  return sql;
}

// Atalhos: sql.query(texto, params) devolve as linhas
export async function linhas(sql, texto, params = []) {
  return sql.query(texto, params);
}

export async function linha(sql, texto, params = []) {
  const r = await sql.query(texto, params);
  return r[0] ?? null;
}

export async function coluna(sql, texto, params = []) {
  const r = await sql.query(texto, params);
  if (!r.length) return false;
  return Object.values(r[0])[0];
}

export const UPLOAD_URL = 'uploads/insetos/';
export const MAX_FILE_SIZE = 5 * 1024 * 1024;
export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// As tabelas auxiliares eram criadas sob demanda no PHP. Aqui isso roda uma vez por instância do Worker.
let tabelasVerificadas = false;

export async function garantirTabelas(sql) {
  if (tabelasVerificadas) return;
  await sql.transaction([
    sql`
      CREATE TABLE IF NOT EXISTS configuracoes (
        chave varchar(100) NOT NULL,
        valor varchar(255) NOT NULL,
        descricao varchar(255) DEFAULT NULL,
        atualizado_em timestamp NOT NULL DEFAULT current_timestamp,
        PRIMARY KEY (chave)
      )`,
    sql`
      INSERT INTO configuracoes (chave, valor, descricao)
      VALUES ('exibir_miniaturas_historico', '1', 'exibir miniaturas das opcoes no historico da identificacao')
      ON CONFLICT (chave) DO NOTHING`,
    sql`
      CREATE TABLE IF NOT EXISTS familia_exemplo_imagens (
        id serial PRIMARY KEY,
        familia_id integer NOT NULL,
        imagem varchar(255) NOT NULL,
        ordem integer NOT NULL DEFAULT 0,
        criado_em timestamp NOT NULL DEFAULT current_timestamp,
        CONSTRAINT familia_exemplo_imagens_ibfk_1
          FOREIGN KEY (familia_id) REFERENCES familias (id)
          ON DELETE CASCADE
      )`,
    sql`CREATE INDEX IF NOT EXISTS idx_familia_exemplo_imagens_familia_id ON familia_exemplo_imagens (familia_id)`,
    sql`
      CREATE TABLE IF NOT EXISTS uploads (
        caminho varchar(255) PRIMARY KEY,
        tipo varchar(100) NOT NULL,
        tamanho integer NOT NULL,
        dados bytea NOT NULL,
        criado_em timestamp NOT NULL DEFAULT current_timestamp
      )`,
  ]);
  tabelasVerificadas = true;
}

// ---------- configurações ----------

export async function getConfiguracao(sql, chave, padrao = '') {
  await garantirTabelas(sql);
  const valor = await coluna(sql, 'SELECT valor FROM configuracoes WHERE chave = $1', [chave]);
  return valor === false ? padrao : valor;
}

export async function setConfiguracao(sql, chave, valor, descricao = null) {
  await garantirTabelas(sql);
  await sql.query(`
    INSERT INTO configuracoes (chave, valor, descricao)
    VALUES ($1, $2, $3)
    ON CONFLICT (chave) DO UPDATE
      SET valor = EXCLUDED.valor,
      descricao = EXCLUDED.descricao,
      atualizado_em = current_timestamp
  `, [chave, valor, descricao]);
}

export async function configuracaoAtiva(sql, chave, padrao = true) {
  const valor = await getConfiguracao(sql, chave, padrao ? '1' : '0');
  return ['1', 'true', 'sim', 'yes', 'on'].includes(String(valor).toLowerCase());
}

// ---------- imagens de exemplo das famílias ----------

export async function getFamiliaExemploImagens(sql, familiaId) {
  await garantirTabelas(sql);
  return linhas(sql, `
    SELECT id, familia_id, imagem, ordem
    FROM familia_exemplo_imagens
    WHERE familia_id = $1
    ORDER BY ordem, id
  `, [familiaId | 0]);
}

export async function getFamiliaExemploImagensMap(sql, familiaIds) {
  const ids = [...new Set(familiaIds.map(n => n | 0).filter(Boolean))];
  if (!ids.length) return {};
  await garantirTabelas(sql);

  const rows = await linhas(sql, `
    SELECT id, familia_id, imagem, ordem
    FROM familia_exemplo_imagens
    WHERE familia_id = ANY($1::int[])
    ORDER BY ordem, id
  `, [ids]);

  const mapa = {};
  for (const id of ids) mapa[id] = [];
  for (const row of rows) mapa[row.familia_id].push(row);
  return mapa;
}

export async function adicionarFamiliaExemploImagem(sql, familiaId, imagem) {
  await garantirTabelas(sql);
  await sql.query(`
    INSERT INTO familia_exemplo_imagens (familia_id, imagem, ordem)
    VALUES ($1, $2, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM familia_exemplo_imagens WHERE familia_id = $1))
  `, [familiaId | 0, imagem]);
}

export async function removerFamiliaExemploImagem(sql, imagemId, familiaId, cache) {
  await garantirTabelas(sql);
  const imagem = await coluna(sql, 'SELECT imagem FROM familia_exemplo_imagens WHERE id = $1 AND familia_id = $2', [imagemId | 0, familiaId | 0]);
  if (imagem === false) return false;
  await sql.query('DELETE FROM familia_exemplo_imagens WHERE id = $1 AND familia_id = $2', [imagemId | 0, familiaId | 0]);
  await removerArquivoUpload(sql, imagem, cache);
  return true;
}

// ---------- arquivos enviados (antes em uploads/insetos/, agora na tabela uploads) ----------

function base64(bytes) {
  let binario = '';
  const bloco = 0x8000;
  for (let i = 0; i < bytes.length; i += bloco) {
    binario += String.fromCharCode.apply(null, bytes.subarray(i, i + bloco));
  }
  return btoa(binario);
}

// Mesmo contrato do uploadImagem() do PHP:
// null = nenhum arquivo, string = caminho salvo, { error } = falha
export async function uploadImagem(sql, arquivo, prefixo = 'inseto') {
  if (!arquivo || typeof arquivo === 'string' || !arquivo.name) return null;
  if (arquivo.size > MAX_FILE_SIZE) return { error: 'arquivo muito grande (max 5mb)' };
  if (!ALLOWED_TYPES.includes(arquivo.type)) return { error: 'tipo nao permitido. use jpg, png ou webp' };

  const ponto = arquivo.name.lastIndexOf('.');
  const ext = ponto > 0 ? arquivo.name.slice(ponto + 1).toLowerCase() : '';
  const caminho = UPLOAD_URL + prefixo + '_' + uniqid() + '.' + ext;

  try {
    await garantirTabelas(sql);
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    await sql.query(
      `INSERT INTO uploads (caminho, tipo, tamanho, dados) VALUES ($1, $2, $3, decode($4, 'base64'))`,
      [caminho, arquivo.type, bytes.length, base64(bytes)],
    );
    return caminho;
  } catch (e) {
    console.error('falha ao salvar arquivo', e);
    return { error: 'falha ao salvar arquivo' };
  }
}

export async function removerArquivoUpload(sql, caminho, cache) {
  caminho = String(caminho ?? '').replace(/^\/+/, '');
  if (caminho === '' || !caminho.startsWith(UPLOAD_URL)) return false;
  await sql.query('DELETE FROM uploads WHERE caminho = $1', [caminho]);
  if (cache) await cache('/' + caminho);
  return true;
}
