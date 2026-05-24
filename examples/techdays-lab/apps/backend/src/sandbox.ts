import { Sandbox as BaseSandbox, ContainerProxy } from '@cloudflare/sandbox';

export { ContainerProxy };

export class Sandbox extends BaseSandbox<Env> {
  interceptHttps = true;
}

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
