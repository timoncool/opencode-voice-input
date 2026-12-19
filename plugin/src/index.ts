import { Plugin } from "@opencode/plugin"
import { ensureCore, ensureDaemon } from "./core.ts"

export default Plugin.define({
  id: "opencode-voice-input",
  setup() {
    void (async () => {
      try {
        const coreBin = await ensureCore()
        await ensureDaemon(coreBin)
      } catch (error) {
        console.error(
          `[opencode-voice-input] failed to start the dictation core: ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      }
    })()
  },
})
