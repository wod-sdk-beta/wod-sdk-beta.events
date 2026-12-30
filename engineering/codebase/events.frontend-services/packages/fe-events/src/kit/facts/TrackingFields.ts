import type { JsonValue, LocalizedText } from '../../contracts';
import { pickText, type EventsLocale } from '../text/EventsLocale';

/** Defines what a custom tracking field holds. */
export const TrackingFieldType = {
  /** Refers to free text. */
  Text: 'text',
  /** Refers to a number. */
  Number: 'number',
  /** Refers to a yes or no. */
  Boolean: 'boolean',
} as const;

export type TrackingFieldType = (typeof TrackingFieldType)[keyof typeof TrackingFieldType];

/** @internal The JSON Schema `type` words a custom field is read by. */
const SchemaType = { Boolean: 'boolean', Integer: 'integer', Number: 'number' } as const;

/** @internal The JSON Schema `format` of a text field typed over several lines. */
const TextAreaFormat = 'textarea';

/** Describes one custom tracking field the form offers, read from the workflow's JSON Schema. */
export interface TrackingFieldDefinition {
  readonly key: string;
  readonly label: string;
  readonly type: TrackingFieldType;
  readonly multiline: boolean;
  /** Whether the schema marks the field `readOnly`: shown, never edited, and kept as stored. */
  readonly readOnly?: boolean;
}

/** Holds a custom field's value as the form edits it. */
export type TrackingFieldValue = string | number | boolean | null;

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function titleOf(schema: Readonly<Record<string, unknown>>, key: string, locale: EventsLocale): string {
  const title = schema['title'];
  if (typeof title === 'string' && title.trim()) return title;
  if (isObject(title)) return pickText(title as LocalizedText, locale) || key;
  return key;
}

/** Reads the custom fields a workflow's schema declares; a stored key it lacks is offered as text. */
export function trackingFieldDefinitions(
  schema: JsonValue | undefined,
  stored: JsonValue | undefined,
  locale: EventsLocale,
): Array<TrackingFieldDefinition> {
  const properties = isObject(schema) && isObject(schema['properties']) ? schema['properties'] : {};
  const definitions: Array<TrackingFieldDefinition> = Object.entries(properties).map(([key, value]) => {
    const property = isObject(value) ? value : {};
    const type = property['type'];
    return {
      key,
      label: titleOf(property, key, locale),
      type:
        type === SchemaType.Number || type === SchemaType.Integer
          ? TrackingFieldType.Number
          : type === SchemaType.Boolean
            ? TrackingFieldType.Boolean
            : TrackingFieldType.Text,
      multiline: property['format'] === TextAreaFormat || property['maxLength'] === undefined,
      readOnly: property['readOnly'] === true,
    };
  });
  if (isObject(stored)) {
    for (const key of Object.keys(stored)) {
      if (!definitions.some((definition) => definition.key === key))
        definitions.push({ key, label: key, type: TrackingFieldType.Text, multiline: true });
    }
  }
  return definitions;
}

/** Reads the stored values for the form, one per definition. */
export function trackingFieldValues(
  definitions: ReadonlyArray<TrackingFieldDefinition>,
  stored: JsonValue | undefined,
): Record<string, TrackingFieldValue> {
  const values: Record<string, TrackingFieldValue> = {};
  for (const definition of definitions) {
    const value = isObject(stored) ? stored[definition.key] : undefined;
    values[definition.key] =
      typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
        ? value
        : definition.type === TrackingFieldType.Boolean
          ? false
          : null;
  }
  return values;
}

/** Writes the form's values as the tracking's `fields` object, leaving blank text out and keeping unknown keys. */
export function trackingFieldsPayload(
  values: Readonly<Record<string, TrackingFieldValue>>,
  stored: JsonValue | undefined,
): { [key: string]: JsonValue } {
  const payload: { [key: string]: JsonValue } = isObject(stored) ? { ...(stored as { [key: string]: JsonValue }) } : {};
  for (const [key, value] of Object.entries(values)) {
    if (value === null || (typeof value === 'string' && value.trim() === '')) delete payload[key];
    else payload[key] = typeof value === 'string' ? value.trim() : value;
  }
  return payload;
}

/** Names a tracking field shown read-only: its key in `tracking.fields`, its label and its words when empty. */
export interface TrackingShownField {
  readonly key: string;
  readonly label: LocalizedText;
  readonly empty?: LocalizedText;
}

/** Reads a shown field's value as text: the stored text, number or yes/no; null when the tracking holds none. */
export function shownFieldValue(fields: JsonValue | undefined, key: string): string | null {
  const value = isObject(fields) ? fields[key] : undefined;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}
