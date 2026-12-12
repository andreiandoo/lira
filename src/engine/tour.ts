import type { Market, Show } from '../data/market.js';
import { FACTOR_LABEL, forecastShows, type Forecast, type UsualPrice } from '../data/forecast.js';
import { showTaxFor } from '../data/localTax.js';
import { formulaFill, type FillEstimate } from './fill.js';
import { cityGeo, inRomania, type LatLng } from './geo.js';
import { getPerformer, KIND_PLURAL, summarize, type PlanKind } from './performers.js';
import { anchorOf, comparablesFor, evidenceOf, planShow, type EvidenceShow } from './plan.js';
import { routeThrough, LONG_DRIVE_KM, type Route } from './routing.js';
import { assignDates, busyDays, orderStops, type StopPoint } from './stops.js';
import { incomeTaxes, normalizeTaxes, splitTicket, type IncomeTaxes, type SplitLine, type TaxSettings } from './taxes.js';
import { addDays, clamp, daysBetween, median, norm, round, weekday } from './text.js';
import { bestVenue, venueOptions } from './venues.js';

export interface Vehicle {
  type: string;
  count: number;
  lPer100: number;
}

export interface TourSettings {
  home: string;
  vehicles: Vehicle[];
  fuelPrice: number;
  people: number;
  rooms: { single: number; double: number; apartment: number };
  roomPrices: { single: number; double: number; apartment: number };
  perDiem: number;
  /** null = the usual price for these stops */
  ticketPrice: number | null;
  commissionPct: number;
  productionPerShow: number;
  artistFee: number;
  dealType: 'fee' | 'percent' | 'versus';
  artistPct: number;
  taxes: Partial<TaxSettings>;
  minDaysBetween: number;
  weekendsOnly: boolean;
}

export const DEFAULT_SETTINGS: TourSettings = {
  home: 'București',
  vehicles: [{ type: 'van', count: 1, lPer100: 9.5 }],
  fuelPrice: 7.5,
  people: 4,
  rooms: { single: 0, double: 2, apartment: 0 },
  roomPrices: { single: 250, double: 380, apartment: 600 },
  perDiem: 120,
  ticketPrice: null,
  commissionPct: 5,
  productionPerShow: 0,
  artistFee: 0,
  dealType: 'fee',
  artistPct: 0,
  taxes: {},
  minDaysBetween: 1,
  weekendsOnly: true,
};

export interface TourStopInput {
  city: string;
  day?: string;
  venueId?: number;
  capacity?: number;
  tickets?: number;
  departFrom?: 'auto' | 'prev' | 'home';
  venueCost?: number;
  costs?: { label?: string; amount: number }[];
  price?: number;
  hotelPerNight?: number;
  monument?: boolean;
  showTaxPct?: number;
}

export interface TourInput {
  performer?: string;
  kind?: PlanKind;
  genre?: string;
  /** first possible day, "YYYY-MM-DD" */
  start?: string;
  stops: TourStopInput[];
  preserveOrder?: boolean;
  settings?: Partial<TourSettings>;
}

export interface StopCost {
  fuel: number;
  accommodation: number;
  perDiem: number;
  production: number;
  artistFee: number;
  extra: number;
  total: number;
}

export interface TourStop {
  src: number;
  city: string;
  cityKnown: boolean;
  lat: number | null;
  lng: number | null;
  day: string;
  weekday: number;
  dateSource: 'ales de tine' | 'propus';
  isHome: boolean;
  venue: { id: number | null; name: string | null; capacity: number | null; capacitySource: string; lat: number | null; lng: number | null };
  fill: number;
  fillSource: 'model' | 'formula';
  typicalError: number;
  fillRange: { lo: number; hi: number } | null;
  factors: string[];
  comparables: Forecast['comparables'];
  tickets: number;
  ticketsSource: 'ales de tine' | 'estimat';
  departFrom: string;
  departReason: string;
  legKm: number;
  legMinutes: number;
  returnKm: number;
  returnMinutes: number;
  price: number;
  priceSource: 'oraș' | 'turneu';
  usual: UsualPrice | null;
  customCosts: { label: string; amount: number }[];
  cost: StopCost;
  accommodationSource: string;
  grossRevenue: number;
  revenue: number;
  taxes: { monument: boolean; netPerTicket: number; ucmrPct: number; showTaxPct: number; showTaxSource: string; exVat: number; lines: SplitLine[] };
  profit: number;
  margin: number | null;
  breakEven: number | null;
  breakEvenPct: number | null;
  competition: number[];
  ownNearby: number[];
}

