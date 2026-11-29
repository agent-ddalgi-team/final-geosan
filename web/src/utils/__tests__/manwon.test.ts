import { describe, expect, it } from 'vitest';
import { formatManwon, formatRatio } from '../manwon';

describe('formatManwon(#1025)', () => {
  it('1억보다 작으면 만 단위로 쉼표를 넣어 적는다', () => {
    expect(formatManwon(8000)).toBe('8,000만');
    expect(formatManwon(1)).toBe('1만');
    expect(formatManwon(0)).toBe('0만');
    expect(formatManwon(9999)).toBe('9,999만');
  });

  it('1억부터는 억 단위로 소수 둘째 자리까지 적고 끝의 0은 뗀다', () => {
    expect(formatManwon(10000)).toBe('1억');
    expect(formatManwon(65000)).toBe('6.5억');
    expect(formatManwon(12600)).toBe('1.26억');
    expect(formatManwon(19040)).toBe('1.9억');
    expect(formatManwon(9999999)).toBe('1,000억');
  });

  it('손해 추정(음수)은 부호를 앞에 붙인다', () => {
    expect(formatManwon(-250)).toBe('-250만');
    expect(formatManwon(-12600)).toBe('-1.26억');
  });
});

describe('formatRatio(#1025)', () => {
  it('성사율을 반올림한 퍼센트로 적는다', () => {
    expect(formatRatio(0.5)).toBe('50%');
    expect(formatRatio(0.23)).toBe('23%');
    expect(formatRatio(0)).toBe('0%');
    expect(formatRatio(1)).toBe('100%');
  });
});
