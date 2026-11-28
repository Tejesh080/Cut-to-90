export interface Exercise { n: string; m: string; v: string; c: string[] }

/** v = YouTube video id for the technique demo; demo photos live in public/demos/<key>.jpg */
export const EX: Record<string, Exercise> = {
  bench: { n: 'Barbell bench press', m: 'Chest, triceps, front delts', v: 'vcBig73ojpE', c: ['Eyes under the bar, shoulder blades pinched back and down', 'Feet planted, slight arch, grip just outside shoulder width', 'Lower to your lower chest with elbows about 45 degrees, press up and slightly back'] },
  row: { n: 'Bent over barbell row', m: 'Upper back, lats, biceps', v: 'rqTOAM8WoeM', c: ['Hinge to about 45 degrees with a flat back', 'Pull the bar to your belly button, driving elbows back', 'No hip heave; lower it under control'] },
  ohp: { n: 'Seated dumbbell shoulder press', m: 'Shoulders, triceps', v: 'qEwKCR5JCog', c: ['Bench upright, back flat against the pad', 'Start with the dumbbells at ear height, elbows slightly forward', 'Press up without clashing the bells; keep the ribs down'] },
  pulldown: { n: 'Lat pulldown', m: 'Lats, upper back, biceps', v: 'SALxEARiMkw', c: ['Thighs locked under the pads, slight lean back', 'Drive your elbows down to your sides, bar to upper chest', 'Let it rise slowly to a full stretch'] },
  lateral: { n: 'Dumbbell lateral raise', m: 'Side delts', v: '-hyAJdSFzT4', c: ['Slight forward lean, soft elbows', 'Lead with the elbows out to shoulder height', 'Lower slowly; no swinging'] },
  pushdown: { n: 'Rope triceps pushdown', m: 'Triceps', v: 'vB5OHsJ3EME', c: ['Elbows pinned to your sides', 'Push down and spread the rope at the bottom', 'Let the forearms come up to about 90 degrees, then repeat'] },
  curl: { n: 'Dumbbell biceps curl', m: 'Biceps', v: 'XE_pHwbst04', c: ['Elbows stay by your sides', 'Curl up and turn the little finger up at the top', 'Take 2 to 3 seconds to lower'] },
  squat: { n: 'Barbell back squat', m: 'Quads, glutes, adductors', v: 'gcNh17Ckjgg', c: ['Bar on your upper back, big breath, brace hard', 'Sit down between your heels, knees track over your toes', 'Reach at least parallel, then drive the floor away'] },
  rdl: { n: 'Romanian deadlift', m: 'Hamstrings, glutes, lower back', v: '7j-2w4-P14I', c: ['Soft knees, push your hips straight back', 'Bar slides down your thighs, back stays flat', 'Stop at a strong hamstring stretch, squeeze glutes to stand'] },
  legpress: { n: 'Leg press', m: 'Quads, glutes', v: 'K5n2vg3oZa4', c: ['Feet shoulder width, middle of the platform', 'Lower until your hips start to lift off the pad, no further', 'Press through the whole foot; never snap the knees locked'] },
  legcurl: { n: 'Lying leg curl', m: 'Hamstrings', v: '5xR8tvg4-yM', c: ['Pad just above the heels, knees just off the bench edge', 'Curl hard while keeping hips down', 'Lower slowly to almost straight'] },
  calf: { n: 'Standing calf raise', m: 'Calves', v: 'k67UjgvJdEk', c: ['Balls of the feet on the edge', 'Full stretch at the bottom, pause 1 second', 'Rise as high as you can, pause again'] },
  plank: { n: 'Plank', m: 'Core', v: 'A2b2EmIg0dA', c: ['Elbows under shoulders', 'Squeeze glutes and brace like you are about to take a punch', 'Straight line from head to heels; keep breathing'] },
  incline: { n: 'Incline dumbbell press', m: 'Upper chest, shoulders, triceps', v: 'hChjZQhX1Ls', c: ['Bench at about 30 degrees, shoulder blades back', 'Lower to your upper chest with elbows about 45 degrees', 'Press up over your shoulders'] },
  pullup: { n: 'Band assisted pull-up', m: 'Lats, upper back, biceps', v: '4yE-XGDWJPg', c: ['Band under your knees or feet', 'Start from a dead hang with your chest up', 'Pull until your chin clears the bar, lower under control'] },
  cablerow: { n: 'Seated cable row', m: 'Mid back, lats', v: 'GZbfZ033f74', c: ['Sit tall with a slight knee bend', 'Pull the handle to your lower ribs and squeeze the shoulder blades', 'Reach forward for a stretch without slumping'] },
  facepull: { n: 'Rope face pull', m: 'Rear delts, upper back', v: 'ljgqer1ZpXg', c: ['Rope at forehead height, thumbs toward you', 'Pull to your face, hands finishing beside your ears', 'Pause and squeeze the back of the shoulders'] },
  hammer: { n: 'Hammer curl', m: 'Biceps, forearms', v: 'zC3nLlEvin4', c: ['Neutral grip, thumbs up', 'Elbows still, curl to the shoulder', 'Lower under control'] },
  deadlift: { n: 'Deadlift', m: 'Glutes, hamstrings, back', v: 'ntr64W6ZWB0', c: ['Bar over mid foot, shins close', 'Grip, chest up, pull the slack out of the bar', 'Push the floor away, bar stays on your legs, stand tall without leaning back'] },
  bss: { n: 'Bulgarian split squat', m: 'Quads, glutes', v: 'hiLF_pF3EJM', c: ['Rear foot laces on the bench, front foot a big step out', 'Drop the back knee straight down', 'Drive up through the front heel'] },
  hipthrust: { n: 'Barbell hip thrust', m: 'Glutes', v: 'pF17m_CXfL0', c: ['Upper back on the bench edge, padded bar over your hips', 'Chin tucked, drive hips up to a flat line', 'Squeeze the glutes for 1 second at the top'] },
  knee: { n: 'Hanging knee raise', m: 'Abs, hip flexors', v: 'l7OroezzX9k', c: ['Dead hang with active shoulders', 'Bring knees to chest and curl the pelvis up', 'Lower slowly with no swing'] },
};

