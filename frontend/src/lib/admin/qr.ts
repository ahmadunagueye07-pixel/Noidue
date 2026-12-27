// Le code QR de la première connexion, en un seul dessin.
import { encode } from 'uqr';

export function qrPath(text: string): { path: string; size: number } {
  const { data } = encode(text, { ecc: 'M', border: 0 });
  const path = data
    .map((row, y) => {
      let line = '';
      for (let x = 0; x < row.length; x++) {
        const from = x;
        while (row[x]) x++;
        if (x > from) line += `M${from} ${y}h${x - from}v1h-${x - from}z`;
      }
      return line;
    })
    .join('');
  return { path, size: data.length };
}
