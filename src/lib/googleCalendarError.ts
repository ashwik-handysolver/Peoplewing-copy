/** Extract provider messages without displaying raw response bodies or credentials. */
export function googleCalendarErrorMessage(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const body = value as Record<string, unknown>;
  const providerError = body.error;
  if (providerError && typeof providerError === "object") {
    const message = (providerError as Record<string, unknown>).message;
    if (typeof message === "string") return message;
  }
  if (typeof body.message === "string") return body.message;
  if (typeof providerError === "string") return providerError;
  return undefined;
}