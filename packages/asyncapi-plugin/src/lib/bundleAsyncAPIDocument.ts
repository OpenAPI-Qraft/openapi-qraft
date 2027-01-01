import path from 'node:path';
import { URL } from 'node:url';
import { QraftCliError } from '@qraft/plugin';

export type AsyncAPISchemaObject = Record<string, unknown>;

export type ComponentBucket =
  | 'schemas'
  | 'servers'
  | 'channels'
  | 'operations'
  | 'messages'
  | 'securitySchemes'
  | 'serverVariables'
  | 'parameters'
  | 'correlationIds'
  | 'replies'
  | 'replyAddresses'
  | 'externalDocs'
  | 'tags'
  | 'operationTraits'
  | 'messageTraits'
  | 'serverBindings'
  | 'channelBindings'
  | 'operationBindings'
  | 'messageBindings';

export interface LoadedExternalDocument {
  /** Parsed JSON or YAML content of the external document. */
  document: unknown;
  /** Final canonical URI after any HTTP redirects, used to resolve relative `$ref`s inside this document. */
  finalUri?: string;
}

export interface BundleAsyncAPIDocumentOptions {
  /**
   * Canonical base URI of the root document (`file://...` or `http(s)://...`),
   * or `undefined` when loaded from an in-memory stream such as standard input.
   */
  baseUri?: string;
  /** Loads and parses an external document by its canonical URI without a fragment. */
  loadDocument: (canonicalUri: string) => Promise<LoadedExternalDocument>;
}

const COMPONENT_BUCKETS: ReadonlySet<string> = new Set<ComponentBucket>([
  'schemas',
  'servers',
  'channels',
  'operations',
  'messages',
  'securitySchemes',
  'serverVariables',
  'parameters',
  'correlationIds',
  'replies',
  'replyAddresses',
  'externalDocs',
  'tags',
  'operationTraits',
  'messageTraits',
  'serverBindings',
  'channelBindings',
  'operationBindings',
  'messageBindings',
]);

const SCHEMA_LITERAL_DATA_KEYS = new Set([
  'default',
  'const',
  'enum',
  'examples',
  'example',
]);

const SCHEMA_MAP_KEYS = new Set([
  'properties',
  'patternProperties',
  '$defs',
  'definitions',
  'dependentSchemas',
  'dependencies',
]);

const SCHEMA_ARRAY_KEYS = new Set(['allOf', 'anyOf', 'oneOf', 'prefixItems']);

const SCHEMA_SINGLE_KEYS = new Set([
  'additionalProperties',
  'additionalItems',
  'not',
  'if',
  'then',
  'else',
  'contains',
  'propertyNames',
  'unevaluatedItems',
  'unevaluatedProperties',
  'contentSchema',
  'schema',
]);

const SCHEMA_CONTAINER_BUCKETS: ReadonlySet<ComponentBucket> = new Set([
  'schemas',
  'messages',
  'messageTraits',
  'channels',
  'operations',
  'replies',
  'operationTraits',
]);

interface RegisteredSchemaId {
  document: unknown;
  documentUri: string | undefined;
  isRootDocument: boolean;
  baseUri: string;
  pointerSegments: readonly string[];
}

interface BundlerState {
  rootBaseUri: string | undefined;
  rootDocument: AsyncAPISchemaObject;
  loadDocument: (canonicalUri: string) => Promise<LoadedExternalDocument>;
  documentCache: Map<string, Promise<LoadedExternalDocument>>;
  registeredSchemaKeys: Set<string>;
  schemaIdRegistry: Map<string, RegisteredSchemaId>;
  hoistedRefs: Map<string, string>;
  hoistedBuckets: Map<ComponentBucket, Map<string, unknown>>;
  reservedKeysByBucket: Map<ComponentBucket, Set<string>>;
}

interface ParsedRef {
  documentPart: string;
  fragmentPart: string;
  isLocal: boolean;
}

/**
 * Bundles external `$ref` targets in an AsyncAPI 3.x document into local `components/*` sections.
 *
 * @returns A cloned AsyncAPI document whose external `$ref`s are hoisted into `components/*`
 * while preserving all root internal `#/...` references.
 * @throws {QraftCliError} When an external `$ref` cannot be resolved, violates scheme security,
 * or references a missing JSON Pointer fragment.
 * @remarks Never mutates the input `rootDocument`. Handles circular external references,
 * chained external references, local pointers inside external documents, and deterministic
 * collision-free naming (`_2`, `_3`, ...).
 */
export async function bundleAsyncAPIDocument(
  rootDocument: AsyncAPISchemaObject,
  options: BundleAsyncAPIDocumentOptions
): Promise<AsyncAPISchemaObject> {
  const rootBaseUri = options.baseUri
    ? normalizeDocumentUri(options.baseUri)
    : undefined;

  const state: BundlerState = {
    rootBaseUri,
    rootDocument,
    loadDocument: options.loadDocument,
    documentCache: new Map(),
    registeredSchemaKeys: new Set(),
    schemaIdRegistry: new Map(),
    hoistedRefs: new Map(),
    hoistedBuckets: new Map(),
    reservedKeysByBucket: collectInitialReservedKeys(rootDocument),
  };

  if (rootBaseUri !== undefined) {
    state.registeredSchemaKeys.add(`${rootBaseUri}::root`);
  }
  registerSchemaIds(
    rootDocument,
    rootBaseUri,
    rootBaseUri,
    true,
    'schemas',
    true,
    state
  );

  const bundledRoot = (await bundleValue(
    rootDocument,
    rootDocument,
    rootBaseUri,
    rootBaseUri,
    true,
    [],
    state
  )) as AsyncAPISchemaObject;

  return mergeHoistedComponents(bundledRoot, state.hoistedBuckets);
}

