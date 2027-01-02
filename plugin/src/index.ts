import { Plugin } from "@opencode/plugin"
import { keepDaemon } from "./core.ts"

// The server loads the plugin once per project and unloads it when the project is idle.
// OpenCode Desktop needs its microphone button all that time, so the first load keeps the daemon.
let kept = false

export default Plugin.define({
  id: "opencode-voice-input",
  setup() {
    if (kept) return
    kept = true
    keepDaemon((error) =>
      console.error(
        `[opencode-voice-input] failed to start the dictation core: ${
          error instanceof Error ? error.message : String(error)
        }`,
      ),
    )
  },
})
