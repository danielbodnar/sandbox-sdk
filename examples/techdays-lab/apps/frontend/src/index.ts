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
