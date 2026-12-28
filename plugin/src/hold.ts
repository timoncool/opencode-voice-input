// A terminal does not report that a key was released, but it repeats a held key. Repeats arrive faster than anyone
// taps the space bar, and a gap in them means that the key is up.
const REPEAT_MS = 130
export const RELEASE_MS = 350
// The longest pause before the first repeat.
const FIRST_REPEAT_MS = 1000
const HOLD_SPACES = 3

/** Tells a held space bar from typed spaces. */
export function createHoldDetector() {
  let spaces = 0
  let last = -Infinity
  return {
    reset() {
      spaces = 0
    },
    /** Returns how many typed spaces to take back once the key counts as held, else null. */
    space(now: number): number | null {
      const pause = now - last
      const quick = pause < REPEAT_MS
      last = now
      spaces = quick || (spaces === 1 && pause < FIRST_REPEAT_MS) ? spaces + 1 : 1
      if (!quick || spaces < HOLD_SPACES) return null
      const typed = spaces - 1
      spaces = 0
      return typed
    },
  }
}

export interface PromptInput {
  insertText(text: string): void
  deleteCharBackward(): boolean
  getTextRange(start: number, end: number): string
  cursorOffset: number
  isDestroyed?: boolean
}

/** Keeps dictated text up to date in the prompt: only the part that changed is retyped. */
export function createLiveText(input: PromptInput) {
  let shown: string[] = []
  const start = input.cursorOffset
  let end = start
  const gap = start > 0 && /\S/.test(input.getTextRange(start - 1, start)) ? " " : ""
  return (text: string) => {
    if (input.isDestroyed) return
    // The prompt was sent or edited in the meantime, so there is nothing left to update.
    if (shown.length && input.getTextRange(start, end) !== shown.join("")) return
    const next = text ? [...gap, ...text] : []
    let same = 0
    while (same < shown.length && shown[same] === next[same]) same++
    if (input.cursorOffset !== end) input.cursorOffset = end
    for (let i = same; i < shown.length; i++) input.deleteCharBackward()
    if (same < next.length) input.insertText(next.slice(same).join(""))
    shown = next
    end = input.cursorOffset
  }
}
