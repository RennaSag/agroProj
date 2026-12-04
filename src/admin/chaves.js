// src/admin/chaves.js (antes admin/chaves.php)

import { coluna, linha, linhas, uploadImagem } from '../db.js';
import { basename, campo, cortar, h, html, intval, v, vazio } from '../util.js';
import { alertas, cabecalho, menuLateral, SCRIPT_LAYOUT } from './layout.js';

// $_POST['x'] !== '' ? (int)$_POST['x'] : null
function inteiroOuNulo(form, nome) {
  const valor = form.get(nome);
  return valor !== '' ? intval(valor) : null;
}

function campoImagem(letra, prefixo, imagemAtual) {
  const id = `${prefixo}_imagem`;
  const preview = `${prefixo}OptionPreview`;
  const vazioId = `${prefixo}OptionEmpty`;
  const limpar = `${prefixo}OptionClear`;
  const tem = !vazio(imagemAtual);
  const botao = `<button type="button" id="${limpar}" class="btn-del" style="position:absolute; top:6px; right:6px; padding:4px; border-radius:50%; min-width:28px; height:28px; display:none; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 2px 4px rgba(0,0,0,0.2);" aria-label="Remover imagem" onclick="document.getElementById('${id}').value=''; document.getElementById('${id}').dispatchEvent(new Event('change'));">&#128465;</button>`;

  return `
                <div class="form-group" style="margin-bottom:0">
                  <label class="lbl">Imagem da Opção ${letra}</label>
                  <input type="hidden" name="${prefixo}_imagem_atual" value="${h(imagemAtual ?? '')}">
                  <div class="custom-file-input-wrapper" style="position: relative; display: flex; align-items: center; border: 1.5px solid var(--verde-borda); border-radius: 9px; padding: 5px 14px 5px 5px; background: #fff;">
                    <label for="${id}" class="btn-secondary" style="margin:0; padding: 6px 14px; border-radius: 6px; font-size: 0.85rem; cursor: pointer; text-transform: none;">Escolher imagem</label>
                    <span id="${id}Name" style="margin-left: 12px; font-size: 0.95rem; color: var(--texto-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;">Nenhum arquivo escolhido</span>
                    <input type="file" id="${id}" name="${id}" accept="image/*" data-preview-target="${preview}" data-empty-target="${vazioId}" style="position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0;">
                  </div>
                  <p class="hint">Imagem visual para comparar esta característica. ${tem ? 'Atual: <em>' + h(basename(imagemAtual)) + '</em>' : ''}</p>
                  ${tem ? `
                    <div style="position:relative; width:max-content; margin-top:10px;">
                      <img id="${preview}" src="../${h(imagemAtual)}" data-original-src="../${h(imagemAtual)}" class="option-preview" alt="Pré-visualização da opção ${letra}" style="display:block; margin:0;">
                      ${botao}
                    </div>` : `
                    <div id="${vazioId}" class="upload-empty">Sem imagem cadastrada para a opção ${letra}.</div>
                    <div style="position:relative; width:max-content; margin-top:10px;">
                      <img id="${preview}" class="option-preview" hidden alt="Pré-visualização da opção ${letra}" style="display:none; margin:0;">
                      ${botao}
                    </div>`}
                </div>`;
}

function resultadoCelula(familiaId, familiaNome, levaPasso, imagem, cor) {
  let texto;
  if (familiaId) texto = `<strong style="color:${cor}"><em>${h(familiaNome)}</em></strong>`;
  else if (levaPasso) texto = `Passo ${levaPasso}`;
  else texto = '—';
  return `${texto}
                      ${vazio(imagem) ? '<span class="content-badge">Sem imagem</span>' : ''}`;
}

