import { useEffect, useRef } from "react";
import type { HeadersFunction } from "react-router";
import { useRevalidator } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import {
  ALL, ATTENTION, EVERYONE, SORT_LABELS, STATUSES, TIERS,
  isFiltered, numberLabel, placeOf, selectMembers, statusOf, tierLabel,
  type ListView,
} from "../members";
import { useMembers } from "../members-context";

const PER_PAGE = 25;

export default function MemberList() {
  const { members, taken, places, now, error, view, setView, page, setPage } = useMembers();
  const { revalidate, state } = useRevalidator();

  const change = (part: Partial<ListView>) => {
    setView({ ...view, ...part });
    setPage(0);
  };
  const shown = selectMembers(members, view, now);
  const lastPage = Math.max(0, Math.ceil(shown.length / PER_PAGE) - 1);
  const current = Math.min(page, lastPage);
  const rows = shown.slice(current * PER_PAGE, (current + 1) * PER_PAGE);
  const filtered = isFiltered(view);

  // React 18 does not connect the table's own paging events, so they are connected by hand.
  const table = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = table.current;
    const next = () => setPage(Math.min(current + 1, lastPage));
    const previous = () => setPage(Math.max(current - 1, 0));
    element?.addEventListener("nextpage", next);
    element?.addEventListener("previouspage", previous);
    return () => {
      element?.removeEventListener("nextpage", next);
      element?.removeEventListener("previouspage", previous);
    };
  });

  const count = (status: string) => members.filter((member) => member.status === status).length;

  return (
    <s-page heading="Members" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/members/new">Add member</s-button>

      {error ? (
        <s-banner tone="critical" heading="The members could not be loaded">
          <s-paragraph>{error}</s-paragraph>
          <s-button slot="secondary-actions" onClick={() => revalidate()} {...(state === "loading" ? { loading: true } : {})}>
            Try again
          </s-button>
        </s-banner>
      ) : (
        <>
          <s-section heading="Places">
            <s-stack direction="inline" gap="large" alignItems="center">
              <s-heading>{taken} of {places} places taken</s-heading>
              <s-text color="subdued">{(places ?? 0) - (taken ?? 0)} free</s-text>
            </s-stack>
          </s-section>

          <s-section heading="All members" padding="none">
            <s-box padding="base">
              <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
                <s-search-field
                  label="Search"
                  placeholder="Name, email or number"
                  value={view.search}
                  onInput={(event) => change({ search: event.currentTarget.value })}
                ></s-search-field>
                <s-select label="Status" value={view.status} onChange={(event) => change({ status: event.currentTarget.value })}>
                  <s-option value={ALL}>Every status</s-option>
                  {Object.entries(STATUSES).map(([status, { label }]) => (
                    <s-option key={status} value={status}>{`${label} (${count(status)})`}</s-option>
                  ))}
                </s-select>
                <s-select label="Tier" value={view.tier} onChange={(event) => change({ tier: event.currentTarget.value })}>
                  <s-option value={ALL}>Every tier</s-option>
                  {Object.entries(TIERS).map(([tier, label]) => <s-option key={tier} value={tier}>{label}</s-option>)}
                </s-select>
                <s-select label="Worth a look" value={view.attention} onChange={(event) => change({ attention: event.currentTarget.value })}>
                  <s-option value={ALL}>Everyone</s-option>
                  {Object.entries(ATTENTION).map(([kind, label]) => <s-option key={kind} value={kind}>{label}</s-option>)}
                </s-select>
                <s-select label="Sort by" value={view.sort} onChange={(event) => change({ sort: event.currentTarget.value })}>
                  {Object.entries(SORT_LABELS).map(([sort, label]) => <s-option key={sort} value={sort}>{label}</s-option>)}
                </s-select>
              </s-grid>
              <s-box paddingBlockStart="base">
                <s-stack direction="inline" gap="base" alignItems="center">
                  <span role="status">
                    <s-text color="subdued">
                      {filtered ? `${shown.length} of ${members.length} members` : `${members.length} members`}
                      {lastPage > 0 ? `, page ${current + 1} of ${lastPage + 1}` : ""}
                    </s-text>
                  </span>
                  {filtered && (
                    <s-button variant="tertiary" onClick={() => change({ ...EVERYONE, sort: view.sort })}>Clear filters</s-button>
                  )}
                </s-stack>
              </s-box>
            </s-box>

            {rows.length === 0 ? (
              <s-box padding="large">
                <s-paragraph>
                  {filtered ? "No member matches this search. Try another word or clear the filters." : "There are no members yet."}
                </s-paragraph>
              </s-box>
            ) : (
              <s-table
                ref={table as never}
                {...(lastPage > 0 ? { paginate: true } : {})}
                {...(current > 0 ? { hasPreviousPage: true } : {})}
                {...(current < lastPage ? { hasNextPage: true } : {})}
              >
                <s-table-header-row>
                  <s-table-header listSlot="kicker">Number</s-table-header>
                  <s-table-header listSlot="primary">Name</s-table-header>
                  <s-table-header listSlot="labeled">Tier</s-table-header>
                  <s-table-header listSlot="inline">Status</s-table-header>
                  <s-table-header listSlot="labeled">Place</s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {rows.map((member) => {
                    const status = statusOf(member.status);
                    const place = placeOf(member);
                    return (
                      <s-table-row key={member.id}>
                        <s-table-cell>{numberLabel(member.number) || "No number"}</s-table-cell>
                        <s-table-cell>
                          <s-link href={`/app/members/${member.id}`}>{member.name}</s-link>
                        </s-table-cell>
                        <s-table-cell>{tierLabel(member.tier)}</s-table-cell>
                        <s-table-cell><s-badge tone={status.tone}>{status.label}</s-badge></s-table-cell>
                        <s-table-cell>
                          {place.tone === "warning" || place.tone === "critical"
                            ? <s-badge tone={place.tone}>{place.label}</s-badge>
                            : place.label}
                        </s-table-cell>
                      </s-table-row>
                    );
                  })}
                </s-table-body>
              </s-table>
            )}
          </s-section>
        </>
      )}
    </s-page>
  );
}

export const meta = () => [{ title: "Members" }];

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
