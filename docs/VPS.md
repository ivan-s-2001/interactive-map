# VPS deployment

The production host exposes an x86-64 CPU without SSE4.2. Prebuilt Sharp binaries cannot run there. Use libvips 8.18.8 compiled for baseline x86-64 into /opt/interactmap/libvips and compile Sharp against that isolated prefix. Do not downgrade Sharp or replace the system libvips.

The app runs as the interactmap system user with Node.js 24 from /usr/local/bin/node, binds to 127.0.0.1:3001, and stores its database and uploads in /var/lib/interactmap. Nginx serves interactmap.duckdns.org with HTTPS. Service and vhost configurations are in ops/.

Deployment is not complete until TLS, authenticated image uploads, WSS synchronization and persistence after service restart pass scripts/check-deployment.mjs. UI checks use browser viewport dimensions and are not physical-device certification.