/**
 * Infers the AsyncAPI 3.x `components` bucket for a `$ref` located at `pathSegments`.
 *
 * @returns The target `ComponentBucket` name in `components/*`.
 */
export function inferComponentBucket(
  pathSegments: readonly string[]
): ComponentBucket {
  if (pathSegments.length === 0) {
    return 'schemas';
  }

  const [rootKey, secondKey] = pathSegments;

  if (
    rootKey === 'components' &&
    pathSegments.length >= 3 &&
    isComponentBucket(secondKey)
  ) {
    return classifySubPath(secondKey, pathSegments.slice(3));
  }

  if (rootKey === 'info') {
    if (secondKey === 'tags' && pathSegments.length >= 3) {
      return classifySubPath('tags', pathSegments.slice(3));
    }
    if (secondKey === 'externalDocs') {
      return 'externalDocs';
    }
  }

  if (rootKey === 'servers' && pathSegments.length >= 2) {
    return classifySubPath('servers', pathSegments.slice(2));
  }

  if (rootKey === 'channels' && pathSegments.length >= 2) {
    return classifySubPath('channels', pathSegments.slice(2));
  }

  if (rootKey === 'operations' && pathSegments.length >= 2) {
    return classifySubPath('operations', pathSegments.slice(2));
  }

  return 'schemas';
}

/**
 * Checks whether `value` is a non-null plain object (excluding arrays, dates, and regular expressions).
 *
 * @returns `true` if `value` is a plain object record.
 */
export function isPlainObject(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof RegExp)
  );
}

async function bundleValue(
  value: unknown,
  currentDocument: unknown,
  currentDocumentUri: string | undefined,
  activeBaseUri: string | undefined,
  isRootDocument: boolean,
  pathSegments: readonly string[],
  state: BundlerState
): Promise<unknown> {
  if (Array.isArray(value)) {
    const result: unknown[] = [];
    for (let index = 0; index < value.length; index++) {
      result.push(
        await bundleValue(
          value[index],
          currentDocument,
          currentDocumentUri,
          activeBaseUri,
          isRootDocument,
          [...pathSegments, String(index)],
          state
        )
      );
    }
    return result;
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const nextBaseUri = resolveSchemaBaseUri(
    value,
    pathSegments,
    currentDocumentUri,
    activeBaseUri
  );

  if (typeof value.$ref === 'string') {
    return bundleReferenceObject(
      value,
      value.$ref,
      currentDocument,
      currentDocumentUri,
      nextBaseUri,
      isRootDocument,
      pathSegments,
      state
    );
  }

  const result: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(value)) {
    setOwnProperty(
      result,
      key,
      isLiteralDataChild(pathSegments, key)
        ? cloneLiteralValue(entryValue)
        : await bundleValue(
            entryValue,
            currentDocument,
            currentDocumentUri,
            nextBaseUri,
            isRootDocument,
            [...pathSegments, key],
            state
          )
    );
  }
  return result;
}

