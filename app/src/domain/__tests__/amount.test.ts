import { describe, expect, it } from 'vitest';
import { parseAmount } from '../amount';

describe('typed amounts', () => {
  it('reads a comma or a point as the decimal separator', () => {
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount('1.5')).toBe(1.5);
    expect(parseAmount('0,125')).toBe(0.125);
    expect(parseAmount('20')).toBe(20);
  });

  it('still reads thousands separators', () => {
    expect(parseAmount('10,000')).toBe(10000);
    expect(parseAmount('1,234,567')).toBe(1234567);
    expect(parseAmount('1,500.5')).toBe(1500.5);
  });

  it('rejects anything that is not one number', () => {
    for (const t of ['', '.', ',', '1.2.3', '1,2,3', '1.5,2', 'abc']) expect(parseAmount(t)).toBeNull();
  });
});
