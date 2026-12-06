/**
 * Site-wide settings. The production theme is the one line below.
 *
 * Preview any theme with ?theme=<name> (and ?mode=light|dark) in the URL, or with
 * the switcher that shows in `npm run dev`.
 */
export const THEMES = ['editorial', 'terminal', 'bold', 'warm'] as const;
export type ThemeName = (typeof THEMES)[number];

export const THEME_LABELS: Record<ThemeName, string> = {
  editorial: 'Editorial',
  terminal: 'Terminal',
  bold: 'Bold',
  warm: 'Warm',
};

/**
 * Themes that are always dark, whatever the visitor's system setting or ?mode=.
 * (Their CSS sets color-scheme: dark; this list sets the matching <meta>.)
 */
export const DARK_ONLY_THEMES: readonly ThemeName[] = ['terminal'];

/** The theme visitors get. Change this one line to pick the production theme. */
export const DEFAULT_THEME: ThemeName = 'terminal';

/**
 * Show the theme switcher: always in `npm run dev`; in a build only when it is made
 * with PUBLIC_THEME_SWITCHER=true (for example to share a preview).
 */
export const SHOW_THEME_SWITCHER: boolean =
  import.meta.env.DEV || import.meta.env.PUBLIC_THEME_SWITCHER === 'true';
