import { useEffect, useRef, useState } from "react";

type TimerProps = {
  duration: number;
  onTimeUp: () => void;
};

function Timer({ duration, onTimeUp }: TimerProps) {
  const [timeLeft, setTimeLeft] = useState<number>(duration);
  const hasReportedTimeUpRef = useRef<boolean>(false);

  useEffect(() => {
    setTimeLeft(duration);
    hasReportedTimeUpRef.current = false;
  }, [duration]);

  useEffect(() => {
    if (timeLeft <= 0) {
      if (!hasReportedTimeUpRef.current) {
        hasReportedTimeUpRef.current = true;
        onTimeUp();
      }

      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setTimeLeft((currentTimeLeft) => currentTimeLeft - 1);
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [timeLeft, onTimeUp]);

  const isWarning = timeLeft <= 10;

  return (
    <div
      className={`rounded-lg px-4 py-3 text-sm font-semibold ${
        isWarning ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"
      }`}
    >
      Time Left: {Math.max(0, timeLeft)}s
    </div>
  );
}

export default Timer;
