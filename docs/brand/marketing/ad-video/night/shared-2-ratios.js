// The film's other aspect ratios: square and 4:5 (its own is vertical 9:16).
window.W ||= {};
{
  const own = '9:16';
  W.aspect = { '1920x1080': '16:9', '1080x1920': '9:16', '1080x1080': '1:1', '1080x1350': '4:5' }[kit.W + 'x' + kit.H] ?? own;
  W.byRatio = (v, by) => (W.aspect !== own && by && W.aspect in by ? by[W.aspect] : v);
  if (W.aspect !== own) {
    // The soft lights keep their place relative to the frame's height.
    const k = kit.H / 1920, sy = v => Array.isArray(v) ? v.map(([t, y, e]) => [t, y * k, e]) : v * k;
    for (const s of W.plan?.scenes ?? []) for (const th of s.things ?? []) {
      th.at = [th.at[0], th.at[1] * k, th.at[2] * Math.max(k, .7), th.at[3] * Math.max(k, .7)];
      if (th.y !== undefined) th.y = sy(th.y);
    }
  }
}
