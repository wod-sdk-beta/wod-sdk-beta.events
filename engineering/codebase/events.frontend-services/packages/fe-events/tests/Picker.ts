import { flushPromises } from '@vue/test-utils';

/** Reads the fe sdk's `SelectPicker` as a person does: open the trigger, read the panel; the sdk picks. */
const panelOptions = () => [
  ...document.querySelectorAll<HTMLElement>('[role="dialog"] [role="listbox"] [role="option"]'),
];

/** The labels the open panel lists, in order; empty while no picker is open. */
export const panelLabels = () => panelOptions().map((option) => option.textContent?.trim() ?? '');

/** Opens the picker behind `trigger` (its button) and waits for the panel. */
export async function openPicker(trigger: Element): Promise<void> {
  (trigger as HTMLElement).click();
  await flushPromises();
}

/** Reads the picker's hidden form input, found by name under `root`; null with no selection. */
export function submitted(root: Element, name: string): string | null {
  return root.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)?.value ?? null;
}
