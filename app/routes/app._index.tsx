import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import { backendForShop } from "../backend.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return { connected: backendForShop(session.shop) !== null };
};

export default function Index() {
  const { connected } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Primal 500" inlineSize="small">
      <s-section heading="Members">
        {connected ? (
          <s-stack gap="base">
            <s-paragraph>Find a member, add a new one, or suspend, remove and bring back members.</s-paragraph>
            <s-stack direction="inline">
              <s-button variant="primary" href="/app/members">Open members</s-button>
            </s-stack>
          </s-stack>
        ) : (
          <s-paragraph>This shop is not connected to the member system.</s-paragraph>
        )}
      </s-section>
      <s-section heading="Everything else">
        <s-stack gap="base">
          <s-paragraph>Orders and customers are right here in the Shopify admin. Auto Ships are in the Appstle app and reviews in the Judge.me app. Private chef applications arrive by email from the shop's contact form.</s-paragraph>
          <s-stack direction="inline" gap="base">
            <s-link href="shopify://admin/orders" target="_top">Orders</s-link>
            <s-link href="shopify://admin/customers" target="_top">Customers</s-link>
            <s-link href="shopify://admin/apps" target="_top">Apps</s-link>
          </s-stack>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const meta = () => [{ title: "Primal 500" }];

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
