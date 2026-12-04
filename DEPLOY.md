# Deploy no Cloudflare

O site roda num **Cloudflare Worker** (plano grátis). O banco e as imagens ficam no **Neon** (PostgreSQL).
As URLs são as mesmas da versão em PHP: `index.php`, `chave.php`, `api.php`, `admin/*.php` e `uploads/insetos/*`.

## Como está organizado

| Caminho | Para que serve |
| --- | --- |
| `src/worker.js` | Recebe cada requisição e chama a página certa |
| `src/api.js` | O antigo `api.php` |
| `src/admin/*.js` | As páginas do painel (antes `admin/*.php`) |
| `src/db.js` | Conexão com o Neon e as funções do antigo `includes/db.php` |
| `src/sessao.js` | Sessão do admin num cookie assinado (substitui a `$_SESSION`) |
| `src/suap.js` | Login pelo SUAP (antes `includes/suap.php`) |
| `src/imagens.js` | Entrega as imagens guardadas no banco |
| `public/` | Arquivos estáticos: `index.html`, `chave.html`, CSS e JS |
| `scripts/importar-imagens.mjs` | Copia as fotos baixadas do Render para o Neon |
| `wrangler.jsonc` | Configuração do Worker |

### Onde ficam as imagens

As imagens ficam na tabela `uploads` do Neon (coluna `dados`, tipo `bytea`), indexadas pelo mesmo caminho de antes
(`uploads/insetos/ordem_6a21....jpg`). Por isso as colunas `imagem`, `sim_imagem` e `nao_imagem` não mudaram.
O Worker devolve cada imagem com cache de 1 ano, porque o nome de cada arquivo é único.

## Primeiro deploy

1. Pegue o **Client ID** e o **Client Secret** do SUAP no Render: painel do serviço → **Environment**
   (`SUAP_CLIENT_ID` e `SUAP_CLIENT_SECRET`).
2. No PowerShell, dentro da pasta do projeto:

   ```powershell
   npm install
   npx wrangler login
   ```

3. Cadastre os segredos (cada comando pede o valor):

   ```powershell
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put SUAP_CLIENT_ID
   npx wrangler secret put SUAP_CLIENT_SECRET
   ```

   - `DATABASE_URL`: a connection string do Neon (a mesma que o site já usa).
   - `SESSION_SECRET`: um texto aleatório longo. Gere com
     `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

4. Publique:

   ```powershell
   npm run deploy
   ```

   O endereço aparece no final, algo como `https://agroproj.<sua-conta>.workers.dev`.

5. **SUAP:** em `https://suap.ifgoiano.edu.br/o/applications/`, abra a aplicação e acrescente o novo Redirect URI:
   `https://agroproj.<sua-conta>.workers.dev/admin/suap_callback.php`.
   Sem isso o SUAP recusa o login. Se usar domínio próprio, cadastre também o callback desse domínio.
   O Worker monta o Redirect URI a partir do endereço acessado. Para fixar um, cadastre o segredo `SUAP_REDIRECT_URI`.

## Trocando o Render pelo Cloudflare

1. Durante a troca, não cadastre nada no painel do Render: fotos enviadas lá não chegam ao Neon.
2. Se alguém enviou fotos no Render depois do download, baixe a pasta de novo e rode
   `npm run importar-imagens -- "C:\caminho\render-uploads"`. O script só importa o que falta e confere
   se toda imagem citada no banco existe.
3. Teste o site novo, inclusive o login pelo SUAP e um upload de foto.
4. Suba este repositório para o GitHub (o Render builda a partir dele).
5. Transforme o serviço do Render num redirecionamento (pasta `render-redireciona/`):
   - **Settings → Build & Deploy**: Dockerfile Path `render-redireciona/Dockerfile` e
     Docker Build Context Directory `render-redireciona`.
   - **Environment**: apague `DB_*` e `SUAP_*` e crie `DESTINO` = endereço do Worker, sem barra no final
     (ex.: `https://agroproj.<sua-conta>.workers.dev`).
   - **Disks**: apague o disco. Não tem volta, mas as fotos já estão no Neon e em `render-uploads`.
   - **Settings → Instance Type**: Free.
   - **Manual Deploy → Deploy latest commit**.
6. Teste: `https://agroproj-plgg.onrender.com/chave.php?ordem=2` deve abrir o mesmo endereço no Worker.
   No plano Free o Render dorme após 15 min sem acesso, então o primeiro redirecionamento pode levar uns 50 s.

## Dia a dia

- `npm run dev`: roda o site em http://localhost:8787 usando o `.dev.vars` (copie de `.dev.vars.example`).
  Atenção: o `.dev.vars` aponta para o banco de produção, então o que você salvar no painel local vai para o site.
- `npm run deploy`: publica.
- Logs em tempo real: `npx wrangler tail`.

## Deploy automático pelo GitHub (opcional)

No painel da Cloudflare: **Workers & Pages → Create → Import a repository**. Use o deploy command
`npx wrangler deploy` e cadastre os mesmos segredos em **Settings → Variables and Secrets**.
