/** A 3×5 pixel font: one digit (0-7) per row, its bits are the three pixels. */
const GLYPHS: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227',
  J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655',
  S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
  '.': '00002', ',': '00024', '!': '22202', '?': '71202', ':': '02020', '-': '00700', '+': '02720', '/': '11244',
  "'": '22000', '%': '51245', '(': '12221', ')': '42224', '=': '07070', '<': '12421', '>': '42124', '#': '57575', '*': '05250', _: '00007',
};

/** The pixels of one letter as five rows of three, '#' = on. Unknown letters are empty. */
export const glyphRows = (letter: string): string[] =>
  [...(GLYPHS[letter.toUpperCase()] ?? '00000')].map(row => [4, 2, 1].map(bit => (+row & bit ? '#' : '.')).join(''));

export const textWidth = (text: string, scale = 1): number => Math.max(0, text.length * 4 - 1) * scale;

/** Draw pixel text. Letters are always capitals. (x, y) is the top left, or top centre. */
export function drawText(
  g: CanvasRenderingContext2D, text: string, x: number, y: number,
  color: string, scale = 1, align: 'left' | 'center' | 'right' = 'left',
): void {
  const w = textWidth(text, scale);
  let at = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  g.fillStyle = color;
  for (const letter of text.toUpperCase()) {
    const rows = GLYPHS[letter];
    if (rows) for (let row = 0; row < 5; row++) for (let bit = 0; bit < 3; bit++) {
      if (+rows[row]! & (4 >> bit)) g.fillRect(at + bit * scale, Math.round(y) + row * scale, scale, scale);
    }
    at += 4 * scale;
  }
}
