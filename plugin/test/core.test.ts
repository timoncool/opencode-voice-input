import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { apiUrl, defaultBinDir, defaultEndpointFile, findCoreBin, parseSseLine, readEndpoint, releaseAsset } from "../src/core.ts"

test("parseSseLine parses data events and ignores others", () => {
  assert.deepEqual(parseSseLine('data: {"stable":"a","tentative":"b"}'), { stable: "a", tentative: "b", ready: true })
  assert.equal(parseSseLine('data: {"stable":"","tentative":"","ready":false}')?.ready, false)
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
  writeFileSync(file, JSON.stringify({ port: 1234, token: "t", pid: process.pid }))
  assert.deepEqual(readEndpoint(file), { port: 1234, token: "t" })
  writeFileSync(file, JSON.stringify({ port: "bad" }))
  assert.equal(readEndpoint(file), null)
})

test("the endpoint of a crashed daemon is not trusted", () => {
  const file = join(mkdtempSync(join(tmpdir(), "ovi-")), "local-api.json")
  const { pid } = spawnSync(process.execPath, ["--version"])
  writeFileSync(file, JSON.stringify({ port: 1234, token: "t", pid }))
  assert.equal(readEndpoint(file), null)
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

test("releaseAsset names a core for each published platform", () => {
  assert.equal(releaseAsset("win32", "x64"), "opencode-voice-input-core-win-x64.exe")
  assert.equal(releaseAsset("darwin", "arm64"), "opencode-voice-input-core-macos-arm64")
  assert.equal(releaseAsset("linux", "x64"), "opencode-voice-input-core-linux-x64")
  assert.equal(releaseAsset("darwin", "x64"), null)
})

test("data directories follow the platform", () => {
  const env = { HOME: "/home/me" } as NodeJS.ProcessEnv
  const mac = join("/home/me", "Library", "Application Support")
  const linux = join("/home/me", ".local", "share")
  assert.equal(defaultEndpointFile(env, "darwin"), join(mac, "hex", "local-api.json"))
  assert.equal(defaultBinDir(env, "darwin"), join(mac, "opencode-voice-input", "bin"))
  assert.equal(defaultEndpointFile(env, "linux"), join(linux, "hex", "local-api.json"))
  assert.equal(
    defaultEndpointFile({ ...env, XDG_DATA_HOME: "/data" } as NodeJS.ProcessEnv, "linux"),
    join("/data", "hex", "local-api.json"),
  )
  assert.equal(
    defaultEndpointFile({ APPDATA: "/roaming" } as NodeJS.ProcessEnv, "win32"),
    join("/roaming", "hex", "local-api.json"),
  )
})
