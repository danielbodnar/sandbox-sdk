import type { JoinResponse, JoinRequest } from '@techdays-lab/shared';
import { getSandbox } from '@cloudflare/sandbox';
import { corsHeaders } from './cors';

// Informational TTL surfaced to participants. The actual container
// lifetime is governed by the Sandbox SDK's sleepAfter default.
const DEFAULT_TTL_HOURS = 4;

const VALID_NAME = /^[a-zA-Z0-9_-]{1,64}$/;

function deriveBaseUrl(request: Request, envUrl: string): string {
  const reqOrigin = new URL(request.url).origin;
  if (reqOrigin.includes('localhost') || reqOrigin.includes('127.0.0.1')) {
    return reqOrigin;
  }
  return envUrl;
}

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

  const rawName = body.name?.trim();
  if (rawName && !VALID_NAME.test(rawName)) {
    return Response.json(
      { error: 'name must be 1-64 alphanumeric, dash, or underscore characters' },
      { status: 400, headers: corsHeaders(request, env) }
    );
  }

  const sandboxId = rawName || crypto.randomUUID();

  const sandbox = getSandbox(env.Sandbox, sandboxId);

  // Warm the container by writing a marker file.
  await sandbox.writeFile('/home/user/workspace/.lab-id', sandboxId);

  if (body.config) {
    await sandbox.writeFile(
      '/home/user/workspace/.opencode-runtime-config.json',
      JSON.stringify(body.config)
    );
  }

  const expiresAt = new Date(
    Date.now() + DEFAULT_TTL_HOURS * 60 * 60 * 1000
  ).toISOString();

  const backendBase = deriveBaseUrl(request, env.BACKEND_URL);
  const frontendBase = deriveBaseUrl(request, env.FRONTEND_URL);
  const encodedId = encodeURIComponent(sandboxId);

  const response: JoinResponse = {
    sandboxId,
    labUrl: `${backendBase}/lab/${encodedId}/`,
    frontendLink: `${frontendBase}/?lab=${encodedId}`,
    expiresAt,
    instructions:
      'Open labUrl directly for the full OpenCode environment, ' +
      'or frontendLink for the lab tutorial wrapper.'
  };

  return Response.json(response, { headers: corsHeaders(request, env) });
}
