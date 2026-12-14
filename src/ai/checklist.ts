/**
 * Incremental checklist parser. Feeds on streamed text and emits each item once
 * its line is complete. The first emitted item defines time-to-first-usable-result.
 */

const MAX_ITEMS = 30
const MAX_ITEM_CHARS = 120

/** Strips bullet, numbering and whitespace decoration. Returns null for blank or junk lines. */
export const cleanLine = (line: string): string | null => {
  const text = line
    .replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    // Small models often end an item like a sentence.
    .replace(/[.;,]+$/, '')
  if (text.length < 2) return null
  // Skip markdown headings and code fences: they are not checklist items.
  if (/^(#|```)/.test(text)) return null
  // "None" and similar mean the model saw nothing packable, so they are not items.
  if (/^(none|nothing|n\/?a|no items?( visible)?)$/i.test(text)) return null
  return text.slice(0, MAX_ITEM_CHARS)
}

/** Items a lane needs to finish the race. The first lane to list this many unique items wins. */
export const TARGET_ITEMS = 5

/**
 * Comparison key for duplicate detection: case, punctuation, a leading article
 * and a plural "s" are ignored, so "Hat", "a hat." and "Hats" count once.
 */
export const itemKey = (item: string): string =>
  item
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/^\s*(a|an|the|some|one|two|pair of|a pair of)\s+/, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word))
    .join(' ')

export class ChecklistStream {
  private buffer = ''
  private readonly items: string[] = []
  private readonly seen = new Set<string>()
  private repeats = 0

  /** How many repeated lines arrived in a row. A rising streak means the model is looping. */
  get duplicateStreak(): number {
    return this.repeats
  }

  /** Appends a streamed chunk and returns the items that just became complete. */
  push(chunk: string): string[] {
    this.buffer += chunk
    const completed: string[] = []
    let newline = this.buffer.indexOf('\n')
    while (newline !== -1) {
      const line = this.buffer.slice(0, newline)
      this.buffer = this.buffer.slice(newline + 1)
      const item = this.accept(line)
      if (item) completed.push(item)
      newline = this.buffer.indexOf('\n')
    }
    return completed
  }

  /** Call once the stream has ended to flush a final line with no trailing newline. */
  flush(): string[] {
    const item = this.accept(this.buffer)
    this.buffer = ''
    return item ? [item] : []
  }

  get all(): readonly string[] {
    return this.items
  }

  private accept(line: string): string | null {
    if (this.items.length >= MAX_ITEMS) return null
    const item = cleanLine(line)
    if (!item) return null
    const key = itemKey(item)
    if (!key || this.seen.has(key)) {
      this.repeats += 1
      return null
    }
    this.repeats = 0
    this.seen.add(key)
    this.items.push(item)
    return item
  }
}

/** Parses a complete (non-streamed) checklist. Used for tests and for final reconciliation. */
export const parseChecklist = (text: string): string[] => {
  const stream = new ChecklistStream()
  stream.push(text)
  stream.flush()
  return [...stream.all]
}
