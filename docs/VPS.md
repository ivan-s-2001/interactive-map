# VPS deployment

The production host exposes an x86-64 CPU without SSE4.2. Prebuilt Sharp binaries cannot run there. Use libvips 8.18.8 compiled for baseline x86-64 into /opt/interactmap/libvips and compile Sharp against that isolated prefix. Do not downgrade Sharp or replace the system libvips.

The app runs as the interactmap system user with Node.js 24 from /usr/local/bin/node, binds to 127.0.0.1:3001, and stores its database and uploads in /var/lib/interactmap. Nginx serves interactmap.duckdns.org with HTTPS. Service and vhost configurations are in ops/.

Deployment is not complete until TLS, authenticated image uploads, WSS synchronization and persistence after service restart pass scripts/check-deployment.mjs. UI checks use browser viewport dimensions and are not physical-device certification.


## Серверный автодеплой из main

GitHub хранит исходники. Проверки релиза выполняются на VPS, не в GitHub Actions. `interactmap-autodeploy.timer` раз в минуту проверяет `main`. Скрипт `ops/autodeploy.sh` получает точный SHA, создаёт отдельный каталог версии, устанавливает зависимости, проверяет Sharp, запускает audit, тесты последовательно и production-сборку. До успеха этих проверок рабочая версия не меняется.

После проверок создаётся резервная копия базы и изображений, переключается `current`, перезапускается приложение и выполняется HTTP/WebSocket smoke test через HTTPS. Ошибка после переключения возвращает прежний каталог. Неуспешный SHA не собирается бесконечно: нужен новый коммит main или ручной повтор `/usr/local/sbin/interactmap-autodeploy --retry`.

Локальная работа: отдельная ветка `codex/...`, `npm test` и `npm run build`, затем перенос проверенных изменений в `main`. Публикация рабочей ветки сама по себе сервер не обновляет.

Проверка статуса: `systemctl status interactmap-autodeploy.timer`, `journalctl -u interactmap-autodeploy -n 100 --no-pager`, `cat /opt/interactmap/last-success`. Активный SHA также записан в `/opt/interactmap/current/.revision`. Проверки и сборка не требуют секретов GitHub: репозиторий публичный, сервер читает его без ключа записи.

Установка/обновление системных файлов автодеплоя выполняется отдельно: скрипт устанавливается в `/usr/local/sbin/interactmap-autodeploy`, service и timer — в `/etc/systemd/system/`. После изменения unit-файлов нужен `systemctl daemon-reload`. Каталоги неуспешных сборок, прежние версии и резервные копии не удаляются автоматически; контролируйте диск.
