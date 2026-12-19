import test from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { apiUrl, findCoreBin, parseSseLine, readEndpoint, tailText } from "../src/core.ts"

test("parseSseLine parses data events and ignores others", () => {
  assert.deepEqual(parseSseLine('data: {"stable":"a","tentative":"b"}'), { stable: "a", tentative: "b" })
  assert.equal(parseSseLine(": keepalive"), null)
  assert.equal(parseSseLine("data: {broken"), null)
  assert.equal(parseSseLine('data: {"other":1}'), null)
})

test("readEndpoint reads {port, token} and returns null when missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "ovi-"))
  const file = join(dir, "local-api.json")
  assert.equal(readEndpoint(file), null)
  writeFileSync(file, JSON.stringify({ port: 1234, token: "t" }))
  assert.deepEqual(readEndpoint(file), { port: 1234, token: "t" })
  writeFileSync(file, JSON.stringify({ port: "bad" }))
  assert.equal(readEndpoint(file), null)
})

test("tailText keeps a short live line within max chars", () => {
  assert.equal(tailText("  привет мир  "), "привет мир")
  assert.equal(tailText("одно два три четыре", 10), "…три четыре")
})

test("apiUrl builds the local endpoint url", () => {
  assert.equal(apiUrl({ port: 5555, token: "x" }, "/capabilities"), "http://127.0.0.1:5555/capabilities")
})

test("findCoreBin respects OVI_BIN", () => {
  const dir = mkdtempSync(join(tmpdir(), "ovi-"))
  const file = join(dir, "core.exe")
  writeFileSync(file, "")
  assert.equal(findCoreBin({ OVI_BIN: file } as NodeJS.ProcessEnv), file)
  assert.equal(findCoreBin({ OVI_BIN: join(dir, "nope.exe") } as NodeJS.ProcessEnv), null)
})
