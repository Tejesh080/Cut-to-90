import { describe, expect, it } from 'vitest';
import { isBarbell, plateText, plates } from '../src/plates';

describe('plate maths', () => {
  it('splits the weight over the bar into plates for each side, biggest first', () => {
    expect(plates(100)).toEqual({ side: [25, 15], left: 0 });
    expect(plates(62.5)).toEqual({ side: [20, 1.25], left: 0 });
    expect(plates(20)).toEqual({ side: [], left: 0 });
  });
  it('says what cannot be made with the plates', () => {
    expect(plates(61)).toEqual({ side: [20], left: 1 });
  });
  it('gives nothing for less than the bar', () => {
    expect(plates(15)).toBeNull();
  });
  it('writes the line shown under the exercise', () => {
    expect(plateText(100)).toBe('Each side: 25 + 15 on a 20 kg bar');
    expect(plateText(20)).toBe('Just the bar');
    expect(plateText(61)).toBe('Each side: 20 on a 20 kg bar, plus 1 kg the plates can\'t make');
    expect(plateText(21)).toBe('Just the bar, plus 1 kg the plates can\'t make');
    expect(plateText(15)).toBe('Less than the 20 kg bar');
  });
  it('knows which exercises use a barbell', () => {
    expect(isBarbell('bench', 'Barbell bench press')).toBe(true);
    expect(isBarbell('deadlift', 'Deadlift')).toBe(true);
    expect(isBarbell('curl', 'Dumbbell biceps curl')).toBe(false);
    expect(isBarbell('c-1', 'My barbell shrug')).toBe(true);
  });
});
