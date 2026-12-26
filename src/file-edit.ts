/** The file one call edits, and the lines it adds and removes. */
export interface FileEdit { readonly path: string; readonly added: number; readonly removed: number }

/** One replaced piece of a file; `oldText` is null where nothing was replaced. */
export interface EditDiff {
  path: string
  oldText: string | null
  newText: string
}

/** A field of a tool's input that holds text. */
export function inputString(input: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = input?.[key]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** Text that a call puts in a file. Empty text counts: it only removes. */
function writtenText(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function lineCount(text: string): number {
  return text.length === 0 ? 0 : text.split(/\r?\n/u).length
}

/** What an Edit, MultiEdit or Write call replaces, read from its input. */
export function editDiffs(toolName: string, input: Record<string, unknown> | undefined): readonly EditDiff[] | undefined {
  const path = inputString(input, 'file_path')
  if (path === undefined) return undefined
  if (toolName === 'MultiEdit' && Array.isArray(input?.edits)) {
    const diffs = input.edits.flatMap(edit => {
      if (edit === null || typeof edit !== 'object' || Array.isArray(edit)) return []
      const item = edit as Record<string, unknown>
      const newText = writtenText(item.new_string)
      if (newText === undefined) return []
      return [{ path, oldText: inputString(item, 'old_string') ?? null, newText }]
    })
    return diffs.length === 0 ? undefined : diffs
  }
  if (toolName === 'Edit') {
    const newText = writtenText(input?.new_string)
    return newText === undefined ? undefined : [{ path, oldText: inputString(input, 'old_string') ?? null, newText }]
  }
  if (toolName === 'Write') {
    const content = writtenText(input?.content)
    return content === undefined ? undefined : [{ path, oldText: null, newText: content }]
  }
  return undefined
}

/** What a call changes on disk, read from its whole input. A NotebookEdit input
 *  has only the new cell source, so it adds lines and removes none. Undefined
 *  for a call that edits no file. */
export function fileEdit(toolName: string | undefined, value: unknown): FileEdit | undefined {
  if (toolName === undefined || value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const input = value as Record<string, unknown>
  if (toolName === 'NotebookEdit') {
    const path = inputString(input, 'notebook_path')
    if (path === undefined) return undefined
    return { path, added: input.edit_mode === 'delete' ? 0 : lineCount(inputString(input, 'new_source') ?? ''), removed: 0 }
  }
  const diffs = editDiffs(toolName, input)
  const path = diffs?.[0]?.path
  if (diffs === undefined || path === undefined) return undefined
  return {
    path,
    added: diffs.reduce((total, diff) => total + lineCount(diff.newText), 0),
    removed: diffs.reduce((total, diff) => total + lineCount(diff.oldText ?? ''), 0),
  }
}
