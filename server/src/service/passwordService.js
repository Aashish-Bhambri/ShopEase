import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;

// Stored format: scrypt$<salt hex>$<hash hex>
export const hashPassword = async (password) => {
    const salt = randomBytes(16).toString("hex");
    const hash = await scryptAsync(password, salt, KEY_LENGTH);
    return `scrypt$${salt}$${hash.toString("hex")}`;
};

export const verifyPassword = async (password, stored) => {
    const [scheme, salt, hashHex] = String(stored || "").split("$");
    if (scheme !== "scrypt" || !salt || !hashHex) return false;
    const expected = Buffer.from(hashHex, "hex");
    const actual = await scryptAsync(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
};

// Constant-time string comparison for the env-configured fallback password
export const safeEqual = (a, b) => {
    const left = Buffer.from(String(a ?? ""));
    const right = Buffer.from(String(b ?? ""));
    return left.length === right.length && timingSafeEqual(left, right);
};
