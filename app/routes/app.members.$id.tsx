import { useRef, useState, type ReactNode } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation, useParams, useSubmit } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import {
  APPSTLE_KEEPS_CHARGING, actionResult, dateLabel, durationLabel, numberLabel, placeOf, plainError, possibleActions,
  reasonLabel, statusOf, tierLabel, timeLabel, toHistoryEntry,
  type HistoryEntry, type Tone,
} from "../members";
import { membersApi } from "../members.server";
import { useMembers } from "../members-context";

const MIN_REASON = 3;
const ROUTE = {
  suspend: "suspend",
  remove: "soft-remove",
  "bring-back": "reactivate",
  "resend-invite": "resend-invite",
} as const;
type Task = keyof typeof ROUTE;

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const result = await (await membersApi(request)).history(params.id ?? "");
  return result.ok
    ? { history: result.data.events.map(toHistoryEntry), historyError: "" }
    : { history: [] as HistoryEntry[], historyError: plainError("history", result) };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const api = await membersApi(request);
  const id = params.id ?? "";
  const form = await request.formData();
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const task = field("task");
  const say = (tone: "success" | "warning" | "critical", text: string) => ({ tone, text });

  if (task === "update") {
    // Only what was changed. The backend fills in the rest and keeps it as it is.
    const changes = Object.fromEntries(
      ["first_name", "last_name", "email"]
        .filter((name) => field(name) !== field(`old_${name}`))
        .map((name) => [name, field(name)]),
    );
    if (Object.keys(changes).length === 0) return say("success", "Nothing was changed.");
    if (Object.values(changes).includes("")) return say("critical", "Please fill in the name and the email.");
    const result = await api.update(id, changes);
    return result.ok ? say("success", "Saved.") : say("critical", plainError("update", result));
  }

  if (!Object.hasOwn(ROUTE, task)) return say("critical", "This page is out of date. Reload it and try again.");
  const known = task as Task;
  const needsReason = known === "suspend" || known === "remove";
  if (needsReason && field("reason").length < MIN_REASON) {
    return say("critical", "Please write down why. Nothing was changed.");
  }
  const result = await api.act(id, ROUTE[known], needsReason ? { reason: field("reason") } : undefined);
  return result.ok ? actionResult(known, result.data) : say("critical", plainError(known, result));
};

/** A question before something happens. Says what will happen, and takes the reason if one is needed. */
function Confirm({ id, heading, confirm, critical, withReason, onConfirm, children }: {
  id: string;
  heading: string;
  confirm: string;
  critical?: boolean;
  withReason?: boolean;
  onConfirm: (reason: string) => void;
  children: ReactNode;
}) {
  const modal = useRef<HTMLElement & { hideOverlay(): void }>(null);
  const reason = useRef<HTMLElement & { value: string }>(null);
  const [error, setError] = useState("");

  const answer = () => {
    const why = reason.current?.value.trim() ?? "";
    if (withReason && why.length < MIN_REASON) {
      setError("Please write a few words, so others can understand it later.");
      return;
    }
    setError("");
    modal.current?.hideOverlay();
    onConfirm(why);
  };

  return (
    <s-modal id={id} heading={heading} ref={modal as never}>
      <s-stack gap="base">
        {children}
        {withReason && (
          <s-text-area
            ref={reason as never}
            label="Why?"
            details="Only staff can see this. It is kept in the history."
            rows={3}
            maxLength={500}
            required
            {...(error ? { error } : {})}
          ></s-text-area>
        )}
      </s-stack>
      <s-button slot="primary-action" variant="primary" {...(critical ? { tone: "critical" as const } : {})} onClick={answer}>
        {confirm}
      </s-button>
      <s-button slot="secondary-actions" commandFor={id} command="--hide">Cancel</s-button>
    </s-modal>
  );
}

