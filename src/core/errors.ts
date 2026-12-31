/** Error classes thrown by the builder, so callers can map them to HTTP responses by type. */

/** Thrown by `QueryBuilder.firstOrThrow()` when no row matched. */
export class NoResultError extends Error {
  constructor() {
    super('Query returned no rows');
    this.name = 'NoResultError';
  }
}

/**
 * Thrown when a value that usually comes from a request is refused: a non-string search text, a
 * sort field outside `allowed`, a malformed cursor, an out-of-range number under `strictNumbers`,
 * or a prototype key. Nothing has been sent to the database yet, so it maps to a 400 response.
 */
export class QueryInputError extends Error {
  /** The option that was refused, e.g. `'sortBy'` or `'cursor'`. */
  readonly param: string;

  constructor(param: string, message: string) {
    super(message);
    this.name = 'QueryInputError';
    this.param = param;
  }
}
