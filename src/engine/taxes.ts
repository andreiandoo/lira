/** Where a ticket's money goes in Romania, and the organizer's taxes on the tour result. */

export interface TaxSettings {
  vatPayer: boolean;
  vatRate: number;
  musicStampPct: number;
  /** 'spectacol' = stand-up or theatre: theatre stamp, no music copyright fee */
  eventKind: 'concert' | 'festival' | 'spectacol';
  showTaxPct: number;
  incomeRegime: 'profit' | 'micro' | 'none';
  profitTaxPct: number;
  microTaxPct: number;
  dividendTaxPct: number;
}

export const DEFAULT_TAXES: TaxSettings = {
  vatPayer: true,
  vatRate: 21,
  musicStampPct: 5,
  eventKind: 'concert',
  showTaxPct: 2,
  incomeRegime: 'profit',
  profitTaxPct: 16,
  microTaxPct: 1,
  dividendTaxPct: 16,
};

export const MONUMENT_PCT = 2;

export function normalizeTaxes(t: Partial<TaxSettings> & { stamps?: boolean } = {}): TaxSettings {
  const { stamps, ...rest } = t;
  const out = { ...DEFAULT_TAXES, ...rest };
  if (stamps === false && rest.musicStampPct === undefined) out.musicStampPct = 0;
  return out;
}

/** Copyright fee (UCMR-ADA) by the show's revenue without VAT. */
export function ucmrRate(kind: TaxSettings['eventKind'], revenueExVat: number): number {
  if (kind === 'spectacol') return 0;
  const steps: [number, number][] =
    kind === 'festival'
      ? [[1_000_000, 4], [10_000_000, 3.5], [20_000_000, 3]]
      : [[500_000, 7], [2_000_000, 6.5], [5_000_000, 6]];
  for (const [upTo, rate] of steps) if (revenueExVat <= upTo) return rate;
  return kind === 'festival' ? 2.5 : 5.5;
}

export interface SplitLine {
  key: 'stamps' | 'monument' | 'commission' | 'vat' | 'ucmr' | 'showTax';
  label: string;
  beneficiary: string;
  basis: string;
  perTicket: number;
  total: number;
}

export interface TicketSplit {
  price: number;
  lines: SplitLine[];
  netPerTicket: number;
  netTotal: number;
  exVatTotal: number;
  ucmrPct: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const fmt = (x: number) => String(x).replace('.', ',');

/** Splits a ticket price P sold n times. Stamps are on top of the base and included in P. */
export function splitTicket(P: number, n: number, commissionPct: number, t: TaxSettings, monument = false): TicketSplit {
  const pos = (x: number) => Math.max(0, x);
  const stampPct = t.musicStampPct;
  const monumentPct = monument ? MONUMENT_PCT : 0;
  const base = P / (1 + (stampPct + monumentPct) / 100);
  const stamps = pos((base * stampPct) / 100);
  const monumentTax = pos((base * monumentPct) / 100);
  const commission = pos((P * commissionPct) / 100);
  const exVat = t.vatPayer ? base / (1 + t.vatRate / 100) : base;
  const vat = pos(base - exVat);
  const ucmrPct = ucmrRate(t.eventKind, exVat * n);
  const ucmr = pos((exVat * ucmrPct) / 100);
  const showTax = pos((base * t.showTaxPct) / 100);
  const net = pos(P - stamps - monumentTax - commission - vat - ucmr - showTax);
  const rows: [SplitLine['key'], string, string, string, number][] = [
    ['stamps', `Timbru ${t.eventKind === 'spectacol' ? 'teatral' : 'muzical'} ${fmt(stampPct)}%`, t.eventKind === 'spectacol' ? 'UNITER' : 'UCMR', 'Legea 35/1994', stamps],
    ['monument', `Taxa de monument istoric ${MONUMENT_PCT}%`, 'administrația locală', 'Legea 422/2001', monumentTax],
    ['commission', `Comision ticketing ${fmt(commissionPct)}%`, 'platforma de bilete', 'contract', commission],
    ['vat', `TVA ${fmt(t.vatRate)}%`, 'ANAF', 'Art. 291 Cod fiscal', vat],
    ['ucmr', `UCMR-ADA ${fmt(ucmrPct)}% (${t.eventKind})`, 'UCMR-ADA', t.eventKind === 'festival' ? 'ORDA 46/2020' : 'ORDA 203/2011', ucmr],
    ['showTax', `Impozit pe spectacole ${fmt(t.showTaxPct)}%`, 'primăria', 'Art. 481 Cod fiscal', showTax],
  ];
  return {
    price: r2(P),
    lines: rows.filter((r) => r[4] > 0).map(([key, label, beneficiary, basis, v]) => ({ key, label, beneficiary, basis, perTicket: r2(v), total: Math.round(v * n) })),
    netPerTicket: r2(net),
    netTotal: Math.round(net * n),
    exVatTotal: Math.round(exVat * n),
    ucmrPct,
  };
}

export interface IncomeTaxes {
  label: string;
  incomeTax: number;
  profitAfterTax: number;
  dividendTax: number;
  netToOwners: number;
}

/** The organizer's tax on the tour result, then the dividend tax. */
export function incomeTaxes(profit: number, revenueExVat: number, t: TaxSettings): IncomeTaxes {
  let incomeTax = 0;
  let label = 'fără impozit pe venit/profit';
  if (t.incomeRegime === 'profit') {
    incomeTax = (Math.max(0, profit) * t.profitTaxPct) / 100;
    label = `Impozit pe profit ${fmt(t.profitTaxPct)}%`;
  } else if (t.incomeRegime === 'micro') {
    incomeTax = (Math.max(0, revenueExVat) * t.microTaxPct) / 100;
    label = `Impozit microîntreprindere ${fmt(t.microTaxPct)}% din venituri`;
  }
  const profitAfterTax = profit - incomeTax;
  const dividendTax = (Math.max(0, profitAfterTax) * t.dividendTaxPct) / 100;
  return {
    label,
    incomeTax: Math.round(incomeTax),
    profitAfterTax: Math.round(profitAfterTax),
    dividendTax: Math.round(dividendTax),
    netToOwners: Math.round(profitAfterTax - dividendTax),
  };
}
