import { randomBytes } from "crypto";

export function generatePassword(length = 12) {
  return randomBytes(Math.ceil((length * 3) / 4))
    .toString("base64url")
    .replace(/[^a-zA-Z0-9]/g, "x")
    .slice(0, length);
}

export function generateUsername(prefix = "user") {
  const clean = String(prefix || "user")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 12);
  return `${clean || "user"}_${randomBytes(3).toString("hex")}`;
}
