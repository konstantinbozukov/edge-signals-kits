export class ParseDepsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParseDepsError";
  }
}