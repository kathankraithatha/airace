import { Measure } from '@measuresh/react-native'

import { initMeasure } from '../src/instrumentation/measure'
import { startTrace } from '../src/instrumentation/traces'

describe('traces', () => {
  beforeAll(async () => {
    await initMeasure()
  })

  it('starts a live span and attaches children to their parent, so a race is one trace', () => {
    const race = startTrace('race_round', { matchup: 'lfm2_vl_450m_vs_lfm2_vl_1_6b' })
    expect(race.span).toBeDefined()
    const parentSpan = race.span!
    const setParent = jest.spyOn(parentSpan, 'setParent')
    const lane = startTrace('inference_ondevice', { engine: 'a' }, race)
    expect(setParent).toHaveBeenCalledWith(parentSpan)
    lane.end()
    race.end()
    expect(Measure.startSpanWithTimestamp).toHaveBeenCalledWith(expect.objectContaining({ name: 'inference_ondevice' }))
  })

  it('records checkpoints only while the span is open', () => {
    const lane = startTrace('inference_ondevice', { engine: 'b' })
    const setCheckpoint = jest.spyOn(lane.span!, 'setCheckpoint')
    lane.checkpoint('item_1')
    lane.end()
    lane.checkpoint('item_2')
    expect(setCheckpoint).toHaveBeenCalledTimes(1)
    expect(setCheckpoint).toHaveBeenCalledWith('item_1')
  })
})
