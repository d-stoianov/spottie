kit.score(function (S, T) {
S.tempo(120);
// F# major, I V vi IV, a chord a bar; bars run on through cuts
const play = (id, f) => S.scene(T[id], n => {
  const V = Object.values(T), i = Object.keys(T).indexOf(id), a = Math.round(S.toBeat(V[i])), z = Math.round(S.toBeat(V[i + 1]));
  for (let b = Math.max(0, a >> 2); b * 4 < z; b++) { const put = (tr, s, ...r) => b * 4 + s / 4 >= a && b * 4 + s / 4 < z && n(tr, b * 4 + s / 4 - a, ...r);
    f(b, (tr, ins, list, v, sw = 0) => list.forEach(([s, m, d = 1, k = 1]) => put(tr, s + s % 2 * sw * 4, d / 4, m, v * k, ins)),
      (ins, pat, v, sw = 0) => [...pat].forEach((c, s) => c !== '.' && put('drums', s + s % 2 * sw * 4, .25, null, v * (c === 'X' ? 1 : c === 'x' ? .7 : .25), ins))); }
});
const CH = [[61, 66, 70], [61, 65, 68], [63, 66, 70], [63, 66, 71]];
const WIDE = [[54, 61, 66, 70, 73], [53, 61, 65, 68, 73], [51, 58, 63, 66, 70], [47, 59, 63, 66, 71]];
const ROOT = [42, 37, 39, 35];

// The folder: piano chords and a low bass, the beat creeping in
play('folder', (b, p, hit) => {
  const c = CH[b % 4], r = ROOT[b % 4];
  p('keys', 'piano', [[0, c, 6], [6, c, 2, .6], [10, c, 4, .8]], .45);
  p('bass', 'synbass', [[0, r, 3], [6, r, 2], [10, r, 3]], .45);
  if (b === 1) { hit('punch', 'X...X...X...X...', .55); hit('hat', '..x...x...x...x.', .3); }
});
// A home: the full groove, strings underneath
play('home', (b, p, hit) => {
  const c = CH[b % 4], r = ROOT[b % 4];
  p('keys', 'piano', [[0, c, 3], [4, c, 2, .7], [8, c, 3], [12, c, 2, .7]], .5);
  p('pad', 'strings', [[0, c, 16]], .32);
  p('bass', 'synbass', [[0, r, 2], [2, r + 12, 1, .6], [4, r, 2], [6, r + 12, 1, .6], [8, r, 2], [10, r + 12, 1, .6], [12, r, 2], [14, r + 12, 1, .6]], .55);
  hit('punch', 'X...X...X...X...', .9); hit('smack', '....X.......X...', .7); hit('hat', '..x...x...x...x.', .45); hit('shaker', 'x.x.x.x.x.x.x.x.', .22);
});
// One link, one selfie: the peak, wide supersaw chords
const peak = (b, p, hit) => {
  const c = WIDE[b % 4], r = ROOT[b % 4];
  p('keys', 'supersaw', [[0, c, 3], [4, c, 3], [8, c, 3], [12, c, 3]], .5);
  p('pad', 'strings', [[0, CH[b % 4], 16]], .3);
  p('bass', 'synbass', [[0, r, 2], [2, r + 12, 1, .6], [4, r, 2], [6, r + 12, 1, .6], [8, r, 2], [10, r + 12, 1, .6], [12, r, 2], [14, r + 12, 1, .6]], .6);
  hit('punch', 'X...X...X...X...', 1); hit('smack', '....X.......X...', .8); hit('open', '..x...x...x...x.', .45); hit('shaker', 'x.x.x.x.x.x.x.x.', .25);
  if (b * 4 + 4 >= Math.round(S.toBeat(T.end))) hit('tom', '............x.xx', .5);
};
play('share', peak);
play('selfie', peak);
// The end: home chord, left to ring
S.scene(T.end, n => {
  n('keys', 0, 5, [54, 61, 66, 73], .55, 'piano');
  n('pad', 0, 6, [61, 66, 73], .35, 'strings');
  n('bass', 0, 5, 42, .5, 'synbass');
  n('drums', 0, .25, null, .45, 'crash'); n('drums', 0, .25, null, .9, 'punch');
});
const fx = (id, f) => S.scene(T[id], f);
fx('folder', (n, at) => { n('fx', at(.1), .5, null, .7, 'swipe'); n('fx', at(1.9), .5, null, .8, 'swipe'); });
fx('home', (n, at) => { n('fx', at(0), 1, null, .6, 'whoosh'); n('fx', at(1.05), .5, 73, .8, 'success'); });
fx('share', (n, at) => n('fx', at(.45), .5, 73, .9, 'ping'));
fx('selfie', (n, at) => n('fx', at(1.3), .5, 73, .7, 'success'));
fx('end', (n, at) => n('fx', at(.15), .5, null, .35, 'thump'));
S.master({ fadeOut: 1.2, loudness: -14, pump: 7 });
});
