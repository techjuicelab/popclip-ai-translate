// @popclip/types is published from build 5973 and predates PopClip 2026.7
// (build 5992), which added these option keys. They are documented at
// https://www.popclip.app/dev/config and listed in the developer changelog.
//
// popclip.d.ts is a global script, so these merge into its interfaces.
// Delete this file once @popclip/types catches up.

interface MultipleOption {
  /** Adds an "Other…" choice letting the user enter a free-text value. */
  readonly allowOther?: boolean;
  /** Adds a "None" choice whose value is the empty string. */
  readonly allowNone?: boolean;
}

interface StringOption {
  /** Shows a multi-line text field instead of a single-line one. */
  readonly multiline?: boolean;
}
