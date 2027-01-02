import { spawn } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

export interface Endpoint {
  port: number
  token: string
}

export interface Partial {
  stable: string
  tentative: string
  /** False until the microphone delivers sound. */
  ready: boolean
}

export interface Capabilities {
  serviceCapture: boolean
  dictationPartials: boolean
}

export interface Recording {
  partial(): Partial
  finish(): Promise<string>
  cancel(): void
}

const RELEASE_BASE = "https://github.com/timoncool/opencode-voice-input/releases/latest/download"

const RELEASE_ASSETS: Record<string, string> = {
  "win32-x64": "opencode-voice-input-core-win-x64.exe",
  "darwin-arm64": "opencode-voice-input-core-macos-arm64",
  "linux-x64": "opencode-voice-input-core-linux-x64",
}

export function releaseAsset(platform: string = process.platform, arch: string = process.arch): string | null {
  return RELEASE_ASSETS[`${platform}-${arch}`] ?? null
}

const KEEP_ALIVE_MS = 20_000
// The daemon exits this long after the last request, so soon after the last `keepDaemon` check.
const IDLE_EXIT_S = 60

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function unixDataDir(env: NodeJS.ProcessEnv, platform: string): string {
  const home = env.HOME || homedir()
  if (platform === "darwin") return join(home, "Library", "Application Support")
  return env.XDG_DATA_HOME || join(home, ".local", "share")
}

// Both directories must match core/src/config.rs.
function appDataDir(env: NodeJS.ProcessEnv, platform: string): string {
  if (platform !== "win32") return unixDataDir(env, platform)
  return env.APPDATA || join(homedir(), "AppData", "Roaming")
}

function localDataDir(env: NodeJS.ProcessEnv, platform: string): string {
  if (platform !== "win32") return unixDataDir(env, platform)
  return env.LOCALAPPDATA || join(homedir(), "AppData", "Local")
}

export function defaultEndpointFile(
  env: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
): string {
  if (env.OVI_ENDPOINT) return env.OVI_ENDPOINT
  return join(appDataDir(env, platform), "hex", "local-api.json")
}

export function defaultBinDir(env: NodeJS.ProcessEnv = process.env, platform: string = process.platform): string {
  if (env.OVI_BIN_DIR) return env.OVI_BIN_DIR
  return join(localDataDir(env, platform), "opencode-voice-input", "bin")
}

export function binExeName(): string {
  return process.platform === "win32" ? "opencode-voice-input-core.exe" : "opencode-voice-input-core"
}

export function findCoreBin(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.OVI_BIN) return existsSync(env.OVI_BIN) ? env.OVI_BIN : null
  const path = join(defaultBinDir(env), binExeName())
  return existsSync(path) ? path : null
}

/** False for a process that is gone or belongs to another user. */
function isOurs(pid: number): boolean {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

export function readEndpoint(file: string = defaultEndpointFile()): Endpoint | null {
  try {
    const value = JSON.parse(readFileSync(file, "utf8"))
    // After a crash the file stays, and another program may listen on that port. Hex itself does not write `pid`.
    if (typeof value.pid === "number" && !isOurs(value.pid)) return null
    if (typeof value.port === "number" && typeof value.token === "string") {
      return { port: value.port, token: value.token }
    }
  } catch {
    // missing or partial file
  }
  return null
}

export function apiUrl(ep: Endpoint, path: string): string {
  return `http://127.0.0.1:${ep.port}${path}`
}

export function parseSseLine(line: string): Partial | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith("data:")) return null
  try {
    const value = JSON.parse(trimmed.slice(5).trim())
    if (typeof value.stable === "string" && typeof value.tentative === "string") {
      // Hex itself does not send `ready`.
      return { stable: value.stable, tentative: value.tentative, ready: value.ready !== false }
    }
  } catch {
    // not our event
  }
  return null
}

async function getCapabilities(ep: Endpoint, timeoutMs = 1500): Promise<Capabilities | null> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const response = await fetch(apiUrl(ep, "/capabilities"), {
      headers: { authorization: `Bearer ${ep.token}` },
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!response.ok) return null
    const value: any = await response.json()
    return {
      serviceCapture: value.serviceCapture === true,
      dictationPartials: value.dictationPartials === true,
    }
  } catch {
    return null
  }
}

