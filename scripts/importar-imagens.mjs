// scripts/importar-imagens.mjs
// Copia as imagens baixadas do disco do Render (pasta uploads/insetos) para a tabela uploads do Neon.
// Pode rodar mais de uma vez: arquivos já importados são ignorados.
//
// Uso: npm run importar-imagens -- "C:\Users\voce\Desktop\render-uploads"
// (a pasta informada deve conter a subpasta insetos/)

import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';

const TIPOS = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const vars = fs.existsSync('.dev.vars') ? fs.readFileSync('.dev.vars', 'utf8') : '';
  const m = vars.match(/^DATABASE_URL=(.+)$/m);
  if (!m) throw new Error('Defina DATABASE_URL no ambiente ou no arquivo .dev.vars');
  return m[1].trim();
}

const origem = process.argv[2];
if (!origem) {
  console.error('Informe a pasta baixada do Render. Ex.: npm run importar-imagens -- "C:\\Users\\voce\\Desktop\\render-uploads"');
  process.exit(1);
}
const pasta = path.join(origem, 'insetos');
if (!fs.existsSync(pasta)) {
  console.error(`Pasta não encontrada: ${pasta}`);
  process.exit(1);
}

const sql = neon(databaseUrl());

await sql`
  CREATE TABLE IF NOT EXISTS uploads (
    caminho varchar(255) PRIMARY KEY,
    tipo varchar(100) NOT NULL,
    tamanho integer NOT NULL,
    dados bytea NOT NULL,
    criado_em timestamp NOT NULL DEFAULT current_timestamp
  )`;

const existentes = new Set((await sql`SELECT caminho FROM uploads`).map(r => r.caminho));
const arquivos = fs.readdirSync(pasta).filter(n => fs.statSync(path.join(pasta, n)).isFile());

let novos = 0;
let pulados = 0;
for (const nome of arquivos) {
  const caminho = `uploads/insetos/${nome}`;
  if (existentes.has(caminho)) {
    pulados++;
    continue;
  }
  const ext = path.extname(nome).slice(1).toLowerCase();
  const tipo = TIPOS[ext] ?? 'application/octet-stream';
  const bytes = fs.readFileSync(path.join(pasta, nome));
  await sql.query(
    `INSERT INTO uploads (caminho, tipo, tamanho, dados) VALUES ($1, $2, $3, decode($4, 'base64'))
     ON CONFLICT (caminho) DO NOTHING`,
    [caminho, tipo, bytes.length, bytes.toString('base64')],
  );
  novos++;
  process.stdout.write(`\r${novos + pulados}/${arquivos.length} ${nome.padEnd(40)}`);
}
console.log(`\nImportadas: ${novos}. Já existiam: ${pulados}.`);

// Confere se toda imagem referenciada no banco tem o arquivo correspondente
const faltando = await sql`
  WITH refs AS (
    SELECT 'ordens' AS origem, id, imagem AS caminho FROM ordens
    UNION ALL SELECT 'familias', id, imagem FROM familias
    UNION ALL SELECT 'chave_passos (sim)', id, sim_imagem FROM chave_passos
    UNION ALL SELECT 'chave_passos (nao)', id, nao_imagem FROM chave_passos
    UNION ALL SELECT 'familia_exemplo_imagens', id, imagem FROM familia_exemplo_imagens
  )
  SELECT r.origem, r.id, r.caminho
  FROM refs r
  LEFT JOIN uploads u ON u.caminho = ltrim(r.caminho, '/')
  WHERE COALESCE(TRIM(r.caminho), '') <> '' AND u.caminho IS NULL`;

const [{ total, bytes }] = await sql`SELECT COUNT(*)::int AS total, COALESCE(SUM(tamanho), 0)::bigint AS bytes FROM uploads`;
console.log(`Tabela uploads: ${total} arquivos, ${(Number(bytes) / 1024 / 1024).toFixed(1)} MB.`);

if (faltando.length) {
  console.log(`\n${faltando.length} imagem(ns) referenciada(s) sem arquivo:`);
  for (const f of faltando) console.log(`  ${f.origem} #${f.id}: ${f.caminho}`);
  process.exitCode = 1;
} else {
  console.log('Todas as imagens referenciadas no banco foram encontradas.');
}
