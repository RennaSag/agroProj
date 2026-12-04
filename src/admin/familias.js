// src/admin/familias.js (antes admin/familias.php)

import {
  adicionarFamiliaExemploImagem, coluna, garantirTabelas, getFamiliaExemploImagens, linha, linhas,
  removerArquivoUpload, removerFamiliaExemploImagem, uploadImagem,
} from '../db.js';
import { limparCacheImagem } from '../imagens.js';
import { basename, campo, cortar, h, html, intval, v, vazio } from '../util.js';
import { alertas, cabecalho, menuLateral, SCRIPT_LAYOUT } from './layout.js';
import { BOTAO_LIMPAR } from './ordens.js';

// Envia as imagens de exemplo; devolve a mensagem de erro ou ''
async function salvarExemploImagensFamilia(sql, familiaId, arquivos) {
  for (const arquivo of arquivos) {
    if (!arquivo || typeof arquivo === 'string' || !arquivo.name) continue;
    const upload = await uploadImagem(sql, arquivo, 'familia_exemplo');
    if (typeof upload === 'string') {
      await adicionarFamiliaExemploImagem(sql, familiaId, upload);
    } else if (upload && upload.error) {
      return upload.error;
    }
  }
  return '';
}

export async function familias({ request, sql, form }) {
  await garantirTabelas(sql);
  const params = new URL(request.url).searchParams;
  const limparCache = limparCacheImagem(request);
  let acao = params.get('acao') ?? 'listar';
  let id = intval(params.get('id'));
  const filtroOrdem = intval(params.get('ordem_id'));
  let msg = '';
  let erro = '';

  const ordens = await linhas(sql, 'SELECT id, nome FROM ordens WHERE ativo = TRUE ORDER BY ordem_exibicao, id');

  if (request.method === 'POST') {
    const nome = campo(form, 'nome');
    const ordemId = intval(form.get('ordem_id'));
    const descricao = campo(form, 'descricao');
    const exemplos = campo(form, 'exemplos');
    const ativo = form.has('ativo');

    let imagem = form.get('imagem_atual') ?? '';
    const upload = await uploadImagem(sql, form.get('imagem'), 'familia');
    if (typeof upload === 'string') imagem = upload;
    else if (upload && upload.error) erro = upload.error;

    if (!erro) {
      const formAcao = form.get('form_acao');
      const exemploArquivos = form.getAll('exemplo_imagens[]');
      if (formAcao === 'novo') {
        const familiaId = await coluna(sql,
          'INSERT INTO familias (ordem_id,nome,descricao,exemplos,imagem,ativo) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
          [ordemId, nome, descricao, exemplos, imagem, ativo]);
        erro = await salvarExemploImagensFamilia(sql, familiaId, exemploArquivos);
        if (!erro) {
          msg = 'Família cadastrada!';
          acao = 'listar';
        } else {
          id = familiaId;
          acao = 'editar';
        }
      } else if (formAcao === 'editar') {
        const pid = intval(form.get('id'));
        await sql.query('UPDATE familias SET ordem_id=$1,nome=$2,descricao=$3,exemplos=$4,imagem=$5,ativo=$6 WHERE id=$7',
          [ordemId, nome, descricao, exemplos, imagem, ativo, pid]);

        for (const imagemId of form.getAll('remover_exemplo_imagens[]')) {
          await removerFamiliaExemploImagem(sql, intval(imagemId), pid, limparCache);
        }

        erro = await salvarExemploImagensFamilia(sql, pid, exemploArquivos);
        if (!erro) {
          msg = 'Família atualizada!';
          acao = 'listar';
        } else {
          id = pid;
          acao = 'editar';
        }
      }
    }
  }

  if (acao === 'deletar' && id) {
    for (const imagemExemplo of await getFamiliaExemploImagens(sql, id)) {
      await removerArquivoUpload(sql, imagemExemplo.imagem, limparCache);
    }
    await sql.query('DELETE FROM familias WHERE id=$1', [id]);
    msg = 'Família excluída.';
    acao = 'listar';
  }

  let familiaEdit = null;
  let familiaExemploImagens = [];
  if (acao === 'editar' && id) {
    familiaEdit = await linha(sql, 'SELECT * FROM familias WHERE id=$1', [id]);
    if (!familiaEdit) acao = 'listar';
    else familiaExemploImagens = await getFamiliaExemploImagens(sql, id);
  }

  let conteudo = '';
  if (acao === 'listar') {
    const lista = await linhas(sql, `
      SELECT f.*, o.nome AS ordem_nome,
             (SELECT COUNT(*) FROM familia_exemplo_imagens fei WHERE fei.familia_id = f.id) AS exemplo_imagens_total
      FROM familias f
      JOIN ordens o ON o.id=f.ordem_id
      ${filtroOrdem ? 'WHERE f.ordem_id=$1' : ''}
      ORDER BY o.ordem_exibicao, f.nome
    `, filtroOrdem ? [filtroOrdem] : []);

    conteudo = `
        <div class="filter-bar">
          <span style="font-size:0.9rem;color:var(--texto-suave)">Filtrar por ordem:</span>
          <select onchange="location.href='familias.php?ordem_id='+this.value">
            <option value="0" ${!filtroOrdem ? 'selected' : ''}>Todas</option>${ordens.map(o => `
              <option value="${o.id}" ${filtroOrdem === o.id ? 'selected' : ''}>${h(o.nome)}</option>`).join('')}
          </select>
          <span style="font-size:0.88rem;color:var(--texto-suave)">${lista.length} famílias</span>
        </div>
        <div class="card">
          <table>
            <thead>
              <tr>
                <th>Imagem</th>
                <th>Nome</th>
                <th>Ordem</th>
                <th>Exemplos</th>
                <th>Imagens de exemplos</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>${lista.map(f => `
                <tr>
                  <td>
                    ${!vazio(f.imagem)
                      ? `<img src="../${h(f.imagem)}" class="thumb" alt="">`
                      : '<div class="missing-thumb" aria-label="Sem imagem"><span aria-hidden="true">▧</span>Sem imagem</div>'}
                  </td>
                  <td>
                    <em>${h(f.nome)}</em>
                    ${vazio(f.imagem) ? '<span class="content-badge">Sem imagem</span>' : ''}
                  </td>
                  <td><span class="tag-ordem">${h(f.ordem_nome)}</span></td>
                  <td style="color:var(--texto-suave);font-size:0.88rem">${h(cortar(f.exemplos ?? '', 50))}</td>
                  <td>
                    <span class="example-count-badge">${intval(f.exemplo_imagens_total)} imagem(ns)</span>
                  </td>
                  <td><div class="admin-table-actions">
                    <a href="?acao=editar&id=${f.id}" class="btn-sm btn-edit">Editar</a>
                    <a href="?acao=deletar&id=${f.id}" class="btn-sm btn-del" onclick="return confirm('Excluir?')">Excluir</a>
                  </div></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
`;
  } else if (acao === 'novo' || acao === 'editar') {
    const e = familiaEdit || {};
    const preOrdem = filtroOrdem || (e.ordem_id ?? 0);
    const temImagem = !vazio(e.imagem);
    const ativo = e.ativo ?? true;

    let exemplosAtuais = '';
    if (acao === 'editar') {
      exemplosAtuais = familiaExemploImagens.length ? `
                    <div class="example-images-current" aria-label="Imagens de exemplos cadastradas">${familiaExemploImagens.map(img => `
                        <label class="example-image-admin-card">
                          <img src="../${h(img.imagem)}" alt="Imagem de exemplo cadastrada">
                          <span>
                            <input type="checkbox" name="remover_exemplo_imagens[]" value="${intval(img.id)}">
                            Remover
                          </span>
                        </label>`).join('')}
                    </div>` : `
                    <div class="upload-empty">Nenhuma imagem de exemplo cadastrada para esta família.</div>`;
    }

    conteudo = `
        <div class="card">
          <div class="card-header">
            <h3>${acao === 'novo' ? 'Nova Família' : 'Editar: ' + h(e.nome ?? '')}</h3>
          </div>
          <div class="card-body">
            <form method="POST" enctype="multipart/form-data">
              <input type="hidden" name="form_acao" value="${h(acao)}">
              ${acao === 'editar' ? `
                <input type="hidden" name="id" value="${v(e.id)}">
                <input type="hidden" name="imagem_atual" value="${h(e.imagem ?? '')}">` : ''}

              <div class="form-row">
                <div class="form-group">
                  <label class="lbl">Ordem</label>
                  <select name="ordem_id" class="form-control" required>
                    <option value="">Selecione.</option>${ordens.map(o => `
                      <option value="${o.id}" ${preOrdem == o.id ? 'selected' : ''}>${h(o.nome)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="lbl">Nome da Família</label>
                  <input type="text" name="nome" class="form-control" required value="${h(e.nome ?? '')}" placeholder="Ex: Cicadidae">
                </div>
              </div>

              <div class="form-group">
                <label class="lbl">Descrição</label>
                <textarea name="descricao" class="form-control">${h(e.descricao ?? '')}</textarea>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label class="lbl">Exemplos</label>
                  <input type="text" name="exemplos" class="form-control" value="${h(e.exemplos ?? '')}" placeholder="Cigarras, cigarrinhas">
                </div>
                <div class="form-group" style="display:flex;align-items:flex-end;padding-bottom:2px">
                  <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.92rem">
                    <input type="checkbox" name="ativo" ${ativo ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--verde)">
                    Família ativa
                  </label>
                </div>
              </div>

              <div class="form-group example-images-field">
                <label class="lbl">Imagens de exemplos</label>
                <div class="custom-file-input-wrapper" style="position: relative; display: flex; align-items: center; border: 1.5px solid var(--verde-borda); border-radius: 9px; padding: 5px 14px 5px 5px; background: #fff;">
                  <label for="exemploImagens" class="btn-secondary" style="margin:0; padding: 6px 14px; border-radius: 6px; font-size: 0.85rem; cursor: pointer; text-transform: none;">Escolher imagens</label>
                  <span id="exemploImagensName" style="margin-left: 12px; font-size: 0.95rem; color: var(--texto-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;">Nenhum arquivo escolhido</span>
                  <input type="file" id="exemploImagens" name="exemplo_imagens[]" accept="image/*" multiple style="position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0;" onchange="const hasFiles = this.files.length > 0; document.getElementById('exemploImagensName').textContent = hasFiles ? (this.files.length === 1 ? this.files[0].name : this.files.length + ' arquivos selecionados') : 'Nenhum arquivo escolhido';">
                </div>
                <p class="hint">Envie uma ou mais imagens para ilustrar os exemplos da família. JPG, PNG ou WebP - máx 5MB por arquivo.</p>
                <div id="exampleImagesPreview" class="example-images-preview" hidden></div>
${exemplosAtuais}
              </div>

              <div class="form-group">
                <label class="lbl">Imagem</label>
                <div class="custom-file-input-wrapper" style="position: relative; display: flex; align-items: center; border: 1.5px solid var(--verde-borda); border-radius: 9px; padding: 5px 14px 5px 5px; background: #fff;">
                  <label for="imagemPrincipal" class="btn-secondary" style="margin:0; padding: 6px 14px; border-radius: 6px; font-size: 0.85rem; cursor: pointer; text-transform: none;">Escolher imagem</label>
                  <span id="imagemPrincipalName" style="margin-left: 12px; font-size: 0.95rem; color: var(--texto-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;">Nenhum arquivo escolhido</span>
                  <input type="file" id="imagemPrincipal" name="imagem" accept="image/*" onchange="previewImg(this); const hasFiles = this.files.length > 0; document.getElementById('imagemPrincipalName').textContent = hasFiles ? this.files[0].name : 'Nenhum arquivo escolhido';" style="position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0;">
                </div>
                <p class="hint">JPG, PNG ou WebP - máx 5MB${temImagem ? '. Atual: <em>' + h(basename(e.imagem)) + '</em>' : ''}</p>
                ${temImagem ? `
                  <div style="position:relative; width:max-content;">
                    <img id="imgPreview" src="../${h(e.imagem)}" data-original-src="../${h(e.imagem)}" class="img-preview" style="display:block;max-width:180px;border-radius:10px;margin-top:10px" alt="Pré-visualização da imagem atual">
                    ${BOTAO_LIMPAR('imagemPrincipal')}
                  </div>` : `
                  <div id="imgPreviewEmpty" class="upload-empty">Sem imagem cadastrada. Selecione um arquivo para visualizar antes de salvar.</div>
                  <div style="position:relative; width:max-content;">
                    <img id="imgPreview" class="img-preview" hidden style="display:none;max-width:180px;border-radius:10px;margin-top:10px" alt="Pré-visualização da nova imagem">
                    ${BOTAO_LIMPAR('imagemPrincipal')}
                  </div>`}
              </div>

              <div class="form-actions">
                <button type="submit" class="btn-primary">Salvar</button>
                <a href="familias.php" class="btn-secondary">Cancelar</a>
              </div>
            </form>
          </div>
        </div>
`;
  }

  return html(cabecalho('Famílias', [
    '../assets/css/ui-base.css?v=20260527',
    '../assets/css/admin-familias.css?v=20260601',
    '../assets/css/admin-responsive.css?v=20260601',
  ]) + `
<body>
${menuLateral('familias.php')}

  <div class="main">
    <div class="topbar">
      <h1>Famílias</h1>
      ${acao === 'listar'
        ? `<a href="?acao=novo${filtroOrdem ? '&ordem_id=' + filtroOrdem : ''}" class="btn-primary">+ Nova Família</a>`
        : '<a href="familias.php" class="btn-secondary">Voltar à Lista</a>'}
    </div>
    <div class="content">
      ${alertas(msg, erro)}
${conteudo}
    </div>
  </div>
  <script>
    function previewImg(input) {
      const prev = document.getElementById('imgPreview');
      if (!prev) return;
      if (input.files && input.files[0]) {
        const r = new FileReader();
        r.onload = e => {
          prev.src = e.target.result;
          prev.hidden = false;
          prev.style.display = 'block';
          const empty = document.getElementById('imgPreviewEmpty');
          if (empty) empty.hidden = true;
          const clearBtn = document.getElementById('imgPreviewClear');
          if (clearBtn) { clearBtn.style.display = 'flex'; clearBtn.hidden = false; }
        };
        r.readAsDataURL(input.files[0]);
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

    const exemploInput = document.getElementById('exemploImagens');
    const exemploPreview = document.getElementById('exampleImagesPreview');
    if (exemploInput && exemploPreview) {
      exemploInput.addEventListener('change', () => {
        exemploPreview.innerHTML = '';
        const files = Array.from(exemploInput.files || []).filter(file => file.type.startsWith('image/'));

        if (!files.length) {
          exemploPreview.hidden = true;
          return;
        }

        files.forEach(file => {
          const item = document.createElement('div');
          item.className = 'example-image-preview-item';

          const img = document.createElement('img');
          img.alt = \`Pré-visualização de \${file.name}\`;

          const caption = document.createElement('span');
          caption.textContent = file.name;

          const reader = new FileReader();
          reader.addEventListener('load', event => {
            img.src = event.target.result;
          });
          reader.readAsDataURL(file);

          item.append(img, caption);
          exemploPreview.appendChild(item);
        });

        exemploPreview.hidden = false;
      });
    }
  </script>
${SCRIPT_LAYOUT}
</body>

</html>
`);
}
