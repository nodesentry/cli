export type Io = {
  out(text: string): void;
  err(text: string): void;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
};

export class CommandError extends Error {
  constructor(
    message: string,
    readonly exitCode: number,
  ) {
    super(message);
  }
}