async function bundleReferenceObject(
  refObject: Record<string, unknown>,
  ref: string,
  currentDocument: unknown,
  currentDocumentUri: string | undefined,
  activeBaseUri: string | undefined,
  isRootDocument: boolean,
  pathSegments: readonly string[],
  state: BundlerState
): Promise<Record<string, unknown>> {
  const { $ref: _originalRef, ...siblingEntries } = refObject;
  const bundledSiblings = await bundleSiblingEntries(
    siblingEntries,
    currentDocument,
    currentDocumentUri,
    activeBaseUri,
    isRootDocument,
    pathSegments,
    state
  );

  const parsedRef = parseRefString(ref);

  // Preserve root document internal references untouched (topology & $refs metadata invariant).
  if (parsedRef.isLocal && isRootDocument) {
    return {
      $ref: ref,
      ...bundledSiblings,
    };
  }

  const bucket = inferComponentBucket(pathSegments);
  const sourceLabel = currentDocumentUri ?? '<stdin>';

  let targetDocumentUri: string;
  let targetDocument: unknown;
  let pointerSegments: string[];

  if (parsedRef.isLocal) {
    if (!currentDocumentUri) {
      throw new QraftCliError(
        `Cannot resolve local $ref "${ref}" inside an anonymous external document.`,
        { code: 'ERR_UNRESOLVABLE_REF' }
      );
    }
    targetDocumentUri = currentDocumentUri;
    targetDocument = currentDocument;
    pointerSegments = parseFragmentPointer(
      parsedRef.fragmentPart,
      ref,
      sourceLabel
    );
  } else {
    targetDocumentUri = resolveExternalDocumentUri(
      parsedRef.documentPart,
      ref,
      currentDocumentUri,
      activeBaseUri
    );

    const registeredIdTarget = state.schemaIdRegistry.get(targetDocumentUri);
    if (registeredIdTarget) {
      const fragmentSegments = parseFragmentPointer(
        parsedRef.fragmentPart,
        ref,
        sourceLabel
      );
      const combinedPointerSegments = [
        ...registeredIdTarget.pointerSegments,
        ...fragmentSegments,
      ];

      if (
        registeredIdTarget.isRootDocument ||
        registeredIdTarget.documentUri === undefined
      ) {
        resolvePointerSegments(
          state.rootDocument,
          combinedPointerSegments,
          ref,
          sourceLabel,
          registeredIdTarget.documentUri ?? '<stdin>'
        );
        return {
          $ref: formatLocalPointer(combinedPointerSegments),
          ...bundledSiblings,
        };
      }

      targetDocument = registeredIdTarget.document;
      targetDocumentUri = registeredIdTarget.documentUri;
      pointerSegments = combinedPointerSegments;
    } else if (
      state.rootBaseUri !== undefined &&
      targetDocumentUri === state.rootBaseUri
    ) {
      // If an external document references back to the root document (with or without a fragment),
      // verify the target exists and rewrite directly to the local root pointer instead of re-hoisting root.
      const rootPointerSegments = parseFragmentPointer(
        parsedRef.fragmentPart,
        ref,
        sourceLabel
      );
      resolvePointerSegments(
        state.rootDocument,
        rootPointerSegments,
        ref,
        sourceLabel,
        targetDocumentUri
      );
      return {
        $ref: formatLocalPointer(rootPointerSegments),
        ...bundledSiblings,
      };
    } else {
      const loadedExternal = await loadCachedDocument(
        targetDocumentUri,
        ref,
        sourceLabel,
        bucket,
        state
      );
      targetDocument = loadedExternal.document;
      if (loadedExternal.finalUri) {
        targetDocumentUri = normalizeDocumentUri(loadedExternal.finalUri);
      }
      pointerSegments = parseFragmentPointer(
        parsedRef.fragmentPart,
        ref,
        sourceLabel
      );
    }
  }

  const targetValue = resolvePointerSegments(
    targetDocument,
    pointerSegments,
    ref,
    sourceLabel,
    targetDocumentUri
  );

  const targetIsAsyncApiRoot =
    isPlainObject(targetDocument) &&
    typeof targetDocument.asyncapi === 'string';
  if (
    targetDocument !== state.rootDocument &&
    !targetIsAsyncApiRoot &&
    bucket === 'schemas' &&
    pointerSegments.length > 0
  ) {
    const splitIndex = findSchemaRootSplitIndex(pointerSegments);
    if (splitIndex > 0) {
      const rootPrefix = pointerSegments.slice(0, splitIndex);
      const schemaRootKey = `${targetDocumentUri}::schema-root::${JSON.stringify(rootPrefix)}`;
      if (!state.registeredSchemaKeys.has(schemaRootKey)) {
        state.registeredSchemaKeys.add(schemaRootKey);
        const rootNode = resolvePointerSegments(
          targetDocument,
          rootPrefix,
          ref,
          sourceLabel,
          targetDocumentUri
        );
        registerSchemaIds(
          targetDocument,
          targetDocumentUri,
          targetDocumentUri,
          false,
          'schemas',
          false,
          state,
          { node: rootNode, pointerSegments: rootPrefix }
        );
      }
    }
  }

  const canonicalPointer =
    pointerSegments.length === 0
      ? ''
      : `/${pointerSegments.map(escapeJsonPointerSegment).join('/')}`;
  const hoistedRefKey = `${bucket}::${targetDocumentUri}#${canonicalPointer}`;

  const existingLocalRef = state.hoistedRefs.get(hoistedRefKey);
  if (existingLocalRef) {
    return {
      $ref: existingLocalRef,
      ...bundledSiblings,
    };
  }

  const baseName = deriveComponentName(targetDocumentUri, pointerSegments);
  const assignedKey = reserveComponentKey(
    bucket,
    baseName,
    state.reservedKeysByBucket
  );
  const localRef = `#/components/${bucket}/${formatUriFragmentSegment(assignedKey)}`;

  // Register the hoisted target BEFORE recursing so direct and mutual cycles terminate cleanly.
  state.hoistedRefs.set(hoistedRefKey, localRef);
  const bucketMap = getOrCreateBucketMap(state.hoistedBuckets, bucket);
  bucketMap.set(assignedKey, undefined);

  const targetBaseUri = resolvePointerBaseUri(
    targetDocument,
    pointerSegments,
    targetDocumentUri,
    bucket
  );
  const bundledTarget = await bundleValue(
    targetValue,
    targetDocument,
    targetDocumentUri,
    targetBaseUri,
    false,
    ['components', bucket, assignedKey],
    state
  );
  bucketMap.set(assignedKey, bundledTarget);

  return {
    $ref: localRef,
    ...bundledSiblings,
  };
}

async function bundleSiblingEntries(
  siblingEntries: Record<string, unknown>,
  currentDocument: unknown,
  currentDocumentUri: string | undefined,
  activeBaseUri: string | undefined,
  isRootDocument: boolean,
  pathSegments: readonly string[],
  state: BundlerState
): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(siblingEntries)) {
    setOwnProperty(
      result,
      key,
      isLiteralDataChild(pathSegments, key)
        ? cloneLiteralValue(entryValue)
        : await bundleValue(
            entryValue,
            currentDocument,
            currentDocumentUri,
            activeBaseUri,
            isRootDocument,
            [...pathSegments, key],
            state
          )
    );
  }
  return result;
}

function isLiteralDataChild(
  pathSegments: readonly string[],
  key: string
): boolean {
  const resolved = resolveContextAtPath(pathSegments);
  if (!resolved) {
    return false;
  }

  return isLiteralDataChildForContext(resolved, key);
}