function Fact({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <s-stack gap="none">
      <s-text color="subdued">{label}</s-text>
      <s-text>{children}</s-text>
      {note && <s-text>{note}</s-text>}
    </s-stack>
  );
}

const StatusBadge = ({ tone, label }: { tone: Tone; label: string }) => <s-badge tone={tone}>{label}</s-badge>;

export default function MemberDetail() {
  const { id } = useParams();
  const { members, error } = useMembers();
  const { history, historyError } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const submit = useSubmit();
  const working = useNavigation();
  const busy = working.state !== "idle" && working.formMethod === "POST";
  const member = members.find((one) => one.id === id);

  if (!member) {
    return (
      <s-page heading="Member" inlineSize="small">
        <s-link slot="breadcrumb-actions" href="/app/members">Members</s-link>
        <s-banner tone={error ? "critical" : "warning"} heading={error ? "The member could not be loaded" : "Member not found"}>
          <s-paragraph>{error || "This member is not in the list. They may have been deleted in the old admin."}</s-paragraph>
        </s-banner>
      </s-page>
    );
  }

  const can = possibleActions(member);
  const status = statusOf(member.status);
  const place = placeOf(member);
  const run = (task: Task, reason = "") => submit({ task, reason }, { method: "post" });
  const pause = busy ? { disabled: true } : {};

  return (
    <s-page heading={member.name}>
      <s-link slot="breadcrumb-actions" href="/app/members">Members</s-link>
      {member.customerId && (
        <s-button slot="secondary-actions" href={`shopify://admin/customers/${member.customerId}`} target="_top">
          Open Shopify customer
        </s-button>
      )}

      {result && !busy && <s-banner tone={result.tone}><s-paragraph>{result.text}</s-paragraph></s-banner>}

      <s-section heading="Membership">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(150px, 1fr))" gap="base">
          <Fact label="Number">{numberLabel(member.number) || "No number"}</Fact>
          <Fact label="Tier">{tierLabel(member.tier) || "No tier"}</Fact>
          <Fact label="Status"><StatusBadge {...status} /></Fact>
          <Fact label="Place" note={place.why}><StatusBadge {...place} /></Fact>
          <Fact label="Joined">{dateLabel(member.joinedAt) || "Not known"}</Fact>
          <Fact label="Last signed in">{dateLabel(member.lastActiveAt) || "Never"}</Fact>
          <Fact label="Last order">{dateLabel(member.lastPurchaseAt) || "None yet"}</Fact>
          <Fact label="Time to first order">{durationLabel(member.firstPurchaseAfterSeconds) || "Not known"}</Fact>
          {member.invitedAt && <Fact label="Invite sent">{dateLabel(member.invitedAt)}</Fact>}
          {member.status !== "active" && member.endedReason && (
            <Fact label="Why it ended">{reasonLabel(member.endedReason)}</Fact>
          )}
        </s-grid>
      </s-section>

      <s-section heading="Actions">
        <s-stack direction="inline" gap="base">
          {can.resendInvite && <s-button commandFor="resend" command="--show" {...pause}>Send invite again</s-button>}
          {can.bringBack && <s-button commandFor="bring-back" command="--show" {...pause}>Bring back</s-button>}
          {can.suspend && <s-button commandFor="suspend" command="--show" {...pause}>Suspend</s-button>}
          {can.remove && <s-button commandFor="remove" command="--show" tone="critical" {...pause}>Remove</s-button>}
          {!Object.values(can).some(Boolean) && (
            <s-paragraph>
              {member.status === "removed_by_admin"
                ? "This member was removed. That cannot be undone here."
                : "There is nothing to do for this member right now."}
            </s-paragraph>
          )}
        </s-stack>
      </s-section>

      <s-section heading="Name and email">
        {/* A new key shows the saved values after a change. */}
        <Form method="post" key={`${member.firstName}|${member.lastName}|${member.email}`}>
          <input type="hidden" name="task" value="update" />
          <input type="hidden" name="old_first_name" value={member.firstName} />
          <input type="hidden" name="old_last_name" value={member.lastName} />
          <input type="hidden" name="old_email" value={member.email} />
          <s-stack gap="base">
            <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
              <s-text-field name="first_name" label="First name" value={member.firstName} autocomplete="off"></s-text-field>
              <s-text-field name="last_name" label="Last name" value={member.lastName} autocomplete="off"></s-text-field>
            </s-grid>
            <s-email-field
              name="email"
              label="Email"
              details="They sign in with this email."
              value={member.email}
              autocomplete="off"
            ></s-email-field>
            <s-stack direction="inline">
              <s-button type="submit" {...pause}>Save</s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading="History">
        {historyError ? (
          <s-paragraph>{historyError}</s-paragraph>
        ) : history.length === 0 ? (
          <s-paragraph>Nothing has happened to this membership yet.</s-paragraph>
        ) : (
          <s-stack gap="base">
            {history.map((entry, index) => (
              <s-stack key={`${entry.at}${index}`} gap="none">
                <s-text type="strong">{entry.what}</s-text>
                <s-text color="subdued">{`${timeLabel(entry.at)}, ${entry.who}`}</s-text>
                {entry.why && <s-text>{entry.why}</s-text>}
              </s-stack>
            ))}
          </s-stack>
        )}
      </s-section>

      {can.resendInvite && (
        <Confirm id="resend" heading="Send the invite again?" confirm="Send invite" onConfirm={() => run("resend-invite")}>
          <s-paragraph>They have not signed in yet. We email them a new link to sign in.</s-paragraph>
        </Confirm>
      )}
      {can.bringBack && (
        <Confirm id="bring-back" heading={`Bring back ${member.name}?`} confirm="Bring back" onConfirm={() => run("bring-back")}>
          <s-unordered-list>
            <s-list-item>They get a place and can sign in again. Their number can be a different one.</s-list-item>
            <s-list-item>If no place is free, they wait for one.</s-list-item>
            <s-list-item>An Auto Ship from the old app stays cancelled. They need to start a new one.</s-list-item>
            <s-list-item>We do not send them an email. Please tell them yourself.</s-list-item>
          </s-unordered-list>
        </Confirm>
      )}
      {can.suspend && (
        <Confirm id="suspend" heading={`Suspend ${member.name}?`} confirm="Suspend member" critical withReason onConfirm={(why) => run("suspend", why)}>
          <s-unordered-list>
            <s-list-item>They can no longer sign in.</s-list-item>
            <s-list-item>They lose their place and their number. Someone else can get them.</s-list-item>
            <s-list-item>An Auto Ship from the old app is cancelled for good.</s-list-item>
            <s-list-item>{APPSTLE_KEEPS_CHARGING}</s-list-item>
            <s-list-item>We do not send them an email.</s-list-item>
          </s-unordered-list>
          <s-paragraph>You can bring them back later if a place is free. A cancelled Auto Ship does not come back with them.</s-paragraph>
        </Confirm>
      )}
      {can.remove && (
        <Confirm id="remove" heading={`Remove ${member.name}?`} confirm="Remove member" critical withReason onConfirm={(why) => run("remove", why)}>
          <s-text type="strong">You cannot bring a removed member back. If you are not sure, choose Suspend.</s-text>
          <s-unordered-list>
            <s-list-item>They can no longer sign in.</s-list-item>
            <s-list-item>They lose their place and their number. Someone else can get them.</s-list-item>
            <s-list-item>An Auto Ship from the old app is cancelled for good.</s-list-item>
            <s-list-item>{APPSTLE_KEEPS_CHARGING}</s-list-item>
            <s-list-item>Their past orders and reviews stay. We do not send them an email.</s-list-item>
          </s-unordered-list>
        </Confirm>
      )}
    </s-page>
  );
}

export const meta = () => [{ title: "Member" }];

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
