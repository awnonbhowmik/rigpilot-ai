export const aiErrors = {
  unauthorized: [401, "Owner sign-in is required."],
  forbidden: [403, "This request is not authorized."],
  invalid: [400, "Review the request and try again."],
  missing: [404, "This AI operation is unavailable."],
  disabled: [403, "This provider is disabled."],
  policy: [
    403,
    "Gemini is disabled for this personal workspace under the current provider terms.",
  ],
  consent: [
    400,
    "Review the cloud data disclosure and opt in before sending a request.",
  ],
  quota: [
    429,
    "The AI usage limit has been reached. Check the reset time in Settings.",
  ],
  busy: [429, "Another interpretation is in progress. Wait for it to finish."],
  duplicate: [
    409,
    "An identical request was already reserved recently. Review the result or try again in a minute.",
  ],
  cooldown: [
    429,
    "The provider asked us to wait. Check the cooldown in Settings.",
  ],
  timeout: [504, "The provider did not respond before the request timeout."],
  response: [502, "The provider returned an invalid structured response."],
  unavailable: [503, "The provider or its private workspace is unavailable."],
} as const;
export class AiError extends Error {
  constructor(
    readonly code: keyof typeof aiErrors,
    readonly retryAfter?: number,
  ) {
    super(aiErrors[code][1]);
  }
}
