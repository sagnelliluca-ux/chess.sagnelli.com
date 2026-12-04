/**
 * Browser-portable file IO used by the Library (PGN import/export). Works both
 * in the web preview and inside the Tauri webview (anchor download + file
 * input). Native save/open dialogs are a productization refinement (M9).
 */

/** Trigger a download of `text` as `filename`. */
export function downloadText(filename: string, text: string, mime = 'application/x-chess-pgn'): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke on the next tick so the download has started.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Open a file picker and resolve the selected text file's contents. */
export function pickTextFile(accept = '.pgn,.txt'): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    let settled = false;
    const done = (v: { name: string; text: string } | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(v);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return done(null);
      const reader = new FileReader();
      reader.onload = () => done({ name: file.name, text: String(reader.result ?? '') });
      reader.onerror = () => done(null);
      reader.readAsText(file);
    });
    // If the user cancels, most browsers fire no event; resolve null on window focus.
    window.addEventListener(
      'focus',
      () => setTimeout(() => done(null), 500),
      { once: true },
    );
    document.body.appendChild(input);
    input.click();
  });
}

/** A filesystem-safe filename stem from arbitrary text. */
export function safeFilename(stem: string): string {
  return stem.replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(0, 80) || 'partida';
}
