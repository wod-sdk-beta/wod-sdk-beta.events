/** Extends a form that skips the browser's validation with its check of the text a field cannot read. */
export const FormExtensions = {
  /** Checks that every date and number field can be read; the browser says so on the first that cannot. */
  checkReadable(form: HTMLFormElement): boolean {
    const refused = [...form.elements].find(
      (element): element is HTMLInputElement =>
        element instanceof HTMLInputElement && (element.validity.badInput || element.validity.customError),
    );
    refused?.reportValidity();
    return !refused;
  },
} as const;
