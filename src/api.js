// src/api.js - endpoint público (antes api.php)

import { configuracaoAtiva, getFamiliaExemploImagens, getFamiliaExemploImagensMap, linha, linhas } from './db.js';
import { intval, json } from './util.js';

export async function api(request, sql) {
  const params = new URL(request.url).searchParams;
  const action = params.get('action') ?? '';

  switch (action) {
    case 'ordens': {
      const rows = await linhas(sql, `
        SELECT o.id, o.nome, o.imagem,
               (SELECT COUNT(*) FROM familias f WHERE f.ordem_id = o.id AND f.ativo=TRUE) AS total_familias
        FROM ordens o
        WHERE o.ativo=TRUE
        ORDER BY o.ordem_exibicao, o.id
      `);
      return json(rows);
    }

    case 'ordem': {
      const id = intval(params.get('id'));
      const ordem = await linha(sql, 'SELECT * FROM ordens WHERE id=$1 AND ativo=TRUE', [id]);
      if (!ordem) return json({ error: 'Não encontrada' });

      const familias = await linhas(sql, 'SELECT nome FROM familias WHERE ordem_id=$1 AND ativo=TRUE ORDER BY nome', [id]);
      ordem.familias = familias.map(f => f.nome);
      return json(ordem);
    }

    case 'passos': {
      const ordemId = intval(params.get('ordem_id'));
      const passos = await linhas(sql, `
        SELECT cp.*,
               fs.nome AS sim_familia, fs.descricao AS sim_desc, fs.exemplos AS sim_ex, fs.imagem AS sim_img,
               fn.nome AS nao_familia, fn.descricao AS nao_desc, fn.exemplos AS nao_ex, fn.imagem AS nao_img
        FROM chave_passos cp
        LEFT JOIN familias fs ON fs.id = cp.sim_resultado_familia_id
        LEFT JOIN familias fn ON fn.id = cp.nao_resultado_familia_id
        WHERE cp.ordem_id = $1
        ORDER BY cp.passo_numero
      `, [ordemId]);

      const familiaIds = [];
      for (const p of passos) {
        if (p.sim_resultado_familia_id) familiaIds.push(p.sim_resultado_familia_id);
        if (p.nao_resultado_familia_id) familiaIds.push(p.nao_resultado_familia_id);
      }
      const exemploImagens = await getFamiliaExemploImagensMap(sql, familiaIds);

      const total = passos.length;
      for (const p of passos) {
        p.total_passos = total;
        const simId = p.sim_resultado_familia_id | 0;
        const naoId = p.nao_resultado_familia_id | 0;
        p.sim_exemplo_imagens = simId ? (exemploImagens[simId] ?? []) : [];
        p.nao_exemplo_imagens = naoId ? (exemploImagens[naoId] ?? []) : [];
      }
      return json(passos);
    }

    case 'familia': {
      const id = intval(params.get('id'));
      const familia = await linha(sql, 'SELECT f.*, o.nome AS ordem_nome FROM familias f JOIN ordens o ON o.id=f.ordem_id WHERE f.id=$1', [id]);
      if (familia) {
        familia.exemplo_imagens = await getFamiliaExemploImagens(sql, id);
      }
      return json(familia ?? false);
    }

    case 'configuracoes_chave':
      return json({
        exibir_miniaturas_historico: await configuracaoAtiva(sql, 'exibir_miniaturas_historico', true),
      });

    case 'buscar': {
      const termo = (params.get('q') ?? '').trim();
      if (Array.from(termo).length < 2) return json({ ordens: [], familias: [] });
      const like = '%' + termo + '%';

      const [ordens, familias] = await Promise.all([
        linhas(sql, 'SELECT id, nome, imagem FROM ordens WHERE ativo=TRUE AND nome ILIKE $1 ORDER BY nome LIMIT 8', [like]),
        linhas(sql, `
          SELECT f.id, f.nome, f.imagem, f.ordem_id, o.nome AS ordem_nome
          FROM familias f
          JOIN ordens o ON o.id = f.ordem_id
          WHERE f.ativo=TRUE AND o.ativo=TRUE AND f.nome ILIKE $1
          ORDER BY f.nome LIMIT 8
        `, [like]),
      ]);
      return json({ ordens, familias });
    }

    default:
      return json({ error: 'Ação não encontrada' }, 404);
  }
}
