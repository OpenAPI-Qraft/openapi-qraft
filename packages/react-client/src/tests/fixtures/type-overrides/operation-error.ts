export class CustomOperationError<T> extends Error {
  readonly code: string;
  readonly body: T;

  constructor(code: string, body: T) {
    super(code);
    this.code = code;
    this.body = body;
  }
}

export type OperationError<T> = CustomOperationError<T>;
