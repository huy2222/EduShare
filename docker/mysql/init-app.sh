#!/bin/sh
# Called only by the MySQL image on first initialization of a local volume.
(
    set -eu
    case "$APP_PASSWORD" in
        ''|*[!A-Za-z0-9_-]*) echo "Use a URL-safe local DB_PASSWORD" >&2; exit 1 ;;
    esac
    MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=socket -uroot <<SQL
CREATE USER 'edushare_app'@'%' IDENTIFIED BY '$APP_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON edushare.* TO 'edushare_app'@'%';
SQL
)
