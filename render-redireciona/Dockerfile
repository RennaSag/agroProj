# Container mínimo para o serviço antigo do Render (agroproj-plgg.onrender.com).
# Não roda o site: só responde 301 para o Worker do Cloudflare, mantendo caminho e query
# (ex.: /chave.php?ordem=2 -> https://<worker>/chave.php?ordem=2).
# Configure no Render a variável DESTINO com o endereço do Worker, sem barra no final.
FROM caddy:2.8.4-alpine
COPY Caddyfile /etc/caddy/Caddyfile
