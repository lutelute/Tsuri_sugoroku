import { describe, expect, it } from 'vitest';
import { isWebKit } from './webkit';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';

describe('isWebKit', () => {
  it('iPad・iPhone・Mac の Safari と、iPhone の Chrome（中身は Safari）', () => {
    // iPad の Safari は Mac と同じ名のりをする
    expect(isWebKit(MAC + '605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15')).toBe(true);
    expect(isWebKit(IPHONE + 'Version/18.0 Mobile/15E148 Safari/604.1')).toBe(true);
    expect(isWebKit(IPHONE + 'CriOS/130.0.0.0 Mobile/15E148 Safari/604.1')).toBe(true);
  });

  it('パソコンと Android の Chrome・Edge・Firefox はちがう', () => {
    expect(isWebKit(MAC + '537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36')).toBe(false);
    expect(isWebKit(MAC + '537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0')).toBe(false);
    expect(isWebKit('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36')).toBe(false);
    expect(isWebKit('Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:132.0) Gecko/20100101 Firefox/132.0')).toBe(false);
  });
});
