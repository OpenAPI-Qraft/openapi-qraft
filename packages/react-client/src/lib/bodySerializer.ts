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
  if (isReadOnlyOperation(schema)) return undefined;

  if (body === undefined || body === null) return undefined;

  if (typeof body === 'string') {
    return {
      body,
      headers: {
        'Content-Type':
          // prefer text/* media type
          schema.mediaType?.find((mediaType) => mediaType.includes('text/')) ??
          // prefer JSON media type, assume that body is serialized as JSON
          schema.mediaType?.find((mediaType) => mediaType.includes('/json')) ??
          'text/plain',
      },
    };
  }

  if (body instanceof FormData) {
    return {
      body,
      headers: {
        // remove `Content-Type` if the serialized body is FormData;
        // the browser will correctly set Content-Type & boundary expression
        'Content-Type': null,
      },
    };
  }

  if (body instanceof Blob) {
    return {
      body,
      headers: {
        'Content-Type':
          body.type ||
          schema.mediaType?.find(
            (mediaType) =>
              !(
                mediaType.includes('text/') &&
                mediaType.includes('/form-data') &&
                mediaType.includes('/json')
              )
          ) ||
          'application/octet-stream',
      },
    };
  }

  let jsonMediaType: string | null = null;
  let formDataMediaType: string | null = null;

  if (schema.mediaType) {
    for (let i = 0; i < schema.mediaType.length; i++) {
      const mediaType = schema.mediaType[i];
      if (!mediaType) continue;
      if (mediaType.includes('/json')) jsonMediaType = mediaType;
      else if (mediaType.includes('/form-data')) formDataMediaType = mediaType;
    }
  }

  if (formDataMediaType) {
    if (
      !jsonMediaType ||
      // Prefer FormData serialization if one of the fields is a Blob
      Object.values(body).some((value) => value instanceof Blob)
    ) {
      return {
        body: getRequestBodyFormData(body),
        headers: {
          // remove `Content-Type` if the serialized body is FormData;
          // the browser will correctly set Content-Type & boundary expression
          'Content-Type': null,
        },
      };
    }
  }

  return {
    body: JSON.stringify(body),
    headers: {
      'Content-Type': jsonMediaType ?? 'application/json',
    },
  };
}

function getRequestBodyFormData(
  body: NonNullable<RequestFnInfo['body']>
): FormData {
  if (body instanceof FormData) return body;
  if (typeof body !== 'object')
    throw new Error(`Unsupported body type ${typeof body} in form-data.`);

  const formData = new FormData();

  const process = (key: string, value: any) => {
    if (typeof value === 'string' || value instanceof Blob) {
      formData.append(key, value);
    } else {
      formData.append(key, JSON.stringify(value));
    }
  };

  Object.entries(body)
    .filter(([_, value]) => typeof value !== 'undefined' && value !== null)
    .forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((v) => process(key, v));
      } else {
        process(key, value);
      }
    });

  return formData;
}

function isReadOnlyOperation(operation: {
  readonly method:
    | 'get'
    | 'put'
    | 'post'
    | 'patch'
    | 'delete'
    | 'options'
    | 'head'
    | 'trace';
}) {
  return (
    operation.method === 'get' ||
    operation.method === 'head' ||
    operation.method === 'trace' ||
    operation.method === 'options'
  );
}
