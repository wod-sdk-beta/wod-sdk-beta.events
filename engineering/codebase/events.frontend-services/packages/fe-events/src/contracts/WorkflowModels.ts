import type { JsonValue, LocalizedText } from './Common';

/** Defines what a stage means across organizations; mirrors `StageClass`. */
export const StageClass = {
  /** Refers to a stage still to triage. */
  Open: 'open',
  /** Refers to a stage being pursued. */
  Active: 'active',
  /** Refers to a stage that succeeded. */
  Won: 'won',
  /** Refers to a stage given up. */
  Lost: 'lost',
} as const;

export type StageClass = (typeof StageClass)[keyof typeof StageClass];

/** Mirrors `WorkflowStageModel`. */
export interface WorkflowStageModel {
  readonly key: string;
  readonly label?: LocalizedText;
  readonly class?: StageClass;
}

/** Mirrors `WorkflowModel`: one organization's stages and custom fields; revision 0 for the default never written. */
export interface WorkflowModel {
  readonly stages: ReadonlyArray<WorkflowStageModel>;
  readonly defaultStage: string;
  /** The custom fields' JSON Schema; stored, not enforced in P1. */
  readonly fields?: JsonValue;
  readonly revision: number;
}

/** Mirrors `WorkflowSpec`. */
export interface WorkflowSpec {
  readonly stages: ReadonlyArray<WorkflowStageModel>;
  readonly defaultStage: string;
  readonly fields?: JsonValue;
  readonly expectedRevision?: number | null;
}
