/**
 * Talks to the member backend (aura-shopify) for the Shopify staff user who has this app open.
 *
 * One app configuration serves both shops, so the shop in the session decides which backend is
 * asked. A shop that is not listed is refused. It never falls back to production.
 */
const SHOPS: Record<string, { backend: string; admin: string }> = {
  "primal500-dev.myshopify.com": {
    backend: "https://api.primal500.com",
    admin: "https://members.primal500.com/admin",
  },
  "aura-ai-shopping-assistant.myshopify.com": {
    backend: "https://api-staging.primal500.com",
    admin: "https://members-staging.primal500.com/admin",
  },
};

// Suspending or removing somebody also cancels their Auto Ship in Shopify, which takes a moment.
const TIMEOUT_MS = 30_000;

/** `status` is 0 when no answer came back, so nobody knows whether the change was made. */
export type BackendResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string };

export function backendForShop(shop: string): string | null {
  return Object.hasOwn(SHOPS, shop) ? SHOPS[shop].backend : null;
}

/** The old admin, for everything this app does not do. */
export function adminForShop(shop: string): string | null {
  return Object.hasOwn(SHOPS, shop) ? SHOPS[shop].admin : null;
}

/**
 * The session token Shopify sent with this request. Call `authenticate.admin(request)` first: it
 * checks the token. The backend checks it again and reads the staff user from it.
 */
export function rawSessionToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice("Bearer ".length).trim() || null;
  return new URL(request.url).searchParams.get("id_token") || null;
}

export async function callBackend<T>(
  { shop, token }: { shop: string; token: string | null },
  path: string,
  { method = "GET", body, fetcher = fetch }: {
    method?: "GET" | "POST" | "PUT";
    body?: unknown;
    fetcher?: typeof fetch;
  } = {},
): Promise<BackendResult<T>> {
  const backend = backendForShop(shop);
  if (!backend) return { ok: false, status: 403, detail: "unknown shop" };
  if (!token) return { ok: false, status: 401, detail: "no session token" };

  try {
    const response = await fetcher(`${backend}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `ShopifySession ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      // A redirect would carry the token to another address.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return { ok: true, data: (await response.json()) as T };

    const answer = await response.json().catch(() => null);
    // No path and no detail in the log: both can name a member.
    console.error("member backend refused", { method, status: response.status });
    return {
      ok: false,
      status: response.status,
      detail: typeof answer?.detail === "string" ? answer.detail : "",
    };
  } catch (error) {
    console.error("member backend gave no answer", {
      method,
      error: error instanceof Error ? error.name : "unknown",
    });
    return { ok: false, status: 0, detail: "" };
  }
}
