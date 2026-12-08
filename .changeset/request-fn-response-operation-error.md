---
'@openapi-qraft/tanstack-query-react-types': minor
'@openapi-qraft/tanstack-query-react-plugin': minor
'@openapi-qraft/react': patch
---

**Breaking change:** Remove internal `OperationError<TError>` wrapping from `RequestFnResponse`'s server-error branch and pass `OperationError<TError>` from generated `ServiceOperationQueryFn` / `ServiceOperationMutationFn` signatures instead.

Previously, `RequestFnResponse<TData, TError>` hardcoded the internal, non-overridable `OperationError<TError>` (`TError | Error`) on its server-error branch (`response: Response`), while generated direct-call operation signatures passed raw `TError`. As a result, overriding `OperationError` via `--override-import-type` did not apply cleanly to direct operation calls and leaked `| Error` onto server-error responses.

- **Generated services & custom `OperationError` overrides:** Regenerate your service files after upgrading. Direct operation calls now use `OperationError<TError>` consistently with `fetchQuery` / `queryOptions` / `mutationOptions`, and narrowing `if (res.response && res.error)` yields your `OperationError<TError>` directly without `| Error` (you no longer need a custom `RequestFnResponse` override to propagate a custom `OperationError` on server responses).
- **Custom / direct `requestFn` usage:** If you implement a custom generic `requestFn<TData, TError>(): Promise<RequestFnResponse<TData, TError>>` that returns `{ response, error: new Error(...) }` on the server-error branch without a cast, cast the return value to `RequestFnResponse<TData, TError>` or wrap the error accordingly. If you call `requestFn<TData, TError>` directly and expect `TError | Error` when `response` is present, pass `OperationError<TError>` as `TError`.
