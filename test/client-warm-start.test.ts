// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchFirstInput } from '../src/client/warm-start.ts'

/** A page with one session on screen, whose composer holds a paragraph. */
function page(sessionId = 'mine') {
  document.body.innerHTML = `<div data-conversation-session="${sessionId}">
    <div data-composer-input contenteditable><p>draft</p></div>
    <input id="search">
  </div>`
  const write = (selector: string) => {
    document.querySelector(selector)!.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: 'a' }))
  }
  return { type: () => { write('[data-composer-input] p') }, search: () => { write('#search') } }
}

describe('the first input of a message', () => {
  let stop: () => void = () => undefined
  afterEach(() => { stop() })

  function watch(owned = true) {
    const clock = { now: 0 }
    const send = vi.fn()
    stop = watchFirstInput({ document, owns: () => owned, now: () => clock.now, send })
    return { clock, send }
  }

  it('asks for Claude once, and again after a minute', () => {
    const { clock, send } = watch()
    const { type } = page()
    type()
    type()
    expect(send.mock.calls).toEqual([['mine']])
    clock.now = 60_000
    type()
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('sees the text that an editor draws itself', () => {
    const { send } = watch()
    const { type } = page()
    document.querySelector('[data-composer-input]')!.addEventListener('beforeinput', event => { event.preventDefault(); event.stopPropagation() })
    type()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('asks for nothing outside the composer or in a session of another model', () => {
    const { send } = watch(false)
    page().type()
    expect(send).not.toHaveBeenCalled()
    stop()
    const second = watch()
    page().search()
    expect(second.send).not.toHaveBeenCalled()
  })
})
