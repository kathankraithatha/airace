/* global jest */
// Measure's native SDK cannot load under Jest. Telemetry calls become recorded no-ops here,
// so tests can assert on the calls without a device.
jest.mock('@measuresh/react-native', () => {
  const span = {
    setParent() { return span },
    setCheckpoint() { return span },
    setAttributes() { return span },
    setStatus() { return span },
    end() { return span },
  }
  return {
    SpanStatus: { Unset: 0, Ok: 1, Error: 2 },
    MeasureConfig: class {},
    Measure: {
      init: jest.fn(() => Promise.resolve()),
      trackEvent: jest.fn(() => Promise.resolve()),
      trackError: jest.fn(),
      trackScreenView: jest.fn(),
      startSpanWithTimestamp: jest.fn(() => span),
      getCurrentTime: jest.fn(() => Date.now()),
    },
  }
})
