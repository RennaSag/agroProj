// src/admin/ordens.js (antes admin/ordens.php)

import { linha, linhas, uploadImagem } from '../db.js';
import { basename, campo, h, html, intval, v, vazio } from '../util.js';
import { alertas, cabecalho, menuLateral, SCRIPT_LAYOUT } from './layout.js';

const BOTAO_LIMPAR = id => `<button type="button" id="imgPreviewClear" class="btn-del" style="position:absolute; top:16px; right:6px; padding:4px; border-radius:50%; min-width:28px; height:28px; display:none; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 2px 4px rgba(0,0,0,0.2);" aria-label="Remover imagem" onclick="document.getElementById('${id}').value=''; document.getElementById('${id}').dispatchEvent(new Event('change'));">&#128465;</button>`;

export { BOTAO_LIMPAR };

export async function ordens({ request, sql, form }) {
  const params = new URL(request.url).searchParams;
  let acao = params.get('acao') ?? 'listar';
  const id = intval(params.get('id'));
  let msg = '';
  let erro = '';

  if (request.method === 'POST') {
    const nome = campo(form, 'nome');
    const descricao = campo(form, 'descricao');
    const caracteristicasRaw = campo(form, 'caracteristicas');
    const exemplos = campo(form, 'exemplos');
    const importancia = campo(form, 'importancia_agricola');
    const ativo = form.has('ativo');
    const ordemExibicao = intval(form.get('ordem_exibicao'));

    // Converte características (uma por linha) em JSON, como o json_encode do PHP
    const caractArr = caracteristicasRaw.split('\n').map(s => s.trim()).filter(s => s !== '' && s !== '0');
    const caracteristicas = JSON.stringify(caractArr).replace(/\//g, '\\/');

    let imagem = form.get('imagem_atual') ?? '';
    const upload = await uploadImagem(sql, form.get('imagem'), 'ordem');
    if (typeof upload === 'string') imagem = upload;
    else if (upload && upload.error) erro = upload.error;

    if (!erro) {
      const formAcao = form.get('form_acao');
      if (formAcao === 'novo') {
        await sql.query(
          'INSERT INTO ordens (nome,descricao,caracteristicas,exemplos,importancia_agricola,imagem,ativo,ordem_exibicao) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [nome, descricao, caracteristicas, exemplos, importancia, imagem, ativo, ordemExibicao],
        );
        msg = 'Ordem cadastrada com sucesso!';
        acao = 'listar';
      } else if (formAcao === 'editar') {
        const pid = intval(form.get('id'));
        await sql.query(
          'UPDATE ordens SET nome=$1,descricao=$2,caracteristicas=$3,exemplos=$4,importancia_agricola=$5,imagem=$6,ativo=$7,ordem_exibicao=$8 WHERE id=$9',
          [nome, descricao, caracteristicas, exemplos, importancia, imagem, ativo, ordemExibicao, pid],
        );
        msg = 'Ordem atualizada com sucesso!';
        acao = 'listar';
      }
    }
  }

  if (acao === 'deletar' && id) {
    await sql.query('DELETE FROM ordens WHERE id=$1', [id]);
    msg = 'Ordem excluída.';
    acao = 'listar';
  }

  let ordemEdit = null;
  if (acao === 'editar' && id) {
    ordemEdit = await linha(sql, 'SELECT * FROM ordens WHERE id=$1', [id]);
    if (!ordemEdit) acao = 'listar';
  }

  let conteudo = '';
  if (acao === 'listar') {
    const todas = await linhas(sql, 'SELECT * FROM ordens ORDER BY ordem_exibicao,id');
    conteudo = `
        <div class="card">
          <div class="card-header">
            <h3>Todas as Ordens</h3>
          </div>
          <table>
            <thead>
              <tr>
                <th>Img</th>
                <th>Nome</th>
                <th>Ordem</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>${todas.map(o => `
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
                  <td>${v(o.ordem_exibicao)}</td>
                  <td><span class="${o.ativo ? 'badge-ativo' : 'badge-inativo'}">${o.ativo ? 'Ativo' : 'Inativo'}</span></td>
                  <td><div class="admin-table-actions">
                    <a href="?acao=editar&id=${o.id}" class="btn-sm btn-edit">Editar</a>
                    <a href="?acao=deletar&id=${o.id}" class="btn-sm btn-del" onclick="return confirm('Excluir esta ordem e todas suas famílias/chaves?')">Excluir</a>
                  </div></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
`;
  } else if (acao === 'novo' || acao === 'editar') {
    const e = ordemEdit || {};
    let caractTxt = '';
    if (!vazio(e.caracteristicas)) {
      try {
        const arr = JSON.parse(e.caracteristicas);
        if (Array.isArray(arr)) caractTxt = arr.join('\n');
      } catch { /* mantém vazio, como o json_decode inválido do PHP */ }
    }
    const temImagem = !vazio(e.imagem);
    const ativo = e.ativo ?? true;

    conteudo = `
        <div class="card">
          <div class="card-header">
            <h3>${acao === 'novo' ? 'Nova Ordem' : 'Editar: ' + h(e.nome ?? '')}</h3>
          </div>
          <div class="card-body">
            <form method="POST" enctype="multipart/form-data">
              <input type="hidden" name="form_acao" value="${h(acao)}">
              ${acao === 'editar' ? `<input type="hidden" name="id" value="${v(e.id)}"><input type="hidden" name="imagem_atual" value="${h(e.imagem ?? '')}">` : ''}

              <div class="form-row">
                <div class="form-group">
                  <label>Nome</label>
                  <input type="text" name="nome" class="form-control" required value="${h(e.nome ?? '')}" placeholder="Ex: Hemiptera-Auchenorrhyncha">
                </div>
                <div class="form-group">
                  <label>Ordem de Exibição</label>
                  <input type="number" name="ordem_exibicao" class="form-control" value="${v(e.ordem_exibicao ?? 0)}" min="0">
                </div>
              </div>

              <div class="form-group">
                <label>Descrição Geral</label>
                <textarea name="descricao" class="form-control">${h(e.descricao ?? '')}</textarea>
              </div>

              <div class="form-group">
                <label>Características (uma por linha)</label>
                <textarea name="caracteristicas" class="form-control" placeholder="Peças bucais picadoras-sugadoras&#10;Antenas curtas e setáceas&#10;...">${h(caractTxt)}</textarea>
                <p class="hint">Cada linha vira um item na lista de características.</p>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label>Exemplos</label>
                  <input type="text" name="exemplos" class="form-control" value="${h(e.exemplos ?? '')}" placeholder="Cigarras, cigarrinhas">
                </div>
                <div class="form-group" style="display:flex;align-items:flex-end;padding-bottom:2px">
                  <label style="display:flex;align-items:center;gap:10px;text-transform:none;letter-spacing:0;font-size:0.92rem;cursor:pointer">
                    <input type="checkbox" name="ativo" ${ativo ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--verde)">
                    Ordem ativa (visível no site)
                  </label>
                </div>
              </div>

              <div class="form-group">
                <label>Importância Agrícola</label>
                <textarea name="importancia_agricola" class="form-control">${h(e.importancia_agricola ?? '')}</textarea>
              </div>

              <div class="form-group">
                <label class="lbl">Imagem</label>
                <div class="custom-file-input-wrapper" style="position: relative; display: flex; align-items: center; border: 1.5px solid var(--verde-borda); border-radius: 9px; padding: 5px 14px 5px 5px; background: #fff;">
                  <label for="imagem" class="btn-secondary" style="margin:0; padding: 6px 14px; border-radius: 6px; font-size: 0.85rem; cursor: pointer; text-transform: none;">Escolher imagem</label>
                  <span id="imagemName" style="margin-left: 12px; font-size: 0.95rem; color: var(--texto-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;">Nenhum arquivo escolhido</span>
                  <input type="file" id="imagem" name="imagem" accept="image/*" onchange="previewImg(this); const hasFiles = this.files.length > 0; document.getElementById('imagemName').textContent = hasFiles ? this.files[0].name : 'Nenhum arquivo escolhido';" style="position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0;">
                </div>
                <p class="hint">JPG, PNG ou WebP - máx 5MB. ${temImagem ? 'Imagem atual: <em>' + h(basename(e.imagem)) + '</em>' : ''}</p>
                ${temImagem ? `
                  <div style="position:relative; width:max-content;">
                    <img id="imgPreview" src="../${h(e.imagem)}" data-original-src="../${h(e.imagem)}" class="img-preview" style="display:block;max-width:180px;border-radius:10px;margin-top:10px" alt="Pré-visualização da imagem atual">
                    ${BOTAO_LIMPAR('imagem')}
                  </div>` : `
                  <div id="imgPreviewEmpty" class="upload-empty">Sem imagem cadastrada. Selecione um arquivo para visualizar antes de salvar.</div>
                  <div style="position:relative; width:max-content;">
                    <img id="imgPreview" class="img-preview" hidden style="display:none;max-width:180px;border-radius:10px;margin-top:10px" alt="Pré-visualização da nova imagem">
                    ${BOTAO_LIMPAR('imagem')}
                  </div>`}
              </div>

              <div class="form-actions">
                <button type="submit" class="btn-primary">Salvar</button>
                <a href="ordens.php" class="btn-secondary">Cancelar</a>
              </div>
            </form>
          </div>
        </div>
`;
  }

  return html(cabecalho('Admin - Ordens', [
    '../assets/css/ui-base.css?v=20260527',
    '../assets/css/admin-ordens.css?v=20260527',
    '../assets/css/admin-responsive.css?v=20260527',
  ]) + `
<body>
${menuLateral('ordens.php')}

  <div class="main">
    <div class="topbar">
      <h1>Ordens/Subordens</h1>
      ${acao === 'listar'
        ? '<a href="?acao=novo" class="btn-primary">Nova Ordem</a>'
        : '<a href="ordens.php" class="btn-secondary">Voltar à Lista</a>'}
    </div>
    <div class="content">
      ${alertas(msg, erro)}
${conteudo}
    </div>
  </div>
  <script>
    function previewImg(input) {
      const prev = document.getElementById('imgPreview') || document.querySelector('.img-preview');
      if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = e => {
          prev.src = e.target.result;
          prev.hidden = false;
          prev.style.display = 'block';
          const empty = document.getElementById('imgPreviewEmpty');
          if (empty) empty.hidden = true;
          const clearBtn = document.getElementById('imgPreviewClear');
          if (clearBtn) { clearBtn.style.display = 'flex'; clearBtn.hidden = false; }
        };
        reader.readAsDataURL(input.files[0]);
      } else {
        const clearBtn = document.getElementById('imgPreviewClear');
        if (clearBtn) { clearBtn.style.display = 'none'; }
        const origSrc = prev.getAttribute('data-original-src');
        if (origSrc) {
           prev.src = origSrc;
           prev.hidden = false;
           prev.style.display = 'block';
        } else {
           prev.hidden = true;
           prev.style.display = 'none';
           prev.removeAttribute('src');
           const empty = document.getElementById('imgPreviewEmpty');
           if (empty) empty.hidden = false;
        }
      }
    }
  </script>
${SCRIPT_LAYOUT}
</body>

</html>
`);
}
