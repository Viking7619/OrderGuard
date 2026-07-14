// Derives a short, one-way identifier for a bearer token, safe to write to
// audit logs. The raw token must NEVER be logged — this is the only form of
// a token that audit/ is allowed to see.

import { createHash } from "node:crypto";

const TOKEN_ID_PREFIX = "tok_";
const TOKEN_ID_LENGTH = 12;

export function hashToken(token: string): string {
  const digest = createHash("sha256").update(token).digest("hex");
  return `${TOKEN_ID_PREFIX}${digest.slice(0, TOKEN_ID_LENGTH)}`;
}
