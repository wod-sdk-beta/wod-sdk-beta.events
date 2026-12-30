/** Defines how much of a date is known; mirrors `DatePrecision`. */
export const DatePrecision = {
  /** Refers to a date not announced. */
  Unknown: 'unknown',
  /** Refers to a date known to its year. */
  Year: 'year',
  /** Refers to a date known to its month. */
  Month: 'month',
  /** Refers to a date known to its day. */
  Day: 'day',
  /** Refers to a date known to its local time. */
  Minute: 'minute',
} as const;

export type DatePrecision = (typeof DatePrecision)[keyof typeof DatePrecision];

/** Defines how sure a date is; mirrors `DateCertainty`. */
export const DateCertainty = {
  /** Refers to a date as announced. */
  Announced: 'announced',
  /** Refers to a date confirmed. */
  Confirmed: 'confirmed',
  /** Refers to a date guessed, read to its month at most. */
  Estimated: 'estimated',
} as const;

export type DateCertainty = (typeof DateCertainty)[keyof typeof DateCertainty];

/** Mirrors `EventWhen`: a date whose value carries exactly its precision; absent when the precision is `unknown`. */
export interface EventWhen {
  readonly value?: string | null;
  readonly precision: DatePrecision;
  readonly certainty: DateCertainty;
}
