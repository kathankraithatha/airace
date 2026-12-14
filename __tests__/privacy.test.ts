import { bytesBucket, sanitizeAttributes } from '../src/instrumentation/attributes'
import { toConnectivity } from '../src/connectivity/useConnectivity'
import { NetworkStateType } from 'expo-network'

describe('sanitizeAttributes (allowlist)', () => {
  it('forwards allowlisted keys with enum-style values', () => {
    expect(sanitizeAttributes({ engine: 'a', duration_ms: 1234.5678, item_count: 5 })).toEqual({
      engine: 'a',
      duration_ms: 1234.568,
      item_count: 5,
    })
  })

  it('drops prompts, checklist text, URLs, tokens and anything not on the list', () => {
    const out = sanitizeAttributes({
      engine: 'ondevice',
      prompt: 'You are helping a traveller pack',
      checklist: '- Passport',
      image_url: 'file:///photo.jpg',
      token: 'abc',
      api_key: 'secret',
      item_text: 'Passport',
    } as Record<string, string>)
    expect(out).toEqual({ engine: 'ondevice' })
  })

  it('drops free-text values even under an allowlisted key', () => {
    expect(sanitizeAttributes({ engine: 'Passport and phone charger' })).toEqual({})
    expect(sanitizeAttributes({ engine: 'https://evil.example/x?key=1' })).toEqual({})
  })

  it('accepts hyphenated model ids (enum-like)', () => {
    expect(sanitizeAttributes({ model_variant: 'lfm2-vl-450m' })).toEqual({ model_variant: 'lfm2-vl-450m' })
  })

  it('drops non-finite numbers and null-ish values', () => {
    expect(sanitizeAttributes({ duration_ms: Number.NaN, max_tokens: null, item_count: undefined })).toEqual({})
  })

  it('buckets image sizes so exact sizes never leave the device', () => {
    expect(bytesBucket(50_000)).toBe('lt_100kb')
    expect(bytesBucket(150_000)).toBe('lt_1mb')
    expect(bytesBucket(3_000_000)).toBe('lt_5mb')
    expect(bytesBucket(50_000_000)).toBe('gte_20mb')
  })
})

describe('connectivity mapping', () => {
  it('reports offline when the internet is unreachable even if a link exists', () => {
    expect(toConnectivity({ isConnected: true, isInternetReachable: false, type: NetworkStateType.WIFI })).toEqual({
      connectivity: 'offline',
      connectionType: 'wifi',
    })
  })

  it('reports online only when reachability is confirmed', () => {
    expect(toConnectivity({ isConnected: true, isInternetReachable: true, type: NetworkStateType.CELLULAR }).connectivity).toBe('online')
  })

  it('stays unknown until the OS has an answer', () => {
    expect(toConnectivity({}).connectivity).toBe('unknown')
  })
})

describe('sanitizeAttributes, the example in the blog post', () => {
  it('keeps only allowed keys with ID-like values', () => {
    const out = sanitizeAttributes({
      engine: 'a',
      model_variant: 'lfm2_vl_450m',
      item: 'Blue passport',
      prompt: 'You are helping a traveller pack.',
      winner: 'LFM2-VL 450M won!',
      photo_uri: 'file:///data/race.jpg',
    } as never)
    expect(out).toEqual({ engine: 'a', model_variant: 'lfm2_vl_450m' })
  })
})
