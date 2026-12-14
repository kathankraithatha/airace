/**
 * The single prompt both lanes receive, verbatim. Versioned so a flag change can
 * switch prompts without a release, and so telemetry can compare cohorts.
 */
const PROMPTS: Record<string, string> = {
  v1: [
    'You are helping a traveller pack. Look carefully at the whole photo and list every separate object you can see',
    'that someone could take on a trip, including small, partly hidden or overlapping ones. Name each object once.',
    'Only list objects that are actually in the photo; never invent items. If nothing packable is visible, output nothing.',
    "Output only a packing checklist: one item per line, each line starting with '- '.",
    'Use at most 15 short items. No introduction, no notes, no headings.',
  ].join(' '),
}

export const DEFAULT_PROMPT_VERSION = 'v1'

export const promptFor = (version: string): string => PROMPTS[version] ?? PROMPTS[DEFAULT_PROMPT_VERSION]
