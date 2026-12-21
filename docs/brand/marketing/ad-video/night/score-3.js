kit.score(function (S, T) {
S.tempo(120);
// Bright and driving: house groove, pluck stabs, supersaw at the peak, F# major I vi ii V
const play = (id, f) => S.scene(T[id], n => {
  const V = Object.values(T), i = Object.keys(T).indexOf(id), a = Math.round(S.toBeat(V[i])), z = Math.round(S.toBeat(V[i + 1]));
  for (let b = Math.max(0, a >> 2); b * 4 < z; b++) { const put = (tr, s, ...r) => b * 4 + s / 4 >= a && b * 4 + s / 4 < z && n(tr, b * 4 + s / 4 - a, ...r);
    f(b, (tr, ins, list, v, sw = 0) => list.forEach(([s, m, d = 1, k = 1]) => put(tr, s + s % 2 * sw * 4, d / 4, m, v * k, ins)),
      (ins, pat, v, sw = 0) => [...pat].forEach((c, s) => c !== '.' && put('drums', s + s % 2 * sw * 4, .25, null, v * (c === 'X' ? 1 : c === 'x' ? .7 : .25), ins))); }
});
const CH = [[61, 66, 70], [63, 66, 70], [63, 68, 71], [61, 65, 68]], ROOT = [42, 39, 44, 37];
const WIDE = [[54, 61, 66, 70, 73], [51, 58, 63, 66, 70], [56, 63, 68, 71, 75], [49, 56, 61, 65, 68]];
play('folder', (b, p, hit) => {
  const c = CH[b % 4], r = ROOT[b % 4];
  p('keys', 'pluck', [[2, c, 1], [6, c, 1], [10, c, 1], [14, c, 1]], .45);
  p('bass', 'sub', [[0, r, 8], [8, r, 8]], .4);
  hit('hat', '..x...x...x...x.', .35);
  if (b === 1) { hit('punch', 'X...X...X...X...', .6); }
});
play('home', (b, p, hit) => {
  const c = CH[b % 4], r = ROOT[b % 4];
  p('keys', 'pluck', [[2, c, 1], [6, c, 1], [10, c, 1], [14, c, 1], [15, c, 1, .6]], .55);
  p('bass', 'synbass', [[0, r, 1], [2, r + 12, 1, .7], [4, r, 1], [6, r + 12, 1, .7], [8, r, 1], [10, r + 12, 1, .7], [12, r, 1], [14, r + 12, 1, .7]], .6);
  hit('punch', 'X...X...X...X...', 1); hit('clap', '....X.......X...', .75); hit('open', '..X...X...X...X.', .45); hit('tamb', 'x.x.x.x.x.x.x.x.', .25);
});
const peak = (b, p, hit) => {
  const c = WIDE[b % 4], r = ROOT[b % 4];
  p('pad', 'supersaw', [[0, c, 16]], .45);
  p('keys', 'pluck', [[2, CH[b % 4], 1], [6, CH[b % 4], 1], [10, CH[b % 4], 1], [14, CH[b % 4], 1]], .5);
  p('bass', 'synbass', [[0, r, 1], [2, r + 12, 1, .7], [4, r, 1], [6, r + 12, 1, .7], [8, r, 1], [10, r + 12, 1, .7], [12, r, 1], [14, r + 12, 1, .7]], .65);
  hit('punch', 'X...X...X...X...', 1); hit('clap', '....X.......X...', .8); hit('open', '..X...X...X...X.', .5); hit('shaker', 'xxxxxxxxxxxxxxxx', .22);
};
play('share', peak);
play('selfie', peak);
S.scene(T.end, n => {
  n('pad', 0, 6, [54, 61, 66, 73], .45, 'supersaw');
  n('keys', 0, 1, [61, 66, 73], .5, 'pluck');
  n('bass', 0, 4, 42, .55, 'synbass');
  n('drums', 0, .25, null, 1, 'punch'); n('drums', 0, .25, null, .45, 'crash');
});
S.master({ fadeOut: 1.2, loudness: -14, pump: 8 });
});
