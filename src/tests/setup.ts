import '@testing-library/jest-dom/vitest';

// jsdom lacks crypto.randomUUID in some versions; provide a shim when missing.
if (typeof globalThis.crypto === 'undefined' || !('randomUUID' in globalThis.crypto)) {
  const randomUUID = (): `${string}-${string}-${string}-${string}-${string}` =>
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    }) as `${string}-${string}-${string}-${string}-${string}`;
  Object.defineProperty(globalThis, 'crypto', {
    value: Object.assign({}, globalThis.crypto, { randomUUID }),
    configurable: true,
  });
}
