import {useCallback, useEffect, useRef, useState} from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: string, listener: () => void) => void;
}

export function useWakeLock(defaultEnabled = true) {
  const supported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [enabled, setEnabled] = useState(defaultEnabled);
  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  const releaseLock = useCallback(async () => {
    if (sentinelRef.current && !sentinelRef.current.released) {
      try {
        await sentinelRef.current.release();
      } catch {
        // Ignore release errors when document is already hidden
      }
    }
    sentinelRef.current = null;
    setActive(false);
  }, []);

  const requestLock = useCallback(async () => {
    if (!supported || document.visibilityState !== 'visible') return;
    try {
      const nav = navigator as unknown as {
        wakeLock: {request: (type: 'screen') => Promise<WakeLockSentinelLike>};
      };
      const sentinel = await nav.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setActive(true);
      sentinel.addEventListener('release', () => {
        setActive(false);
      });
    } catch {
      setActive(false);
    }
  }, [supported]);

  useEffect(() => {
    if (!supported) return;

    if (enabled) {
      void requestLock();
    } else {
      void releaseLock();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && enabled) {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseLock();
    };
  }, [enabled, supported, requestLock, releaseLock]);

  const toggle = useCallback(() => {
    setEnabled((prev) => !prev);
  }, []);

  return {supported, enabled, active, toggle};
}
