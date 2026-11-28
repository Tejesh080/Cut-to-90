import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EX } from '../src/data/workouts';
import { EMPTY_KINDS, POSES, emptyArt, emptyState, exVisual, movementOf, poseArt } from '../src/illustrations';

/** Drawn in the app's style: theme colours only (so light and dark both work), hidden from screen readers, nothing fetched. */
function expectOwnSvg(svg: string) {
  expect(svg.startsWith('<svg')).toBe(true);
  expect(svg).toContain('aria-hidden="true"');
  expect(svg).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|hsl\(/i);
  expect(svg).not.toMatch(/<image|href=|url\(/i);
  expect(svg).not.toContain('NaN');
  expect(svg).not.toContain('undefined');
}

describe('exercise visuals', () => {
  it('every built-in exercise has its demo photo, so only the others need a drawing', () => {
    for (const k of Object.keys(EX)) expect(existsSync(`public/demos/${k}.jpg`), k).toBe(true);
    for (const k of Object.keys(EX)) expect(exVisual(k, EX[k].n, EX[k].m)).toBe('');
  });

  it('draws an exercise of your own, by how it moves', () => {
    const v = exVisual('u:Goblet squat', 'Goblet squat', 'Your exercise');
    expect(v).toContain('class="exart"');
    expect(v).toContain('data-pose="squat"');
  });

  it('reads the movement from the name', () => {
    const cases: Record<string, string> = {
      'Goblet squat': 'squat',
      'Hack squat': 'squat',
      'Leg extension': 'squat',
      'Bulgarian split squat': 'lunge',
      'Walking lunge': 'lunge',
      'Step up': 'lunge',
      'Sumo deadlift': 'hinge',
      'Kettlebell swing': 'hinge',
      'Seated leg curl': 'hinge',
      'Glute bridge': 'thrust',
      'Cable chest fly': 'bench',
      'Machine chest press': 'bench',
      'Dips': 'bench',
      'Push up': 'pushup',
      'Push-ups': 'pushup',
      'Arnold press': 'ohp',
      'Military press': 'ohp',
      'Chin up': 'vpull',
      'Close grip pulldown': 'vpull',
      'T-bar row': 'row',
      'Reverse fly': 'row',
      'Rear delt fly': 'row',
      'Preacher curl': 'curl',
      'Overhead triceps extension': 'triceps',
      'Skull crusher': 'triceps',
      'Front raise': 'raise',
      'Shrugs': 'raise',
      'Cable crunch': 'core',
      'Hanging leg raise': 'core',
      'Side plank': 'plank',
      'Seated calf raise': 'calf',
      'Treadmill': 'cardio',
      'Cycling': 'cardio',
      'Rowing machine': 'cardio',
      "Farmer's carry": 'stand',
    };
    for (const [name, pose] of Object.entries(cases)) expect(movementOf(name, ''), name).toBe(pose);
  });

  it('falls back on the muscles, then on a standing figure', () => {
    expect(movementOf('Machine thing', 'Chest')).toBe('bench');
    expect(movementOf('Machine thing', 'Hamstrings')).toBe('hinge');
    expect(movementOf('Machine thing', 'Lats, upper back')).toBe('row');
    expect(movementOf('Zercher', 'Your exercise')).toBe('stand');
  });

  it('draws every pose cleanly', () => {
    for (const p of POSES) expectOwnSvg(poseArt(p));
  });

  it('escapes nothing it should not: the name never goes into the drawing', () => {
    const v = exVisual('u:<b>x</b> squat', '<b>x</b> squat', '<i>');
    expect(v).not.toContain('<b>');
    expect(v).not.toContain('<i>');
  });
});

describe('empty states', () => {
  it('has a drawing for no food, no workouts and no weigh-ins', () => {
    expect([...EMPTY_KINDS].sort()).toEqual(['food', 'weight', 'workout']);
    for (const k of EMPTY_KINDS) expectOwnSvg(emptyArt(k));
  });
  it('puts the drawing above the message', () => {
    const h = emptyState('workout', 'No finished workouts yet.');
    expect(h).toMatch(/^<div class="emptyart"><svg[^]*<\/svg><p class="empty">No finished workouts yet\.<\/p><\/div>$/);
  });
});
