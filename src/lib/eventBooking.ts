import { EventBookingContext } from '../types/parking';

const EVENT_CONTEXT_KEYS = {
  id: 'eventId',
  name: 'eventName',
  venue: 'eventVenue',
  date: 'eventDate',
  time: 'eventTime',
} as const;

export function addEventBookingContext(
  params: URLSearchParams,
  event: EventBookingContext
): URLSearchParams {
  const next = new URLSearchParams(params);
  next.set(EVENT_CONTEXT_KEYS.id, event.id);
  next.set(EVENT_CONTEXT_KEYS.name, event.name);
  next.set(EVENT_CONTEXT_KEYS.venue, event.venue);
  next.set(EVENT_CONTEXT_KEYS.date, event.date);
  next.set(EVENT_CONTEXT_KEYS.time, event.time);
  return next;
}

export function readEventBookingContext(
  params: URLSearchParams
): EventBookingContext | null {
  const event = {
    id: params.get(EVENT_CONTEXT_KEYS.id) ?? '',
    name: params.get(EVENT_CONTEXT_KEYS.name) ?? '',
    venue: params.get(EVENT_CONTEXT_KEYS.venue) ?? '',
    date: params.get(EVENT_CONTEXT_KEYS.date) ?? '',
    time: params.get(EVENT_CONTEXT_KEYS.time) ?? '',
  };
  return Object.values(event).every(Boolean) ? event : null;
}
