// packages/portal/test/passkey.test.ts - The passkey JSON Cognito sends and expects, with a stand-in for the browser's prompt.

import { test } from "node:test";
import assert from "node:assert/strict";
import { passkeyAssertion, passkeyCreation } from "../src/passkey.ts";

const bytes = (...n: number[]) => new Uint8Array(n).buffer;
// Bytes that need both of base64url's own characters and no padding
const RAW = bytes(251, 255, 190, 1), URL64 = "-_--AQ";
let asked: { publicKey: Record<string, any> };
const browser = (answer: unknown) => Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { credentials: { get: async (o: typeof asked) => { asked = o; return answer; }, create: async (o: typeof asked) => { asked = o; return answer; } } },
});
const cred = (response: object) => ({ id: URL64, rawId: RAW, type: "public-key", authenticatorAttachment: null, getClientExtensionResults: () => ({}), response });

test("signing in decodes the challenge and encodes the answer as base64url", async () => {
  browser(cred({ clientDataJSON: RAW, authenticatorData: RAW, signature: RAW, userHandle: null }));
  const out = JSON.parse(await passkeyAssertion({ challenge: URL64, rpId: "x.test", allowCredentials: [{ id: URL64, type: "public-key" }] }));
  assert.deepEqual([...asked.publicKey.challenge], [251, 255, 190, 1]);
  assert.deepEqual([...asked.publicKey.allowCredentials[0].id], [251, 255, 190, 1]);
  assert.equal(out.rawId, URL64);
  assert.equal(out.response.signature, URL64);
  assert.equal(out.response.userHandle, null);
});

test("making a passkey decodes the person's id and reports the transports", async () => {
  browser(cred({ clientDataJSON: RAW, attestationObject: RAW, getTransports: () => ["internal"] }));
  const out = await passkeyCreation({ challenge: URL64, rp: { name: "x" }, user: { id: URL64, name: "a", displayName: "A" }, pubKeyCredParams: [] }) as { response: Record<string, unknown> };
  assert.deepEqual([...asked.publicKey.user.id], [251, 255, 190, 1]);
  assert.equal(out.response.attestationObject, URL64);
  assert.deepEqual(out.response.transports, ["internal"]);
});

test("a closed prompt is an error in plain words", async () => {
  browser(null);
  await assert.rejects(passkeyAssertion({ challenge: URL64 }), /No passkey was chosen/);
  await assert.rejects(passkeyCreation({ challenge: URL64, rp: { name: "x" }, user: { id: URL64, name: "a", displayName: "A" }, pubKeyCredParams: [] }), /No passkey was made/);
});
