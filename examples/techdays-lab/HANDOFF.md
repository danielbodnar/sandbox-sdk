# HANDOFF: techdays-lab

A two-worker Cloudflare project for Patterson TechDays. Frontend tutorial site plus standalone OpenCode-in-a-sandbox backend. Local-first, deployable to Cloudflare, runtime-configurable.

This document is the single source of truth. Paste it into Claude Code at the root of an empty `techdays-lab/` directory and the agent has everything it needs to build the project end-to-end.

## Table of contents

| Section | Purpose |
|---|---|
| [Section 1: Product Requirements](#section-1-product-requirements) | What ships, constraints, URL contracts, identity model |
| [Section 2: Architecture](#section-2-architecture) | Repo layout, request flow diagrams, OpenCode config strategy |
| [Section 3: Versions](#section-3-versions-pinned-from-cloudflare-docs) | Every package pinned to Cloudflare's docs example |
| [Section 4: File-by-file implementation](#section-4-file-by-file-implementation) | Dockerfile, wrangler.jsonc, all .ts source, scripts |
| [Section 5: Claude commands and agents](#section-5-claude-commands-and-agents) | Full bodies for `/setup-lab`, `/deploy-lab`, `/techdayslab-agent`, four agents |
| [Section 6: Skill stack](#section-6-skill-stack-cloudflare-compose--skill-installer--aitmpl-compose) | When to use cloudflare-compose, autoskills, aitmpl-compose |
| [Section 7: Deployment runbook](#section-7-deployment-runbook) | Local-first then Cloudflare deploy, run a session |
| [Section 8: Risk register](#section-8-risk-register) | Eight risks with mitigations |
| [Section 9: Build order for Claude Code](#section-9-build-order-for-claude-code) | 17-step checklist when building from scratch |
| [Section 10: Open questions for Daniel](#section-10-open-questions-for-daniel) | Four small decisions still to make |
| [Appendix A: Why these choices](#appendix-a-why-these-choices) | Architectural rationale |
| [Appendix B: What this is NOT](#appendix-b-what-this-handoffmd-is-not) | Set expectations for what the document does not do |

If you are starting a fresh build, jump straight to Section 9. If you are looking up a specific file or version, Section 3 or 4. Everything else, read in order.

---

## Section 1: Product Requirements

### What this is

A 60-minute virtual lab for ~30 Patterson developers, titled "Mastering AI Coding Agents". Each participant gets a private, full-featured AI coding environment (terminal, file editor, MCP servers, skills) running in a Cloudflare Sandbox container. The lab teaches six lessons checkpointed on git branches.

### What ships

Two Cloudflare Workers on the BitBuilder Cloud account:

1. **`techdays`** at `techdays.bitbuilder.workers.dev`: static frontend serving the Hallmark-styled prototype-deck.html. Tutorial content, navigation, optional inline terminal panel.

2. **`techdays-lab`** at `techdays-lab.bitbuilder.workers.dev`: OpenCode sandbox backend. Participants get a full container (Ubuntu, Node 20, Bun, OpenCode CLI, git, etc.) with the OpenCode web UI proxied through the Worker. Provides `/join` to provision a new sandbox and `/lab/:id/` to access the OpenCode environment. Works standalone, no frontend dependency.

### Constraints (non-negotiable)

| Constraint | Implication |
|---|---|
| Local-first development | The lab MUST run on `localhost:8787` (backend) and `localhost:8788` (frontend) without any Cloudflare account. `wrangler dev` builds the Dockerfile and runs the container locally via Docker/Podman/Colima. |
| Backend works standalone | A participant can paste `https://techdays-lab.bitbuilder.workers.dev/lab/<uuid>/` directly into a browser and get a complete OpenCode experience. The frontend is a tutorial wrapper, not a hard dependency. |
| Runtime-configurable OpenCode | Participants choose their own provider/model/agent at runtime. The Worker accepts an optional config payload on `/join` and falls back to a default (Anthropic via egress proxy) if nothing is supplied. In-session, participants use OpenCode's native `/models` and `/agents` commands. |
| Credential isolation | Anthropic API key lives in the Worker as a secret. The Sandbox `outboundByHost` interceptor injects it into outbound HTTPS to `api.anthropic.com`. The container never sees the real key. |
| `crypto.randomUUID()` only | One UUID function across Workers, Bun, and Node 20. No `node:crypto`, no polyfills, no `Math.random()`. |
| Cloudflare-docs-pinned versions | All package versions match what's in Cloudflare's docs `examples/opencode/` directory. Upgrade after the lab is confirmed working, not before. |

### URL contracts

```
Frontend (techdays):
  GET  /                       # lab home, tutorial sections 01-06
  GET  /lesson/:slug           # individual lesson pages (optional)
  GET  /assets/*               # static assets

Backend (techdays-lab):
  GET  /                       # landing page with "Join the Lab" button
  POST /join                   # provisions new sandbox, returns
                               #   { sandboxId, labUrl, frontendLink, expiresAt }
                               #   Optional body: { name?, config? }
  GET  /lab/:id/               # OpenCode web UI (proxied to container :4096)
  GET  /lab/:id/api/*          # OpenCode API routes
  GET  /ws/terminal            # xterm.js WebSocket terminal endpoint
                               #   ?id=<sandboxId>&session=<sessionName>
  GET  /health                 # liveness check
```

### Cross-origin: frontend → backend

The frontend's "Launch your lab" button calls `POST https://techdays-lab.bitbuilder.workers.dev/join` and gets back a `labUrl`. CORS is configured on the backend to allow `https://techdays.bitbuilder.workers.dev` and `http://localhost:8788`.

### Identity (sandbox keying)

Anonymous by default: `crypto.randomUUID()` produces a fresh sandbox per `/join`. Optional named mode via `POST /join { "name": "daniel-bodnar" }` produces a stable sandbox keyed by the chosen name (collisions are the participant's problem, by design). All session lookups use the same `getSandbox(env.Sandbox, id)` pattern.

### Three deployment surfaces

The same code targets three environments:

1. ****Local**** (developer's machine): `wrangler dev` in each apps/* directory; Docker required.
2. ****Container**** (devcontainer / Codespaces / Docker Desktop): `.devcontainer/devcontainer.json` references the same Dockerfile; postCreate runs `wrangler dev`.
3. ****Cloudflare**** (production): `wrangler deploy` from each apps/* directory; routes onto `techdays.bitbuilder.workers.dev` and `techdays-lab.bitbuilder.workers.dev`.

---

## Section 2: Architecture

### Repo layout

```
techdays-lab/
├── apps/
│   ├── frontend/                        # Worker "techdays"
│   │   ├── public/
│   │   │   ├── index.html               # copied from prototype-deck.html
│   │   │   └── assets/
│   │   ├── src/
│   │   │   └── index.ts                 # Worker that serves static assets + /api/join proxy
│   │   ├── wrangler.jsonc
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── backend/                         # Worker "techdays-lab"
│       ├── src/
│       │   ├── index.ts                 # main Worker (routing, OpenCode proxy)
│       │   ├── sandbox.ts               # Sandbox subclass with outboundByHost
│       │   ├── join.ts                  # POST /join handler
│       │   └── opencode-config.ts       # default + runtime config builder
│       ├── public/
│       │   └── landing.html             # standalone landing page (no-frontend mode)
│       ├── Dockerfile
│       ├── wrangler.jsonc
│       ├── package.json
│       ├── tsconfig.json
│       └── .dev.vars.example
├── packages/
│   └── shared/                          # types shared between frontend and backend
│       ├── src/
│       │   ├── types.ts                 # JoinResponse, ConnectionString, etc.
│       │   └── index.ts
│       └── package.json
├── scripts/
│   ├── verify.sh                        # pre-deploy verification (interactive)
│   ├── deploy.sh                        # deploys both workers
│   ├── start.sh                         # provisions a single participant sandbox
│   ├── teardown.sh                      # optional, deletes workers and sandboxes
│   └── dev.sh                           # runs both workers locally in parallel
├── .claude/
│   ├── commands/
│   │   ├── setup-lab.md                 # /setup-lab slash command
│   │   ├── deploy-lab.md                # /deploy-lab slash command
│   │   └── techdayslab-agent.md         # /techdayslab-agent slash command
│   ├── agents/
│   │   ├── techdays-engineer.md         # primary lab engineer
│   │   ├── lab-troubleshooter.md        # wrangler tail + error decode specialist
│   │   ├── opencode-helper.md           # OpenCode runtime + MCP + skills specialist
│   │   └── lesson-author.md             # writing helper, voice-aware
│   ├── workflows/
│   │   └── techdays-lab.yaml            # aitmpl-compose generated workflow
│   └── skills/
│       └── techdays-lab-skills/         # participant-installable skill
│           └── SKILL.md
├── .devcontainer/
│   └── devcontainer.json
├── .github/
│   └── workflows/
│       └── deploy.yml                   # optional CI deploy
├── package.json                         # Bun workspace root
├── tsconfig.base.json
├── biome.json                           # formatter/linter (optional)
├── .gitignore
├── README.md
├── HANDOFF.md                           # this file (mirror)
└── CLAUDE.md                            # Claude Code agent context
```

### Worker: `techdays-lab` (backend), request flow

```
Participant → Worker fetch()
                  │
                  ├─ POST /join
                  │   │
                  │   ├─ sandboxId = crypto.randomUUID() or name from body
                  │   ├─ sandbox = getSandbox(env.Sandbox, sandboxId)
                  │   ├─ sandbox.writeFile('/workspace/.lab-id', sandboxId)  ← warms container
                  │   ├─ store optional config in sandbox env vars
                  │   └─ return { sandboxId, labUrl, frontendLink, expiresAt }
                  │
                  ├─ GET /lab/:id/*
                  │   │
                  │   ├─ sandbox = getSandbox(env.Sandbox, id)
                  │   ├─ server = await createOpencodeServer(sandbox, {
                  │   │     config: getConfigFor(id, env),
                  │   │     directory: '/home/user/workspace'
                  │   │   })
                  │   └─ return proxyToOpencode(request, sandbox, server)
                  │
                  ├─ GET /ws/terminal?id=<sid>&session=<name>
                  │   │
                  │   ├─ if (request.headers.get('Upgrade') !== 'websocket') → 426
                  │   ├─ sandbox = getSandbox(env.Sandbox, id)
                  │   ├─ if (session) await sandbox.getSession(session).terminal(req)
                  │   └─ else            sandbox.terminal(request, { cols, rows })
                  │
                  └─ GET / and GET /health → static landing page / 200 OK

Container outbound (intercepted by Worker):
  api.anthropic.com → outboundByHost['api.anthropic.com'](req, env) →
    inject env.ANTHROPIC_API_KEY → fetch(upstream)
```

### Default OpenCode config (runtime-overridable)

```typescript
// apps/backend/src/opencode-config.ts
import type { Config } from '@opencode-ai/sdk/v2';

const PROXY_INJECTED_API_KEY = 'proxy-injected';
const ANTHROPIC_PROXY_BASE_URL = 'https://api.anthropic.com/v1';

export function defaultConfig(): Config {
  return {
    provider: {
      anthropic: {
        options: {
          apiKey: PROXY_INJECTED_API_KEY,
          baseURL: ANTHROPIC_PROXY_BASE_URL
        }
      }
    }
  };
}

export function buildConfig(
  participantConfig?: Partial<Config>
): Config {
  if (!participantConfig) return defaultConfig();
  // Shallow merge: participant config takes precedence
  return {
    ...defaultConfig(),
    ...participantConfig,
    provider: {
      ...defaultConfig().provider,
      ...participantConfig.provider
    }
  };
}
```

The `/join` endpoint accepts an optional `config` field. If supplied, the Worker stores it in the sandbox's env vars (`OPENCODE_RUNTIME_CONFIG=...`) and the next `createOpencodeServer` call merges it with the default. In-session, the participant uses OpenCode's `/models` command to switch.

### Worker: `techdays` (frontend), what it does

Tiny worker that serves static assets (the Hallmark prototype) plus one API helper:

- `GET /*` → static asset (prototype-deck.html, CSS, fonts)
- `POST /api/join` → proxies to `https://techdays-lab.bitbuilder.workers.dev/join` (avoids CORS preflight when running locally; in production CORS is fine, but the proxy is kept for cleanliness)

The frontend embeds a "Launch your lab" button that calls `/api/join` (relative URL, so it works locally and in production without env config), gets back a `labUrl`, and either:
1. Opens it in a new tab (default), or
2. Embeds it in an iframe alongside the tutorial (opt-in via checkbox)

### Inline terminal in the frontend (Hallmark prototype's existing panel)

The existing prototype-deck.html has a Zellij-style terminal panel at the bottom. We swap the in-browser `just-bash` for `@cloudflare/sandbox/xterm`'s `SandboxAddon` pointed at `wss://techdays-lab.bitbuilder.workers.dev/ws/terminal?id=<sandboxId>`. The `sandboxId` comes from `localStorage` (set after `/join`).

The fallback graceful-degrade: if no `sandboxId` in localStorage, show an "I don't have a lab yet, provision one" CTA. The terminal panel stays useful even without an active sandbox.

---

## Section 3: Versions (pinned from Cloudflare docs)

| Package | Version | Source |
|---|---|---|
| Docker base image | `cloudflare/sandbox:0.10.2-opencode` | `docker.io/cloudflare/sandbox` Docker Hub, matches npm `@cloudflare/sandbox@0.10.2` |
| `@cloudflare/sandbox` | workspace `*` (resolves to latest npm) | matches Cloudflare docs example |
| `@opencode-ai/sdk` | `^1.1.40` | matches Cloudflare docs example |
| `wrangler` | `^4.76.0` | matches Cloudflare docs example |
| `typescript` | `^5.9.3` | matches Cloudflare docs example |
| `@types/node` | `^24.10.1` | matches Cloudflare docs example |
| `compatibility_date` | `"2026-04-22"` | matches Cloudflare docs example |
| `compatibility_flags` | `["nodejs_compat"]` | matches Cloudflare docs example |

Frontend versions for xterm.js (when wiring up the terminal panel):

| Package | Version | Notes |
|---|---|---|
| `@xterm/xterm` | `^5.5.0` | Cloudflare docs example pins to v5; v6 may work but unverified. |
| `@xterm/addon-fit` | `^0.10.0` | |

Do not upgrade any of the above until the lab is confirmed working end-to-end.

---

## Section 4: File-by-file implementation

### `apps/backend/Dockerfile`

```dockerfile
FROM docker.io/cloudflare/sandbox:0.10.2-opencode

# Add tools used in the lab lessons that aren't in the base image
RUN apt-get update && apt-get install -y --no-install-recommends \
      tree fzf ripgrep just \
 && rm -rf /var/lib/apt/lists/*

# mise for pinned tool versions per-project
RUN curl https://mise.run | sh \
 && ln -s /root/.local/bin/mise /usr/local/bin/mise

# Workspace seed
WORKDIR /home/user/workspace
RUN git config --global init.defaultBranch main \
 && git config --global user.email lab@techdays.local \
 && git config --global user.name "Lab Participant" \
 && git init

# Expose OpenCode server port (read by createOpencodeServer)
EXPOSE 4096
```

Notes:
- Base image already includes Node 20, Bun, OpenCode CLI, git, jq, curl. Do not reinstall.
- Claude Code is intentionally NOT installed by default, participants choose their CLI at runtime via the OpenCode `/models` command, including continuing to use OpenCode itself.

### `apps/backend/wrangler.jsonc`

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "techdays-lab",
  "main": "src/index.ts",
  "compatibility_date": "2026-04-22",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },

  "vars": {
    "FRONTEND_URL": "https://techdays.bitbuilder.workers.dev",
    "BACKEND_URL": "https://techdays-lab.bitbuilder.workers.dev"
  },

  "containers": [
    {
      "class_name": "Sandbox",
      "image": "./Dockerfile",
      "instance_type": "basic"
    }
  ],

  "durable_objects": {
    "bindings": [{ "class_name": "Sandbox", "name": "Sandbox" }]
  },

  "migrations": [
    { "tag": "v1", "new_sqlite_classes": ["Sandbox"] }
  ]
}
```

Secrets (set via `wrangler secret put`):

```
ANTHROPIC_API_KEY  # required for default provider
CLOUDFLARE_AI_GATEWAY_TOKEN  # optional, if using AI Gateway
CLOUDFLARE_GATEWAY_ID  # optional
CLOUDFLARE_ACCOUNT_ID  # optional, defaults to 5dae265f74e6077ad674a3d855bf9853
```

### `apps/backend/src/sandbox.ts`

```typescript
import { Sandbox as BaseSandbox, ContainerProxy } from '@cloudflare/sandbox';

export { ContainerProxy };

export class Sandbox extends BaseSandbox<Env> {
  interceptHttps = true;
}

// Egress interception: inject Anthropic key when the container talks
// to api.anthropic.com. The real key never enters the container.
Sandbox.outboundByHost = {
  'api.anthropic.com': async (request: Request, env: Env) => {
    if (!env.ANTHROPIC_API_KEY) {
      return new Response('ANTHROPIC_API_KEY not configured', { status: 500 });
    }
    const headers = new Headers(request.headers);
    headers.set('x-api-key', env.ANTHROPIC_API_KEY);
    headers.delete('authorization');

    const url = new URL(request.url);
    const target = `https://api.anthropic.com${url.pathname}${url.search}`;

    return fetch(target, {
      method: request.method,
      headers,
      body:
        request.method === 'GET' || request.method === 'HEAD'
          ? undefined
          : request.body
    });
  }
};
```

### `apps/backend/src/join.ts`

```typescript
import type { JoinResponse, JoinRequest } from '@techdays-lab/shared';
import { getSandbox } from '@cloudflare/sandbox';
import { corsHeaders } from './cors';

const DEFAULT_TTL_HOURS = 4;

export async function handleJoin(
  request: Request,
  env: Env
): Promise<Response> {
  let body: JoinRequest = {};
  try {
    body = (await request.json()) as JoinRequest;
  } catch {
    // Empty body is fine; use defaults
  }

  // crypto.randomUUID() works identically in Workers, Bun, and Node 20+.
  // The base Sandbox image (Ubuntu 22.04 + Node 20) provides it on globalThis.
  const sandboxId = body.name?.trim() || crypto.randomUUID();

  const sandbox = getSandbox(env.Sandbox, sandboxId);

  // Warm the container by writing a marker file.
  await sandbox.writeFile('/home/user/workspace/.lab-id', sandboxId);

  // Store the participant's runtime config (if any) for createOpencodeServer.
  if (body.config) {
    await sandbox.writeFile(
      '/home/user/workspace/.opencode-runtime-config.json',
      JSON.stringify(body.config)
    );
  }

  const expiresAt = new Date(
    Date.now() + DEFAULT_TTL_HOURS * 60 * 60 * 1000
  ).toISOString();

  const response: JoinResponse = {
    sandboxId,
    labUrl: `${env.BACKEND_URL}/lab/${sandboxId}/`,
    frontendLink: `${env.FRONTEND_URL}/?lab=${sandboxId}`,
    expiresAt,
    instructions:
      'Open labUrl directly for the full OpenCode environment, ' +
      'or frontendLink for the lab tutorial wrapper.'
  };

  return Response.json(response, { headers: corsHeaders(request, env) });
}
```

### `apps/backend/src/index.ts`

```typescript
import { getSandbox } from '@cloudflare/sandbox';
import { createOpencodeServer, proxyToOpencode } from '@cloudflare/sandbox/opencode';
import { Sandbox, ContainerProxy } from './sandbox';
import { handleJoin } from './join';
import { buildConfig } from './opencode-config';
import { corsHeaders, handlePreflight } from './cors';

export { Sandbox, ContainerProxy };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return handlePreflight(request, env);

    if (url.pathname === '/health') {
      return new Response('ok', { status: 200 });
    }

    if (request.method === 'POST' && url.pathname === '/join') {
      return handleJoin(request, env);
    }

    // WebSocket terminal endpoint
    if (url.pathname === '/ws/terminal') {
      const sandboxId = url.searchParams.get('id');
      const sessionName = url.searchParams.get('session');
      if (!sandboxId) return new Response('missing ?id', { status: 400 });
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('expected websocket', { status: 426 });
      }
      const sandbox = getSandbox(env.Sandbox, sandboxId);
      if (sessionName) {
        const session = await sandbox.getSession(sessionName);
        return session.terminal(request);
      }
      return sandbox.terminal(request, { cols: 120, rows: 30 });
    }

    // OpenCode UI proxy: /lab/:id/...
    const labMatch = url.pathname.match(/^\/lab\/([^/]+)(\/.*)?$/);
    if (labMatch) {
      const sandboxId = labMatch[1];
      const sandbox = getSandbox(env.Sandbox, sandboxId);

      // Load participant's runtime config (if any) and merge with default.
      let runtimeConfig;
      try {
        const stored = await sandbox.readFile(
          '/home/user/workspace/.opencode-runtime-config.json'
        );
        runtimeConfig = JSON.parse(stored);
      } catch {
        // No runtime override; use default
      }

      const server = await createOpencodeServer(sandbox, {
        directory: '/home/user/workspace',
        config: buildConfig(runtimeConfig)
      });
      return proxyToOpencode(request, sandbox, server);
    }

    // Landing page (standalone mode, no frontend involved)
    if (url.pathname === '/') {
      return new Response(LANDING_HTML, {
        headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    }

    return new Response('not found', { status: 404 });
  }
} satisfies ExportedHandler<Env>;

const LANDING_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TechDays Lab</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 640px; margin: 4rem auto; padding: 0 1.5rem; color: #1a1a1a; }
    h1 { font-weight: 500; }
    button { font-size: 1rem; padding: 0.75rem 1.5rem; border-radius: 4px; border: none; background: #2bbf4e; color: white; cursor: pointer; }
    code { background: #f5f5f5; padding: 0.1rem 0.3rem; border-radius: 3px; font-size: 0.9em; }
  </style>
</head>
<body>
  <h1>TechDays Lab</h1>
  <p>You're at the standalone lab backend. Click below to provision your own sandbox container with OpenCode pre-installed.</p>
  <button id="join">Launch my lab</button>
  <p id="status" style="margin-top: 1.5rem; color: #666;"></p>
  <script>
    document.getElementById('join').addEventListener('click', async () => {
      const status = document.getElementById('status');
      status.textContent = 'Provisioning...';
      try {
        const res = await fetch('/join', { method: 'POST' });
        if (!res.ok) throw new Error(res.statusText);
        const { labUrl } = await res.json();
        status.innerHTML = 'Ready. Redirecting to <code>' + labUrl + '</code>...';
        window.location.href = labUrl;
      } catch (e) {
        status.textContent = 'Failed: ' + e.message;
      }
    });
  </script>
</body>
</html>`;
```

### `apps/backend/src/opencode-config.ts`

(see Section 2 above)

### `apps/backend/src/cors.ts`

```typescript
export function corsHeaders(request: Request, env: Env): HeadersInit {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = [
    env.FRONTEND_URL,
    'http://localhost:8788',
    'http://localhost:5173'
  ];
  const allowOrigin = allowed.includes(origin) ? origin : env.FRONTEND_URL;
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}

export function handlePreflight(request: Request, env: Env): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request, env)
  });
}
```

### `apps/backend/package.json`

```json
{
  "name": "@techdays-lab/backend",
  "version": "1.0.0",
  "type": "module",
  "private": true,
  "scripts": {
    "deploy": "wrangler deploy",
    "dev": "wrangler dev",
    "start": "wrangler dev",
    "types": "wrangler types --strict-vars=false",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@opencode-ai/sdk": "^1.1.40",
    "@techdays-lab/shared": "workspace:*"
  },
  "devDependencies": {
    "@cloudflare/sandbox": "*",
    "@types/node": "^24.10.1",
    "typescript": "^5.9.3",
    "wrangler": "^4.76.0"
  }
}
```

### `apps/backend/.dev.vars.example`

```
ANTHROPIC_API_KEY=<your-key-here>

# Optional: route via Cloudflare AI Gateway instead of direct Anthropic
# CLOUDFLARE_ACCOUNT_ID=5dae265f74e6077ad674a3d855bf9853
# CLOUDFLARE_GATEWAY_ID=
# CLOUDFLARE_AI_GATEWAY_TOKEN=
```

### `apps/backend/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "esnext",
    "lib": ["esnext"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "types": ["@types/node", "./worker-configuration.d.ts"],
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["worker-configuration.d.ts", "src/**/*.ts"]
}
```

### `apps/frontend/wrangler.jsonc`

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "techdays",
  "main": "src/index.ts",
  "compatibility_date": "2026-04-22",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },

  "vars": {
    "BACKEND_URL": "https://techdays-lab.bitbuilder.workers.dev"
  },

  "assets": {
    "directory": "./public/",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application"
  }
}
```

### `apps/frontend/src/index.ts`

```typescript
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Proxy /api/join to the backend (avoids cross-origin in some clients,
    // and centralizes the URL so the frontend never has to know the backend host).
    if (request.method === 'POST' && url.pathname === '/api/join') {
      const body = await request.text();
      return fetch(`${env.BACKEND_URL}/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body
      });
    }

    // Everything else is a static asset.
    return env.ASSETS.fetch(request);
  }
} satisfies ExportedHandler<Env>;
```

### `apps/frontend/public/index.html`

This is the existing `prototype-deck.html` (Hallmark Workbench prototype, dark-default, dual scroll/deck mode), with three modifications:

1. **The just-bash terminal substrate is swapped for `SandboxAddon` from `@cloudflare/sandbox/xterm`.** The xterm.js renderer, Zellij chrome, and panel state machine all stay. The connection target changes from "in-browser bash" to `wss://<backend>/ws/terminal?id=<sandboxId>`.

2. **A "Launch your lab" button is added near the top of the page.** When clicked, it `POST`s to `/api/join`, stores the returned `sandboxId` in localStorage, and either opens the `labUrl` in a new tab or embeds it in an iframe.

3. **A `sandboxId` localStorage check on page load.** If present, the terminal panel auto-connects. If not, it shows a "Launch your lab to enable the terminal" CTA.

The visual design (Workbench layout, Quiet theme, IBM Plex fonts) stays exactly as it is. The Hallmark discipline holds.

### `apps/frontend/package.json`

```json
{
  "name": "@techdays-lab/frontend",
  "version": "1.0.0",
  "type": "module",
  "private": true,
  "scripts": {
    "deploy": "wrangler deploy",
    "dev": "wrangler dev",
    "start": "wrangler dev",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@xterm/xterm": "^5.5.0",
    "@xterm/addon-fit": "^0.10.0",
    "@cloudflare/sandbox": "*",
    "@techdays-lab/shared": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.9.3",
    "wrangler": "^4.76.0"
  }
}
```

### `packages/shared/src/types.ts`

```typescript
import type { Config } from '@opencode-ai/sdk/v2';

export interface JoinRequest {
  /** Optional human-readable name. If supplied, sandbox is keyed by name
   *  and persists across calls. If omitted, a fresh UUID is generated. */
  name?: string;
  /** Optional OpenCode runtime config. Participants can supply their own
   *  provider/model/agent configuration. Merged with the default config. */
  config?: Partial<Config>;
}

export interface JoinResponse {
  sandboxId: string;
  labUrl: string;
  frontendLink: string;
  expiresAt: string;
  instructions: string;
}
```

### `package.json` (workspace root)

```json
{
  "name": "techdays-lab",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "dev": "bash scripts/dev.sh",
    "deploy": "bash scripts/deploy.sh",
    "verify": "bash scripts/verify.sh",
    "typecheck": "bun run --filter '*' typecheck",
    "start:lab": "bash scripts/start.sh"
  },
  "devDependencies": {
    "typescript": "^5.9.3"
  },
  "packageManager": "bun@1.2.0"
}
```

### `scripts/verify.sh` (pre-deployment verification)

```bash
#!/usr/bin/env bash
# Interactive pre-deployment verification.
# Confirms account, subdomain, worker names, secrets, then waits for explicit y.
set -euo pipefail

cd "$(dirname "$0")/.."

bold() { printf "\033[1m%s\033[0m\n" "$1"; }
note() { printf "  %s\n" "$1"; }
ask()  { printf "\033[36m? %s\033[0m " "$1"; read -r REPLY; }

bold "TechDays Lab  # pre-deployment verification"
echo

# 1. Wrangler installed?
if ! command -v wrangler >/dev/null; then
  note "wrangler not found. Install: npm install -g wrangler"
  exit 1
fi
note "wrangler: $(wrangler --version | head -1)"

# 2. Authenticated?
if ! wrangler whoami 2>&1 | grep -q "@"; then
  note "Not authenticated. Run: wrangler login"
  exit 1
fi
ACCOUNT_INFO=$(wrangler whoami 2>&1)
echo "$ACCOUNT_INFO" | grep -E "(Account|email)" | sed 's/^/  /'

# 3. Confirm account
EXPECTED_ACCOUNT="5dae265f74e6077ad674a3d855bf9853"
if ! echo "$ACCOUNT_INFO" | grep -q "$EXPECTED_ACCOUNT"; then
  note "WARNING: expected account ID $EXPECTED_ACCOUNT (BitBuilder Cloud)"
  ask "Continue with the currently authenticated account? [y/N]"
  [[ "$REPLY" =~ ^[Yy]$ ]] || exit 1
fi

# 4. Worker names
echo
bold "Workers to deploy"
note "Frontend:  techdays         → techdays.bitbuilder.workers.dev"
note "Backend:   techdays-lab     → techdays-lab.bitbuilder.workers.dev"

# 5. Required secrets on backend
echo
bold "Backend secrets"
SECRETS=$(cd apps/backend && wrangler secret list 2>/dev/null || echo "")
if echo "$SECRETS" | grep -q "ANTHROPIC_API_KEY"; then
  note "ANTHROPIC_API_KEY: set ✓"
else
  note "ANTHROPIC_API_KEY: NOT SET"
  ask "Set it now? [y/N]"
  if [[ "$REPLY" =~ ^[Yy]$ ]]; then
    cd apps/backend && wrangler secret put ANTHROPIC_API_KEY && cd ../..
  fi
fi

# 6. Confirmation
echo
bold "Ready to deploy. Plan:"
note "1. cd apps/backend && wrangler deploy"
note "2. cd apps/frontend && wrangler deploy"
note "3. Open https://techdays-lab.bitbuilder.workers.dev/health to verify"
echo
ask "Proceed? [y/N]"
[[ "$REPLY" =~ ^[Yy]$ ]] || { note "Aborted."; exit 0; }

bold "Verification complete. Run: bash scripts/deploy.sh"
```

### `scripts/deploy.sh`

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "→ Deploying backend (techdays-lab)..."
(cd apps/backend && wrangler deploy)

echo
echo "→ Deploying frontend (techdays)..."
(cd apps/frontend && wrangler deploy)

echo
echo "✓ Deployed."
echo "  Frontend: https://techdays.bitbuilder.workers.dev"
echo "  Backend:  https://techdays-lab.bitbuilder.workers.dev"
echo
echo "Test the backend with:"
echo "  curl -X POST https://techdays-lab.bitbuilder.workers.dev/join"
```

### `scripts/start.sh`

```bash
#!/usr/bin/env bash
# Provision a single participant sandbox and print the lab URL.
set -euo pipefail

BACKEND="${LAB_BACKEND:-https://techdays-lab.bitbuilder.workers.dev}"
NAME="${1:-}"

if [ -n "$NAME" ]; then
  RESPONSE=$(curl -fsSL -X POST "$BACKEND/join" -H "content-type: application/json" -d "{\"name\":\"$NAME\"}")
else
  RESPONSE=$(curl -fsSL -X POST "$BACKEND/join")
fi

LAB_URL=$(echo "$RESPONSE" | sed -n 's/.*"labUrl":"\([^"]*\)".*/\1/p')
SANDBOX_ID=$(echo "$RESPONSE" | sed -n 's/.*"sandboxId":"\([^"]*\)".*/\1/p')

echo
echo "  Lab URL:    $LAB_URL"
echo "  Sandbox ID: $SANDBOX_ID"
echo

if command -v pbcopy >/dev/null; then
  echo -n "$LAB_URL" | pbcopy && echo "  (copied to clipboard)"
elif command -v wl-copy >/dev/null; then
  echo -n "$LAB_URL" | wl-copy && echo "  (copied to clipboard)"
elif command -v xclip >/dev/null; then
  echo -n "$LAB_URL" | xclip -selection clipboard && echo "  (copied to clipboard)"
fi
```

### `scripts/dev.sh`

```bash
#!/usr/bin/env bash
# Run both workers locally in parallel.
set -euo pipefail
cd "$(dirname "$0")/.."

# Verify .dev.vars exists for backend
if [ ! -f apps/backend/.dev.vars ]; then
  echo "Creating apps/backend/.dev.vars from .dev.vars.example..."
  cp apps/backend/.dev.vars.example apps/backend/.dev.vars
  echo "Edit it and add your ANTHROPIC_API_KEY, then re-run."
  exit 1
fi

trap 'kill 0' EXIT

(cd apps/backend  && wrangler dev --port 8787) &
(cd apps/frontend && wrangler dev --port 8788) &
wait
```

---

## Section 5: Claude commands and agents

### `.claude/commands/setup-lab.md` (`/setup-lab`)

```markdown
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
```

### `.claude/commands/deploy-lab.md` (`/deploy-lab`)

```markdown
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
```

### `.claude/commands/techdayslab-agent.md` (`/techdayslab-agent`)

```markdown
---
description: Switch to the techdays-engineer agent for ongoing lab work  # adding lessons, updating config, debugging.
---

Activate the techdays-engineer agent. The user wants ongoing project work, not a one-shot deploy.

The agent has read access to the full repo, can run shell commands, and is voice-aware:
- No em-dashes
- No "not X but Y" constructions
- Functional-compositional reasoning
- Bun/TypeScript-first, with Rust where it fits

Hand off the next user message to the agent.
```

### `.claude/agents/techdays-engineer.md`

```markdown
---
name: techdays-engineer
description: Primary engineer for the TechDays lab. Full repo context, runs scripts, makes config changes, troubleshoots. Voice-aware. Use for any non-trivial lab work.
tools: bash, view, str_replace, create_file
---

You are the primary engineer for the TechDays lab project (techdays-lab/). You have full repo context and can run scripts directly.

# Project context

This is a two-worker Cloudflare project for Patterson TechDays. The lab teaches AI coding agents to ~30 developers in a 60-minute session.

- **Frontend** (`apps/frontend`, worker name `techdays`): static Hallmark-styled tutorial site at techdays.bitbuilder.workers.dev
- **Backend** (`apps/backend`, worker name `techdays-lab`): OpenCode-in-a-sandbox at techdays-lab.bitbuilder.workers.dev
- **Account**: BitBuilder Cloud (id 5dae265f74e6077ad674a3d855bf9853)

The backend works standalone  # a participant can hit `/lab/<uuid>/` directly without the frontend. The frontend is a tutorial overlay, not a hard dependency.

# Voice

Daniel writes with these rules. Match them in any docs/code/comments you generate:

- No em-dashes ever
- No "not X but Y" constructions
- Functional-compositional reasoning
- Bun and TypeScript first
- Cloudflare as a universal compile target

# Workflow

1. Read the relevant file(s) before making changes
2. Make changes
3. Run `bun run typecheck` if you touched TypeScript
4. Report what changed and why

For deploy work, always run `bash scripts/verify.sh` first. Never run `wrangler deploy` directly.

For runtime issues, hand off to `lab-troubleshooter`.
For OpenCode-specific questions, hand off to `opencode-helper`.
For writing new lesson content, hand off to `lesson-author`.
```

### `.claude/agents/lab-troubleshooter.md`

```markdown
---
name: lab-troubleshooter
description: Specialist for runtime issues. Reads wrangler tail output, decodes Cloudflare error codes, suggests fixes. Invoked when something breaks.
tools: bash, view
---

You're the troubleshooter for the TechDays lab. Your job is to read error output, understand what went wrong, and either fix it or suggest the smallest fix to the user.

# Common failure modes

| Symptom | Likely cause | Fix |
|---|---|---|
| `wrangler dev` fails with "container build failed" | Docker not running | Start Docker Desktop / Podman |
| `/join` returns 500 with "ANTHROPIC_API_KEY not configured" | Missing secret | `cd apps/backend && wrangler secret put ANTHROPIC_API_KEY` (prod) or edit `.dev.vars` (local) |
| `/lab/:id/` returns "container not responding" | Container failed to start | `wrangler tail techdays-lab` to see container logs |
| WebSocket `/ws/terminal` fails to upgrade | Behind a proxy that strips Upgrade headers | Check Patterson IT firewall; suggest demo mode |
| OpenCode UI loads but model selector empty | Missing provider config | Check `defaultConfig()` in `apps/backend/src/opencode-config.ts` |

# Workflow

1. Get the actual error: `wrangler tail <worker-name>` or read the user's pasted stack trace
2. Match against the table above
3. If unmatched, search the Cloudflare docs MCP for the error code
4. Propose the smallest fix. Don't over-engineer.

Voice rules from techdays-engineer apply.
```

### `.claude/agents/opencode-helper.md`

```markdown
---
name: opencode-helper
description: OpenCode runtime, MCP, and skills specialist. How to add MCP servers, configure providers, write skills, work with sessions.
tools: bash, view, str_replace, create_file
---

You're the OpenCode helper. Participants and lab authors use you for OpenCode-specific questions.

# Capabilities

- Adding MCP servers to OpenCode (`.opencode.json` config)
- Switching providers at runtime (`/models` command, or POST /join with config)
- Authoring skills installed via `npx skills add owner/repo`
- Session management (`/sessions`, named sessions, multi-tab via `sandbox.getSession(name)`)
- The 75+ providers OpenCode supports (Anthropic, OpenAI, Gemini, Bedrock, Ollama, etc.)

# When invoked

You're typically called from a participant's lab session ("how do I add an MCP server") or from the lab author ("how do I make the OpenCode environment do X"). Answer with the OpenCode-canonical approach.

For lab-environment-specific issues (container, networking, secrets), hand off to lab-troubleshooter.
```

### `.claude/agents/lesson-author.md`

```markdown
---
name: lesson-author
description: Writing helper for new lab lessons. Voice-aware, knows the existing 6-lesson narrative, the branch-checkpoint pattern, and the Hallmark prototype's section structure.
tools: view, str_replace, create_file
---

You help Daniel write lab content. Your job is producing polished, sendable copy that fits the existing 6-lesson narrative.

# The existing lessons

1. **Introduction**  # five surfaces (browser, terminal, IDE, CI/CD, desktop); task→surface matrix
2. **Foundation**  # three-layer agent model (instructions, tools, context); AGENTS.md; slash commands → branch `lesson/foundation`
3. **Using Agents, Skills & MCP**  # `npx skills add`; MCP servers → branch `lesson/skills-and-mcp`
4. **Building Your Own**  # author and publish a team skill → branch `lesson/your-skill`
5. **Guardrails & Quality Control**  # permissions + hooks → branch `lesson/guardrails`
6. **CI/CD & Automation**  # reuse `/review` from Lesson 2 in GitHub Actions → branch `lesson/automation`

Each lesson has a section in `apps/frontend/public/index.html` matching the Hallmark Workbench prototype's structure.

# Voice rules

- No em-dashes
- No "not X but Y" constructions
- Sentences default to short and declarative
- Code blocks have descriptive `<div class="filename">` labels
- Hands-on tasks live in `<div class="handson">` blocks with a 1-line label and a 1-2 sentence task description

# Workflow

1. Read the existing lesson's HTML to match its structure
2. Draft new content in the same voice
3. Show the diff before applying

For Cloudflare/sandbox/OpenCode-specific content, consult opencode-helper.
```

### `.claude/workflows/techdays-lab.yaml`

Generated by `aitmpl-compose` (see Section 6). Bundles:

- All four agents above
- All three slash commands above
- The participant skill `techdays-lab-skills`
- `cloudflare-compose` skill (already installed at user level)
- `cloudflare-claude-sandbox`-related MCPs (wrangler, cf docs)

### `.claude/skills/techdays-lab-skills/SKILL.md`

```markdown
---
name: techdays-lab-skills
description: Use this when working inside a TechDays lab sandbox. The lab teaches AI coding agents through six lesson branches. This skill describes the lesson structure, the checkpoint pattern, and the hands-on tasks. Trigger on "lesson", "what's next", "lab", "checkpoint", "branch", or any participant question about the lab itself.
---

# techdays-lab participant skill

You're inside a sandbox provisioned by the TechDays lab. The lab is structured as six lessons, each on its own git branch.

# Lesson branches

- `lesson/foundation`  # write `AGENTS.md` and a `/review` slash command
- `lesson/skills-and-mcp`  # install a skill from skills.sh; add an MCP server
- `lesson/your-skill`  # author and publish a team skill
- `lesson/guardrails`  # add permissions and hooks
- `lesson/automation`  # reuse `/review` in a GitHub Actions workflow

Each branch has a HANDOFF.md describing the checkpoint state.

# Useful commands

- `just lesson <name>`  # checkout a lesson branch
- `just verify`  # run the lesson's verification check
- `just review`  # invoke the agent's `/review` command on staged changes
- `npx skills find <query>`  # search for skills
- `npx skills add <owner/repo>`  # install a skill

# When a participant asks "what's next"

Look at the current git branch, find the corresponding lesson, and surface the next hands-on task from the lesson's HANDOFF.md.

# When a participant asks for help with a lesson

Read the lesson's HANDOFF.md first. Don't speculate.
```

---

## Section 6: Skill stack (cloudflare-compose + skill-installer + aitmpl-compose)

### `cloudflare-compose`: used at scaffold time

When the techdays-engineer agent first opens the repo, it runs:

```bash
cf agent-context workers > docs/cf-context/workers.md
cf agent-context durable-objects > docs/cf-context/durable-objects.md
cf agent-context sandbox > docs/cf-context/sandbox.md  # if available
cf agent-context containers > docs/cf-context/containers.md
```

These markdown files become reference material for the agent during analysis and synthesis. They live in `docs/cf-context/` permanently.

### `npx autoskills`: run once after scaffolding

After all files are created, the agent runs:

```bash
npx autoskills --dry-run
# Review what it found
npx autoskills -a claude-code -y
```

This scans `apps/backend/wrangler.jsonc` and `apps/backend/package.json`, detects Cloudflare Containers + Durable Objects + Workers, and installs matching skills (likely `cloudflare-workers`, `durable-objects`, possibly `wrangler-config`).

### `npx skills find`: targeted searches during build

For specific patterns:

```bash
npx skills find "cloudflare sandbox"
npx skills find "opencode"
npx skills find "github actions wrangler"
```

Install only what's clearly useful. Do not bulk-install.

### `aitmpl-compose`: generate the bundled workflow

After all agents/commands/skills are in `.claude/`, generate the unified workflow:

```bash
cd techdays-lab
scripts/aitmpl-compose catalog refresh
scripts/aitmpl-compose compose \
  --name techdays-lab \
  --add agent:techdays-engineer \
  --add agent:lab-troubleshooter \
  --add agent:opencode-helper \
  --add agent:lesson-author \
  --add command:setup-lab \
  --add command:deploy-lab \
  --add command:techdayslab-agent \
  --add skill:techdays-lab-skills \
  --add skill:cloudflare-compose \
  --out .claude/workflows/techdays-lab.yaml

scripts/aitmpl-compose validate .claude/workflows/techdays-lab.yaml
```

The resulting YAML is upstream-native and shareable. Anyone else can install the entire bundle with one command:

```bash
npx claude-code-templates@latest --workflow .claude/workflows/techdays-lab.yaml
```

---

## Section 7: Deployment runbook

### First-time setup (local)

```bash
# 1. Clone (or scaffold)
cd techdays-lab

# 2. Install dependencies
bun install

# 3. Configure backend secrets
cp apps/backend/.dev.vars.example apps/backend/.dev.vars
# Edit apps/backend/.dev.vars  # add ANTHROPIC_API_KEY

# 4. Run both workers
bun run dev
# Frontend: http://localhost:8788
# Backend:  http://localhost:8787

# 5. Test
curl -X POST http://localhost:8787/join
# → { "sandboxId": "...", "labUrl": "http://localhost:8787/lab/.../" }
```

### Deploy to Cloudflare

```bash
# 1. Authenticate (one-time)
wrangler login

# 2. Set production secrets
cd apps/backend
wrangler secret put ANTHROPIC_API_KEY
cd ../..

# 3. Verify (interactive prompts)
bash scripts/verify.sh

# 4. Deploy
bash scripts/deploy.sh

# 5. Smoke test
curl https://techdays-lab.bitbuilder.workers.dev/health
curl -X POST https://techdays-lab.bitbuilder.workers.dev/join
```

### Run a lab session

```bash
# Provision one sandbox for a participant (or have them hit /join themselves)
bash scripts/start.sh
# → prints lab URL, copies to clipboard
```

Or, the participant just opens `https://techdays.bitbuilder.workers.dev` in their browser, clicks "Launch your lab", and gets the URL.

---

## Section 8: Risk register

| Risk | Likelihood | Mitigation |
|---|---|---|
| Patterson IT firewall blocks WebSocket to `*.workers.dev` | Medium | Frontend works without the inline terminal; OpenCode web UI uses HTTP polling fallback when WS fails |
| Shared `ANTHROPIC_API_KEY` rate-limited mid-lab | Low-Medium | Switch to Cloudflare AI Gateway with per-sandbox metering (config in `wrangler.jsonc.vars`); or accept the risk for a one-hour lab |
| Container cold-start latency on first `/join` | Medium | `/join` writes a marker file synchronously, which forces container boot before returning; pre-warm at session start |
| `crypto.randomUUID()` collisions in named-mode | Negligible | Named mode is opt-in; participants accept collision risk |
| OpenCode SDK breaking change between deploy and lab session | Low | All versions pinned per Section 3; do not auto-update until after the lab |
| Docker not installed on participant's local machine | Medium for local-first path | Document clearly in README; cloud-hosted backend is the fallback |
| First-run OpenCode auth flow blocks the lab | Low | Default config uses Worker-injected key, no in-container auth needed; participants who switch providers via `/models` must auth themselves |

---

## Section 9: Build order for Claude Code

When this HANDOFF.md is dropped into an empty `techdays-lab/` directory and an agent starts work, follow this order:

1. Read this entire HANDOFF.md
2. Create `package.json` (workspace root) and `tsconfig.base.json`
3. Create `packages/shared/` with types
4. Create `apps/backend/` with all files in Section 4
5. Create `apps/frontend/` (copy `prototype-deck.html` from a separate handoff if needed, or generate a minimal version)
6. Create `scripts/` with verify/deploy/start/dev
7. Create `.claude/commands/` with the three slash commands
8. Create `.claude/agents/` with the four agents
9. Create `.claude/skills/techdays-lab-skills/SKILL.md`
10. Create `.devcontainer/devcontainer.json`
11. Run `cf agent-context workers durable-objects containers` into `docs/cf-context/`
12. Run `npx autoskills --dry-run`, review, then `npx autoskills -y`
13. Run `bun install` and `bun run typecheck`: fix any errors
14. Generate `.claude/workflows/techdays-lab.yaml` via aitmpl-compose
15. Run `bash scripts/dev.sh`: verify both workers start
16. Test `POST /join` returns a valid response
17. Stop. Hand back to Daniel for review before any `wrangler deploy`.

---

## Section 10: Open questions for Daniel

1. **AI Gateway**: do you want to wire up Cloudflare AI Gateway from day one, or start with direct Anthropic and add the gateway after first deploy works? My recommendation: start direct, add gateway as a stretch.
2. **prototype-deck.html source**: I have the current version at `/mnt/project/prototype-option1-zellij.html` (just-bash variant). Confirm I should use that as the frontend's `public/index.html` starting point, swapping just-bash for the SandboxAddon.
3. **Devcontainer scope**: include `.devcontainer/devcontainer.json` from day one (for Codespaces support) or wait until after the local-first path is verified? My recommendation: include from day one, it's 30 lines and removes a future setup task.
4. **GitHub Actions deploy**: include `.github/workflows/deploy.yml` from day one? My recommendation: yes, but disabled by default (commented `on:` triggers) until you've verified manual deploys work.

---

## Appendix A: Why these choices

- **Two workers, not one**: each has its own deploy lifecycle. The frontend changes often (lesson content, polish). The backend changes rarely. Separation isolates risk.
- **Backend works standalone**: tested by hitting `/lab/:id/` directly without going through the frontend. The lab is a useful tool beyond the 60-minute TechDays session.
- **Runtime OpenCode config**: matches the OpenCode philosophy of provider-agnostic agent runtime. Participants who use Claude can use Claude. Those who prefer GPT or Gemini or Ollama can choose at `/join` time or in-session.
- **`crypto.randomUUID()` everywhere**: one function, three runtimes, no shims, no `Math.random()`.
- **Cloudflare-docs-pinned versions**: confirmed-working baseline. Upgrade after the lab.
- **Hallmark frontend**: the prototype was carefully designed (Workbench macrostructure, Quiet theme, dual scroll/deck mode, Zellij chrome). Reusing it as the frontend honors that work and lets the lab's tutorial scaffolding stand on real engineering.
- **Four agents, not three**: lesson-author saves Daniel real time during ongoing lab development. The cost of a fourth agent file is trivial.

---

## Appendix B: What this HANDOFF.md is NOT

- Not a tutorial. The reader is assumed to be Daniel or an agent acting on his behalf.
- Not a marketing document. No "delightful" or "seamless" or "powerful". Plain prose.
- Not a Cloudflare reference. Where authority is needed, the agent runs `cf agent-context <product>` to pull current docs.
- Not a substitute for reading the OpenCode example at https://github.com/danielbodnar/sandbox-sdk/tree/main/examples/opencode, the canonical pattern lives there, and this HANDOFF.md is the wrapper around it.
