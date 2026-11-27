#!/bin/sh
set -eu
python manage.py migrate --noinput
exec /usr/bin/supervisord -n -c /app/supervisord.conf
