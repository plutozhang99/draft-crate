import "server-only";

import { ApiRouteError } from "./api";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function hostnameFromHostHeader(host: string): string {
  if (host.startsWith("[")) {
    const closing = host.indexOf("]");
    return closing > 0 ? host.slice(1, closing).toLowerCase() : host.toLowerCase();
  }
  return host.split(":", 1)[0].toLowerCase();
}

export function assertLocalRequest(request: Request): void {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (!LOCAL_HOSTS.has(hostnameFromHostHeader(host))) {
    throw new ApiRouteError(
      "LOCAL_ONLY",
      "Box to List only accepts requests sent to localhost.",
      403,
    );
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ApiRouteError("CROSS_ORIGIN_BLOCKED", "Cross-origin requests are not allowed.", 403);
  }

  const origin = request.headers.get("origin");
  if (!origin) return;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new ApiRouteError("INVALID_ORIGIN", "The request Origin header is invalid.", 403);
  }

  const originHost = originUrl.host.toLowerCase();
  const requestHost = host.toLowerCase();
  if (
    !LOCAL_HOSTS.has(originUrl.hostname.toLowerCase()) ||
    !["http:", "https:"].includes(originUrl.protocol) ||
    originHost !== requestHost
  ) {
    throw new ApiRouteError("CROSS_ORIGIN_BLOCKED", "Cross-origin requests are not allowed.", 403);
  }
}
