import { getSandbox } from '@cloudflare/sandbox';
import { createOpencodeServer, proxyToOpencode } from '@cloudflare/sandbox/opencode';
import { Sandbox, ContainerProxy } from './sandbox';
import { handleJoin } from './join';
import { buildConfig } from './opencode-config';
import { handlePreflight } from './cors';

export { Sandbox, ContainerProxy };

const VALID_SANDBOX_ID = /^[a-zA-Z0-9_-]{1,64}$/;

function isValidSandboxId(id: string): boolean {
  return VALID_SANDBOX_ID.test(id);
}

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
      if (!isValidSandboxId(sandboxId)) {
        return new Response('invalid sandbox id', { status: 400 });
      }
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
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
      const sandboxId = decodeURIComponent(labMatch[1]);
      if (!isValidSandboxId(sandboxId)) {
        return new Response('invalid sandbox id', { status: 400 });
      }
      const sandbox = getSandbox(env.Sandbox, sandboxId);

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

    // Landing page (standalone mode)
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
  <p>You’re at the standalone lab backend. Click below to provision your own sandbox container with OpenCode pre-installed.</p>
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
        status.textContent = '';
        status.appendChild(document.createTextNode('Ready. Redirecting to '));
        const code = document.createElement('code');
        code.textContent = labUrl;
        status.appendChild(code);
        status.appendChild(document.createTextNode('...'));
        window.location.href = labUrl;
      } catch (e) {
        status.textContent = 'Failed: ' + e.message;
      }
    });
  </script>
</body>
</html>`;
