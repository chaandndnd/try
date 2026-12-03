import "server-only";
import bcrypt from "bcryptjs";

// Passwords are never stored. Only a bcrypt hash is, and bcrypt salts each
// hash itself. bcryptjs is pure JavaScript, so it installs on Windows without
// any compiler.

// Higher cost = slower to brute-force. Tests use the minimum to stay fast.
const COST = process.env.NODE_ENV === "test" ? 4 : 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// A real hash of a throwaway value. Login compares against it when the email
// is unknown, so a wrong email takes as long as a wrong password and the
// response time does not reveal which emails are registered.
export const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", COST);
