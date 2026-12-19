import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { placeView } from "./place.js";

const API = "shopify://customer-account/api/2026-10/graphql.json";
const BOXES = "https://primal500.com/pages/boxes";
const AUTO_SHIP = "https://primal500.com/apps/subscriptions";
const QUERY = `query YourPlace {
  customer {
    number: metafield(namespace: "primal", key: "member_number") { value }
    tier: metafield(namespace: "primal", key: "member_tier") { value }
    status: metafield(namespace: "primal", key: "place_status") { value }
    endsOn: metafield(namespace: "primal", key: "place_ends_on") { value }
  }
}`;

export default async () => {
  const view = await readPlace();
  if (view) render(<YourPlace view={view} />, document.body);
};

async function readPlace() {
  try {
    const response = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: QUERY }),
    });
    const { data, errors } = await response.json();
    if (!response.ok || errors?.length || !data?.customer) {
      throw new Error(`Shopify answered ${response.status}`);
    }
    const { number, tier, status, endsOn } = data.customer;
    return placeView({
      number: number?.value,
      tier: tier?.value,
      status: status?.value,
      endsOn: endsOn?.value,
    });
  } catch (error) {
    console.error("Your place could not be read", error);
    return null;
  }
}

function YourPlace({ view }) {
  const { i18n } = shopify;
  const day = (date) =>
    i18n.formatDate(date, {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
      inExtensionLocale: true,
    });
  const say = ([key, values]) =>
    i18n.translate(
      key,
      values?.date ? { ...values, date: day(values.date) } : values,
    );

  return (
    <s-section heading={i18n.translate("heading")}>
      <s-stack direction="block" gap="base">
        <s-text type="strong">{say(view.title)}</s-text>
        <s-paragraph>{say(view.text)}</s-paragraph>
        {view.ending && (
          <>
            <s-paragraph>{i18n.translate("endingHelp")}</s-paragraph>
            <s-stack direction="inline" gap="base">
              <s-button href={AUTO_SHIP}>{i18n.translate("manage")}</s-button>
              <s-button href={BOXES} variant="secondary">
                {i18n.translate("choose")}
              </s-button>
            </s-stack>
          </>
        )}
      </s-stack>
    </s-section>
  );
}
