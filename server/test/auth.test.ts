import assert from "node:assert/strict";
import test from "node:test";
import { userKey } from "../src/domain/accounts.js";

test("nome de usuário vira chave de pasta segura", () => {
  assert.equal(userKey("João Lima"), "joao_lima");
  assert.equal(userKey(".."), "_");
  assert.ok(!userKey("a/b\\c").includes("/"));
});
