import type { Show } from '../data/market.js';
import { clamp, median, round } from './text.js';

export interface FillEstimate {
  fill: number;
  source: 'model' | 'formula';
  /** usual miss in fill points, from tests on past shows */
  typicalError: number;
  factors: string[];
  evidence: number[];
}

/** Error of the simple formula on past concerts, in fill points. */
export const FORMULA_ERROR = 28;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const measured = (xs: Show[], today: string) => xs.filter((s) => s.day < today && s.fill !== null);

/**
 * The fallback when the sales estimate is not available, and the estimate for stand-up and theatre:
 * the median fill of similar past shows in the same hall (3+), else the city (3+), else the country,
 * blended with the performer's own usual fill when there are 2+ measured shows.
 */
export function formulaFill(comps: Show[], own: Show[], cityKey: string, venueId: number | null, today: string, cityName: string, kindPlural: string): FillEstimate {
  const past = measured(comps, today);
  const national = median(past.map((s) => s.fill!)) ?? 0.5;
  const ownPast = measured(own, today);
  const ownFill = ownPast.length >= 2 ? median(ownPast.map((s) => s.fill!)) : null;
  const inVenue = venueId === null ? [] : past.filter((s) => s.venue?.id === venueId);
  const inCity = past.filter((s) => s.cityKey === cityKey);
  const factors: string[] = [];
  let fill: number;
  let used: Show[];
  if (inVenue.length >= 3) {
    used = inVenue;
    fill = median(used.map((s) => s.fill!))!;
    factors.push(`ocupare mediană ${pct(fill)} la ${used.length} ${kindPlural} similare în aceeași sală`);
  } else if (inCity.length >= 3) {
    used = inCity;
    fill = median(used.map((s) => s.fill!))!;
    factors.push(`ocupare mediană ${pct(fill)} la ${used.length} ${kindPlural} similare în ${cityName}`);
  } else {
    used = [];
    fill = national;
    factors.push(`puține date în ${cityName} (${inCity.length}): ocupare mediană națională ${pct(national)}`);
  }
  if (ownFill !== null) {
    fill = (fill + ownFill) / 2;
    factors.push(`amestecat cu ocuparea obișnuită a artistului, ${pct(ownFill)} (${ownPast.length} spectacole)`);
  }
  return {
    fill: round(clamp(fill, 0.05, 0.98), 0.01)!,
    source: 'formula',
    typicalError: FORMULA_ERROR,
    factors,
    evidence: [...used, ...ownPast].slice(0, 30).map((s) => s.id),
  };
}
