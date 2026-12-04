set -eu
install -d -m 755 /var/www/interactmap-acme
cat > /etc/nginx/sites-available/interactmap <<'HTTP'
server {
    listen 80;
    server_name interactmap.duckdns.org;
    location ^~ /.well-known/acme-challenge/ { root /var/www/interactmap-acme; }
    location / { return 503; }
}
HTTP
if [ ! -e /etc/nginx/sites-enabled/interactmap ]; then ln -s /etc/nginx/sites-available/interactmap /etc/nginx/sites-enabled/interactmap; fi
nginx -t
systemctl reload nginx
certbot certonly --webroot -w /var/www/interactmap-acme -d interactmap.duckdns.org --cert-name interactmap.duckdns.org --non-interactive --agree-tos --register-unsafely-without-email
cp /opt/interactmap/current/ops/interactmap.nginx.conf /etc/nginx/sites-available/interactmap
nginx -t
systemctl reload nginx
