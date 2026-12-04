// src/admin/painel.js
// index.php (dashboard), admins.php e configuracoes.php

import { coluna, configuracaoAtiva, garantirTabelas, linhas, setConfiguracao } from '../db.js';
import { campo, dataBr, h, html, intval, vazio } from '../util.js';
import { alertas, cabecalho, menuLateral, SCRIPT_LAYOUT } from './layout.js';

export async function dashboard({ sql, sessao }) {
  const [ordens, totalFamilias, totalPassos, ordensSemImg, familiasSemImg, alternativasSemImg, contagem] = await Promise.all([
    linhas(sql, 'SELECT * FROM ordens ORDER BY ordem_exibicao, id'),
    coluna(sql, 'SELECT COUNT(*) FROM familias'),
    coluna(sql, 'SELECT COUNT(*) FROM chave_passos'),
    coluna(sql, "SELECT COUNT(*) FROM ordens WHERE imagem IS NULL OR TRIM(imagem) = ''"),
    coluna(sql, "SELECT COUNT(*) FROM familias WHERE imagem IS NULL OR TRIM(imagem) = ''"),
    coluna(sql, `
      SELECT COALESCE(SUM(
        CASE WHEN sim_imagem IS NULL OR TRIM(sim_imagem) = '' THEN 1 ELSE 0 END +
        CASE WHEN nao_imagem IS NULL OR TRIM(nao_imagem) = '' THEN 1 ELSE 0 END
      ), 0)
      FROM chave_passos`),
    linhas(sql, 'SELECT ordem_id, COUNT(*) AS n FROM familias GROUP BY ordem_id'),
  ]);
  const familiasPorOrdem = Object.fromEntries(contagem.map(r => [r.ordem_id, r.n]));
  const nome = h(sessao.dados.admin_nome);

  const linhasTabela = ordens.map(o => `
              <tr>
                <td>
                  ${!vazio(o.imagem)
                    ? `<img src="../${h(o.imagem)}" class="thumb" alt="">`
                    : '<div class="missing-thumb" aria-label="Sem imagem"><span aria-hidden="true">▧</span>Sem imagem</div>'}
                </td>
                <td>
                  <em>${h(o.nome)}</em>
                  ${vazio(o.imagem) ? '<span class="content-badge">Sem imagem</span>' : ''}
                </td>
                <td>${familiasPorOrdem[o.id] ?? 0}</td>
                <td><span class="badge ${o.ativo ? 'badge-ativo' : 'badge-inativo'}">${o.ativo ? 'Ativo' : 'Inativo'}</span></td>
                <td><div class="admin-table-actions">
                  <a href="ordens.php?acao=editar&id=${o.id}" class="btn-sm btn-edit">Editar</a>
                  <a href="chaves.php?ordem_id=${o.id}" class="btn-sm btn-edit">Chave</a>
                </div></td>
              </tr>`).join('');

  return html(cabecalho('Admin - Entomologia', [
    '../assets/css/ui-base.css?v=20260527',
    '../assets/css/admin-index.css?v=20260527',
    '../assets/css/admin-responsive.css?v=20260527',
  ]) + `
<body>
${menuLateral('index.php', `Sair (${nome})`)}

  <div class="main">
    <div class="topbar">
      <h1>Dashboard</h1>
      <span class="topbar-user">Olá, ${nome}</span>
    </div>
    <div class="content">
      <div class="kpi-grid">
        <div class="kpi">
          <div class="kpi-num">${ordens.length}</div>
          <div class="kpi-label">Ordens cadastradas</div>
        </div>
        <div class="kpi">
          <div class="kpi-num">${totalFamilias}</div>
          <div class="kpi-label">Famílias cadastradas</div>
        </div>
        <div class="kpi">
          <div class="kpi-num">${totalPassos}</div>
          <div class="kpi-label">Passos de chaves</div>
        </div>
      </div>

      <section class="pending-section" aria-labelledby="pendingTitle">
        <h2 id="pendingTitle">Pendências de imagens</h2>
        <p>Itens que ainda precisam de acervo visual cadastrado.</p>
        <div class="pending-grid">
          <div class="pending-card">
            <span class="pending-number">${ordensSemImg}</span>
            <span class="pending-label">ordens sem imagem</span>
          </div>
          <div class="pending-card">
            <span class="pending-number">${familiasSemImg}</span>
            <span class="pending-label">famílias sem imagem</span>
          </div>
          <div class="pending-card">
            <span class="pending-number">${alternativasSemImg}</span>
            <span class="pending-label">alternativas de chave sem imagem</span>
          </div>
        </div>
      </section>

      <div class="table-card">
        <div class="table-header">
          <h3>Ordens/Subordens</h3>
          <a href="ordens.php?acao=novo" class="btn-primary">Nova Ordem</a>
        </div>
        <table>
          <thead>
            <tr>
              <th>Imagem</th>
              <th>Nome</th>
              <th>Famílias</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>${linhasTabela}
          </tbody>
        </table>
      </div>
    </div>
  </div>
${SCRIPT_LAYOUT}
</body>

</html>
`);
}

