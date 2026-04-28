export const config = { runtime: "edge" };

const TARGET = process.env.TARGET_DOMAIN?.replace(/\/$/, "");

const HOP = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port"
]);

export default async function handler(req) {
  if (!TARGET) {
    return new Response("Bad Gateway", { status: 502 });
  }

  try {
    const url = new URL(req.url);
    const targetUrl = TARGET + url.pathname + url.search;

    const headers = new Headers();
    let ip;

    for (const [k, v] of req.headers) {
      const key = k.toLowerCase();

      if (HOP.has(key)) continue;
      if (key.startsWith("x-vercel-")) continue;

      if (key === "x-real-ip" || key === "x-forwarded-for") {
        if (!ip) ip = v.split(",")[0].trim();
        continue;
      }

      headers.set(key, v);
    }

    if (ip) headers.set("x-forwarded-for", ip);

    const method = req.method;
    const isCacheable = method === "GET";

    const res = await fetch(targetUrl, {
      method,
      headers,
      body: !isCacheable ? req.body : undefined,
      redirect: "manual",
      duplex: "half",
      cache: isCacheable ? "force-cache" : "no-store",
      next: isCacheable
        ? {
            revalidate: 60
          }
        : undefined
    });

    const responseHeaders = new Headers(res.headers);

    if (isCacheable) {
      responseHeaders.set(
        "cache-control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
      );
    } else {
      responseHeaders.set("cache-control", "no-store");
    }

    return new Response(res.body, {
      status: res.status,
      headers: responseHeaders
    });

  } catch {
    return new Response("Bad Gateway", { status: 502 });
  }
}