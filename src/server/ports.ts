/** Calls one of the tu_ functions in supabase/migrations. Throws AppError. */
export type Db = { call<T>(fn: string, args?: Record<string, unknown>): Promise<T> };

export type FileStore = {
  save(path: string, bytes: Uint8Array, mimeType: string): Promise<void>;
  read(path: string): Promise<Uint8Array>;
};
