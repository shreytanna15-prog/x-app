const calendarFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});

const weekdayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
});

const shortTimeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
});

export function formatThreadTimestamp(value: string | null) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  const now = new Date();
  const elapsed = now.getTime() - date.getTime();
  const sameDay = now.toDateString() === date.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (sameDay) {
    if (elapsed < 60_000) {
      return 'now';
    }

    if (elapsed < 3_600_000) {
      return `${Math.max(1, Math.round(elapsed / 60_000))}m`;
    }

    return shortTimeFormatter.format(date);
  }

  if (yesterday.toDateString() === date.toDateString()) {
    return 'Yesterday';
  }

  if (elapsed < 604_800_000) {
    return weekdayFormatter.format(date);
  }

  return calendarFormatter.format(date);
}

export function formatMessageTimestamp(value: string | null) {
  if (!value) {
    return '';
  }

  return shortTimeFormatter.format(new Date(value));
}

export function formatPeerPresenceLabel(
  isOnline: boolean,
  lastSeenAt: string | null | undefined,
) {
  if (isOnline) {
    return "online";
  }

  if (!lastSeenAt) {
    return "";
  }

  const date = new Date(lastSeenAt);
  const now = new Date();
  const time = shortTimeFormatter.format(date);
  const sameDay = now.toDateString() === date.toDateString();

  if (sameDay) {
    return `last seen today at ${time}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (yesterday.toDateString() === date.toDateString()) {
    return `last seen yesterday at ${time}`;
  }

  if (now.getTime() - date.getTime() < 604_800_000) {
    return `last seen ${weekdayFormatter.format(date)} at ${time}`;
  }

  return `last seen ${calendarFormatter.format(date)} at ${time}`;
}
