FROM node:24-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build && find dist/assets -type f \( -name '*.js' -o -name '*.css' \) -exec gzip -k -9 {} +

FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 OTS_DB=/data/otslist.sqlite3 OTS_WEB_ROOT=/app/web
RUN apt-get update && apt-get install --no-install-recommends -y supervisor \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --home-dir /app app \
    && install -d -o app -g app /data /app
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ /app/
COPY --from=frontend /build/dist/ /app/web/
COPY docker/supervisord.conf /app/supervisord.conf
RUN python manage.py collectstatic --noinput && chmod 755 /app/entrypoint.sh
USER app
EXPOSE 8080
CMD ["/app/entrypoint.sh"]
