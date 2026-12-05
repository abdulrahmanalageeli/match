// A 64-bit difference hash of the clear portrait, computed on the device.
// Only these 16 hex digits leave the phone with the application; the database
// compares them with other accounts' hashes to notice the same photo reused.
// Re-saving, resizing or a light crop changes only a few bits.

const WIDTH = 9, HEIGHT = 8;

export function differenceHash(gray: ArrayLike<number>): string {
  let bits = '';
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH - 1; x++)
      bits += gray[y * WIDTH + x] > gray[y * WIDTH + x + 1] ? '1' : '0';
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export async function portraitHash(image: Blob): Promise<string | undefined> {
  try {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return undefined;
    const bitmap = await createImageBitmap(image);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH; canvas.height = HEIGHT;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) { bitmap.close(); return undefined; }
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, WIDTH, HEIGHT);
    bitmap.close();
    const { data } = context.getImageData(0, 0, WIDTH, HEIGHT);
    const gray = new Array<number>(WIDTH * HEIGHT);
    for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    return differenceHash(gray);
  } catch {
    return undefined;
  }
}