function isLiteralDataChildForContext(
  resolved: { context: ComponentBucket; remaining: readonly string[] },
  key: string
): boolean {
  const { context, remaining } = resolved;

  if (context === 'schemas') {
    return isAtSchemaNode(remaining) && SCHEMA_LITERAL_DATA_KEYS.has(key);
  }

  if (
    (context === 'messages' || context === 'messageTraits') &&
    remaining.length === 0
  ) {
    return key === 'examples';
  }

  if (
    (context === 'parameters' || context === 'serverVariables') &&
    remaining.length === 0
  ) {
    return key === 'default' || key === 'enum' || key === 'examples';
  }

  return false;
}

function resolveContextAtPath(
  pathSegments: readonly string[]
): { context: ComponentBucket; remaining: readonly string[] } | undefined {
  if (pathSegments.length < 2) {
    return undefined;
  }

  const [rootKey, secondKey] = pathSegments;

  if (
    rootKey === 'components' &&
    pathSegments.length >= 3 &&
    isComponentBucket(secondKey)
  ) {
    return advanceContext(secondKey, pathSegments.slice(3));
  }

  if (rootKey === 'servers') {
    return advanceContext('servers', pathSegments.slice(2));
  }

  if (rootKey === 'channels') {
    return advanceContext('channels', pathSegments.slice(2));
  }

  if (rootKey === 'operations') {
    return advanceContext('operations', pathSegments.slice(2));
  }

  return undefined;
}

function advanceContext(
  context: ComponentBucket,
  rest: readonly string[]
): { context: ComponentBucket; remaining: readonly string[] } {
  if (rest.length === 0 || context === 'schemas') {
    return { context, remaining: rest };
  }

  const [head] = rest;

  switch (context) {
    case 'servers': {
      if (head === 'variables' && rest.length >= 2) {
        return advanceContext('serverVariables', rest.slice(2));
      }
      if (head === 'bindings') {
        return { context: 'serverBindings', remaining: rest.slice(1) };
      }
      return { context, remaining: rest };
    }
    case 'channels': {
      if (head === 'servers' && rest.length >= 2) {
        return advanceContext('servers', rest.slice(2));
      }
      if (head === 'messages' && rest.length >= 2) {
        return advanceContext('messages', rest.slice(2));
      }
      if (head === 'parameters' && rest.length >= 2) {
        return advanceContext('parameters', rest.slice(2));
      }
      if (head === 'bindings') {
        return { context: 'channelBindings', remaining: rest.slice(1) };
      }
      return { context, remaining: rest };
    }
    case 'operations': {
      if (head === 'channel') {
        return advanceContext('channels', rest.slice(1));
      }
      if (head === 'messages' && rest.length >= 2) {
        return advanceContext('messages', rest.slice(2));
      }
      if (head === 'reply') {
        return advanceContext('replies', rest.slice(1));
      }
      if (head === 'traits' && rest.length >= 2) {
        return advanceContext('operationTraits', rest.slice(2));
      }
      if (head === 'bindings') {
        return { context: 'operationBindings', remaining: rest.slice(1) };
      }
      return { context, remaining: rest };
    }
    case 'replies': {
      if (head === 'channel') {
        return advanceContext('channels', rest.slice(1));
      }
      if (head === 'messages' && rest.length >= 2) {
        return advanceContext('messages', rest.slice(2));
      }
      if (head === 'address') {
        return { context: 'replyAddresses', remaining: rest.slice(1) };
      }
      return { context, remaining: rest };
    }
    case 'messages': {
      if (head === 'payload' || head === 'headers') {
        return { context: 'schemas', remaining: rest.slice(1) };
      }
      if (head === 'traits' && rest.length >= 2) {
        return advanceContext('messageTraits', rest.slice(2));
      }
      if (head === 'correlationId') {
        return { context: 'correlationIds', remaining: rest.slice(1) };
      }
      if (head === 'bindings') {
        return { context: 'messageBindings', remaining: rest.slice(1) };
      }
      return { context, remaining: rest };
    }
    case 'messageTraits': {
      if (head === 'headers') {
        return { context: 'schemas', remaining: rest.slice(1) };
      }
      if (head === 'correlationId') {
        return { context: 'correlationIds', remaining: rest.slice(1) };
      }
      if (head === 'bindings') {
        return { context: 'messageBindings', remaining: rest.slice(1) };
      }
      return { context, remaining: rest };
    }
    case 'operationTraits': {
      if (head === 'reply') {
        return advanceContext('replies', rest.slice(1));
      }
      if (head === 'bindings') {
        return { context: 'operationBindings', remaining: rest.slice(1) };
      }
      return { context, remaining: rest };
    }
    default:
      return { context, remaining: rest };
  }
}

function isAtSchemaNode(remaining: readonly string[]): boolean {
  let index = 0;
  while (index < remaining.length) {
    const segment = remaining[index];

    if (SCHEMA_MAP_KEYS.has(segment) || SCHEMA_ARRAY_KEYS.has(segment)) {
      if (index + 1 >= remaining.length) {
        return false;
      }
      index += 2;
      continue;
    }

    if (segment === 'items') {
      if (index + 1 < remaining.length && /^\d+$/.test(remaining[index + 1])) {
        index += 2;
      } else {
        index += 1;
      }
      continue;
    }

    if (SCHEMA_SINGLE_KEYS.has(segment)) {
      index += 1;
      continue;
    }

    return false;
  }

  return true;
}

function cloneLiteralValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(cloneLiteralValue);
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const copy: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(value)) {
    setOwnProperty(copy, key, cloneLiteralValue(entryValue));
  }
  return copy;
}

function classifySubPath(
  context: ComponentBucket,
  rest: readonly string[]
): ComponentBucket {
  if (rest.length === 0 || context === 'schemas') {
    return context;
  }

  const [head] = rest;

  switch (context) {
    case 'servers': {
      if (head === 'variables' && rest.length >= 2) {
        return 'serverVariables';
      }
      if (head === 'security' && rest.length >= 2) {
        return 'securitySchemes';
      }
      if (head === 'tags' && rest.length >= 2) {
        return classifySubPath('tags', rest.slice(2));
      }
      if (head === 'externalDocs') {
        return 'externalDocs';
      }
      if (head === 'bindings') {
        return 'serverBindings';
      }
      return 'schemas';
    }

    case 'channels': {
      if (head === 'servers' && rest.length >= 2) {
        return classifySubPath('servers', rest.slice(2));
      }
      if (head === 'messages' && rest.length >= 2) {
        return classifySubPath('messages', rest.slice(2));
      }
      if (head === 'parameters' && rest.length >= 2) {
        return classifySubPath('parameters', rest.slice(2));
      }
      if (head === 'tags' && rest.length >= 2) {
        return classifySubPath('tags', rest.slice(2));
      }
      if (head === 'externalDocs') {
        return 'externalDocs';
      }
      if (head === 'bindings') {
        return 'channelBindings';
      }
      return 'schemas';
    }

    case 'operations': {
      if (head === 'channel') {
        return classifySubPath('channels', rest.slice(1));
      }
      if (head === 'messages' && rest.length >= 2) {
        return classifySubPath('messages', rest.slice(2));
      }
      if (head === 'reply') {
        return classifySubPath('replies', rest.slice(1));
      }
      if (head === 'traits' && rest.length >= 2) {
        return classifySubPath('operationTraits', rest.slice(2));
      }
      if (head === 'security' && rest.length >= 2) {
        return 'securitySchemes';
      }
      if (head === 'tags' && rest.length >= 2) {
        return classifySubPath('tags', rest.slice(2));
      }
      if (head === 'externalDocs') {
        return 'externalDocs';
      }
      if (head === 'bindings') {
        return 'operationBindings';
      }
      return 'schemas';
    }

    case 'replies': {
      if (head === 'channel') {
        return classifySubPath('channels', rest.slice(1));
      }
      if (head === 'messages' && rest.length >= 2) {
        return classifySubPath('messages', rest.slice(2));
      }
      if (head === 'address') {
        return 'replyAddresses';
      }
      return 'schemas';
    }

    case 'messages': {
      if (head === 'payload' || head === 'headers') {
        return 'schemas';
      }
      if (head === 'correlationId') {
        return 'correlationIds';
      }
      if (head === 'traits' && rest.length >= 2) {
        return classifySubPath('messageTraits', rest.slice(2));
      }
      if (head === 'tags' && rest.length >= 2) {
        return classifySubPath('tags', rest.slice(2));
      }
      if (head === 'externalDocs') {
        return 'externalDocs';
      }
      if (head === 'bindings') {
        return 'messageBindings';
      }
      return 'schemas';
    }

    case 'messageTraits': {
      if (head === 'headers') {
        return 'schemas';
      }
      if (head === 'correlationId') {
        return 'correlationIds';
      }
      if (head === 'tags' && rest.length >= 2) {
        return classifySubPath('tags', rest.slice(2));
      }
      if (head === 'externalDocs') {
        return 'externalDocs';
      }
      if (head === 'bindings') {
        return 'messageBindings';
      }
      return 'schemas';
    }

    case 'operationTraits': {
      if (head === 'reply') {
        return classifySubPath('replies', rest.slice(1));
      }
      if (head === 'security' && rest.length >= 2) {
        return 'securitySchemes';
      }
      if (head === 'tags' && rest.length >= 2) {
        return classifySubPath('tags', rest.slice(2));
      }
      if (head === 'externalDocs') {
        return 'externalDocs';
      }
      if (head === 'bindings') {
        return 'operationBindings';
      }
      return 'schemas';
    }

    case 'tags': {
      if (head === 'externalDocs') {
        return 'externalDocs';
      }
      return 'schemas';
    }

    case 'parameters': {
      return 'schemas';
    }

    default:
      return 'schemas';
  }
}

function parseRefString(ref: string): ParsedRef {
  if (ref === '') {
    return {
      documentPart: '',
      fragmentPart: '',
      isLocal: true,
    };
  }

  const hashIndex = ref.indexOf('#');
  if (hashIndex === 0) {
    return {
      documentPart: '',
      fragmentPart: ref.slice(1),
      isLocal: true,
    };
  }

  if (hashIndex === -1) {
    return {
      documentPart: ref,
      fragmentPart: '',
      isLocal: false,
    };
  }

  return {
    documentPart: ref.slice(0, hashIndex),
    fragmentPart: ref.slice(hashIndex + 1),
    isLocal: false,
  };
}

function resolveSchemaBaseUri(
  value: Record<string, unknown>,
  pathSegments: readonly string[],
  currentDocumentUri: string | undefined,
  activeBaseUri: string | undefined
): string | undefined {
  const resolved = resolveContextAtPath(pathSegments);
  if (
    !resolved ||
    resolved.context !== 'schemas' ||
    !isAtSchemaNode(resolved.remaining)
  ) {
    return activeBaseUri;
  }

  return resolveIdBaseUri(value.$id, currentDocumentUri, activeBaseUri);
}

