/**
 * Text that still needs the owner's real wording. It renders as its draft value
 * (highlighted in `npm run dev`), and the deploy workflow refuses to ship while any
 * placeholder is left (tests/placeholders.test.ts).
 */
export interface Placeholder {
  readonly placeholder: true;
  readonly value: string;
}

export type Text = string | Placeholder;

export const placeholder = (value: string): Placeholder => ({ placeholder: true, value });

export const isPlaceholder = (text: Text | undefined): text is Placeholder =>
  typeof text === 'object' && text !== null && text.placeholder === true;

export const str = (text: Text): string => (isPlaceholder(text) ? text.value : text);
