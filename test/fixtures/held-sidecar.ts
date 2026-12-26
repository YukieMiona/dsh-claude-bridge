import { ClaudeSidecarRepository } from '../../src/sidecar.ts'

/** Holds a turn after its admission and before its prompt is written. There
 *  the turn waits for its first writes and for the snapshot of the worktree,
 *  which takes seconds in a large checkout. */
export class HeldSidecar extends ClaudeSidecarRepository {
  #gate: { readonly reached: () => void; readonly released: Promise<void> } | undefined

  /** Hold the next turn. `reached` settles when that turn is held. */
  hold(): { readonly reached: Promise<void>; readonly release: () => void } {
    let release = (): void => {}
    let arrive = (): void => {}
    const reached = new Promise<void>(resolve => { arrive = resolve })
    const released = new Promise<void>(resolve => { release = resolve })
    this.#gate = { reached: arrive, released }
    return { reached, release }
  }

  override async writePromptSuggestion(...args: Parameters<ClaudeSidecarRepository['writePromptSuggestion']>): ReturnType<ClaudeSidecarRepository['writePromptSuggestion']> {
    const gate = this.#gate
    // A turn clears the suggestion; the message pump writes one.
    if (gate !== undefined && args[1] === undefined) {
      this.#gate = undefined
      gate.reached()
      await gate.released
    }
    return super.writePromptSuggestion(...args)
  }
}
