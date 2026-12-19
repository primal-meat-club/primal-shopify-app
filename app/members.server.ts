import { callBackend, rawSessionToken } from "./backend.server";
import { authenticate } from "./shopify.server";

const MEMBERS = "/api/admin/members";

/** The member routes of the backend, called as the staff user behind this request. */
export async function membersApi(request: Request) {
  // Sends the browser through Shopify's own sign-in when the token is missing or too old.
  const { session } = await authenticate.admin(request);
  const caller = { shop: session.shop, token: rawSessionToken(request) };
  const one = (id: string, action = "") => `${MEMBERS}/${encodeURIComponent(id)}${action}`;

  return {
    list: () => callBackend<{ records: unknown[]; stats: unknown }>(caller, MEMBERS),
    history: (id: string) =>
      callBackend<{ events: unknown[] }>(caller, one(id, "/lifecycle-events?limit=200")),
    create: (body: object) =>
      callBackend<{ profile_id: string; member_number: number | null; invitation_sent: boolean }>(
        caller, MEMBERS, { method: "POST", body },
      ),
    update: (id: string, body: object) =>
      callBackend<unknown>(caller, one(id), { method: "PUT", body }),
    act: (id: string, action: "suspend" | "soft-remove" | "reactivate" | "resend-invite", body?: object) =>
      callBackend<{ new_status?: string; skipped_reason?: string | null; auth_action?: string | null }>(
        caller, one(id, `/${action}`), { method: "POST", body },
      ),
  };
}
