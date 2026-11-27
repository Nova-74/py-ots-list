#!/bin/sh
set -eu
python manage.py migrate --noinput
if [ "${OTS_DEMO:-0}" = "1" ]; then
    python manage.py seed_demo
fi
exec /usr/bin/supervisord -n -c /app/supervisord.conf
