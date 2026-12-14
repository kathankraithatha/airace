import { ChecklistStream, cleanLine, parseChecklist } from '../src/ai/checklist'

describe('duplicate items', () => {
  it('keeps the first spelling and drops repeats that differ only in case, article, punctuation or plural', () => {
    expect(parseChecklist('- Hat\n- a hat.\n- Hats\n- Passport\n- The passport\n- Bag')).toEqual(['Hat', 'Passport', 'Bag'])
  })

  it('does not merge different items that share a word', () => {
    expect(parseChecklist('- Sun hat\n- Hat\n- Glass\n- Glasses')).toEqual(['Sun hat', 'Hat', 'Glass', 'Glasses'])
  })

  it('counts consecutive repeats so a looping model can be stopped', () => {
    const stream = new ChecklistStream()
    stream.push('- Bag\n- Bag\n- bag\n- Bags\n')
    expect(stream.all).toEqual(['Bag'])
    expect(stream.duplicateStreak).toBe(3)
    stream.push('- Hat\n')
    expect(stream.duplicateStreak).toBe(0)
  })
})

describe('cleanLine', () => {
  it('strips bullets, numbering and extra whitespace', () => {
    expect(cleanLine('- Passport')).toBe('Passport')
    expect(cleanLine('* Phone  charger')).toBe('Phone charger')
    expect(cleanLine('3. Sunscreen')).toBe('Sunscreen')
    expect(cleanLine('  •   Water bottle ')).toBe('Water bottle')
  })

  it('rejects blank lines, single characters, headings and code fences', () => {
    expect(cleanLine('   ')).toBeNull()
    expect(cleanLine('-')).toBeNull()
    expect(cleanLine('# Checklist')).toBeNull()
    expect(cleanLine('```')).toBeNull()
  })

  it('treats "None" style answers as no item and drops sentence punctuation', () => {
    expect(cleanLine('- None')).toBeNull()
    expect(cleanLine('- Nothing.')).toBeNull()
    expect(cleanLine('- No items visible')).toBeNull()
    expect(cleanLine('- Sun hat.')).toBe('Sun hat')
  })

  it('truncates very long items', () => {
    const long = `- ${'x'.repeat(300)}`
    expect(cleanLine(long)?.length).toBe(120)
  })
})

describe('ChecklistStream', () => {
  it('emits an item only once its line is complete', () => {
    const stream = new ChecklistStream()
    expect(stream.push('- Pass')).toEqual([])
    expect(stream.push('port\n- Char')).toEqual(['Passport'])
    expect(stream.push('ger\n')).toEqual(['Charger'])
    expect(stream.all).toEqual(['Passport', 'Charger'])
  })

  it('flushes a trailing line that has no newline', () => {
    const stream = new ChecklistStream()
    stream.push('- Toothbrush')
    expect(stream.flush()).toEqual(['Toothbrush'])
    expect(stream.flush()).toEqual([])
  })

  it('handles chunks that split multi-byte text across boundaries', () => {
    const stream = new ChecklistStream()
    stream.push('- Café ')
    stream.push('adapter\n')
    expect(stream.all).toEqual(['Café adapter'])
  })

  it('caps the number of items', () => {
    const text = Array.from({ length: 50 }, (_, i) => `- item ${i}`).join('\n')
    expect(parseChecklist(text)).toHaveLength(30)
  })
})

describe('parseChecklist', () => {
  it('parses a full model response', () => {
    const response = '- Passport\n- Phone charger\n\n- Medication\n'
    expect(parseChecklist(response)).toEqual(['Passport', 'Phone charger', 'Medication'])
  })
})
