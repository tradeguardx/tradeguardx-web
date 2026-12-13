/** The icon that goes with a status, so every place picks the same one. */
export function statusIcon(tone, { locked = false } = {}) {
  if (locked) return 'lock';
  return tone === 'mint' ? 'shield' : tone === 'amber' ? 'eye' : tone === 'red' ? 'alert' : 'off';
}
