import React, { useEffect, useState } from 'react';
import { formatDate, getTodayDate } from '../utils/dates';

export default function CurrentDate({ className = '' }) {
  const [today, setToday] = useState(getTodayDate);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(getTodayDate()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <span className={className}>
      {formatDate(today, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
    </span>
  );
}
