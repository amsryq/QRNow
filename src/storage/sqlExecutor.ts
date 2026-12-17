export type SqlScalar =
  | string
  | number
  | boolean
  | null
  | ArrayBuffer
  | ArrayBufferView;

export type SqlRow = Record<string, SqlScalar | undefined>;

export type SqlResult = {
  readonly rows: ReadonlyArray<SqlRow>;
  readonly rowsAffected?: number;
  readonly insertId?: number;
};

export type SqlExecutor = {
  readonly execute: (
    sql: string,
    params?: Array<SqlScalar>,
  ) => Promise<SqlResult>;
};

export type SqlConnection = {
  readonly execute: SqlExecutor["execute"];
  readonly transaction: (
    fn: (tx: SqlExecutor) => Promise<void>,
  ) => Promise<void>;
  readonly close?: () => void;
};
