/** Defines what a review entry is in the middle of, beside an editor open over one pending change. */
export const ReviewMode = {
  /** Refers to nothing open. */
  Idle: 'idle',
  /** Refers to the editor open over a candidate. */
  AcceptEdit: 'acceptEdit',
  /** Refers to the merge panel open. */
  Merge: 'merge',
  /** Refers to a reject that asks for its confirmation. */
  ConfirmReject: 'confirmReject',
} as const;

/** Names the editor open over one pending change, by its observation. */
export type ApplyMode = `apply:${string}`;

export type ReviewMode = (typeof ReviewMode)[keyof typeof ReviewMode] | ApplyMode;
