<div align="center">
  <img src="frontend/public/brand.svg" alt="OTS List logo" width="112">

# OTS List

**Find your next Open Tibia world.**

A bilingual, self-hosted server directory with live TFS and Canary status checks, player history, and community analytics.

![Django](https://img.shields.io/badge/Django-Python-092E20?logo=django&logoColor=white) ![React](https://img.shields.io/badge/React-TypeScript-3178C6?logo=react&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-single_container-2496ED?logo=docker&logoColor=white) ![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-555555)

[Features](#features) · [Demo](#demo) · [Getting started](#getting-started) · [Development](#development)

</div>

---

## What it does

OTS List helps players discover Open Tibia servers and gives server owners a place to publish and understand their listings. It checks public TFS and Canary status endpoints, records player counts over time, and brings server, website, and Discord activity into one directory.

The project is designed to run as a single Docker container. The interface is available in English and Polish, and adapts to desktop and mobile screens.

## Preview

![OTS List directory with demo servers, player counts, Discord communities, and search filters](docs/ots-list-preview.png)

## Features

- Search, filter, and sort listings by server details, with live player counts and daily changes.
- View player history and directory-wide charts, including trends and player movement.
- Add and manage listings after a successful server status check; include a website, Discord invite, and formatted description.
- See listing impressions and clicks for the server page, website, and Discord links.
- Start with seeded demo listings and sample history, without contacting live game servers.
- Use dark mode by default, with theme and language preferences saved in the browser.

## Demo

Set `OTS_DEMO=1` in `.env` or in your shell, then run the same Compose command shown below. Demo mode uses a separate SQLite database, 12 fictional listings, and 30 days of sample history. Status checks use fixtures and publishing is disabled.

For the local demo admin, open [`/admin/`](http://localhost:8080/admin/):

- Email: `admin@ots-list.example`
- Local demo password: `OTS-List-Demo-Admin!2026`

Set `OTS_DEMO_ADMIN_PASSWORD` to change the password, or leave it empty to disable demo staff access. Production demo instances require an explicit password to enable this account. Set `OTS_DEMO=0` to return to the live database.

## Getting started

You need Docker with Compose. From the repository root, run:

```sh
docker compose up --build --detach --wait
```

Open [http://localhost:8080](http://localhost:8080), create an account, and add a server using its public TFS or Canary status host and port. The directory publishes a listing only after the server returns a valid status response.

The database lives in the `ots-data` volume. Back it up with SQLite's online backup support or stop the container before copying the volume. Create an administrator with `docker compose exec ots-list python manage.py createsuperuser` and manage listings at `/admin/`.

### Production setup

Before exposing the app, set `OTS_PRODUCTION=1`, a unique `OTS_SECRET_KEY` of at least 50 characters, `OTS_ALLOWED_HOSTS`, and an HTTPS `OTS_PUBLIC_URL` in `.env`. Configure SMTP with `OTS_EMAIL_BACKEND`, `OTS_SMTP_HOST`, `OTS_SMTP_PORT`, `OTS_SMTP_USER`, `OTS_SMTP_PASSWORD`, `OTS_SMTP_TLS`, and `OTS_FROM_EMAIL` for password recovery.

Keep the container port private behind an HTTPS proxy. The proxy must overwrite `X-Forwarded-Proto`; if it connects over loopback, set `OTS_TRUSTED_PROXY` to its peer address and have it overwrite `X-Real-IP`. Apply an infrastructure egress policy that keeps deployment networks and services unreachable from the container.

Replace [`frontend/public/brand.svg`](frontend/public/brand.svg) to update the logo and favicon together. Compose mounts the asset read-only, and a browser reload picks up the change.

## Development

Use Python 3.13 and Node 24. Activate a virtual environment before installing dependencies. In PowerShell, use `.venv\Scripts\python.exe` in place of `python` if the environment is inactive.

```sh
python -m pip install -r backend/requirements-dev.txt
npm ci --prefix frontend
npm exec --prefix frontend -- playwright install chromium
git config core.hooksPath .githooks
python scripts/check.py
python scripts/smoke.py
```

`scripts/check.py` runs backend and frontend tests, checks migrations, builds the frontend, and exercises the app in Chromium. All first-party backend and frontend files require 100% line and branch coverage. A failed `quality` check blocks approval and merge; reviewers require a passing check for the current revision. The smoke script checks Docker startup, restart, and persisted data.

The project keeps the Django application and status poller in [`backend/`](backend/), the Vite application in [`frontend/`](frontend/), and the production container definition in [`compose.yaml`](compose.yaml). The status client is based on the [TFS](https://github.com/otland/forgottenserver/blob/master/src/protocolstatus.cpp) and [Canary](https://github.com/opentibiabr/canary/blob/main/src/server/network/protocol/protocolstatus.cpp) status protocols.

## License

Copyright (C) 2026 Mateusz404. OTS List is licensed under the [GNU Affero General Public License, version 3 or later](LICENSE). The OTS List name and logo identify the official project; the code license does not grant permission to present a modified fork as an official release.

The interface uses shadcn/ui primitives and components adapted from [Rare UI](https://www.rareui.com/components). Third-party components and dependencies retain their respective licenses.
