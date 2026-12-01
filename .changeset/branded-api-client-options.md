---
'@openapi-qraft/tanstack-query-react-plugin': minor
'@openapi-qraft/react': minor
'@qraft/plugin': patch
---

Add branded API client options generation and generic context typing for `qraftReactAPIClient`:

- **`@openapi-qraft/tanstack-query-react-plugin`**:
  - Add `--create-api-client-options-fn [functionName] [options...]` (supporting `filename:<name>` and `brand:<all | requestFn,baseUrl,queryClient>`, repeatable for multiple option factories) to generate branded client options factory modules and types.
  - Add the `optionsFn:<name>` sub-option to `--create-api-client-fn` to bind generated API client factories and contexts to specific branded options types.
  - Update generated `*Context.ts`, `create-api-client.ts`, and `index.ts` files to type contexts with branded options, re-export generated options factories/types from `index.ts`, and pass typed contexts directly to `qraftReactAPIClient` without casts.
- **`@openapi-qraft/react`**:
  - Add an optional third generic type parameter `Options extends CreateAPIQueryClientOptions = CreateAPIQueryClientOptions` to `qraftReactAPIClient` so it accepts `Context<Options | undefined>` (such as branded client options contexts) without type casts.
- **`@qraft/plugin`**:
  - Update `parseConfigToArgs` and `QraftCommand` to support optional variadic CLI flags (`[arg...]`) and empty arrays or maps in Redocly configuration.
