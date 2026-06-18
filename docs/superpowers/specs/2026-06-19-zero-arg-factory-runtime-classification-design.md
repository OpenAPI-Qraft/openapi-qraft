# Zero-Arg Factory Runtime Classification

## Context

Generated factory entrypoints currently classify every zero-argument factory call as a React context client during usage collection. That makes calls like this require `reactContext` in the tree-shaking config:

```ts
const api = createAllCallbacksReactAPIClient();
```

This is too implicit. The plugin should not infer React/context behavior from zero-argument arity alone. The entrypoint config should be the source of truth.

## Decision

Use configured `reactContext` to classify zero-argument generated factory calls.

- If a `clientFactory` entrypoint has `reactContext`, a zero-argument factory call is a context runtime.
- If a `clientFactory` entrypoint does not have `reactContext`, a zero-argument factory call is a no-options/non-React runtime.
- The plugin does not try to prove from the factory implementation that the factory is actually React-aware.
- Incorrect config can produce incorrect output; that is accepted as user configuration responsibility.

## Runtime Model

For configured React factories:

```ts
createAllCallbacksReactAPIClient();
```

is treated as context-backed and generated wrappers may call:

```ts
qraftReactAPIClient(operation, callbacks, InternalReactAPIClientContext);
```

For factories without configured `reactContext`:

```ts
createAllCallbacksReactAPIClient();
```

is treated as no-options/non-React and generated wrappers may call:

```ts
qraftAPIClient(operation, callbacks);
```

Explicit options calls continue to use the runtime argument from the call site:

```ts
createAllCallbacksReactAPIClient({
  queryClient,
  requestFn,
  baseUrl: 'https://example.com',
});
```

## Behavioral Changes

The usage collector should no longer do:

```ts
args.length === 0 -> mode: context
```

Instead it should use the normalized entrypoint:

```ts
args.length === 0 && entrypoint.reactContext -> mode: context
args.length === 0 && !entrypoint.reactContext -> mode: none
```

As a result, `context-client-unresolved` should not be emitted solely because a configured generated factory has a zero-argument call and no `reactContext`. That diagnostic remains valid only when the collector has actually classified a client as context-backed but cannot resolve the configured context runtime.

## Testing

Add focused tree-shaking-plugin tests for generated `clientFactory` entrypoints:

- zero-argument factory with configured `reactContext` emits React wrapper fallback with the configured context import;
- zero-argument factory without configured `reactContext` emits non-React/no-options wrapper fallback and does not emit `context-client-unresolved`;
- explicit options calls remain source-preserving for runtime options and do not depend on configured `reactContext`.

## Out Of Scope

- Static analysis of factory implementation bodies to infer whether a factory is React-aware.
- Diagnostics for semantically incorrect user config where a real React/context factory is configured without `reactContext`.
- Support for generic factories without embedded/static `services`.
