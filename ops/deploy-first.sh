set -eu
release_dir=/opt/interactmap/releases/ui-20261203
if [ -e "$release_dir" ]; then echo 'Release path already exists; refusing overwrite'; exit 1; fi
getent passwd interactmap >/dev/null || useradd --system --home /var/lib/interactmap --shell /usr/sbin/nologin interactmap
install -d -o interactmap -g interactmap -m 750 /var/lib/interactmap
install -d -m 755 "$release_dir" /var/www/interactmap-acme
 tar -xzf /tmp/interactmap-release.tar.gz -C "$release_dir"
cd "$release_dir"
npm ci --omit=dev --no-fund --no-audit
if ! node --input-type=module -e "import('sharp')" >/dev/null 2>&1; then bash ops/build-sharp-baseline.sh; fi
ln -s "$release_dir" /opt/interactmap/current
cp ops/interactmap.service /etc/systemd/system/interactmap.service
systemctl daemon-reload
systemctl enable --now interactmap
for attempt in $(seq 1 20); do if curl -fsS http://127.0.0.1:3001/api/health; then break; fi; sleep 1; done
curl -fsS http://127.0.0.1:3001/api/health
cat > /etc/nginx/sites-available/interactmap <<'HTTP'
server {
    listen 80;
    server_name interactmap.duckdns.org;
    location ^~ /.well-known/acme-challenge/ { root /var/www/interactmap-acme; }
    location / { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; }
}
HTTP
ln -s /etc/nginx/sites-available/interactmap /etc/nginx/sites-enabled/interactmap
nginx -t
systemctl reload nginx
certbot certonly --webroot -w /var/www/interactmap-acme -d interactmap.duckdns.org --cert-name interactmap.duckdns.org --non-interactive --agree-tos --register-unsafely-without-email
cp ops/interactmap.nginx.conf /etc/nginx/sites-available/interactmap
nginx -t
systemctl reload nginx
systemctl is-active interactmap
curl -fsS https://interactmap.duckdns.org/api/health
