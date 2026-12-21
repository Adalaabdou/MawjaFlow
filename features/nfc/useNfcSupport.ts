import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import NfcManager from 'react-native-nfc-manager';

export type NfcSupportStatus =
  'idle' | 'checking' | 'supported' | 'unsupported' | 'disabled' | 'error';

export interface NfcSupportState {
  status: NfcSupportStatus;
  /** Device has NFC hardware. */
  isSupported: boolean | null;
  /** NFC is switched on (Android only: iOS has no separate adapter toggle). */
  isEnabled: boolean | null;
  error: string | null;
}

const INITIAL_STATE: NfcSupportState = {
  status: 'checking',
  isSupported: null,
  isEnabled: null,
  error: null,
};

/**
 * Reads the NFC capability of this device.
 *
 * `isSupported()` tells us if the hardware exists, `isEnabled()` (Android) tells us if the
 * adapter is switched on. On iOS `isEnabled()` is a stub that always resolves true.
 */
async function readNfcState(): Promise<NfcSupportState> {
  try {
    const isSupported = await NfcManager.isSupported();

    if (!isSupported) {
      return { status: 'unsupported', isSupported: false, isEnabled: null, error: null };
    }

    const isEnabled = Platform.OS === 'android' ? await NfcManager.isEnabled() : true;

    return {
      status: isEnabled ? 'supported' : 'disabled',
      isSupported: true,
      isEnabled,
      error: null,
    };
  } catch (error) {
    // The message of the native module is for the logs, not for the screen: the
    // user reads the translated sentence of the card.
    console.warn('[MawjaFlow] the NFC state could not be read:', error);

    return {
      status: 'error',
      isSupported: null,
      isEnabled: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function useNfcSupport() {
  const [state, setState] = useState<NfcSupportState>(INITIAL_STATE);

  /** Re-reads the NFC state (retry button). */
  const check = useCallback(async () => {
    setState((previous) => ({ ...previous, status: 'checking', error: null }));
    setState(await readNfcState());
  }, []);

  useEffect(() => {
    let cancelled = false;

    // The state update happens after the await, never synchronously inside the effect.
    void readNfcState().then((nextState) => {
      if (!cancelled) {
        setState(nextState);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return { state, check };
}
