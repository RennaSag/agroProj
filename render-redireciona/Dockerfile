# Container mínimo para o serviço antigo do Render (agroproj-plgg.onrender.com).
# Não roda o site: só responde 301 para o Worker do Cloudflare, mantendo caminho e query
# (ex.: /chave.php?ordem=2 -> https://<worker>/chave.php?ordem=2).
# Configure no Render a variável DESTINO com o endereço do Worker, sem barra no final.
FROM caddy:2.8.4-alpine
# A imagem oficial dá ao binário a capability de abrir portas < 1024. O Render bloqueia
# executáveis com capability ("exec /usr/bin/caddy: operation not permitted").
# A porta usada é a 10000, então a capability não faz falta.
RUN setcap -r /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