function resolvePointerBaseUri(
  targetDocument: unknown,
  pointerSegments: readonly string[],
  targetDocumentUri: string,
  bucket: ComponentBucket
): string | undefined {
  if (pointerSegments.length === 0) {
    return targetDocumentUri;
  }

  const hasAsyncApiRoot =
    isPlainObject(targetDocument) &&
    typeof targetDocument.asyncapi === 'string';
  const ancestorSegments = pointerSegments.slice(0, -1);
  const schemaRootSplitIndex =
    !hasAsyncApiRoot && bucket === 'schemas'
      ? findSchemaRootSplitIndex(pointerSegments)
      : 0;

  let baseUri: string | undefined = targetDocumentUri;
  let current: unknown = targetDocument;

  for (let index = 0; index <= ancestorSegments.length; index++) {
    if (index >= schemaRootSplitIndex) {
      const prefix = ancestorSegments.slice(schemaRootSplitIndex, index);
      if (
        isPlainObject(current) &&
        isSchemaContextPath(prefix, hasAsyncApiRoot, bucket)
      ) {
        baseUri = resolveIdBaseUri(current.$id, targetDocumentUri, baseUri);
      }
    }

    if (index < ancestorSegments.length) {
      const segment = ancestorSegments[index];
      if (Array.isArray(current)) {
        current = current[Number(segment)];
      } else if (
        isPlainObject(current) &&
        Object.prototype.hasOwnProperty.call(current, segment)
      ) {
        current = current[segment];
      } else {
        break;
      }
    }
  }

  return baseUri;
}

function findSchemaRootSplitIndex(pointerSegments: readonly string[]): number {
  for (let splitIndex = 0; splitIndex <= pointerSegments.length; splitIndex++) {
    if (isAtSchemaNode(pointerSegments.slice(splitIndex))) {
      return splitIndex;
    }
  }
  return pointerSegments.length;
}

function isSchemaContextPath(
  prefix: readonly string[],
  hasAsyncApiRoot: boolean,
  bucket: ComponentBucket
): boolean {
  if (hasAsyncApiRoot) {
    const resolved = resolveContextAtPath(prefix);
    return (
      resolved !== undefined &&
      resolved.context === 'schemas' &&
      isAtSchemaNode(resolved.remaining)
    );
  }

  const resolved = advanceContext(bucket, prefix);
  return resolved.context === 'schemas' && isAtSchemaNode(resolved.remaining);
}

function resolveIdBaseUri(
  rawId: unknown,
  currentDocumentUri: string | undefined,
  activeBaseUri: string | undefined
): string | undefined {
  if (typeof rawId !== 'string') {
    return activeBaseUri;
  }

  const hashIndex = rawId.indexOf('#');
  const idDocPart = (
    hashIndex === -1 ? rawId : rawId.slice(0, hashIndex)
  ).trim();
  if (idDocPart === '') {
    return activeBaseUri;
  }

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(idDocPart);
  const resolutionBase = activeBaseUri ?? currentDocumentUri;

  let resolvedUrl: URL;
  try {
    resolvedUrl = hasExplicitScheme
      ? new URL(idDocPart)
      : new URL(idDocPart, resolutionBase);
  } catch {
    return activeBaseUri;
  }

  if (
    resolvedUrl.protocol !== 'file:' &&
    resolvedUrl.protocol !== 'http:' &&
    resolvedUrl.protocol !== 'https:'
  ) {
    return activeBaseUri;
  }

  resolvedUrl.hash = '';
  return resolvedUrl.href;
}

function resolveExternalDocumentUri(
  documentPart: string,
  fullRef: string,
  currentDocumentUri: string | undefined,
  activeBaseUri: string | undefined
): string {
  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(documentPart);
  const resolutionBase = activeBaseUri ?? currentDocumentUri;
  let targetUrl: URL;

  if (hasExplicitScheme) {
    try {
      targetUrl = new URL(documentPart);
    } catch (error) {
      throw new QraftCliError(
        `Invalid external $ref URI "${fullRef}" in "${currentDocumentUri ?? '<stdin>'}".`,
        { code: 'ERR_UNRESOLVABLE_REF', cause: error }
      );
    }
  } else {
    if (!resolutionBase) {
      throw new QraftCliError(
        `Cannot resolve relative external $ref "${fullRef}" without a base file path or URL.`,
        { code: 'ERR_UNRESOLVABLE_REF' }
      );
    }

    try {
      targetUrl = new URL(documentPart, resolutionBase);
    } catch (error) {
      throw new QraftCliError(
        `Invalid relative external $ref "${fullRef}" resolved against "${resolutionBase}".`,
        { code: 'ERR_UNRESOLVABLE_REF', cause: error }
      );
    }
  }

  if (
    currentDocumentUri !== undefined &&
    isRemoteHttpUri(currentDocumentUri) &&
    targetUrl.protocol === 'file:'
  ) {
    throw new QraftCliError(
      `Remote AsyncAPI document "${currentDocumentUri}" is not allowed to reference local file "${fullRef}".`,
      { code: 'ERR_FORBIDDEN_REF_SCHEME' }
    );
  }

  if (
    targetUrl.protocol !== 'file:' &&
    targetUrl.protocol !== 'http:' &&
    targetUrl.protocol !== 'https:'
  ) {
    throw new QraftCliError(
      `Unsupported protocol "${targetUrl.protocol}" in external $ref "${fullRef}" (referenced from "${currentDocumentUri ?? '<stdin>'}").`,
      { code: 'ERR_UNRESOLVABLE_REF' }
    );
  }

  targetUrl.hash = '';
  return targetUrl.href;
}

