#!/usr/bin/env bash
# Instala ou atualiza o sistema de viabilidade num VPS, isolado de outros sistemas.
# Uso (como root):  ./instalar.sh SUBDOMINIO /caminho/viabilidade.tar.gz [PORTA]
#   viabilidade.tar.gz = `npm run pacote` (app web compilado + servidor num único arquivo; nada é compilado no VPS).
# O que ele cria/usa, e nada além disso:
#   usuário de sistema `viab`; pasta /opt/viabilidade (Node próprio, código, .env);
#   banco e usuário Postgres `viab` (no Postgres que já existe; não instala Postgres);
#   serviço systemd `viabilidade`; um bloco próprio, delimitado por marcadores, no fim do Caddyfile.
# Não altera nenhuma linha existente do Caddyfile: faz cópia de segurança, acrescenta o bloco,
# valida com `caddy validate` e só recarrega se passar (senão restaura a cópia).
# Postgres: se não existir, instala o pacote do Ubuntu (escuta só em localhost).
set -euo pipefail

SUB="${1:?informe o subdomínio}"
PACOTE="${2:?informe o caminho do pacote .tar.gz}"
PORTA="${3:-3010}"
NODE_VER="v22.12.0"   # LTS; conferir a versão vigente em https://nodejs.org antes de usar
BASE=/opt/viabilidade
AQUI="$(cd "$(dirname "$0")" && pwd)"

[ "$(id -u)" = 0 ] || { echo "Rode como root."; exit 1; }
[ -f "$PACOTE" ] || { echo "Pacote $PACOTE não encontrado."; exit 1; }
command -v caddy >/dev/null || { echo "Caddy não encontrado: este script é para o VPS que já usa Caddy."; exit 1; }
if ! systemctl is-active --quiet postgresql; then
  if ss -ltn '( sport = :5432 )' | grep -q 5432; then echo "Algo já escuta na 5432 sem ser o serviço postgresql: verifique antes."; exit 1; fi
  echo "== 0. Instalando Postgres (pacote do Ubuntu, só localhost)"
  apt-get update -q && DEBIAN_FRONTEND=noninteractive apt-get install -y -q postgresql
  systemctl enable --now postgresql
fi
if ss -ltn "( sport = :$PORTA )" | grep -q ":$PORTA" && ! systemctl is-active --quiet viabilidade; then
  echo "Porta $PORTA já está em uso por outro serviço. Escolha outra: ./instalar.sh $SUB $PACOTE 3020"; exit 1
fi

echo "== 1. Usuário e pasta"
id viab >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin viab
install -d -o viab -g viab -m 750 "$BASE"

echo "== 2. Node próprio em $BASE/node (não altera o Node do sistema)"
if [ ! -x "$BASE/node/bin/node" ] || [ "$("$BASE/node/bin/node" -v)" != "$NODE_VER" ]; then
  ARQ="node-$NODE_VER-linux-x64.tar.xz"
  TMP=$(mktemp -d)
  curl -fsSL "https://nodejs.org/dist/$NODE_VER/$ARQ" -o "$TMP/$ARQ"
  curl -fsSL "https://nodejs.org/dist/$NODE_VER/SHASUMS256.txt" -o "$TMP/SHASUMS256.txt"
  (cd "$TMP" && grep " $ARQ\$" SHASUMS256.txt | sha256sum -c -)
  rm -rf "$BASE/node" && mkdir -p "$BASE/node"
  tar -xJf "$TMP/$ARQ" -C "$BASE/node" --strip-components=1
  rm -rf "$TMP"
fi

echo "== 3. Código"
NOVO="$BASE/app.novo"
rm -rf "$NOVO" && mkdir -p "$NOVO" && tar -xzf "$PACOTE" -C "$NOVO"
[ -f "$NOVO/dist/server.mjs" ] && [ -f "$NOVO/dist/web/index.html" ] || { echo "Pacote incompleto (falta dist/server.mjs ou dist/web)."; exit 1; }
chown -R viab:viab "$NOVO"

