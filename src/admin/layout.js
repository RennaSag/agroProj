// src/admin/layout.js
// Partes de HTML repetidas em todas as páginas do painel.

import { h } from '../util.js';

const FONTES = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700&family=Source+Sans+3:wght@300;400;600&display=swap';

export function cabecalho(titulo, estilos) {
  return `<!DOCTYPE html>
<html lang="pt-BR">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${titulo}</title>
  <link href="${FONTES}" rel="stylesheet">
${estilos.map(href => `  <link rel="stylesheet" href="${href}">`).join('\n')}
</head>
`;
}

const LINKS = [
  ['section', 'Principal'],
  ['index.php', 'Dashboard'],
  ['ordens.php', 'Ordens'],
  ['familias.php', 'Famílias'],
  ['chaves.php', 'Chaves Dicotômicas'],
  ['section', 'Sistema'],
  ['admins.php', 'Administradores'],
  ['configuracoes.php', 'Configurações'],
];

export function menuLateral(ativo, textoSair = 'Sair') {
  const itens = LINKS.map(([href, texto]) => {
    if (href === 'section') return `      <div class="nav-section">${texto}</div>`;
    return `      <a href="${href}"${href === ativo ? ' class="active"' : ''}>${texto}</a>`;
  }).join('\n');

  return `  <nav class="sidebar">
    <div class="sidebar-logo">
      <h2>Entomologia</h2>
      <p>Admin</p>
    </div>
    <div class="nav">
${itens}
      <a href="../index.php" target="_blank" rel="noopener">Ver Site</a>
    </div>
    <div class="sidebar-bottom"><a href="logout.php">${textoSair}</a></div>
  </nav>`;
}

export function alertas(msg, erro) {
  return (msg ? `<div class="alert-success">${h(msg)}</div>` : '') +
    (erro ? `<div class="alert-error">${h(erro)}</div>` : '');
}

export const SCRIPT_LAYOUT = '  <script src="../assets/js/admin-layout.js?v=20260527"></script>';
