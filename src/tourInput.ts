import { HttpError } from './http.js';
import type { TourInput, TourSettings, TourStopInput } from './engine/tour.js';
import type { TaxSettings } from './engine/taxes.js';

/** Everything from the browser is untrusted: known fields only, bounded numbers and strings. */
const str = (v: unknown, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);
const int = (v: unknown, lo: number, hi: number) => {
  const n = num(v, lo, hi);
  return n === undefined ? undefined : Math.round(n);
};
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : undefined);
const oneOf = <T extends string>(v: unknown, xs: readonly T[]) => (xs.includes(v as T) ? (v as T) : undefined);
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const drop = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

const MONEY = 10_000_000;

function stop(v: unknown): TourStopInput | null {
  const b = obj(v);
  const city = str(b.city);
  if (!city) return null;
  return drop({
    city,
    day: day(b.day),
    venueId: int(b.venueId, 1, 1e9),
    capacity: int(b.capacity, 1, 200_000),
    tickets: int(b.tickets, 0, 200_000),
    departFrom: oneOf(b.departFrom, ['auto', 'prev', 'home'] as const),
    venueCost: int(b.venueCost, 0, MONEY),
    costs: Array.isArray(b.costs)
      ? b.costs.slice(0, 20).map((c) => ({ label: str(obj(c).label) ?? 'cost', amount: int(obj(c).amount, 0, MONEY) ?? 0 }))
      : undefined,
    price: num(b.price, 0, 10_000),
    hotelPerNight: int(b.hotelPerNight, 0, 100_000),
    monument: typeof b.monument === 'boolean' ? b.monument : undefined,
    showTaxPct: num(b.showTaxPct, 0, 20),
  });
}

function taxes(v: unknown): Partial<TaxSettings> {
  const t = obj(v);
  return drop({
    vatPayer: typeof t.vatPayer === 'boolean' ? t.vatPayer : undefined,
    vatRate: num(t.vatRate, 0, 30),
    musicStampPct: num(t.musicStampPct, 0, 10),
    eventKind: oneOf(t.eventKind, ['concert', 'festival', 'spectacol'] as const),
    showTaxPct: num(t.showTaxPct, 0, 20),
    incomeRegime: oneOf(t.incomeRegime, ['profit', 'micro', 'none'] as const),
    profitTaxPct: num(t.profitTaxPct, 0, 50),
    microTaxPct: num(t.microTaxPct, 0, 10),
    dividendTaxPct: num(t.dividendTaxPct, 0, 50),
  });
}

function settings(v: unknown): Partial<TourSettings> {
  const s = obj(v);
  const rooms = obj(s.rooms);
  const prices = obj(s.roomPrices);
  return drop({
    home: str(s.home),
    vehicles: Array.isArray(s.vehicles)
      ? s.vehicles.slice(0, 10).map((x) => ({ type: str(obj(x).type, 20) ?? 'van', count: int(obj(x).count, 0, 20) ?? 1, lPer100: num(obj(x).lPer100, 0, 60) ?? 9.5 }))
      : undefined,
    fuelPrice: num(s.fuelPrice, 0, 50),
    people: int(s.people, 0, 200),
    rooms: s.rooms ? (drop({ single: int(rooms.single, 0, 100), double: int(rooms.double, 0, 100), apartment: int(rooms.apartment, 0, 100) }) as TourSettings['rooms']) : undefined,
    roomPrices: s.roomPrices ? (drop({ single: int(prices.single, 0, 100_000), double: int(prices.double, 0, 100_000), apartment: int(prices.apartment, 0, 100_000) }) as TourSettings['roomPrices']) : undefined,
    perDiem: int(s.perDiem, 0, 10_000),
    ticketPrice: s.ticketPrice === null ? null : num(s.ticketPrice, 0, 10_000),
    commissionPct: num(s.commissionPct, 0, 50),
    productionPerShow: int(s.productionPerShow, 0, MONEY),
    artistFee: int(s.artistFee, 0, MONEY),
    dealType: oneOf(s.dealType, ['fee', 'percent', 'versus'] as const),
    artistPct: num(s.artistPct, 0, 100),
    taxes: s.taxes ? taxes(s.taxes) : undefined,
    minDaysBetween: int(s.minDaysBetween, 1, 30),
    weekendsOnly: typeof s.weekendsOnly === 'boolean' ? s.weekendsOnly : undefined,
  });
}

export function cleanTourInput(v: unknown): TourInput {
  const b = obj(v);
  const stops = (Array.isArray(b.stops) ? b.stops.slice(0, 20) : []).map(stop).filter((s): s is TourStopInput => !!s);
  if (!stops.length) throw new HttpError(400, 'Adaugă cel puțin un oraș.');
  return drop({
    performer: str(b.performer),
    kind: oneOf(b.kind, ['concert', 'standup', 'theater'] as const),
    genre: str(b.genre, 30),
    start: day(b.start),
    stops,
    preserveOrder: b.preserveOrder === true ? true : undefined,
    settings: b.settings ? settings(b.settings) : undefined,
  });
}