/** [exercise, sets, rep range, rest seconds] */
/** An exercise in a session: key, sets, rep range, rest seconds, and 1 when it is a superset with the next one. */
export type Prescription = [key: string, sets: number, range: string, rest: number, superset?: 1];
export const PROG: Record<string, { n: string; t: string; x: Prescription[] }> = {
  UA: { n: 'Upper A', t: 'Strength', x: [['bench', 4, '5-8', 150], ['row', 4, '6-10', 120], ['ohp', 3, '8-12', 90], ['pulldown', 3, '10-12', 90], ['lateral', 3, '12-20', 60], ['pushdown', 2, '10-15', 60], ['curl', 2, '10-15', 60]] },
  LA: { n: 'Lower A', t: 'Squat focus', x: [['squat', 4, '5-8', 180], ['rdl', 3, '8-10', 120], ['legpress', 3, '10-15', 90], ['legcurl', 3, '10-15', 60], ['calf', 3, '10-15', 60], ['plank', 3, '30-45 s', 45]] },
  UB: { n: 'Upper B', t: 'Volume', x: [['incline', 4, '8-12', 120], ['pullup', 3, '6-10', 120], ['cablerow', 3, '10-12', 90], ['lateral', 3, '12-20', 60], ['facepull', 3, '15-20', 60], ['hammer', 2, '10-15', 60], ['pushdown', 2, '12-15', 60]] },
  LB: { n: 'Lower B', t: 'Hinge focus', x: [['deadlift', 3, '4-6', 180], ['bss', 3, '8-12 each leg', 90], ['hipthrust', 3, '8-12', 90], ['legcurl', 2, '12-15', 60], ['knee', 3, '10-15', 60], ['calf', 3, '12-15', 60]] },
};
export const ORDER = ['UA', 'LA', 'UB', 'LB'];
export const MAIN_LIFTS = ['bench', 'squat', 'deadlift', 'row', 'incline', 'ohp'];

// ---------- the person's own programme ----------
/** One session of a programme: a name, a focus line and its exercises. Same shape as a PROG value. */
export interface ProgSession { n: string; t: string; x: Prescription[] }
/** A training programme: the sessions by key, and the rotation order of those keys. */
export interface Programme { order: string[]; s: Record<string, ProgSession> }

/** The built-in programme as a fresh copy, so editing it never touches PROG or ORDER. */
export const defaultProgramme = (): Programme => ({
  order: [...ORDER],
  s: Object.fromEntries(Object.entries(PROG).map(([k, v]) => [k, { n: v.n, t: v.t, x: v.x.map((x): Prescription => [...x]) }])),
});

/** Whether a programme is still exactly the built-in one (undefined counts as the default). */
export const sameAsDefault = (p: Programme | undefined): boolean => !p || JSON.stringify(p) === JSON.stringify(defaultProgramme());

export const topOfRange = (r: string) => {
  const m = String(r).match(/(\d+)\s*-\s*(\d+)/);
  return m ? +m[2] : null;
};
export const e1rm = (kg: number, reps: number) => kg * (1 + reps / 30);
