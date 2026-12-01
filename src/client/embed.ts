// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Detect FootPrint running as a Pi-eye pane inside the Desktop shell.
 * When embedded, welcome/tutorial overlays must NOT open (shell owns the over-window).
 */

export function isEmbeddedPane(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('pane') === '1' || q.get('embedded') === '1') return true;
  } catch {
    /* ignore */
  }
  try {
    return window.self !== window.top;
  } catch {
    // cross-origin frame access throws — treat as embedded
    return true;
  }
}
