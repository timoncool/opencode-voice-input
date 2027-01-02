import { Plugin } from "@opencode/plugin/tui"
import { Show, createSignal } from "solid-js"
import { keepDaemon, readyDaemon, startDictation, type Partial, type Recording } from "./core.ts"
import { RELEASE_MS, createHoldDetector, createLiveText, type PromptInput } from "./hold.ts"

const SILENCE_MS = 4000

type KeyPress = { name: string; ctrl: boolean; meta: boolean; shift: boolean; preventDefault(): void }

export default Plugin.define({
  id: "opencode-voice-input",
  setup(context) {
    const [recording, setRecording] = createSignal(false)
    const [live, setLive] = createSignal("")
    let active: Recording | null = null
    let activeSession: string | undefined
    let busy = false
    const [holding, setHolding] = createSignal(false)
    const [ready, setReady] = createSignal(false)
    const [failure, setFailure] = createSignal("")

    const fail = (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      setFailure(message)
      notify(message, "error")
    }

    // Without permission, or with a broken microphone, the system delivers silence instead of an error.
    let silence: ReturnType<typeof setTimeout> | undefined
    const watchMicrophone = (partial: Partial) => {
      setReady(partial.ready)
      if (partial.ready) {
        clearTimeout(silence)
        silence = undefined
        setFailure("")
      } else {
        silence ??= setTimeout(() => fail("No sound from the microphone. Check that it works and is allowed"), SILENCE_MS)
      }
    }
    const stopWatching = () => {
      clearTimeout(silence)
      silence = undefined
    }
    let release: ReturnType<typeof setTimeout> | undefined
    let keyUp = () => {}
    let disposed = false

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
          stopWatching()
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
            fail(error)
          }
          return
        }

        // Not `ui.tabs`: that list is empty when session tabs are turned off.
        const route = context.ui.router.current()
        const sessionID = route.type === "session" ? route.sessionID : undefined
        if (!sessionID) {
          notify("Open a session first", "warning")
          return
        }
        try {
          const ep = await readyDaemon()
          setFailure("")
          setReady(false)
          const started = await startDictation(ep, (partial) => {
            watchMicrophone(partial)
            const text = `${partial.stable} ${partial.tentative}`.trim()
            setLive(text)
          })
          if (disposed) return started.cancel()
          active = started
          activeSession = sessionID
          setRecording(true)
          notify("Listening — press the shortcut again to finish", "info")
        } catch (error) {
          fail(error)
        }
      } finally {
        busy = false
      }
    }

    const focusedInput = () => {
      const input = context.renderer.currentFocusedRenderable as { insertText?: unknown } | null
      return input?.insertText ? (input as unknown as PromptInput) : null
    }

    // Hold-to-talk: the words appear in the prompt while the space bar is down, and nothing is sent.
    const dictateUntil = async (released: Promise<void>, input: PromptInput) => {
      busy = true
      setHolding(true)
      setReady(false)
      setFailure("")
      const show = createLiveText(input)
      try {
        const started = await startDictation(await readyDaemon(), (partial) => {
          watchMicrophone(partial)
          show(`${partial.stable} ${partial.tentative}`.trim())
        })
        await released
        if (disposed) return started.cancel()
        stopWatching()
        setHolding(false)
        const text = (await started.finish()).trim()
        show(text && `${text} `)
      } catch (error) {
        fail(error)
      } finally {
        stopWatching()
        setHolding(false)
        busy = false
      }
    }
    const waitForRelease = () => {
      clearTimeout(release)
      release = setTimeout(() => {
        release = undefined
        keyUp()
      }, RELEASE_MS)
    }

    const detector = createHoldDetector()
    const onKey = (key: KeyPress) => {
      if (key.name !== "space" || key.ctrl || key.meta || key.shift) {
        detector.reset()
        return
      }
      if (release) {
        key.preventDefault()
        waitForRelease()
        return
      }
      const typed = detector.space(Date.now())
      const input = focusedInput()
      if (typed === null || !input || busy || recording()) return
      key.preventDefault()
      for (let i = 0; i < typed; i++) input.deleteCharBackward()
      waitForRelease()
      void dictateUntil(new Promise((resolve) => (keyUp = resolve)), input)
    }
    if (context.options.holdToTalk !== false) context.renderer.keyInput.on("keypress", onKey)
    const releaseDaemon = keepDaemon(fail, () => setFailure(""))

    context.ui.slot({
      append: "prompt.footer.status",
      render: () => (
        <Show when={failure() || recording() || holding()}>
          <text fg={failure() ? "#f85149" : ready() ? "#3fb950" : "#f5a742"}>
            {failure() ? "● voice error" : !ready() ? "● microphone…" : live() ? `● ${live()}` : "● rec"}
          </text>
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
          bind: "alt+v,alt+м", // the same key in a Russian layout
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
      context.renderer.keyInput.off("keypress", onKey)
      releaseDaemon()
      stopWatching()
      clearTimeout(release)
      disposed = true
      keyUp()
      if (active) active.cancel()
    }
  },
})