export interface TourResult {
  input: TourInput;
  settings: TourSettings;
  performer: { key: string; name: string; typicalCapacity: number | null } | null;
  kind: PlanKind;
  anchor: { bucket: string | null; label: string };
  price: { value: number; source: string };
  home: { city: string; lat: number | null; lng: number | null };
  stops: TourStop[];
  routeShape: [number, number][] | null;
  routing: Route['source'];
  stay: { adults: number; rooms: number; maxPrice: number };
  totals: {
    km: number;
    driveHours: number;
    days: number;
    shows: number;
    tickets: number;
    capacity: number;
    grossRevenue: number;
    revenue: number;
    cost: number;
    profit: number;
    margin: number | null;
    taxes: { key: string; label: string; total: number }[];
    income: IncomeTaxes;
    breakEvenTickets: number | null;
    costBreakdown: Omit<StopCost, 'total'>;
  };
  caveats: string[];
  evidence: Record<number, EvidenceShow>;
}

interface Resolved extends StopPoint {
  input: TourStopInput;
  display: string;
}

/** Departure rule per stop: consecutive days or one travel day = from the previous city, a longer pause = from home. */
function departures(stops: Resolved[], days: string[]): { home: boolean; reason: string }[] {
  return stops.map((s, i) => {
    if (i === 0) return { home: true, reason: 'prima oprire: plecare de acasă' };
    const mode = s.input.departFrom ?? 'auto';
    if (mode === 'home') return { home: true, reason: 'ales de tine: plecare de acasă' };
    if (mode === 'prev') return { home: false, reason: `ales de tine: plecare din ${stops[i - 1].display}` };
    const gap = daysBetween(days[i - 1], days[i]);
    if (gap <= 1) return { home: false, reason: 'date consecutive: plecare din orașul anterior' };
    if (gap === 2) return { home: false, reason: 'o zi de drum între show-uri: plecare din orașul anterior' };
    return { home: true, reason: `pauză de ${gap - 1} zile: echipa se întoarce acasă între show-uri` };
  });
}

interface Drive {
  route: Route;
  leg: { km: number; minutes: number }[];
  ret: { km: number; minutes: number }[];
}

async function drive(stops: Resolved[], depart: { home: boolean }[], home: LatLng | null): Promise<Drive> {
  const pts: LatLng[] = [];
  const owner: { i: number; ret: boolean }[] = [];
  const add = (pt: LatLng | null, o: { i: number; ret: boolean }) => {
    if (!pt) return;
    if (pts.length) owner.push(o);
    pts.push(pt);
  };
  if (home) pts.push(home);
  stops.forEach((s, i) => {
    if (i > 0 && depart[i].home) add(home, { i: i - 1, ret: true });
    add(s.pt, { i, ret: false });
  });
  if (stops.length) add(home, { i: stops.length - 1, ret: true });
  const route = await routeThrough(pts);
  const leg = stops.map(() => ({ km: 0, minutes: 0 }));
  const ret = stops.map(() => ({ km: 0, minutes: 0 }));
  route.legs.forEach((l, j) => {
    const o = owner[j];
    const t = o.ret ? ret[o.i] : leg[o.i];
    t.km += l.km;
    t.minutes += l.minutes;
  });
  return { route, leg, ret };
}

