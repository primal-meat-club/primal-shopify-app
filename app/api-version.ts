import type { ApiVersion } from "@shopify/shopify-api";

// The installed SDK predates this stable version. Both clients pass it through
// to the Admin API. Keep the webhook setting aligned with the backend fixtures.
export const apiVersion = "2026-07" as ApiVersion;
