// Android FragmentTransaction needs these values as XML resources before JS starts.
const push = 300;
const pop = 280;
const depth = 25;
const dim = 0.85;

export const stackMotion = {
  in_right: { from: 100, to: 0, duration: push },
  out_left: { from: 0, to: -depth, duration: push, alpha: [1, dim] },
  in_left: { from: -depth, to: 0, duration: pop, alpha: [dim, 1] },
  out_right: { from: 0, to: 100, duration: pop },
} as const;
