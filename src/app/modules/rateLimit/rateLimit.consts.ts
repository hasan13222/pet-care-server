const MINUTE = 60 * 1000;

// Counted per account, not per IP address: the website calls the API from its
// own server, so all its visitors share the same few addresses.
export const RATE_LIMITS = {
  login: { max: 10, windowMs: 15 * MINUTE },
  passwordReset: { max: 5, windowMs: 60 * MINUTE },
  upload: { max: 60, windowMs: 60 * MINUTE },
} as const;
