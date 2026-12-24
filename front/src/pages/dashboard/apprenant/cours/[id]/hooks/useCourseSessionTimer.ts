import { useEffect, useRef, useState } from 'react';

type SyncLearningActivity = (
  learningTimeSecondsDelta: number,
  onError: (error: unknown) => void,
) => void;

export const SYNC_EVERY_SECONDS = 30;

type CourseSessionTimerArgs = {
  enabled: boolean;
  syncLearningActivity: SyncLearningActivity;
};

export function useCourseSessionTimer({
  enabled,
  syncLearningActivity,
}: CourseSessionTimerArgs) {
  const [sessionTimer, setSessionTimer] = useState(0);
  const [showSessionTimer, setShowSessionTimer] = useState(false);
  const sessionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingSessionSecondsRef = useRef(0);
  // The callback may change identity on every render: keep the latest one in a ref so the timer
  // effect only restarts when the session itself starts or stops (it used to restart every second,
  // freezing the counter at 0:00 and posting the activity once per second).
  const syncRef = useRef(syncLearningActivity);
  useEffect(() => {
    syncRef.current = syncLearningActivity;
  }, [syncLearningActivity]);

  useEffect(() => {
    if (!enabled) return;
    setSessionTimer(0);
    pendingSessionSecondsRef.current = 0;
    setShowSessionTimer(true);

    sessionTimerRef.current = setInterval(() => {
      setSessionTimer((prev) => prev + 1);
      pendingSessionSecondsRef.current += 1;
      if (pendingSessionSecondsRef.current >= SYNC_EVERY_SECONDS) {
        const delta = pendingSessionSecondsRef.current;
        pendingSessionSecondsRef.current = 0;
        syncRef.current(delta, (error) => {
          pendingSessionSecondsRef.current += delta;
          console.warn('Unable to sync learning activity', error);
        });
      }
    }, 1000);

    return () => {
      if (sessionTimerRef.current) {
        clearInterval(sessionTimerRef.current);
        sessionTimerRef.current = null;
      }
      const delta = pendingSessionSecondsRef.current;
      pendingSessionSecondsRef.current = 0;
      if (delta > 0) {
        syncRef.current(delta, (error) => {
          console.warn('Unable to flush learning activity', error);
        });
      }
    };
  }, [enabled]);

  return {
    sessionTimer,
    showSessionTimer,
  };
}
