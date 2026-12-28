export const retailerErrors = {
  unauthorized: [401, "Sign in as the configured owner."],
  invalid: [400, "Check the search or offer fields and try again."],
  forbidden: [403, "This request is not authorized."],
  disabled: [409, "Live retailer searches are disabled."],
  missing: [404, "That catalog part or offer is unavailable."],
  busy: [
    409,
    "An identical search is running or the search limit for concurrent work is reached.",
  ],
  "upstream-quota": [
    429,
    "SerpApi reports an exhausted allowance. Check your Free account balance.",
  ],
  quota: [
    429,
    "A free API limit has been reached. Check the reset times in Settings.",
  ],
  plan: [409, "The SerpApi key must be on an active Free plan."],
  unavailable: [503, "The retailer workspace is temporarily unavailable."],
  provider: [502, "SerpApi did not return a usable response."],
  timeout: [504, "SerpApi timed out. The request was counted."],
} as const;

export class RetailerError extends Error {
  constructor(readonly code: keyof typeof retailerErrors) {
    super(retailerErrors[code][1]);
  }
}