function registerSchemaIds(
  document: unknown,
  documentUri: string | undefined,
  initialBaseUri: string | undefined,
  isAsyncApiRoot: boolean,
  bucket: ComponentBucket,
  isRootDocument: boolean,
  state: BundlerState,
  startAt?: { node: unknown; pointerSegments: readonly string[] }
): void {
  const basePointerSegments = startAt?.pointerSegments ?? [];

  const visit = (
    node: unknown,
    currentBaseUri: string | undefined,
    relativeSegments: readonly string[]
  ): void => {
    if (Array.isArray(node)) {
      for (let index = 0; index < node.length; index++) {
        visit(node[index], currentBaseUri, [
          ...relativeSegments,
          String(index),
        ]);
      }
      return;
    }

    if (!isPlainObject(node)) {
      return;
    }

    let nextBaseUri = currentBaseUri;
    if (isSchemaContextPath(relativeSegments, isAsyncApiRoot, bucket)) {
      nextBaseUri = resolveIdBaseUri(node.$id, documentUri, currentBaseUri);
      if (
        nextBaseUri !== undefined &&
        documentUri !== undefined &&
        isRemoteHttpUri(documentUri) &&
        nextBaseUri.startsWith('file:')
      ) {
        return;
      }

      if (
        nextBaseUri !== undefined &&
        nextBaseUri !== currentBaseUri &&
        !state.schemaIdRegistry.has(nextBaseUri)
      ) {
        state.schemaIdRegistry.set(nextBaseUri, {
          document,
          documentUri,
          isRootDocument,
          baseUri: nextBaseUri,
          pointerSegments: [...basePointerSegments, ...relativeSegments],
        });
      }
    }

    for (const [key, entryValue] of Object.entries(node)) {
      const shouldSkipLiteral = isAsyncApiRoot
        ? isLiteralDataChild(relativeSegments, key)
        : isLiteralDataChildForContext(
            advanceContext(bucket, relativeSegments),
            key
          );
      if (shouldSkipLiteral) {
        continue;
      }
      visit(entryValue, nextBaseUri, [...relativeSegments, key]);
    }
  };

  visit(startAt ? startAt.node : document, initialBaseUri, []);
}

async function loadCachedDocument(
  canonicalUri: string,
  ref: string,
  sourceLabel: string,
  bucket: ComponentBucket,
  state: BundlerState
): Promise<LoadedExternalDocument> {
  let pending = state.documentCache.get(canonicalUri);
  if (!pending) {
    pending = state.loadDocument(canonicalUri);
    state.documentCache.set(canonicalUri, pending);
  }

  let loaded: LoadedExternalDocument;
  try {
    loaded = await pending;
  } catch (error) {
    if (
      error instanceof QraftCliError &&
      error.code === 'ERR_FORBIDDEN_REF_SCHEME'
    ) {
      throw error;
    }

    const detail = error instanceof Error ? error.message : String(error);
    throw new QraftCliError(
      `Failed to load external $ref "${ref}" from "${sourceLabel}": ${detail}`,
      { code: 'ERR_UNRESOLVABLE_REF', cause: error }
    );
  }

  const effectiveUri = loaded.finalUri
    ? normalizeDocumentUri(loaded.finalUri)
    : canonicalUri;
  if (effectiveUri !== canonicalUri && !state.documentCache.has(effectiveUri)) {
    state.documentCache.set(effectiveUri, Promise.resolve(loaded));
  }
  const isAsyncApiRoot =
    isPlainObject(loaded.document) &&
    typeof loaded.document.asyncapi === 'string';
  const registrationKey = `${effectiveUri}::${isAsyncApiRoot ? 'root' : bucket}`;
  if (
    (isAsyncApiRoot || SCHEMA_CONTAINER_BUCKETS.has(bucket)) &&
    !state.registeredSchemaKeys.has(registrationKey)
  ) {
    state.registeredSchemaKeys.add(registrationKey);
    registerSchemaIds(
      loaded.document,
      effectiveUri,
      effectiveUri,
      isAsyncApiRoot,
      bucket,
      false,
      state
    );
  }

  return loaded;
}

function parseFragmentPointer(
  fragmentPart: string,
  ref: string,
  sourceLabel: string
): string[] {
  if (fragmentPart === '') {
    return [];
  }

  const decodedFragment = decodeUriFragment(fragmentPart);
  if (!decodedFragment.startsWith('/')) {
    throw new QraftCliError(
      `Invalid JSON Pointer fragment "#${fragmentPart}" in $ref "${ref}" from "${sourceLabel}".`,
      { code: 'ERR_UNRESOLVABLE_REF' }
    );
  }

  return decodedFragment.slice(1).split('/').map(unescapeJsonPointerSegment);
}

