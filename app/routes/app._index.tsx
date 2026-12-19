import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import { adminForShop } from "../backend.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return { adminUrl: adminForShop(session.shop) };
};

export default function Index() {
  const { adminUrl } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Primal 500" inlineSize="small">
      <s-section heading="Members">
        <s-stack gap="base">
          <s-paragraph>Find a member, add a new one, or suspend, remove and bring back members.</s-paragraph>
          <s-stack direction="inline">
            <s-button variant="primary" href="/app/members">Open members</s-button>
          </s-stack>
        </s-stack>
      </s-section>
      <s-section heading="Everything else">
        {adminUrl ? (
          <s-stack gap="base">
            <s-paragraph>Leads, orders, Auto Ships, private chefs, reviews and videos are still in the old admin. It asks you to sign in.</s-paragraph>
            <s-link href={adminUrl} target="_blank">Open the old admin</s-link>
          </s-stack>
        ) : (
          <s-paragraph>This shop is not connected to the member system.</s-paragraph>
        )}
      </s-section>
    </s-page>
  );
}

export const meta = () => [{ title: "Primal 500" }];

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
