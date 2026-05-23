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

  const sandboxId = body.name?.trim() || crypto.randomUUID();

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
