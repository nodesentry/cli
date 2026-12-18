export type Io = {
  out(text: string): void;
  err(text: string): void;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
};
