#!/usr/bin/env bash
# Diagnóstico SOMENTE LEITURA do VPS antes de instalar o sistema de viabilidade.
# Não altera nada. Não imprime conteúdo de arquivos de configuração (podem ter segredos), só nomes.
set -u
echo "== Sistema";      uname -a; cat /etc/os-release 2>/dev/null | grep -E '^(NAME|VERSION)='
echo "== Memória";      free -m
echo "== Disco";        df -h / /var /opt 2>/dev/null
echo "== CPU";          nproc
echo "== Portas em uso (TCP, escuta)"; (ss -ltnp 2>/dev/null || netstat -ltnp 2>/dev/null) | sed 's/users:.*//' 
echo "== Servidores web instalados"
for b in nginx caddy apache2 httpd traefik; do command -v $b >/dev/null && echo "  $b: $(command -v $b)"; done
systemctl is-active nginx caddy apache2 2>/dev/null | paste -sd' ' | sed 's/^/  ativos (nginx caddy apache2): /'
echo "== Nginx: arquivos de site (só nomes)"; ls -1 /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null
echo "== Caddy: Caddyfile existe?"; ls -l /etc/caddy/Caddyfile 2>/dev/null
echo "== Docker"; command -v docker >/dev/null && docker ps --format '  {{.Names}}  {{.Image}}  {{.Ports}}' 2>/dev/null
echo "== Postgres"; command -v psql >/dev/null && psql --version; systemctl is-active postgresql 2>/dev/null | sed 's/^/  serviço postgresql: /'
echo "== Node"; command -v node >/dev/null && node -v
echo "== Certbot"; command -v certbot >/dev/null && certbot --version 2>&1
echo "== Usuário 'viab' já existe?"; id viab 2>/dev/null || echo "  não"
echo "== /opt/viabilidade já existe?"; ls -d /opt/viabilidade 2>/dev/null || echo "  não"
echo "== DNS do subdomínio (visto do servidor)"
getent hosts viabilidade.neocub.com.br || echo "  não resolve"
echo "  IP público deste servidor: $(curl -s --max-time 5 https://api.ipify.org || echo '?')"
echo "== Hosts do Caddyfile (só as linhas de abertura de site)"
grep -nE '^[^#[:space:]].*\{\s*$' /etc/caddy/Caddyfile 2>/dev/null