export function runCore(coreBin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(coreBin, args, { stdio: "ignore", windowsHide: true })
    child.on("error", reject)
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${coreBin} ${args.join(" ")} exited with ${code}`)),
    )
  })
}

export async function ensureCore(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const existing = findCoreBin(env)
  if (existing) return existing
  const asset = releaseAsset()
  if (!asset) {
    throw new Error(
      `no prebuilt core for ${process.platform}-${process.arch}: build it with cargo and point OVI_BIN at it`,
    )
  }
  const url = `${RELEASE_BASE}/${asset}`
  const dir = defaultBinDir(env)
  mkdirSync(dir, { recursive: true })
  const destination = join(dir, binExeName())
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`cannot download core binary: HTTP ${response.status} from ${url}`)
  }
  const temp = `${destination}.${process.pid}.part`
  writeFileSync(temp, Buffer.from(await response.arrayBuffer()), { mode: 0o755 })
  try {
    renameSync(temp, destination)
  } catch (error) {
    // Windows refuses to replace a running core, which another part of the plugin has downloaded meanwhile.
    rmSync(temp, { force: true })
    if (!existsSync(destination)) throw error
  }
  return destination
}

export async function ensureDaemon(coreBin: string, env: NodeJS.ProcessEnv = process.env): Promise<Endpoint> {
  const endpointFile = defaultEndpointFile(env)
  const current = readEndpoint(endpointFile)
  if (current && (await getCapabilities(current))) return current

  await runCore(coreBin, ["models", "install"])
  const child = spawn(coreBin, ["serve"], {
    detached: true,
    env: { ...env, OVI_IDLE_EXIT: String(IDLE_EXIT_S) },
    stdio: "ignore",
    windowsHide: true,
  })
  child.unref()

  for (let attempt = 0; attempt < 75; attempt++) {
    await sleep(200)
    const next = readEndpoint(endpointFile)
    if (next && (await getCapabilities(next))) return next
  }
  throw new Error(
    "opencode-voice-input core did not start — run `opencode-voice-input-core serve` to see why",
  )
}

let starting: Promise<Endpoint> | null = null

/** Installs and starts whatever is missing. Calls made meanwhile share one attempt. */
export function readyDaemon(): Promise<Endpoint> {
  starting ??= ensureCore()
    .then((coreBin) => ensureDaemon(coreBin))
    .finally(() => {
      starting = null
    })
  return starting
}

/** Starts the daemon and restarts it when it is gone, until the returned function is called. */
export function keepDaemon(onError: (error: unknown) => void, onRecovered: () => void = () => {}): () => void {
  let failed = false
  const check = async () => {
    try {
      await readyDaemon()
      if (failed) onRecovered()
      failed = false
    } catch (error) {
      if (!failed) onError(error)
      failed = true
    }
  }
  void check()
  const timer = setInterval(() => void check(), KEEP_ALIVE_MS)
  timer.unref()
  return () => clearInterval(timer)
}

export async function startDictation(
  ep: Endpoint,
  onPartial?: (partial: Partial) => void,
): Promise<Recording> {
  const auth = { authorization: `Bearer ${ep.token}` }
  const response = await fetch(apiUrl(ep, "/dictations"), {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({ source: "OpenCode", partials: true }),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`dictation start failed: HTTP ${response.status} ${detail}`)
  }
  const started = (await response.json()) as { id: number; ownerToken: string }
  const id = started.id
  const owner = { "x-hex-dictation-token": started.ownerToken }

  let current: Partial = { stable: "", tentative: "", ready: false }
  let stopped = false
  const heartbeat = setInterval(() => {
    fetch(apiUrl(ep, `/dictations/${id}/heartbeat`), { method: "POST", headers: { ...auth, ...owner } }).catch(
      () => {},
    )
  }, 3000)
  const sseAbort = new AbortController()

  void (async () => {
    try {
      const stream = await fetch(apiUrl(ep, `/dictations/${id}/partials`), {
        headers: { ...auth, ...owner },
        signal: sseAbort.signal,
      })
      if (!stream.ok || !stream.body) return
      const reader = stream.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let index: number
        while ((index = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, index)
          buffer = buffer.slice(index + 1)
          const partial = parseSseLine(line)
          if (partial) {
            current = partial
            onPartial?.(partial)
          }
        }
      }
    } catch {
      // stream closed on finish/cancel
    }
  })()

  return {
    partial: () => current,
    async finish() {
      if (stopped) throw new Error("dictation already finished")
      stopped = true
      clearInterval(heartbeat)
      sseAbort.abort()
      const finished = await fetch(apiUrl(ep, `/dictations/${id}/finish`), {
        method: "POST",
        headers: { ...auth, ...owner },
      })
      if (!finished.ok) {
        const detail = await finished.text().catch(() => "")
        throw new Error(`dictation finish failed: HTTP ${finished.status} ${detail}`)
      }
      const body = (await finished.json()) as { transcript?: string }
      return body.transcript ?? ""
    },
    cancel() {
      if (stopped) return
      stopped = true
      clearInterval(heartbeat)
      sseAbort.abort()
      fetch(apiUrl(ep, `/dictations/${id}/cancel`), { method: "POST", headers: { ...auth, ...owner } }).catch(
        () => {},
      )
    },
  }
}
