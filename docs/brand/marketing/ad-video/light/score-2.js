kit.score(function (S, T) {
S.tempo(120);
// Warm and laid-back: rhodes and a soft "ooh", half-time groove, F# major vi IV I V
const play = (id, f) => S.scene(T[id], n => {
  const V = Object.values(T), i = Object.keys(T).indexOf(id), a = Math.round(S.toBeat(V[i])), z = Math.round(S.toBeat(V[i + 1]));
  for (let b = Math.max(0, a >> 2); b * 4 < z; b++) { const put = (tr, s, ...r) => b * 4 + s / 4 >= a && b * 4 + s / 4 < z && n(tr, b * 4 + s / 4 - a, ...r);
    f(b, (tr, ins, list, v, sw = 0) => list.forEach(([s, m, d = 1, k = 1]) => put(tr, s + s % 2 * sw * 4, d / 4, m, v * k, ins)),
      (ins, pat, v, sw = 0) => [...pat].forEach((c, s) => c !== '.' && put('drums', s + s % 2 * sw * 4, .25, null, v * (c === 'X' ? 1 : c === 'x' ? .7 : .25), ins))); }
});
const CH = [[63, 66, 70], [63, 66, 71], [61, 66, 70], [61, 65, 68]], ROOT = [39, 35, 42, 37];
play('folder', (b, p, hit) => {
  p('keys', 'rhodes', [[0, CH[b % 4], 14]], .5);
  p('pad', 'ooh', [[0, CH[b % 4], 16]], .22);
  if (b === 1) hit('shaker', '..x...x...x...x.', .25, .08);
});
play('home', (b, p, hit) => {
  const c = CH[b % 4], r = ROOT[b % 4];
  p('keys', 'rhodes', [[0, c, 5], [6, c, 2, .7], [10, c, 5]], .5);
  p('pad', 'ooh', [[0, c, 16]], .25);
  p('bass', 'ebass', [[0, r, 5], [7, r, 1, .6], [10, r + 7, 2, .7], [14, r, 2, .8]], .55, .08);
  hit('kick', 'X.....x...X.....', .85, .08); hit('snare', '........X.......', .7); hit('snap', '........X.......', .35); hit('hat', 'x.x.x.x.x.x.x.x.', .32, .08);
});
const lift = (b, p, hit) => {
  const c = CH[b % 4], r = ROOT[b % 4];
  p('keys', 'rhodes', [[0, c, 3], [4, c, 2, .7], [8, c, 3], [12, c, 2, .7]], .55);
  p('pad', 'ooh', [[0, c, 16]], .3);
  p('bass', 'ebass', [[0, r, 3], [4, r + 12, 1, .6], [6, r, 2], [10, r + 7, 2, .7], [14, r, 2, .8]], .6, .08);
  hit('kick', 'X.....x.X.x.....', .9, .08); hit('snare', '....X.......X...', .7); hit('hat', 'x.x.x.x.x.x.x.x.', .38, .08); hit('shaker', 'xxxxxxxxxxxxxxxx', .18, .08);
};
play('share', lift);
play('selfie', lift);
S.scene(T.end, n => {
  n('keys', 0, 6, [54, 61, 66, 73], .55, 'rhodes');
  n('pad', 0, 6, [61, 66, 73], .3, 'ooh');
  n('bass', 0, 5, 42, .5, 'ebass');
  n('drums', 0, .25, null, .8, 'kick');
});
S.master({ fadeOut: 1.2, loudness: -14 });
});
