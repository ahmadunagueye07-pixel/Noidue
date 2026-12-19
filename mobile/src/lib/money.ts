// Euros en centimes entiers (jamais de décimales stockées), écrits à l'italienne.
export const MAX_CENTS = 100_000_000;

/** 240000 → '2.400 €', 128050 → '1.280,50 €'. */
export function formatEuro(cents: number): string {
  const euros = Math.floor(Math.abs(cents) / 100);
  const rest = Math.abs(cents) % 100;
  const whole = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = cents < 0 ? '-' : '';
  return `${sign}${whole}${rest ? `,${String(rest).padStart(2, '0')}` : ''}\u00a0€`;
}

/**
 * What people type: '1.280,50', '1280', '1280,5', '12.50', '300 €'.
 * Dots group thousands, the comma is decimal; a dot with one or two digits
 * at the end is read as decimal too. Anything else is null, never NaN.
 */
export function parseEuroInput(input: string): number | null {
  const s = input.replace(/euro|€|\s|\u00a0/gi, '');
  let euros: string;
  let cents = '';
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+(,\d{1,2})?$/.test(s)) {
    const [int, dec = ''] = s.split(',');
    euros = int!.replace(/\./g, '');
    cents = dec;
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    [euros, cents] = s.split('.') as [string, string];
  } else {
    return null;
  }
  const value = Number(euros) * 100 + Number(cents.padEnd(2, '0') || '0');
  return Number.isSafeInteger(value) && value <= MAX_CENTS ? value : null;
}
