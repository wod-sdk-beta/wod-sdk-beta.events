import type { LocalizedText } from './Common';

/** Defines who may read a catalog; mirrors `CatalogVisibility`. */
export const CatalogVisibility = {
  /** Refers to the owner organization alone. */
  Private: 'private',
  /** Refers to readers beyond the owner organization. */
  Shared: 'shared',
  /** Refers to everyone. */
  Public: 'public',
} as const;

export type CatalogVisibility = (typeof CatalogVisibility)[keyof typeof CatalogVisibility];

/** Mirrors `CatalogKindModel`: one kind of event a catalog accepts. */
export interface CatalogKindModel {
  readonly key: string;
  readonly label?: LocalizedText;
}

/** Mirrors `CatalogModel`: a curated namespace of events. */
export interface CatalogModel {
  readonly slug: string;
  readonly name: string;
  readonly ownerIssuer: string;
  readonly ownerOrganizationId: string;
  readonly visibility: CatalogVisibility;
  readonly locales?: ReadonlyArray<string>;
  readonly kinds?: ReadonlyArray<CatalogKindModel>;
  readonly revision: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

/** Mirrors `CatalogSpec`. */
export interface CatalogSpec {
  readonly name: string;
  readonly visibility?: CatalogVisibility;
  readonly locales?: ReadonlyArray<string>;
  readonly kinds?: ReadonlyArray<CatalogKindModel>;
  readonly expectedRevision?: number | null;
}