/** Lowest ticket count with profit ≥ 0, or null if never at this price. */
function breakEvenOf(profitAt: (n: number) => number): number | null {
  const MAX = 1_000_000;
  if (profitAt(MAX) < 0) return null;
  let lo = 0;
  let hi = MAX;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (profitAt(mid) >= 0) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** The fallback usual price at a stop when the estimate did not answer: hall (3+ shows), else city (3+). */
function usualFromComps(comps: Show[], cityKey: string, venueId: number | null): UsualPrice | null {
  const std = (xs: Show[]) => xs.map((s) => median(s.prices.standard ?? [])).filter((x): x is number => x !== null).sort((a, b) => a - b);
  const venue = venueId === null ? [] : std(comps.filter((s) => s.venue?.id === venueId));
  const city = std(comps.filter((s) => s.cityKey === cityKey));
  const [ps, source] = venue.length >= 3 ? [venue, 'sala' as const] : city.length >= 3 ? [city, 'vecini' as const] : [[], null];
  if (!source) return null;
  const q = (f: number) => round(ps[Math.min(ps.length - 1, Math.floor(f * (ps.length - 1) + 0.5))], 5)!;
  return { median: q(0.5), p25: q(0.25), p75: q(0.75), n: ps.length, source };
}

/** The tour planner: order, dates, halls, sell-through, the money and the route for a list of stops. */
export async function planTour(m: Market, input: TourInput): Promise<TourResult> {
  const s: TourSettings = {
    ...DEFAULT_SETTINGS,
    ...input.settings,
    rooms: { ...DEFAULT_SETTINGS.rooms, ...input.settings?.rooms },
    roomPrices: { ...DEFAULT_SETTINGS.roomPrices, ...input.settings?.roomPrices },
  };
  if (!s.vehicles?.length) s.vehicles = DEFAULT_SETTINGS.vehicles;
  const caveats: string[] = [];
  const today = m.today;

  const p = input.performer ? getPerformer(m, input.performer) : null;
  const summary = p ? summarize(m, p) : null;
  const anchor = anchorOf(m, { performer: input.performer, kind: input.kind, genre: input.genre, month: today.slice(0, 7) }, p);
  const kind = anchor.kind;
  const taxes = normalizeTaxes({ ...s.taxes, eventKind: s.taxes.eventKind ?? (kind === 'concert' ? 'concert' : 'spectacol') });
  s.taxes = taxes;
  const own = p?.shows ?? [];
  const comps = comparablesFor(m, anchor, new Set(own.map((x) => x.id)), '9999-12-31', caveats).shows;
  const typical = summary?.typicalCapacity ?? null;
  const kindPlural = KIND_PLURAL[kind];
  const start = input.start && input.start > today ? input.start : addDays(today, 14);

  // Cities and coordinates.
  const geo = cityGeo(m);
  const homeKey = norm(s.home);
  const home = geo.get(homeKey) ?? null;
  if (!home) caveats.push(`Nu am coordonate pentru „${s.home}”: costurile de drum spre primul oraș și înapoi lipsesc.`);
  let stops: Resolved[] = input.stops
    .map((x, src) => ({ x, src }))
    .filter(({ x }) => x.city?.trim())
    .map(({ x, src }) => {
      const key = norm(x.city);
      const pt = geo.get(key) ?? null;
      const display = m.cities.get(key) ?? x.city.trim();
      if (!pt) caveats.push(`Nu am coordonate pentru „${display}”: nu pot calcula drumul până acolo.`);
      return { src, cityKey: key, pt, day: x.day && /^\d{4}-\d{2}-\d{2}$/.test(x.day) ? x.day : undefined, input: x, display };
    });
  if (!input.preserveOrder) stops = orderStops(stops, home);
  else if (stops.some((x, i) => i && x.day && stops[i - 1].day && x.day < stops[i - 1].day!))
    caveats.push('Datele nu sunt în ordinea traseului: drumul se calculează în ordinea din listă.');

  // Dates, departures and the road, with a second pass for long drives.
  const busyCache = new Map<string, Set<string>>();
  const busy = (k: string) => busyCache.get(k) ?? busyCache.set(k, busyDays(comps, own, k, today)).get(k)!;
  const nameOf = (k: string) => m.cities.get(k) ?? k;
  const forced = new Map<number, number>();
  let notes: string[] = [];
  let dated = assignDates(stops, { start, home, minDaysBetween: s.minDaysBetween, weekendsOnly: s.weekendsOnly, busy, forced }, notes, nameOf);
  let depart = departures(stops, dated.map((d) => d.day));
  let road = await drive(stops, depart, home);
  let moved = false;
  stops.forEach((x, i) => {
    if (i && dated[i].dateSource === 'propus' && !depart[i].home && road.leg[i].km > LONG_DRIVE_KM && daysBetween(dated[i - 1].day, dated[i].day) < 2) {
      forced.set(x.src, 2);
      moved = true;
    }
  });
  if (moved) {
    notes = [];
    dated = assignDates(stops, { start, home, minDaysBetween: s.minDaysBetween, weekendsOnly: s.weekendsOnly, busy, forced }, notes, nameOf);
    depart = departures(stops, dated.map((d) => d.day));
    road = await drive(stops, depart, home);
  }
  caveats.push(...notes);
  if (road.route.source === 'estimat' && stops.length)
    caveats.push('Distanțele sunt estimate (linie dreaptă × 1,35, 75 km/h), nu pe drumuri.');

  // Hall per stop.
  const halls = stops.map((x) => {
    const chosenId = x.input.venueId ?? null;
    const v = chosenId !== null ? m.venues.get(chosenId) ?? null : null;
    const best = v ? null : bestVenue(venueOptions(m, kind, comps, x.cityKey, typical));
    const id = v?.id ?? best?.id ?? null;
    const name = v?.name ?? best?.name ?? null;
    const vcap = v?.capacity ?? best?.capacity ?? null;
    const capacity = x.input.capacity && x.input.capacity > 0 ? Math.round(x.input.capacity) : vcap ?? typical ?? null;
    const capacitySource =
      x.input.capacity && x.input.capacity > 0 ? 'ales de tine' : vcap !== null ? (v?.capacitySource ?? best?.capacitySource ?? 'sala') : typical !== null ? 'publicul obișnuit al artistului' : 'necunoscută';
    const vlat = v?.lat ?? best?.lat ?? null;
    const vlng = v?.lng ?? best?.lng ?? null;
    const inside = inRomania(vlat, vlng);
    return { id, name, capacity, capacitySource, lat: inside ? vlat : x.pt?.lat ?? null, lng: inside ? vlng : x.pt?.lng ?? null };
  });

  // Sell-through: the estimate from the data API for concerts, the formula otherwise or as fallback.
  const artistIds = p?.key.startsWith('a:') ? [Number(p.key.slice(2))] : [];
  const fc =
    kind === 'concert'
      ? await forecastShows(stops.map((x, i) => ({ day: dated[i].day, city: x.display, venue_id: halls[i].id, artist_ids: artistIds, bucket: anchor.bucket, capacity: halls[i].capacity })))
      : null;
  if (kind === 'concert' && !fc && stops.length)
    caveats.push('Estimarea de vânzări nu a răspuns acum: ocuparea e calculată cu formula simplă de rezervă (eroare mai mare).');
  if (kind !== 'concert' && stops.length)
    caveats.push(`Pentru ${kindPlural} ocuparea e estimarea simplă: mediana spectacolelor de același tip din sală, din oraș sau din țară.`);
  const ests = stops.map((x, i): FillEstimate & { range: { lo: number; hi: number } | null; comparables: Forecast['comparables']; usual: UsualPrice | null } => {
    const f = fc?.[i];
    if (f) {
      const factors = [`estimare testată pe concertele trecute: de obicei ±${Math.round(f.typicalError)} puncte`];
      for (const [k, v] of Object.entries(f.factors))
        if (FACTOR_LABEL[k] && Math.abs(v) >= 0.5) factors.push(`${FACTOR_LABEL[k]}: ${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))} puncte`);
      return {
        fill: round(clamp(f.fill, 0.02, 1), 0.01)!,
        source: 'model',
        typicalError: f.typicalError,
        factors,
        evidence: f.comparables.map((c) => c.id),
        range: { lo: f.lo, hi: f.hi },
        comparables: f.comparables,
        usual: f.prices.standard ?? null,
      };
    }
    const e = formulaFill(comps, own, x.cityKey, halls[i].id, today, x.display, kindPlural);
    return { ...e, range: null, comparables: [], usual: usualFromComps(comps, x.cityKey, halls[i].id) };
  });

  // Tour ticket price: yours, else the usual price at these stops, else the plan's recommendation, else the performer's.
  let price: TourResult['price'];
  const usuals = ests.map((e) => e.usual?.median).filter((x): x is number => !!x);
  if (s.ticketPrice && s.ticketPrice > 0) price = { value: s.ticketPrice, source: 'ales de tine' };
  else if (usuals.length) {
    const fromOwn = ests.some((e) => e.usual?.source === 'artist');
    price = { value: round(median(usuals), 5)!, source: fromOwn ? 'prețul obișnuit al artistului la spectacolele lui' : `prețul obișnuit la ${kindPlural} ca acestea (mediana opririlor)` };
  } else {
    const plan = planShow(m, { performer: input.performer, kind: input.kind, genre: input.genre, month: start.slice(0, 7), cities: [] });
    const rec = plan.prices.recommendation;
    if (rec) price = { value: round((rec.low + rec.high) / 2, 5)!, source: `mijlocul intervalului recomandat (${rec.low}–${rec.high} lei)` };
    else if (summary?.usualPrice) price = { value: summary.usualPrice, source: 'prețul obișnuit al artistului' };
    else {
      price = { value: 80, source: 'valoare implicită (lipsesc prețuri comparabile)' };
      caveats.push('Nu am prețuri comparabile: am folosit 80 lei/bilet. Pune prețul tău în setări.');
    }
  }

  // Money per stop.
  const litresPerKm = s.vehicles.reduce((a, v) => a + Math.max(0, v.count) * Math.max(0, v.lPer100), 0) / 100;
  const roomsCost = s.rooms.single * s.roomPrices.single + s.rooms.double * s.roomPrices.double + s.rooms.apartment * s.roomPrices.apartment;
  const share = clamp(s.artistPct, 0, 100) / 100;
  const evidence: Record<number, EvidenceShow> = {};
  const cite = (id: number) => {
    const sh = m.byId.get(id);
    if (sh) evidence[id] = evidenceOf(sh);
  };

  const out: TourStop[] = stops.map((x, i) => {
    const hall = halls[i];
    const e = ests[i];
    const day = dated[i].day;
    const isHome = x.cityKey === homeKey;
    // A hall far bigger than the artist's usual audience does not bring more people: sell-through is
    // counted on what the audience fills (the usual hall size, +80%), not on every seat of the big hall.
    const audienceCap = typical !== null && hall.capacity !== null && hall.capacity > typical * 1.8 ? Math.round(typical * 1.8) : null;
    const seats = audienceCap ?? hall.capacity;
    const tickets = x.input.tickets && x.input.tickets >= 0 ? Math.round(x.input.tickets) : seats ? Math.round(seats * e.fill) : 0;
    const stopPrice = x.input.price && x.input.price > 0 ? x.input.price : price.value;
    const fuel = Math.round((road.leg[i].km + road.ret[i].km) * litresPerKm * s.fuelPrice);
    const accommodation = isHome ? 0 : x.input.hotelPerNight != null && x.input.hotelPerNight >= 0 ? Math.round(x.input.hotelPerNight) : roomsCost;
    const accommodationSource = isHome ? 'acasă' : x.input.hotelPerNight != null && x.input.hotelPerNight >= 0 ? 'ales de tine' : 'camere din setări';
    const perDiem = isHome ? 0 : s.people * s.perDiem;
    const customCosts = (x.input.costs ?? []).filter((c) => c.amount > 0).map((c) => ({ label: (c.label || 'cost').slice(0, 80), amount: Math.round(c.amount) }));
    const extra = customCosts.reduce((a, c) => a + c.amount, 0);
    const production = x.input.venueCost != null && x.input.venueCost >= 0 ? Math.round(x.input.venueCost) : s.productionPerShow;
    const fixed = fuel + accommodation + perDiem + production + extra;

    const tax = showTaxFor(x.display, x.input.showTaxPct, taxes.showTaxPct);
    const here = { ...taxes, showTaxPct: tax.pct };
    const monument = !!x.input.monument;
    const netFor = (n: number) => splitTicket(stopPrice, n, s.commissionPct, here, monument).netTotal;
    const artistFor = (n: number) => (s.dealType === 'fee' ? s.artistFee : s.dealType === 'percent' ? netFor(n) * share : Math.max(s.artistFee, netFor(n) * share));
    const split = splitTicket(stopPrice, tickets, s.commissionPct, here, monument);
    const artistFee = Math.round(artistFor(tickets));
    const total = fixed + artistFee;
    const revenue = split.netTotal;
    const profit = revenue - total;
    const breakEven = breakEvenOf((n) => netFor(n) - artistFor(n) - fixed);

    const competition = comps.filter((c) => c.cityKey === x.cityKey && Math.abs(daysBetween(c.day, day)) <= 3).map((c) => c.id);
    const ownNearby = own.filter((o) => o.cityKey === x.cityKey && o.day >= today && Math.abs(daysBetween(o.day, day)) <= 45).map((o) => o.id);
    const factors = [...e.factors];
    if (hall.capacity === null) factors.push('capacitatea sălii e necunoscută');
    if (audienceCap !== null && !(x.input.tickets && x.input.tickets >= 0))
      factors.push(`sala are ${(hall.capacity ?? 0).toLocaleString("ro-RO")} de locuri, mult peste publicul obișnuit al artistului: estimăm biletele pentru cel mult ${audienceCap.toLocaleString("ro-RO")} de oameni`);
    if (competition.length) factors.push(`${competition.length} ${competition.length === 1 ? 'spectacol' : 'spectacole'} de același fel în oraș la ±3 zile`);
    for (const id of [...e.evidence, ...competition, ...ownNearby]) cite(id);

    return {
      src: x.src,
      city: x.display,
      cityKnown: !!x.pt,
      lat: x.pt?.lat ?? null,
      lng: x.pt?.lng ?? null,
      day,
      weekday: weekday(day),
      dateSource: dated[i].dateSource,
      isHome,
      venue: hall,
      fill: e.fill,
      fillSource: e.source,
      typicalError: Math.round(e.typicalError),
      fillRange: e.range,
      factors,
      comparables: e.comparables,
      tickets,
      ticketsSource: x.input.tickets && x.input.tickets >= 0 ? 'ales de tine' : 'estimat',
      departFrom: depart[i].home ? 'acasă' : stops[i - 1].display,
      departReason: depart[i].reason,
      legKm: road.leg[i].km,
      legMinutes: road.leg[i].minutes,
      returnKm: road.ret[i].km,
      returnMinutes: road.ret[i].minutes,
      price: stopPrice,
      priceSource: x.input.price && x.input.price > 0 ? 'oraș' : 'turneu',
      usual: e.usual,
      customCosts,
      cost: { fuel, accommodation, perDiem, production, artistFee, extra, total },
      accommodationSource,
      grossRevenue: Math.round(tickets * stopPrice),
      revenue,
      taxes: { monument, netPerTicket: split.netPerTicket, ucmrPct: split.ucmrPct, showTaxPct: tax.pct, showTaxSource: tax.source, exVat: split.exVatTotal, lines: split.lines },
      profit,
      margin: revenue > 0 ? Math.round((100 * profit) / revenue) : null,
      breakEven,
      breakEvenPct: breakEven !== null && hall.capacity ? Math.round((100 * breakEven) / hall.capacity) : null,
      competition,
      ownNearby,
    };
  });

  // Totals.
  const sum = (f: (x: TourStop) => number) => out.reduce((a, x) => a + f(x), 0);
  const revenue = sum((x) => x.revenue);
  const cost = sum((x) => x.cost.total);
  const profit = revenue - cost;
  const taxTotals = new Map<string, { key: string; label: string; total: number }>();
  for (const x of out)
    for (const l of x.taxes.lines) {
      const t = taxTotals.get(l.key);
      if (!t) taxTotals.set(l.key, { key: l.key, label: l.label, total: l.total });
      else {
        t.total += l.total;
        if (t.label !== l.label) t.label = l.label.replace(/\s[\d.,]+%.*$/, '');
      }
    }
  const days = out.length ? daysBetween(out.map((x) => x.day).sort()[0], out.map((x) => x.day).sort().at(-1)!) + 1 : 0;
  if (out.length && out.every((x) => x.cost.production === 0))
    caveats.push('Nu ai pus costul sălii și al producției pe show: profitul de mai jos scade doar drumul, cazarea și diurna.');
  if (out.some((x) => x.ownNearby.length))
    caveats.push('În unele orașe artistul are deja un spectacol anunțat la mai puțin de 45 de zile: publicul se împarte.');
  const usedRooms = (['single', 'double', 'apartment'] as const).filter((k) => s.rooms[k] > 0);

  return {
    input,
    settings: s,
    performer: summary ? { key: summary.key, name: summary.name, typicalCapacity: typical } : null,
    kind,
    anchor: { bucket: anchor.bucket, label: anchor.label },
    price,
    home: { city: m.cities.get(homeKey) ?? s.home, lat: home?.lat ?? null, lng: home?.lng ?? null },
    stops: out,
    routeShape: road.route.shape,
    routing: road.route.source,
    stay: {
      adults: Math.max(1, s.people),
      rooms: Math.max(1, s.rooms.single + s.rooms.double + s.rooms.apartment),
      maxPrice: Math.max(0, ...usedRooms.map((k) => s.roomPrices[k])) || s.roomPrices.double,
    },
    totals: {
      km: sum((x) => x.legKm + x.returnKm),
      driveHours: Math.round(sum((x) => x.legMinutes + x.returnMinutes) / 6) / 10,
      days,
      shows: out.length,
      tickets: sum((x) => x.tickets),
      capacity: sum((x) => x.venue.capacity ?? 0),
      grossRevenue: sum((x) => x.grossRevenue),
      revenue,
      cost,
      profit,
      margin: revenue > 0 ? Math.round((100 * profit) / revenue) : null,
      taxes: [...taxTotals.values()],
      income: incomeTaxes(profit, sum((x) => x.taxes.exVat), taxes),
      breakEvenTickets: out.length && out.every((x) => x.breakEven !== null) ? sum((x) => x.breakEven!) : null,
      costBreakdown: {
        fuel: sum((x) => x.cost.fuel),
        accommodation: sum((x) => x.cost.accommodation),
        perDiem: sum((x) => x.cost.perDiem),
        production: sum((x) => x.cost.production),
        artistFee: sum((x) => x.cost.artistFee),
        extra: sum((x) => x.cost.extra),
      },
    },
    caveats,
    evidence,
  };
}
