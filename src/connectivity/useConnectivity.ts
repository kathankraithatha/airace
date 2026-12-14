import { NetworkStateType, useNetworkState } from 'expo-network'
import { useEffect, useRef } from 'react'

import { trackEvent } from '../instrumentation'

/** Reachability as the OS reports it. `unknown` is shown until the first reading arrives. */
export type Connectivity = 'online' | 'offline' | 'unknown'
export type ConnectionType = 'wifi' | 'cellular' | 'none' | 'other'

export type ConnectivityState = {
  connectivity: Connectivity
  connectionType: ConnectionType
}

/** Pure mapping, kept separate so it can be unit-tested. */
export const toConnectivity = (state: { isConnected?: boolean; isInternetReachable?: boolean; type?: NetworkStateType }): ConnectivityState => {
  const connectionType: ConnectionType =
    state.type === NetworkStateType.WIFI ? 'wifi' : state.type === NetworkStateType.CELLULAR ? 'cellular' : state.type === NetworkStateType.NONE ? 'none' : 'other'
  if (state.isConnected === false || state.isInternetReachable === false) return { connectivity: 'offline', connectionType }
  if (state.isInternetReachable === true) return { connectivity: 'online', connectionType }
  return { connectivity: 'unknown', connectionType }
}

/**
 * Live connectivity from expo-network. Emits a telemetry event only on real
 * transitions, not on every poll.
 */
export const useConnectivity = (): ConnectivityState => {
  const network = useNetworkState()
  const state = toConnectivity(network)
  const last = useRef<Connectivity | null>(null)

  useEffect(() => {
    if (state.connectivity === 'unknown') return
    if (last.current !== null && last.current !== state.connectivity) {
      trackEvent('network_state_changed', { connectivity: state.connectivity, connection_type: state.connectionType })
    }
    last.current = state.connectivity
  }, [state.connectivity, state.connectionType])

  return state
}
