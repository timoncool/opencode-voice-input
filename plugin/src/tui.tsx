import { Plugin } from "@opencode/plugin/tui"
import { Show, createSignal } from "solid-js"
import { ensureCore, ensureDaemon, startDictation, tailText, type Recording } from "./core.ts"

export default Plugin.define({
  id: "opencode-voice-input",
  setup(context) {
    const [recording, setRecording] = createSignal(false)
    const [live, setLive] = createSignal("")
    let active: Recording | null = null
    let activeSession: string | undefined
    let busy = false

    const notify = (message: string, variant: "info" | "success" | "warning" | "error" = "info") => {
      context.ui.toast.show({ title: "Voice input", message, variant })
    }

    const toggle = async () => {
      if (busy) return
      busy = true
      try {
        if (recording() && active) {
          const current = active
          const sessionID = activeSession
          active = null
          activeSession = undefined
          setRecording(false)
          setLive("")
          try {
            const text = await current.finish()
            if (!text.trim()) {
              notify("Heard nothing", "warning")
              return
            }
            if (!sessionID) {
              notify("Open a session to send the text", "warning")
              return
            }
            await context.client.session.prompt({ sessionID, text })
          } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error")
          }
          return
        }

        const sessionID = context.ui.tabs.list().find((tab) => tab.active)?.sessionID
        if (!sessionID) {
          notify("Open a session first", "warning")
          return
        }
        try {
          const coreBin = await ensureCore()
          const ep = await ensureDaemon(coreBin)
          const started = await startDictation(ep, (partial) => {
            const text = `${partial.stable} ${partial.tentative}`.trim()
            setLive(tailText(text))
          })
          active = started
          activeSession = sessionID
          setRecording(true)
          notify("Listening — press the shortcut again to finish", "info")
        } catch (error) {
          notify(error instanceof Error ? error.message : String(error), "error")
        }
      } finally {
        busy = false
      }
    }

    context.ui.slot({
      append: "prompt.footer.status",
      render: () => (
        <Show when={recording()}>
          <text fg="#f5a742">{live() ? `● ${live()}` : "● rec"}</text>
        </Show>
      ),
    })

    context.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: "voice.toggle",
          title: "Voice input (dictate text)",
          group: "Voice",
          bind: "alt+v",
          palette: true,
          slash: { name: "voice" },
          enabled: () => true,
          suggested: true,
          run: () => {
            void toggle()
          },
        },
      ],
    }))

    return () => {
      if (active) active.cancel()
    }
  },
})
