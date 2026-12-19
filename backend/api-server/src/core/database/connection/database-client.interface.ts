export interface QueryResultLike<T> {
  rows: T[];
  rowCount: number | null;
}

export interface DatabaseClient {
  query<T>(text: string, params?: unknown[]): Promise<QueryResultLike<T>>;
}
