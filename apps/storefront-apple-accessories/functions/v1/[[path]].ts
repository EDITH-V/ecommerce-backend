interface ServiceFetcher {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  API?: ServiceFetcher;
}

interface PagesContext {
  request: Request;
  env: Env;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  if (context.env.API) {
    return context.env.API.fetch(context.request);
  }
  const url = new URL(context.request.url);
  const targetUrl = `https://commerce-platform-api.palanivig12.workers.dev${url.pathname}${url.search}`;
  return fetch(new Request(targetUrl, context.request));
}
