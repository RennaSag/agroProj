# Chave Entomológica

Sistema web para classificação de insetos da Classe Insecta, desenvolvido como projeto acadêmico no **IF Goiano**. Permite que alunos identifiquem famílias de insetos por meio de chaves dicotômicas interativas, com painel administrativo completo para gerenciamento do conteúdo.

**[Acesse o sistema](https://agroproj.rennasagcontato.workers.dev/)**

O endereço antigo (`agroproj-plgg.onrender.com`) redireciona para o novo.

---

## Funcionalidades

**Área pública**
- Listagem de ordens em grid de cards com imagem e descrição
- Modal com características, exemplos e importância agrícola de cada ordem
- **Specimen Match**: navegação passo a passo pela chave dicotômica com comparação visual lado a lado entre duas alternativas

**Painel administrativo** *(requer autenticação)*
- Dashboard com contadores gerais
- CRUD completo de ordens, famílias e passos da chave dicotômica
- Upload de imagens para ordens, famílias e alternativas da chave
- Gerenciamento de administradores

---

## Tecnologias

| Camada | Tecnologia |
|--------|-----------|
| Backend | Cloudflare Workers (JavaScript) |
| Banco de dados | PostgreSQL (Neon), incluindo as imagens |
| Frontend | HTML, CSS, JavaScript vanilla |
| Infraestrutura | Cloudflare Workers (plano grátis) |
| Fontes | Playfair Display, Source Sans 3 |

---

## Estrutura do Projeto

```
/
├── src/
│   ├── worker.js               # Ponto de entrada: mantém as URLs antigas (index.php, api.php, admin/*.php)
│   ├── api.js                  # Endpoint JSON público (antigo api.php)
│   ├── db.js                   # Conexão com o Neon e funções auxiliares (antigo includes/db.php)
│   ├── sessao.js               # Sessão do admin em cookie assinado
│   ├── suap.js                 # Cliente OAuth2 do SUAP (antigo includes/suap.php)
│   ├── imagens.js              # Serve uploads/insetos/* a partir do banco
│   ├── util.js                 # Equivalentes de htmlspecialchars, uniqid etc.
│   └── admin/
│       ├── layout.js           # Cabeçalho e menu lateral do painel
│       ├── login.js            # login, logout, check_auth, suap_login, suap_callback
│       ├── painel.js           # Dashboard, administradores e configurações
│       ├── ordens.js           # CRUD de ordens
│       ├── familias.js         # CRUD de famílias
│       └── chaves.js           # CRUD de passos da chave dicotômica
├── public/
│   ├── index.html              # Página principal - listagem de ordens (servida em / e /index.php)
│   ├── chave.html              # Chave dicotômica (servida em /chave.php)
│   ├── 404.html
│   ├── _headers
│   └── assets/                 # CSS e JS
├── scripts/
│   └── importar-imagens.mjs    # Importa as fotos do antigo disco do Render para o Neon
├── database/
│   ├── entomologia_postgresql.sql  # Schema PostgreSQL usado em produção (Neon)
│   └── entomologia_mysql.sql       # Dump original em MySQL/MariaDB (histórico)
├── docs/
├── wrangler.jsonc              # Configuração do Cloudflare Worker
├── DEPLOY.md                   # Passo a passo de deploy
└── .dev.vars.example           # Modelo das variáveis para rodar localmente
```

---

## Como rodar localmente

### Pré-requisitos
- Node.js 20 ou superior

```bash
git clone https://github.com/RennaSag/agroProj.git
cd agroProj
npm install
cp .dev.vars.example .dev.vars
# Preencha as variáveis no .dev.vars
npm run dev
```

O site abre em http://localhost:8787. Deploy: veja o [DEPLOY.md](DEPLOY.md).

---

## Variáveis de Ambiente

Localmente ficam no `.dev.vars`. Em produção são segredos do Worker (`npx wrangler secret put NOME`):

```env
DATABASE_URL=postgresql://usuario:senha@host.neon.tech/neondb?sslmode=require
SESSION_SECRET=
SUAP_CLIENT_ID=
SUAP_CLIENT_SECRET=
SUAP_REDIRECT_URI=
```

`SUAP_BASE_URL` já vem em `wrangler.jsonc` (`https://suap.ifgoiano.edu.br`). `SUAP_CLIENT_ID` e `SUAP_CLIENT_SECRET` vêm de uma aplicação OAuth2 cadastrada em `https://suap.ifgoiano.edu.br/o/applications/` (tipo *Confidential*, grant *Authorization code*). O Redirect URI dessa aplicação deve ser `<URL do site>/admin/suap_callback.php`. Se `SUAP_REDIRECT_URI` ficar vazio, o Worker usa o endereço acessado. `SESSION_SECRET` é qualquer texto aleatório longo, usado para assinar o cookie de sessão.

---

## Banco de Dados

O schema em produção está em `database/entomologia_postgresql.sql` (PostgreSQL/Neon). `database/entomologia_mysql.sql` é o dump original em MySQL/MariaDB, mantido como histórico do projeto. As principais tabelas são:

- **admins** - usuários do painel administrativo
- **ordens** - ordens e subordens de insetos
- **familias** - famílias vinculadas a cada ordem
- **chave_passos** - passos da chave dicotômica com caminhos sim/não e resultados
- **familia_exemplo_imagens** - imagens de exemplo de cada família
- **configuracoes** - opções do sistema (ex.: miniaturas no histórico da chave)
- **uploads** - conteúdo das imagens enviadas, pelo caminho `uploads/insetos/<arquivo>`

---

## Upload de Imagens

- Guardadas na tabela `uploads` do Neon e servidas em `uploads/insetos/<arquivo>`
- Formatos aceitos: JPG, PNG, WebP
- Tamanho máximo: 5 MB

---

## Autenticação

Login via **SUAP OAuth2** (Authorization Code Grant). Ao clicar em "Entrar com SUAP", o usuário é redirecionado para autenticar no SUAP da instituição; o SUAP retorna um `code` que é trocado por um token de acesso, usado para consultar `/api/eu/` e obter o e-mail institucional do usuário. Esse e-mail é conferido contra a tabela `admins` (lista de e-mails autorizados, gerenciada em `admin/admins.php`) — só quem estiver cadastrado lá consegue abrir uma sessão no painel. O Worker protege todas as rotas administrativas, redirecionando para a tela de login caso não autenticado.