function resolvePointerSegments(
  document: unknown,
  segments: readonly string[],
  ref: string,
  sourceLabel: string,
  targetDocumentUri: string
): unknown {
  let current: unknown = document;

  for (const segment of segments) {
    if (Array.isArray(current)) {
      if (!/^(?:0|[1-9]\d*)$/.test(segment)) {
        throw new QraftCliError(
          `Failed to resolve $ref "${ref}" in "${sourceLabel}": invalid array index "${segment}" in "${targetDocumentUri}".`,
          { code: 'ERR_UNRESOLVABLE_REF' }
        );
      }

      const index = Number(segment);
      if (index >= current.length) {
        throw new QraftCliError(
          `Failed to resolve $ref "${ref}" in "${sourceLabel}": array index ${index} out of bounds in "${targetDocumentUri}".`,
          { code: 'ERR_UNRESOLVABLE_REF' }
        );
      }

      current = current[index];
      continue;
    }

    if (
      isPlainObject(current) &&
      Object.prototype.hasOwnProperty.call(current, segment)
    ) {
      current = current[segment];
      continue;
    }

    throw new QraftCliError(
      `Failed to resolve $ref "${ref}" in "${sourceLabel}": JSON Pointer segment "${segment}" not found in "${targetDocumentUri}".`,
      { code: 'ERR_UNRESOLVABLE_REF' }
    );
  }

  return current;
}

function deriveComponentName(
  canonicalDocumentUri: string,
  pointerSegments: readonly string[]
): string {
  if (pointerSegments.length > 0) {
    const lastSegment = pointerSegments[pointerSegments.length - 1];
    if (lastSegment.length > 0) {
      return lastSegment;
    }
  }

  const parsedUrl = new URL(canonicalDocumentUri);
  const decodedPathname = safeDecodeURIComponent(parsedUrl.pathname);
  const rawBaseName = path.posix.basename(decodedPathname);
  const extension = path.posix.extname(rawBaseName);
  const nameWithoutExtension = extension
    ? rawBaseName.slice(0, -extension.length)
    : rawBaseName;

  return nameWithoutExtension || 'document';
}

function collectInitialReservedKeys(
  rootDocument: AsyncAPISchemaObject
): Map<ComponentBucket, Set<string>> {
  const reservedKeysByBucket = new Map<ComponentBucket, Set<string>>();
  const components = rootDocument.components;

  if (!isPlainObject(components)) {
    return reservedKeysByBucket;
  }

  for (const [bucketName, bucketValue] of Object.entries(components)) {
    if (isComponentBucket(bucketName) && isPlainObject(bucketValue)) {
      reservedKeysByBucket.set(bucketName, new Set(Object.keys(bucketValue)));
    }
  }

  return reservedKeysByBucket;
}

function reserveComponentKey(
  bucket: ComponentBucket,
  baseName: string,
  reservedKeysByBucket: Map<ComponentBucket, Set<string>>
): string {
  let reservedKeys = reservedKeysByBucket.get(bucket);
  if (!reservedKeys) {
    reservedKeys = new Set();
    reservedKeysByBucket.set(bucket, reservedKeys);
  }

  if (!reservedKeys.has(baseName)) {
    reservedKeys.add(baseName);
    return baseName;
  }

  let suffix = 2;
  while (reservedKeys.has(`${baseName}_${suffix}`)) {
    suffix += 1;
  }

  const candidate = `${baseName}_${suffix}`;
  reservedKeys.add(candidate);
  return candidate;
}

function getOrCreateBucketMap(
  hoistedBuckets: Map<ComponentBucket, Map<string, unknown>>,
  bucket: ComponentBucket
): Map<string, unknown> {
  let bucketMap = hoistedBuckets.get(bucket);
  if (!bucketMap) {
    bucketMap = new Map();
    hoistedBuckets.set(bucket, bucketMap);
  }
  return bucketMap;
}

function mergeHoistedComponents(
  bundledRoot: AsyncAPISchemaObject,
  hoistedBuckets: Map<ComponentBucket, Map<string, unknown>>
): AsyncAPISchemaObject {
  if (hoistedBuckets.size === 0) {
    return bundledRoot;
  }

  const components: Record<string, unknown> = isPlainObject(
    bundledRoot.components
  )
    ? { ...bundledRoot.components }
    : {};

  for (const [bucket, entries] of hoistedBuckets) {
    const existingBucket = isPlainObject(components[bucket])
      ? { ...components[bucket] }
      : {};

    for (const [key, value] of entries) {
      setOwnProperty(existingBucket, key, value);
    }

    setOwnProperty(components, bucket, existingBucket);
  }

  return {
    ...bundledRoot,
    components,
  };
}

function setOwnProperty(
  target: Record<string, unknown>,
  key: string,
  value: unknown
): void {
  if (key === '__proto__') {
    Object.defineProperty(target, key, {
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    return;
  }

  target[key] = value;
}

function normalizeDocumentUri(uri: string): string {
  const parsed = new URL(uri);
  parsed.hash = '';
  return parsed.href;
}

function isRemoteHttpUri(uri: string): boolean {
  return uri.startsWith('http://') || uri.startsWith('https://');
}

function isComponentBucket(value: unknown): value is ComponentBucket {
  return typeof value === 'string' && COMPONENT_BUCKETS.has(value);
}

function decodeUriFragment(fragment: string): string {
  return fragment.replace(/(?:%[0-9a-fA-F]{2})+/g, safeDecodeURIComponent);
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function escapeJsonPointerSegment(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

function unescapeJsonPointerSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}

function formatUriFragmentSegment(segment: string): string {
  return encodeURIComponent(escapeJsonPointerSegment(segment));
}

function formatLocalPointer(segments: readonly string[]): string {
  if (segments.length === 0) {
    return '#';
  }
  return `#/${segments.map(formatUriFragmentSegment).join('/')}`;
}
