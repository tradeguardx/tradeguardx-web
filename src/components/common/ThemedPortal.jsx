import { createPortal } from 'react-dom';
import { useThemeScope } from '../../lib/themeScope';

/**
 * A portal to <body> that keeps the dashboard's theme.
 *
 * The colour tokens (--surface, --ink, --mint-solid …) exist only under
 * [data-dash-theme]; a dialog portalled to <body> sits outside it, so every
 * var() was undefined: a see-through grey card, unreadable text and a button
 * with no background (WhatsApp prompt, 3 Dec 2026, once light became the
 * default). useThemeScope copies the theme attributes onto this wrapper.
 */
export default function ThemedPortal({ children }) {
  const scopeRef = useThemeScope();
  if (typeof document === 'undefined') return null;
  return createPortal(<div ref={scopeRef}>{children}</div>, document.body);
}
