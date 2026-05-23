---
description: First-time local setup for the TechDays lab. Installs dependencies, copies .dev.vars, starts both workers locally.
---

You are setting up the TechDays lab on the developer's local machine for the first time. Follow these steps in order, asking for confirmation between major phases.

1. Verify prerequisites: bun, wrangler, docker. If anything's missing, suggest the install command but don't run it.
2. Run `bun install` at the repo root.
3. If `apps/backend/.dev.vars` doesn't exist, copy from `.dev.vars.example` and prompt for the `ANTHROPIC_API_KEY` value.
4. Run `bash scripts/dev.sh` to start both workers. Tell the user the URLs:
   - Frontend: http://localhost:8788
   - Backend: http://localhost:8787
   - Standalone lab: http://localhost:8787/ (click "Launch my lab")
5. After the workers start, verify by running `curl http://localhost:8787/health` and reporting the result.

If anything errors, hand off to the lab-troubleshooter agent.
