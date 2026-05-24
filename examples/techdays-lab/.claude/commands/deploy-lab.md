---
description: Deploy the TechDays lab to Cloudflare. Runs verification, asks for explicit confirmation, then deploys both workers.
---

You are deploying the TechDays lab to Cloudflare on the BitBuilder Cloud account (id 5dae265f74e6077ad674a3d855bf9853). Follow these steps strictly in order:

1. Delegate to the techdays-engineer agent.
2. Run `bash scripts/verify.sh` and let it complete the interactive verification. Do NOT skip this step.
3. If verification passes and the user confirms, run `bash scripts/deploy.sh`.
4. After deployment, verify by curling `https://techdays-lab.bitbuilder.workers.dev/health` and reporting the result.
5. If anything errors, hand off to the lab-troubleshooter agent.

Never run `wrangler deploy` directly without the verification script first.
