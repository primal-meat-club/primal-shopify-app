import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apiVersion } from '../app/api-version.ts';

test('both Admin clients and webhook subscriptions use the backend-tested version', () => {
  assert.equal(apiVersion, '2026-07');
  const config = readFileSync('shopify.app.toml', 'utf8');
  assert.equal(config.match(/\[webhooks\][^[]*?^api_version = "([^"]+)"/m)?.[1], apiVersion);
  for (const file of ['.graphqlrc.ts', 'app/shopify.server.ts', 'app/supabase-session-storage.ts']) {
    assert.match(readFileSync(file, 'utf8'), /^\s*apiVersion,$/m);
  }
});

import { shopifyApi, Session } from '@shopify/shopify-api';

test('installed Shopify SDK sends Admin GraphQL to the configured path', async (t) => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (input) => {
    urls.push(String(input.url ?? input));
    return Response.json({ data: { shop: { name: 'example' } } });
  });
  await import('@shopify/shopify-api/adapters/node');
  const shop = 'example.myshopify.com';
  const client = shopifyApi({ apiKey: 'example', apiSecretKey: 'example', scopes: [],
    hostName: 'example.com', isEmbeddedApp: true, apiVersion });
  const session = new Session({ id: 'offline_' + shop, shop, state: 'test',
    isOnline: false, accessToken: 'test' });
  const result = await new client.clients.Graphql({ session }).request('{ shop { name } }');
  assert.equal(result.data.shop.name, 'example');
  assert.deepEqual(urls, ['https://' + shop + '/admin/api/' + apiVersion + '/graphql.json']);
});
