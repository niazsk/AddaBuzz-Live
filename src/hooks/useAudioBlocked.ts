import { useEffect, useState } from 'react';
import { subscribeAudioBlocked } from '../lib/audioPlayback';

/** Number of remote media elements still waiting for a user gesture. */
export function useAudioBlockedCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => subscribeAudioBlocked(setCount), []);
  return count;
}
