/**
 * Parse stdout of `submit.py --check`.
 * Looks for "Адреса: <address>" and "Кількість зон: <N>" lines.
 * Returns { address, zones } or throws.
 */
export function parseCheckOutput(stdout) {
  let address;
  let zones;
  for (const line of stdout.split('\n')) {
    const a = line.match(/^\s*Адреса:\s*(.+?)\s*$/);
    if (a) address = a[1];
    const z = line.match(/^\s*Кількість зон:\s*(\d+)\s*$/);
    if (z) zones = parseInt(z[1], 10);
  }
  if (address === undefined || zones === undefined) {
    throw new Error(`не вдалося розпарсити вивід --check: ${JSON.stringify(stdout)}`);
  }
  return { address, zones };
}

/**
 * Parse stdout of `submit.py --yes <N>`.
 * Returns { ok: true } / { ok: false, message } based on stdout markers.
 * Throws on unrecognized output.
 */
export function parseSubmitOutput(stdout) {
  if (stdout.includes('✓ Показники прийнято в обробку')) {
    return { ok: true };
  }
  if (stdout.includes('✗ Показники не прийнято')) {
    const reasons = [];
    for (const line of stdout.split('\n')) {
      const m = line.match(/^\s*-\s+(.+?)\s*$/);
      if (m) reasons.push(m[1]);
    }
    const message = reasons.length
      ? `Можливі причини:\n${reasons.map((r) => `• ${r}`).join('\n')}`
      : '';
    return { ok: false, message };
  }
  throw new Error(`не вдалося розпарсити вивід --yes: ${JSON.stringify(stdout)}`);
}
