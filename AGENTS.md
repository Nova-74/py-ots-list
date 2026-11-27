# OTS List development

- Keep the Django application and status poller in `backend/` and the Vite application in `frontend/`. The root Compose file starts the production image.
- Use the same hardened TSQP probe for verification and recurring polls. Network fixtures and resolver mocks belong in tests.
- Run `python scripts/check.py` before opening or updating a pull request. Set `git config core.hooksPath .githooks` when setting up a clone.
- All first-party backend and frontend files require 100% line and branch coverage. Keep the thresholds and run the complete check. A failing `quality` check blocks approval and merge. Reviewers check that `quality` succeeded for the current revision before approving.
- Review desktop and mobile routes when changing the UI. Keep English and Polish translations in sync.
- Compose product views with shadcn/ui and Rare UI. Use the existing semantic UI primitives for HTML landmarks and typography. The component-boundary test checks this rule.