// FILTER_VALIDATE_EMAIL (aproximação)
function emailValido(email) {
  return /^[^\s@"(),:;<>[\\\]]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(email);
}

export async function admins({ request, sql, sessao, form }) {
  const params = new URL(request.url).searchParams;
  const meuId = intval(sessao.dados.admin_id);
  let msg = '';
  let erro = '';

  if (request.method === 'POST') {
    const nome = campo(form, 'nome');
    const email = campo(form, 'email');

    if (nome === '' || !emailValido(email)) {
      erro = 'Informe um nome e um e-mail institucional do SUAP válido.';
    } else {
      try {
        await sql.query('INSERT INTO admins (nome, email) VALUES ($1,$2)', [nome, email]);
        msg = 'E-mail autorizado com sucesso!';
      } catch {
        erro = 'E-mail já cadastrado.';
      }
    }
  }

  if (params.has('del') && intval(params.get('del')) !== meuId) {
    await sql.query('DELETE FROM admins WHERE id=$1', [intval(params.get('del'))]);
    msg = 'Administrador removido.';
  }

  const lista = await linhas(sql, 'SELECT id, nome, email, criado_em FROM admins ORDER BY id');

  const linhasTabela = lista.map(a => `
              <tr>
                <td>${h(a.nome)}</td>
                <td>${h(a.email)}</td>
                <td style="color:var(--texto-suave)">${dataBr(a.criado_em)}</td>
                <td><div class="admin-table-actions">
                  ${a.id !== meuId
                    ? `<a href="?del=${a.id}" class="btn-sm btn-del" onclick="return confirm('Remover este admin?')">🗑 Remover</a>`
                    : '<span style="font-size:0.82rem;color:var(--texto-suave)">(você)</span>'}
                </div></td>
              </tr>`).join('');

  return html(cabecalho('Painel de Administradores', [
    '../assets/css/ui-base.css?v=20260527',
    '../assets/css/admin-admins.css?v=20260527',
    '../assets/css/admin-responsive.css?v=20260527',
  ]) + `
<body>
${menuLateral('admins.php')}
  <div class="main">
    <div class="topbar">
      <h1>Administradores</h1>
    </div>
    <div class="content">
      ${alertas(msg, erro)}

      <div class="card">
        <div class="card-header">
          <h3>Usuários do painel</h3>
        </div>
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>Cadastrado em</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>${linhasTabela}
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Autorizar novo Administrador</h3>
        </div>
        <div class="card-body">
          <p class="hint">O login é feito com a conta institucional do SUAP. Cadastre aqui o nome e o e-mail exatos retornados pelo SUAP para liberar o acesso ao painel.</p>
          <form method="POST">
            <div class="form-row">
              <div class="form-group">
                <label class="lbl">Nome</label>
                <input type="text" name="nome" class="form-control" required placeholder="Ex: Prof. Silva">
              </div>
              <div class="form-group">
                <label class="lbl">E-mail do SUAP</label>
                <input type="email" name="email" class="form-control" required placeholder="nome@ifgoiano.edu.br">
              </div>
            </div>
            <button type="submit" class="btn-primary">Autorizar Admin</button>
          </form>
        </div>
      </div>
    </div>
  </div>
${SCRIPT_LAYOUT}
</body>

</html>
`);
}

export async function configuracoes({ request, sql, form }) {
  await garantirTabelas(sql);
  let msg = '';
  let erro = '';

  if (request.method === 'POST') {
    const valor = form.has('exibir_miniaturas_historico') ? '1' : '0';
    try {
      await setConfiguracao(sql, 'exibir_miniaturas_historico', valor, 'Exibir miniaturas das opções no histórico da identificação');
      msg = 'Configurações salvas com sucesso.';
    } catch {
      erro = 'Não foi possível salvar as configurações.';
    }
  }

  const exibirMiniaturas = await configuracaoAtiva(sql, 'exibir_miniaturas_historico', true);

  return html(cabecalho('Configurações - Admin', [
    '../assets/css/ui-base.css?v=20260527',
    '../assets/css/admin-admins.css?v=20260527',
    '../assets/css/admin-responsive.css?v=20260601',
  ]) + `
<body>
${menuLateral('configuracoes.php')}

  <div class="main">
    <div class="topbar">
      <h1>Configurações</h1>
    </div>
    <div class="content">
      ${alertas(msg, erro)}

      <div class="card">
        <div class="card-header">
          <h3>Chave dicotômica</h3>
        </div>
        <div class="card-body">
          <form method="POST">
            <div class="settings-option">
              <label for="exibir_miniaturas_historico" class="settings-label">
                <input
                  type="checkbox"
                  id="exibir_miniaturas_historico"
                  name="exibir_miniaturas_historico"
                  value="1"
                  ${exibirMiniaturas ? 'checked' : ''}
                >
                <span>
                  <strong>Exibir miniaturas no histórico da identificação</strong>
                  <small>Quando ativado, cada escolha feita na chave mostra uma miniatura da opção selecionada. O padrão do sistema é ativado.</small>
                </span>
              </label>
            </div>

            <div class="form-actions">
              <button type="submit" class="btn-primary">Salvar configurações</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
${SCRIPT_LAYOUT}
</body>

</html>
`);
}
