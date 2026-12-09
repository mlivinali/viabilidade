#!/usr/bin/env bash
# Instala ou atualiza o sistema de viabilidade num VPS, isolado de outros sistemas.
# Uso (como root):  ./instalar.sh SUBDOMINIO /caminho/viabilidade.tar.gz [PORTA]
#   viabilidade.tar.gz = `git archive --format=tar.gz -o viabilidade.tar.gz main` do repositório.
# O que ele cria/usa, e nada além disso:
#   usuário de sistema `viab`; pasta /opt/viabilidade (Node próprio, código, .env);
#   banco e usuário Postgres `viab` (no Postgres que já existe; não instala Postgres);
#   serviço systemd `viabilidade`; arquivo Nginx novo `viabilidade.conf`.
# Não edita configuração de outros sites; só recarrega o Nginx se `nginx -t` passar.
set -euo pipefail

SUB="${1:?informe o subdomínio}"
PACOTE="${2:?informe o caminho do pacote .tar.gz}"
PORTA="${3:-3010}"
NODE_VER="v22.12.0"   # LTS; conferir a versão vigente em https://nodejs.org antes de usar
BASE=/opt/viabilidade
AQUI="$(cd "$(dirname "$0")" && pwd)"

[ "$(id -u)" = 0 ] || { echo "Rode como root."; exit 1; }
[ -f "$PACOTE" ] || { echo "Pacote $PACOTE não encontrado."; exit 1; }
command -v nginx >/dev/null || { echo "Nginx não encontrado: pare e veja a alternativa com Caddy no README."; exit 1; }
systemctl is-active --quiet postgresql || { echo "Postgres local não está ativo. Decida antes como hospedar o banco (não instalo nada sozinho)."; exit 1; }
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
chown -R viab:viab "$NOVO"
sudo -u viab env PATH="$BASE/node/bin:/usr/bin:/bin" HOME="$BASE" bash -c "cd '$NOVO' && npm ci --no-audit --no-fund && npm run build"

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
install -m 644 "$AQUI/viabilidade.service" /etc/systemd/system/viabilidade.service
systemctl daemon-reload
systemctl enable --now viabilidade
sleep 3
curl -fsS -o /dev/null -w "API local: HTTP %{http_code} (401 esperado sem login)\n" "http://127.0.0.1:$PORTA/api/estudos" || true

echo "== 6. Nginx (arquivo novo, só deste subdomínio)"
CONF=/etc/nginx/sites-available/viabilidade.conf
sed -e "s/SUBDOMINIO/$SUB/g" -e "s/PORTA/$PORTA/g" "$AQUI/nginx-viabilidade.conf" > "$CONF.novo"
if [ -f "$CONF" ] && grep -q "ssl_certificate" "$CONF"; then
  echo "  Já existe configuração com HTTPS; mantida sem alteração."; rm "$CONF.novo"
else
  mv "$CONF.novo" "$CONF"
  ln -sf "$CONF" /etc/nginx/sites-enabled/viabilidade.conf
fi
if nginx -t; then systemctl reload nginx; echo "  Nginx recarregado."; else
  echo "  nginx -t FALHOU: removendo o site novo, nada foi recarregado."; rm -f /etc/nginx/sites-enabled/viabilidade.conf; exit 1
fi

echo
echo "Pronto. Próximo passo, HTTPS só para este subdomínio:"
echo "  certbot --nginx -d $SUB"
