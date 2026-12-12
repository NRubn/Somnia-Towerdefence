#!/bin/sh
set -e

# Optional: www-data auf die UID/GID des Host-Benutzers umstellen,
# damit data/ auf dem Rechner dem eigenen Benutzer gehört (Standard: 33 wie im Image).
PUID="${PUID:-33}"
PGID="${PGID:-33}"
if [ "$(id -g www-data)" != "$PGID" ]; then groupmod -o -g "$PGID" www-data; fi
if [ "$(id -u www-data)" != "$PUID" ]; then usermod -o -u "$PUID" www-data; fi

# Gemountetes data/-Verzeichnis beschreibbar machen
mkdir -p /var/www/html/data
chown -R www-data:www-data /var/www/html/data
chmod 775 /var/www/html/data

exec docker-php-entrypoint "$@"