export async function chaves({ request, sql, form }) {
  const params = new URL(request.url).searchParams;
  let acao = params.get('acao') ?? 'listar';
  let ordemId = intval(params.get('ordem_id'));
  const passoId = intval(params.get('passo_id'));
  let msg = '';
  let erro = '';

  const ordens = await linhas(sql, 'SELECT id, nome FROM ordens WHERE ativo=TRUE ORDER BY ordem_exibicao, id');

  if (request.method === 'POST') {
    const oid = intval(form.get('ordem_id'));
    const pergunta = campo(form, 'pergunta');
    const passoNum = intval(form.get('passo_numero'));
    const simTexto = campo(form, 'opcao_sim_texto');
    const naoTexto = campo(form, 'opcao_nao_texto');
    let simImagem = form.get('sim_imagem_atual') ?? '';
    let naoImagem = form.get('nao_imagem_atual') ?? '';
    const simPasso = inteiroOuNulo(form, 'sim_leva_passo');
    const naoPasso = inteiroOuNulo(form, 'nao_leva_passo');
    const simFam = inteiroOuNulo(form, 'sim_resultado_familia_id');
    const naoFam = inteiroOuNulo(form, 'nao_resultado_familia_id');

    let upload = await uploadImagem(sql, form.get('sim_imagem'), 'chave_sim');
    if (typeof upload === 'string') simImagem = upload;
    else if (upload && upload.error) erro = upload.error;

    if (!erro) {
      upload = await uploadImagem(sql, form.get('nao_imagem'), 'chave_nao');
      if (typeof upload === 'string') naoImagem = upload;
      else if (upload && upload.error) erro = upload.error;
    }

    const formAcao = form.get('form_acao');
    if (!erro && formAcao === 'novo_passo') {
      await sql.query(
        'INSERT INTO chave_passos (ordem_id,passo_numero,pergunta,opcao_sim_texto,sim_imagem,opcao_nao_texto,nao_imagem,sim_leva_passo,nao_leva_passo,sim_resultado_familia_id,nao_resultado_familia_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [oid, passoNum, pergunta, simTexto, simImagem, naoTexto, naoImagem, simPasso, naoPasso, simFam, naoFam],
      );
      msg = 'Passo adicionado!';
    } else if (!erro && formAcao === 'editar_passo') {
      const pid = intval(form.get('passo_id'));
      await sql.query(
        'UPDATE chave_passos SET passo_numero=$1,pergunta=$2,opcao_sim_texto=$3,sim_imagem=$4,opcao_nao_texto=$5,nao_imagem=$6,sim_leva_passo=$7,nao_leva_passo=$8,sim_resultado_familia_id=$9,nao_resultado_familia_id=$10 WHERE id=$11',
        [passoNum, pergunta, simTexto, simImagem, naoTexto, naoImagem, simPasso, naoPasso, simFam, naoFam, pid],
      );
      msg = 'Passo atualizado!';
    }
    if (!erro) acao = 'listar';
  }

  if (acao === 'del_passo' && passoId) {
    await sql.query('DELETE FROM chave_passos WHERE id=$1', [passoId]);
    msg = 'Passo excluído.';
    acao = 'listar';
  }

  let passoEdit = null;
  if (acao === 'editar' && passoId) {
    passoEdit = await linha(sql, 'SELECT * FROM chave_passos WHERE id=$1', [passoId]);
    if (passoEdit) ordemId = passoEdit.ordem_id;
  }

  let passos = [];
  let familias = [];
  if (ordemId) {
    [passos, familias] = await Promise.all([
      linhas(sql, `
        SELECT cp.*,
               fs.nome AS sim_fam_nome, fn.nome AS nao_fam_nome
        FROM chave_passos cp
        LEFT JOIN familias fs ON fs.id = cp.sim_resultado_familia_id
        LEFT JOIN familias fn ON fn.id = cp.nao_resultado_familia_id
        WHERE cp.ordem_id = $1
        ORDER BY cp.passo_numero
      `, [ordemId]),
      linhas(sql, 'SELECT id, nome FROM familias WHERE ordem_id=$1 AND ativo=TRUE ORDER BY nome', [ordemId]),
    ]);
  }
  const proxPasso = passos.length ? Math.max(...passos.map(p => p.passo_numero)) + 1 : 1;

  let blocoOrdem = '';
  if (ordemId) {
    const oNome = await coluna(sql, 'SELECT nome FROM ordens WHERE id=$1', [ordemId]);
    const editando = acao === 'editar' && passoEdit;
    const pe = passoEdit || {};

    const tabela = passos.length ? `
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Pergunta</th>
                  <th>SIM</th>
                  <th>NÃO</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>${passos.map(p => `
                  <tr>
                    <td><span class="passo-num">${v(p.passo_numero)}</span></td>
                    <td style="max-width:300px">${h(cortar(p.pergunta, 80))}</td>
                    <td style="font-size:0.85rem">
                      ${resultadoCelula(p.sim_resultado_familia_id, p.sim_fam_nome, p.sim_leva_passo, p.sim_imagem, 'var(--verde)')}
                    </td>
                    <td style="font-size:0.85rem">
                      ${resultadoCelula(p.nao_resultado_familia_id, p.nao_fam_nome, p.nao_leva_passo, p.nao_imagem, '#c0392b')}
                    </td>
                    <td><div class="admin-table-actions">
                      <a href="?acao=editar&passo_id=${p.id}&ordem_id=${ordemId}" class="btn-sm btn-edit">Editar</a>
                      <a href="?acao=del_passo&passo_id=${p.id}&ordem_id=${ordemId}" class="btn-sm btn-del" onclick="return confirm('Excluir este passo?')">Excluir</a>
                    </div></td>
                  </tr>`).join('')}
              </tbody>
            </table>` : `
            <div style="padding:32px;text-align:center;color:var(--texto-suave)">Nenhum passo cadastrado para esta ordem.</div>`;

    const opcoesFamilia = selecionada => familias.map(f => `
                        <option value="${f.id}" ${(selecionada ?? 0) == f.id ? 'selected' : ''}>${h(f.nome)}</option>`).join('');

    blocoOrdem = `
        <div class="card">
          <div class="card-header">
            <h3>Passos da Chave: <em>${h(oNome === false ? '' : oNome)}</em></h3>
            <span style="font-size:0.85rem;color:var(--texto-suave)">${passos.length} passos cadastrados</span>
          </div>${tabela}
        </div>

        <div class="card">
          <div class="card-header">
            <h3>${editando ? 'Editar Passo ' + v(passoEdit.passo_numero) : 'Adicionar Novo Passo'}</h3>
          </div>
          <div class="card-body">
            <form method="POST" enctype="multipart/form-data">
              <input type="hidden" name="form_acao" value="${editando ? 'editar_passo' : 'novo_passo'}">
              <input type="hidden" name="ordem_id" value="${ordemId}">
              ${editando ? `<input type="hidden" name="passo_id" value="${v(passoEdit.id)}">` : ''}

              <div class="form-row" style="margin-bottom:20px">
                <div class="form-group" style="margin-bottom:0">
                  <label class="lbl">Número do Passo</label>
                  <input type="number" name="passo_numero" class="form-control" required min="1" value="${v(pe.passo_numero ?? proxPasso)}">
                  <p class="hint">Passos são exibidos em ordem crescente.</p>
                </div>
              </div>

              <div class="form-group">
                <label class="lbl">Pergunta Dicotômica</label>
                <textarea name="pergunta" class="form-control" required placeholder="Ex: Inseto de tamanho grande (>2cm) com órgão estridulador nos machos?">${h(pe.pergunta ?? '')}</textarea>
              </div>

              <div class="divider"></div>
              <div class="section-label">Resposta SIM</div>
              <div class="form-row" style="margin-bottom:20px">
                <div class="form-group" style="margin-bottom:0">
                  <label class="lbl">Texto da opção SIM</label>
                  <input type="text" name="opcao_sim_texto" class="form-control" value="${h(pe.opcao_sim_texto ?? '')}" placeholder="Descrição breve da característica SIM">
                </div>${campoImagem('A', 'sim', pe.sim_imagem)}
              </div>
              <div class="resultado-box" style="margin-bottom:20px">
                <div class="form-row-3">
                  <div class="form-group" style="margin-bottom:0">
                    <label class="lbl">Sim: Próximo passo</label>
                    <input type="number" name="sim_leva_passo" class="form-control" min="1" value="${v(pe.sim_leva_passo)}" placeholder="N° do passo">
                    <p class="hint">Deixe vazio se leva a uma família.</p>
                  </div>
                  <div class="form-group" style="margin-bottom:0;grid-column:span 2">
                    <label class="lbl">SIM: Resultado (família)</label>
                    <select name="sim_resultado_familia_id" class="form-control">
                      <option value="">Não é resultado final</option>${opcoesFamilia(pe.sim_resultado_familia_id)}
                    </select>
                  </div>
                </div>
              </div>

              <div class="divider"></div>
              <div class="section-label" style="color:#c0392b">Resposta NÃO</div>
              <div class="form-row" style="margin-bottom:20px">
                <div class="form-group" style="margin-bottom:0">
                  <label class="lbl">Texto da opção NÃO</label>
                  <input type="text" name="opcao_nao_texto" class="form-control" value="${h(pe.opcao_nao_texto ?? '')}" placeholder="Descrição breve da característica NÃO">
                </div>${campoImagem('B', 'nao', pe.nao_imagem)}
              </div>
              <div class="resultado-box" style="margin-bottom:20px">
                <div class="form-row-3">
                  <div class="form-group" style="margin-bottom:0">
                    <label class="lbl">NÃO: Próximo passo</label>
                    <input type="number" name="nao_leva_passo" class="form-control" min="1" value="${v(pe.nao_leva_passo)}" placeholder="N° do passo">
                  </div>
                  <div class="form-group" style="margin-bottom:0;grid-column:span 2">
                    <label class="lbl">NÃO: Resultado (família)</label>
                    <select name="nao_resultado_familia_id" class="form-control">
                      <option value="">Não é resultado final</option>${opcoesFamilia(pe.nao_resultado_familia_id)}
                    </select>
                  </div>
                </div>
              </div>

              <div class="form-actions">
                <button type="submit" class="btn-primary">Salvar Passo</button>
                ${acao === 'editar' ? `<a href="chaves.php?ordem_id=${ordemId}" class="btn-secondary">Cancelar</a>` : ''}
              </div>
            </form>
          </div>
        </div>
`;
  }

  return html(cabecalho('Chaves Dicotômicas - Admin', [
    '../assets/css/ui-base.css?v=20260527',
    '../assets/css/admin-chaves.css?v=20260527',
    '../assets/css/admin-responsive.css?v=20260527',
  ]) + `
<body>
${menuLateral('chaves.php')}

  <div class="main">
    <div class="topbar">
      <h1>Chaves Dicotômicas</h1>
      ${ordemId ? `<a href="../chave.php?ordem=${ordemId}" target="_blank" rel="noopener" class="btn-secondary">Ver Chave no Site</a>` : ''}
    </div>
    <div class="content">
      ${alertas(msg, erro)}

      <div class="card">
        <div class="card-header">
          <h3>Selecionar Ordem para Editar Chave</h3>
        </div>
        <div class="card-body" style="padding:20px 28px">
          <select class="ordem-select" onchange="location.href='chaves.php?ordem_id='+this.value">
            <option value="0">Selecione uma ordem.</option>${ordens.map(o => `
              <option value="${o.id}" ${ordemId == o.id ? 'selected' : ''}>${h(o.nome)}</option>`).join('')}
          </select>
        </div>
      </div>
${blocoOrdem}
    </div>
  </div>
${SCRIPT_LAYOUT}
</body>

</html>
`);
}
