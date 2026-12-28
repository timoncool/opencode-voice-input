import test from "node:test"
import assert from "node:assert/strict"
import { createHoldDetector, createLiveText, type PromptInput } from "../src/hold.ts"

const press = (times: number[]) => {
  const detector = createHoldDetector()
  return times.map((time) => detector.space(time))
}

test("a held space bar is recognized after the first quick repeat", () => {
  assert.deepEqual(press([0, 500, 590]), [null, null, 2])
  assert.deepEqual(press([0, 250, 280]), [null, null, 2])
  // after an earlier space
  assert.deepEqual(press([0, 2000, 2500, 2530]), [null, null, null, 2])
})

test("typed spaces are left alone", () => {
  assert.deepEqual(press([0, 180, 360, 540, 720]), [null, null, null, null, null])
  assert.deepEqual(press([0, 100]), [null, null])
})

test("another key between spaces starts over", () => {
  const detector = createHoldDetector()
  detector.space(0)
  detector.space(100)
  detector.reset()
  assert.equal(detector.space(200), null)
})

function fakeInput(text: string): PromptInput & { text: string } {
  return {
    text,
    cursorOffset: text.length,
    insertText(value) {
      this.text = this.text.slice(0, this.cursorOffset) + value + this.text.slice(this.cursorOffset)
      this.cursorOffset += value.length
    },
    deleteCharBackward() {
      this.text = this.text.slice(0, this.cursorOffset - 1) + this.text.slice(this.cursorOffset)
      this.cursorOffset--
      return true
    },
    getTextRange(start, end) {
      return this.text.slice(start, end)
    },
  }
}

test("live text replaces its own words and keeps the rest of the prompt", () => {
  const input = fakeInput("fix this")
  const show = createLiveText(input)
  show("open the")
  assert.equal(input.text, "fix this open the")
  show("open a file")
  assert.equal(input.text, "fix this open a file")
  show("")
  assert.equal(input.text, "fix this")
})

test("late words do not land in a prompt that was already sent", () => {
  const input = fakeInput("")
  const show = createLiveText(input)
  show("open the")
  input.text = ""
  input.cursorOffset = 0
  show("open the file")
  assert.equal(input.text, "")
})
