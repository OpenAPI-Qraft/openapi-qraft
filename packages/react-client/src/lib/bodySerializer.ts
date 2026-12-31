import type {
  OperationSchema,
  RequestFnInfo,
} from '@openapi-qraft/tanstack-query-react-types';

/**
 * Serializes the request body and resolves the corresponding `Content-Type` header
 * based on the operation schema and runtime body type.
 *
 * @param schema - The operation schema containing the HTTP method and supported media types.
 * @param body - The request body payload to serialize.
 * @returns The serialized body and `Content-Type` header, or `undefined` when no body should be sent.
 */
export function bodySerializer(
  schema: OperationSchema,
  body: RequestFnInfo['body']
):
  | {
      body: string | FormData | Blob;
      headers: {
        'Content-Type': string | null;
      };
    }
  | undefined {
  if (body == null || /^(?:get|head|trace|options)$/.test(schema.method)) {
    return undefined;
  }

  const mediaTypes = schema.mediaType;

  if (typeof body === 'string') {
    return createSerializedBody(
      body,
      // prefer text/* media type
      mediaTypes?.find((mediaType) => mediaType.includes('text/')) ??
        // prefer JSON media type, assume that body is serialized as JSON
        mediaTypes?.find((mediaType) => mediaType.includes('/json')) ??
        'text/plain'
    );
  }

  if (body instanceof FormData) {
    // remove `Content-Type` if the serialized body is FormData;
    // the browser will correctly set Content-Type & boundary expression
    return createSerializedBody(body, null);
  }

  if (body instanceof Blob) {
    return createSerializedBody(
      body,
      body.type ||
        mediaTypes?.find(
          (mediaType) =>
            !(
              mediaType.includes('text/') &&
              mediaType.includes('/form-data') &&
              mediaType.includes('/json')
            )
        ) ||
        'application/octet-stream'
    );
  }

  let jsonMediaType: string | null = null;
  let formDataMediaType: string | null = null;

  if (mediaTypes) {
    for (let i = 0; i < mediaTypes.length; i++) {
      const mediaType = mediaTypes[i];
      if (!mediaType) continue;
      if (mediaType.includes('/json')) jsonMediaType = mediaType;
      else if (mediaType.includes('/form-data')) formDataMediaType = mediaType;
    }
  }

  if (
    formDataMediaType &&
    (!jsonMediaType ||
      // Prefer FormData serialization if one of the fields is a Blob
      Object.values(body).some((value) => value instanceof Blob))
  ) {
    // remove `Content-Type` if the serialized body is FormData;
    // the browser will correctly set Content-Type & boundary expression
    return createSerializedBody(getRequestBodyFormData(body), null);
  }

  return createSerializedBody(
    JSON.stringify(body),
    jsonMediaType ?? 'application/json'
  );
}

function createSerializedBody(
  body: string | FormData | Blob,
  contentType: string | null
) {
  return {
    body,
    headers: {
      'Content-Type': contentType,
    },
  };
}

function getRequestBodyFormData(
  body: NonNullable<RequestFnInfo['body']>
): FormData {
  if (typeof body !== 'object')
    throw new Error(`Unsupported body type ${typeof body} in form-data.`);

  const formData = new FormData();

  for (const [key, value] of Object.entries(body)) {
    if (value == null) continue;
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
      formData.append(
        key,
        typeof item === 'string' || item instanceof Blob
          ? item
          : JSON.stringify(item)
      );
    }
  }

  return formData;
}
