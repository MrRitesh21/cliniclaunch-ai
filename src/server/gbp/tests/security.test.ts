import { test } from "node:test";
import assert from "node:assert/strict";
import { decryptToken, encryptToken, loadKeyring, needsReencrypt, tokenAad } from "../crypto.ts";
import { safeReturnPath, signState, stateKey, verifyState } from "../state.ts";
import { GbpError } from "../errors.ts";
import { ENV, ring } from "./helpers.ts";

const aad = tokenAad("org1", "sub1", "refresh");

test("encryption round-trips and never stores plaintext", () => {
  const blob = encryptToken("1//refresh-token", aad, ring());
  assert.ok(blob.startsWith("gbp1.k1."));
  assert.ok(!blob.includes("refresh-token"));
  assert.equal(decryptToken(blob, aad, ring()), "1//refresh-token");
});

test("tampered ciphertext is rejected", () => {
  const parts = encryptToken("secret", aad, ring()).split(".");
  parts[4] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => decryptToken(parts.join("."), aad, ring()), (e: GbpError) => e.code === "DECRYPT_FAILED");
});

test("a token copied to another org/account does not decrypt (AAD binding)", () => {
  const blob = encryptToken("secret", tokenAad("orgA", "sub1", "refresh"), ring());
  assert.throws(() => decryptToken(blob, tokenAad("orgB", "sub1", "refresh"), ring()), (e: GbpError) => e.code === "DECRYPT_FAILED");
  assert.throws(() => decryptToken(blob, tokenAad("orgA", "sub1", "access"), ring()), (e: GbpError) => e.code === "DECRYPT_FAILED");
});

test("key rotation: old blobs still decrypt, and are flagged for re-encryption", () => {
  const oldRing = ring();
  const blob = encryptToken("secret", aad, oldRing);
  const rotated = loadKeyring({
    TOKEN_ENCRYPTION_KEY: "b".repeat(40),
    TOKEN_ENCRYPTION_KEY_ID: "k2",
    TOKEN_ENCRYPTION_KEY_PREVIOUS: ENV.TOKEN_ENCRYPTION_KEY,
    TOKEN_ENCRYPTION_KEY_PREVIOUS_ID: "k1",
  });
  assert.equal(decryptToken(blob, aad, rotated), "secret");
  assert.equal(needsReencrypt(blob, rotated), true);
  assert.equal(needsReencrypt(encryptToken("x", aad, rotated), rotated), false);
});

test("missing or short TOKEN_ENCRYPTION_KEY fails loudly instead of falling back", () => {
  assert.throws(() => loadKeyring({}), (e: GbpError) => e.code === "CONFIG");
  assert.throws(() => loadKeyring({ TOKEN_ENCRYPTION_KEY: "short" }), (e: GbpError) => e.code === "CONFIG");
  assert.throws(() => loadKeyring({ SUPABASE_SERVICE_ROLE_KEY: "x".repeat(60) }), (e: GbpError) => e.code === "CONFIG");
});

test("OAuth state: valid, expired, tampered, wrong key", () => {
  const key = stateKey(ENV);
  const p = { org: "o", usr: "u", nonce: "n", exp: 2_000, ret: "/x" };
  const tok = signState(p, key);
  assert.deepEqual(verifyState(tok, key, 1_000), p);
  assert.throws(() => verifyState(tok, key, 3_000), (e: GbpError) => e.code === "INVALID_STATE");
  const [body, sig] = tok.split(".");
  const forged = Buffer.from(JSON.stringify({ ...p, org: "evil" })).toString("base64url");
  assert.throws(() => verifyState(`${forged}.${sig}`, key, 1_000), (e: GbpError) => e.code === "INVALID_STATE");
  assert.throws(() => verifyState(`${body}.${sig}`, stateKey({ TOKEN_ENCRYPTION_KEY: "z".repeat(40) }), 1_000), (e: GbpError) => e.code === "INVALID_STATE");
  assert.throws(() => verifyState("garbage", key, 1_000), (e: GbpError) => e.code === "INVALID_STATE");
});

test("return path blocks open redirects", () => {
  assert.equal(safeReturnPath("/dashboard/x"), "/dashboard/x");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "", null, undefined, "/a\nb"]) {
    assert.equal(safeReturnPath(bad as string), "/dashboard/google-business", String(bad));
  }
});
