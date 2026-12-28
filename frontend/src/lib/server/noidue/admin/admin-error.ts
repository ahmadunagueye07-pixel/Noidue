/** A refusal of the administration with a stable code, for the page to put into words. */
export class AdminError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
  }
}
