# OTS List

An English and Polish directory for Open Tibia servers, with TFS and Canary status polling, player history and self-service listings.

## Run

```sh
docker compose up --build --detach --wait
```

Open [localhost:8080](http://localhost:8080). The directory starts empty. Create an account and use **Add a server** with the public TFS or Canary status host and port. The site publishes listings only after a valid status response. If the advertised player capacity is zero, the UI displays it as unlimited.

For a populated preview, set `OTS_DEMO=1` in `.env` or in your shell and run the same Compose command. Demo mode runs in one container with its own SQLite file, 12 fictional listings, and 30 days of sample history. Its status checks use fixtures and publishing is disabled. Set `OTS_DEMO=0` and run the Compose command again to return to the live database.

In a local demo, sign in at `/admin/` as `admin@ots-list.example` with `OTS-List-Demo-Admin!2026` to moderate the demo listings. Set `OTS_DEMO_ADMIN_PASSWORD` in `.env` to override the password or set it to an empty value to disable demo staff access. A production demo requires an explicit password to enable this account.

Replace `frontend/public/brand.svg` to update the logo and favicon together. With Compose, the asset is mounted read-only and a browser reload picks up the change.

The app, web server and poller run in one container. The SQLite database and its WAL live in the `ots-data` volume. Use SQLite's online backup support or stop the container before backing up the volume. Create a staff account with `docker compose exec ots-list python manage.py createsuperuser` and open `/admin/` to delist or block listings.

Set `OTS_PRODUCTION=1`, a unique `OTS_SECRET_KEY` of at least 50 characters, `OTS_ALLOWED_HOSTS`, and an HTTPS `OTS_PUBLIC_URL` in `.env` before exposing the app. Set `OTS_EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend` and the `OTS_SMTP_HOST`, `OTS_SMTP_PORT`, `OTS_SMTP_USER`, `OTS_SMTP_PASSWORD`, `OTS_SMTP_TLS` and `OTS_FROM_EMAIL` settings for password recovery. Local development sends reset mail to the application log. The HTTPS proxy must overwrite `X-Forwarded-Proto` and keep the container port private. When the proxy connects over loopback, configure `OTS_TRUSTED_PROXY` with its actual peer address and have it overwrite `X-Real-IP` for per-IP rate limits. Use an infrastructure egress policy to keep deployment-specific networks and services unreachable from the container.

## Check before a PR

Use Python 3.13 and Node 24. Activate a virtual environment before installing dependencies. On Windows PowerShell, use `.venv\Scripts\python.exe` in place of `python` if the environment is inactive.

```sh
python -m pip install -r backend/requirements-dev.txt
npm ci --prefix frontend
npm exec --prefix frontend -- playwright install chromium
git config core.hooksPath .githooks
python scripts/check.py
python scripts/smoke.py
```

The quality script runs 100% per-file backend and frontend line and branch coverage, checks migrations, builds the frontend and runs Chromium against Django. The frontend tests also check the component boundary and verify table divider colors in Chromium. The smoke script uses a separate Compose volume and validates Docker startup, restart and data persistence.

Run `python scripts/benchmark.py` to measure the directory while the poller checks 1,000 synthetic listings, half of which time out. This makes no external network connections. The local Windows reference run on a Core i9-13900KF measured 6.9 ms p95 for Django directory requests and 129.1 seconds for the polling cycle.

When connecting the repository to GitHub, protect `main`, require the GitHub Actions `quality` check and one approving review, dismiss stale approvals, and disable bypass. Require a current passing `quality` check before reviewing or approving.

The status client follows the [TFS status source](https://github.com/otland/forgottenserver/blob/master/src/protocolstatus.cpp) and [Canary status source](https://github.com/opentibiabr/canary/blob/main/src/server/network/protocol/protocolstatus.cpp). Counts are reported by each server. Search and navigation components adapted from [Rare UI](https://www.rareui.com/). Form and table primitives from [shadcn/ui](https://ui.shadcn.com/).
