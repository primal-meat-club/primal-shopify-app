import { useState } from "react";
import type { ActionFunctionArgs, HeadersFunction } from "react-router";
import { Form, useActionData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import { numberLabel, plainError, tierForNumber, tierLabel } from "../members";
import { membersApi } from "../members.server";
import { useMembers } from "../members-context";

export const action = async ({ request }: ActionFunctionArgs) => {
  const api = await membersApi(request);
  const form = await request.formData();
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const typedNumber = field("number");
  const refuse = (error: string) => ({ error, added: null });

  if (!field("first_name") || !field("last_name")) return refuse("Please fill in the first and the last name.");
  if (!/^\S+@\S+\.\S+$/.test(field("email"))) return refuse("Please check the email address.");
  if (typedNumber && !tierForNumber(Number(typedNumber))) return refuse("The member number must be between 1 and 500.");

  const result = await api.create({
    first_name: field("first_name"),
    last_name: field("last_name"),
    email: field("email"),
    role: "user",
    ...(typedNumber ? { member_number: Number(typedNumber) } : {}),
  });
  if (!result.ok) return refuse(plainError("create", result));
  const { profile_id, member_number, invitation_sent } = result.data;
  return { error: "", added: { id: profile_id, number: member_number, mailed: invitation_sent } };
};

function NewMemberForm() {
  const { taken, places } = useMembers();
  const saving = useNavigation().state !== "idle";
  const [typedNumber, setTypedNumber] = useState("");
  const tier = tierForNumber(Number(typedNumber));

  return (
    <s-section heading="New member">
      <Form method="post">
        <s-stack gap="base">
          <s-paragraph>
            They take one place right away and get an email with a link to sign in.
            {taken !== null && places !== null ? ` ${places - taken} of ${places} places are free.` : ""}
          </s-paragraph>
          <s-text-field name="first_name" label="First name" autocomplete="off" required></s-text-field>
          <s-text-field name="last_name" label="Last name" autocomplete="off" required></s-text-field>
          <s-email-field name="email" label="Email" autocomplete="off" required></s-email-field>
          <s-text-field
            name="number"
            label="Member number (optional)"
            details={tier
              ? `This number makes them a ${tierLabel(tier)} member.`
              : "Leave it empty for the next free number from 51. Numbers 1 to 8 are Founders, 9 to 50 are Ambassadors."}
            autocomplete="off"
            onInput={(event) => setTypedNumber((event.currentTarget.value ?? "").trim())}
          ></s-text-field>
          <s-stack direction="inline" gap="base">
            <s-button type="submit" variant="primary" {...(saving ? { loading: true } : {})}>Add member</s-button>
            <s-button href="/app/members">Cancel</s-button>
          </s-stack>
        </s-stack>
      </Form>
    </s-section>
  );
}

export default function NewMember() {
  const result = useActionData<typeof action>();
  const added = result?.added;

  return (
    <s-page heading="Add member" inlineSize="small">
      <s-link slot="breadcrumb-actions" href="/app/members">Members</s-link>

      {result?.error && (
        <s-banner tone="critical" heading="The member was not added"><s-paragraph>{result.error}</s-paragraph></s-banner>
      )}
      {added && (
        <s-banner
          tone={added.mailed ? "success" : "warning"}
          heading={`Member ${numberLabel(added.number)} is added`}
        >
          <s-paragraph>
            {added.mailed
              ? "They got an email with a link to sign in."
              : "The email with the sign-in link could not be sent. Open the member and choose Send invite again."}
          </s-paragraph>
          <s-button slot="secondary-actions" href={`/app/members/${added.id}`}>Open member</s-button>
        </s-banner>
      )}

      {/* A new key empties the form once somebody was added. */}
      <NewMemberForm key={added?.id ?? "new"} />
    </s-page>
  );
}

export const meta = () => [{ title: "Add member" }];

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
