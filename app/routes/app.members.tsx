import { useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import { EVERYONE, plainError, toMember, type Member } from "../members";
import type { MembersContext } from "../members-context";
import { membersApi } from "../members.server";

/**
 * Holds the member list for the pages below it. The search and the filters live here too: they
 * survive opening a member and going back, and no name ends up in an address or a server log.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const result = await (await membersApi(request)).list();
  const now = Date.now();
  if (!result.ok) {
    return { members: [] as Member[], taken: null, places: null, now, error: plainError("list", result) };
  }
  // The backend's own count. Nothing is added up here.
  const stats = result.data.stats as { seats_consumed: number; max_members: number };
  return {
    members: result.data.records.map(toMember),
    taken: stats.seats_consumed,
    places: stats.max_members,
    now,
    error: "",
  };
};

export default function Members() {
  const data = useLoaderData<typeof loader>();
  const [view, setView] = useState(EVERYONE);
  const [page, setPage] = useState(0);
  return <Outlet context={{ ...data, view, setView, page, setPage } satisfies MembersContext} />;
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
