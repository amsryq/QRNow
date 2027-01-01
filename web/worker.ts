import {
  DIRECTORY_QUERY_PARAMS,
  DIRECTORY_UPSTREAM_URL,
} from "../src/features/discover/directory";

interface AssetsFetcher {
  fetch(input: Request | URL | string): Promise<Response>;
}

interface WorkerEnv {
  readonly ASSETS: AssetsFetcher;
}

const LANDING_HOST = "qrnow.amsryq.dev";
const APP_ORIGIN = "https://qrnow-app.amsryq.dev";

const PWA_CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'";
const LEGACY_SAFARI_PWA_CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'";

function pwaCspFor(request: Request): string {
  const ua = request.headers.get("user-agent") ?? "";
  return /OS 1[0-5]_|Version\/1[0-5]\./.test(ua)
    ? LEGACY_SAFARI_PWA_CSP
    : PWA_CSP;
}

async function proxyInstitutions(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const upstream = new URL(DIRECTORY_UPSTREAM_URL);
  for (const key of DIRECTORY_QUERY_PARAMS) {
    const value = url.searchParams.get(key);
    if (value) {
      upstream.searchParams.set(key, value);
    }
  }
  try {
    const response = await fetch(upstream.toString(), {
      method: request.method,
      redirect: "manual",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]),
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-store, no-cache",
      },
    });
    if (response.status >= 300 && response.status < 400) {
      return new Response(null, { status: 502 });
    }
    const headers = new Headers({
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    const retry = response.headers.get("Retry-After");
    if (retry) {
      headers.set("Retry-After", retry);
    }
    return new Response(request.method === "HEAD" ? null : response.body, {
      status: response.status,
      headers,
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}

async function serveLanding(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/app" || url.pathname.startsWith("/app/")) {
    return Response.redirect(APP_ORIGIN + "/", 302);
  }
  if (url.pathname === "/" || url.pathname === "/index.html") {
    const assetUrl = new URL("/landing.html", url.origin);
    const response = await env.ASSETS.fetch(new Request(assetUrl, request));
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "public, max-age=300");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    return new Response(response.body, {
      status: response.status,
      headers,
    });
  }
  if (url.pathname === "/landing-demo.mp4") {
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "public, max-age=86400");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(response.body, {
      status: response.status,
      headers,
    });
  }
  return new Response(null, { status: 404 });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405 });
    }
    const url = new URL(request.url);
    if (url.hostname === LANDING_HOST) {
      return serveLanding(request, env);
    }
    if (url.pathname === "/api/institutions") {
      return proxyInstitutions(request);
    }
    if (
      url.pathname === "/landing.html" ||
      url.pathname === "/landing-demo.mp4"
    ) {
      return new Response(null, { status: 404 });
    }
    const assetRequest =
      url.pathname === "/"
        ? new Request(new URL("/index.html", url.origin), request)
        : request;
    const response = await env.ASSETS.fetch(assetRequest);
    if (response.status === 404) {
      return response;
    }
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-cache");
    headers.set("Vary", "User-Agent");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Security-Policy", pwaCspFor(request));
    return new Response(response.body, {
      status: response.status,
      headers,
    });
  },
};
