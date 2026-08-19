import crypto from "crypto";

/** Hash determinista del PIN ligado al usuario (demo; no usar en producción real). */
export function hashPin(pin: string, username: string): string {
  return crypto.createHash("sha256").update(`rumbo::${username.toLowerCase()}::${pin}`).digest("hex");
}

export function randomPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}
