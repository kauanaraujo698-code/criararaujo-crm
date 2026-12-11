#!/usr/bin/env bash
# Instala o servidor do WhatsApp (WAHA) para o Criar Araújo CRM numa VM Debian/Ubuntu
# (ex.: Google Cloud e2-micro grátis). Roda como root. Pode rodar de novo sem problema.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# 1) Memória extra (a e2-micro tem 1 GB)
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# 2) Docker
if ! command -v docker >/dev/null; then
  apt-get update -y && apt-get install -y docker.io openssl curl
  systemctl enable --now docker
fi

# 3) Chave de acesso (gerada uma vez e guardada só nesta máquina)
mkdir -p /opt/waha/sessions /opt/waha/caddy
[ -s /opt/waha/key ] || openssl rand -hex 24 > /opt/waha/key
chmod 600 /opt/waha/key
KEY=$(cat /opt/waha/key)

# 4) Endereço com HTTPS automático (sslip.io aponta o nome para o IP desta máquina)
IP=$(curl -fs -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip || curl -fs https://api.ipify.org)
HOST="$(echo "$IP" | tr . -).sslip.io"
cat > /opt/waha/caddy/Caddyfile <<EOF
$HOST {
  reverse_proxy waha:3000
}
EOF

docker network inspect crm >/dev/null 2>&1 || docker network create crm >/dev/null
docker rm -f waha caddy >/dev/null 2>&1 || true

docker run -d --name waha --network crm --restart always \
  -v /opt/waha/sessions:/app/.sessions \
  -e WAHA_API_KEY="$KEY" \
  -e WHATSAPP_DEFAULT_ENGINE=NOWEB \
  -e WHATSAPP_RESTART_ALL_SESSIONS=True \
  -e WAHA_DASHBOARD_ENABLED=false \
  -e WHATSAPP_SWAGGER_ENABLED=false \
  -e WAHA_DASHBOARD_USERNAME=admin \
  -e WAHA_DASHBOARD_PASSWORD="$(openssl rand -hex 16)" \
  -e WAHA_PUBLIC_URL="https://$HOST" \
  -e TZ=America/Sao_Paulo \
  devlikeapro/waha:latest >/dev/null

docker run -d --name caddy --network crm --restart always -p 80:80 -p 443:443 \
  -v /opt/waha/caddy/Caddyfile:/etc/caddy/Caddyfile -v /opt/waha/caddy/data:/data \
  caddy:2-alpine >/dev/null

echo
echo "================ PRONTO ================"
echo "Cole estes dois segredos no Supabase (Edge Functions > Secrets):"
echo
echo "  WAHA_URL      = https://$HOST"
echo "  WAHA_API_KEY  = $KEY"
echo
echo "Depois abra a aba WhatsApp do CRM e clique em Conectar."
echo "========================================"