echo "== 4. Banco (só o banco 'viab'; nenhum outro é tocado)"
if [ ! -f "$BASE/.env" ]; then
  SENHA_DB=$(openssl rand -hex 24)
  sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'viab') THEN
    CREATE ROLE viab LOGIN PASSWORD '$SENHA_DB' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END \$\$;
SQL
  sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='viab'" | grep -q 1 || sudo -u postgres createdb -O viab viab
  sudo -u postgres psql -q -c "REVOKE ALL ON DATABASE viab FROM PUBLIC;"
  SENHA_APP=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)
  umask 077
  cat > "$BASE/.env" <<ENV
DATABASE_URL=postgres://viab:$SENHA_DB@127.0.0.1:5432/viab
APP_SENHA=$SENHA_APP
SESSAO_SEGREDO=$(openssl rand -hex 32)
PORTA=$PORTA
HOST=127.0.0.1
ENV
  chown viab:viab "$BASE/.env"; chmod 600 "$BASE/.env"
  echo ">>> Senha de acesso ao sistema (anote; está só em $BASE/.env): $SENHA_APP"
fi

echo "== 5. Troca de versão e serviço"
systemctl stop viabilidade 2>/dev/null || true
rm -rf "$BASE/app.anterior"; [ -d "$BASE/app" ] && mv "$BASE/app" "$BASE/app.anterior"
mv "$NOVO" "$BASE/app"
install -m 644 "$BASE/app/deploy/viabilidade.service" /etc/systemd/system/viabilidade.service
systemctl daemon-reload
systemctl enable --now viabilidade
sleep 3
curl -fsS -o /dev/null -w "API local: HTTP %{http_code} (401 esperado sem login)\n" "http://127.0.0.1:$PORTA/api/estudos" || true

echo "== 6. Caddy: bloco próprio no fim do Caddyfile"
CF=/etc/caddy/Caddyfile
if grep -q "# >>> viabilidade" "$CF"; then
  echo "  Bloco já existe; sem alteração."
else
  COPIA="$CF.antes-viabilidade-$(date +%Y%m%d-%H%M%S)"
  cp -p "$CF" "$COPIA"
  {
    echo ""
    echo "# >>> viabilidade (sistema de viabilidade; não faz parte do ObraGest)"
    echo "$SUB {"
    echo "    encode gzip zstd"
    echo "    reverse_proxy 127.0.0.1:$PORTA"
    echo "    request_body {"
    echo "        max_size 6MB"
    echo "    }"
    echo "    log {"
    echo "        output file /var/log/caddy/viabilidade.log {"
    echo "            roll_size 20mb"
    echo "            roll_keep 5"
    echo "        }"
    echo "    }"
    echo "}"
    echo "# <<< viabilidade"
  } >> "$CF"
  # O validate roda como root e criaria o log com dono root, que o Caddy (usuário caddy) não consegue abrir.
  install -d -o caddy -g caddy -m 755 /var/log/caddy
  touch /var/log/caddy/viabilidade.log && chown caddy:caddy /var/log/caddy/viabilidade.log
  if caddy validate --config "$CF" --adapter caddyfile; then
    if systemctl reload caddy; then
      echo "  Caddy recarregado. Cópia anterior: $COPIA"
    else
      cp -p "$COPIA" "$CF"; systemctl reload caddy || true
      echo "  reload FALHOU: Caddyfile restaurado."; exit 1
    fi
  else
    cp -p "$COPIA" "$CF"
    echo "  caddy validate FALHOU: Caddyfile restaurado, nada foi recarregado."; exit 1
  fi
fi

echo
echo "Pronto. O Caddy emite o certificado HTTPS sozinho (pode levar 1 minuto)."
echo "Teste: curl -sI https://$SUB/ | head -3"
