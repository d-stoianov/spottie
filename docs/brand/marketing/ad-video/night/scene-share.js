const { seg, eo, eob, lerp, clamp01 } = kit;
// A QR-like pattern (decorative, seeded): finder squares in three corners, modules elsewhere.
const shareQR = (n = 25) => {
  const r = kit.rng(42); let s = '';
  const finder = (x, y) => x < 7 && y < 7 || x >= n - 7 && y < 7 || x < 7 && y >= n - 7;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && r() < .48) s += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
  const f = (x, y) => '<rect x="' + x + '" y="' + y + '" width="7" height="7" rx="1.2"/><rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="5" height="5" rx=".8" fill="var(--card)"/><rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="3" height="3" rx=".5"/>';
  return '<svg viewBox="0 0 ' + n + ' ' + n + '" style="width:100%;height:100%;display:block;fill:var(--ink)" shape-rendering="crispEdges">' + s + f(0, 0) + f(n - 7, 0) + f(0, n - 7) + '</svg>';
};
kit.scene('share', {
  init(kit) {
    const H = kit.H, tall = W.tall(kit) > 1.5;
    const top = tall ? 540 : (H > 1100 ? 230 : 200), bot = tall ? H - 450 : H - 50;
    const h = bot - top, cw = tall ? 860 : (H > 1100 ? 800 : 920);
    const cover = Math.round(h * (tall ? .3 : .26)), qr = Math.round(Math.min(280, h * .27));
    const side = !tall && H <= 1100;
    const ground = kit.h(
      '<div class="ground">' +
        '<div class="shot share-shot">' +
          '<div class="card share-card" style="left:' + (kit.W - cw) / 2 + 'px;width:' + cw + 'px;top:' + top + 'px;height:' + h + 'px;overflow:hidden;display:flex;flex-direction:' + (side ? 'row' : 'column') + '">' +
            '<div style="position:relative;flex:none;' + (side ? 'width:46%;height:100%' : 'height:' + cover + 'px') + '">' + W.pic(kit, 'r1.jpg', 'share-cover', 'left:0;top:0;width:100%;height:100%;border-radius:0') + '</div>' +
            '<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:' + (side ? 22 : 26) + 'px;padding:30px 40px 44px">' +
              '<p style="font-family:var(--display, var(--sans));font-size:' + (side ? 52 : 64) + 'px;font-weight:800;line-height:1;color:var(--ink)">Rooftop party</p>' +
              '<div class="share-qr" style="width:' + (side ? 260 : qr) + 'px;height:' + (side ? 260 : qr) + 'px">' + shareQR() + '</div>' +
              '<div class="share-link" style="display:flex;align-items:center;gap:16px;padding:16px 28px;border-radius:999px;background:color-mix(in srgb, var(--main) 14%, var(--card));box-shadow:0 0 0 2px color-mix(in srgb, var(--main) 40%, transparent)">' +
                '<span style="font-size:' + (side ? 28 : 32) + 'px;font-weight:700;color:var(--ink)">app.spottie.co/a/rooftop</span></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="words share-words" style="left:80px;right:80px;top:' + (tall ? 300 : 60) + 'px"><h1 class="line" style="font-size:' + (tall ? 104 : 88) + 'px">Share one link.</h1></div>' +
      '</div>');
    kit.stage.append(ground);
    this.bg = FX.backdrop(kit, { into: ground, flat: 'var(--ground)', label: 'The studio' });
    this.back = this.bg.paint((c, d, f) => W.room(c, d, f));
    this.things = W.run(kit, 'share', this.bg, { orba: W.orb, orbb: W.orb });
    this.front = this.bg.paint((c, d, f) => W.finish(c, f));
    this.shot = ground.querySelector('.share-shot');
    this.card = ground.querySelector('.share-card');
    this.qr = ground.querySelector('.share-qr');
    this.link = ground.querySelector('.share-link');
    this.words = ground.querySelector('.share-words');
  },
  render(t) {
    const cam = W.cam('share', t);
    this.back({ cam, key: 'studio', seed: 7 });
    this.things(t);
    this.front({});
    W.follow(this.shot, cam, kit);
    const c = eo(seg(t, -.1, .45));
    this.card.style.transform = 'translateY(' + lerp(80, 0, c) + 'px) scale(' + lerp(.94, 1, c) + ')';
    this.card.style.opacity = clamp01(c * 2);
    const q = eob(seg(t, .2, .6), 1.6);
    this.qr.style.transform = 'scale(' + lerp(.6, 1, q) + ')';
    this.qr.style.opacity = clamp01(seg(t, .2, .4));
    const l = eob(seg(t, .4, .75), 1.8);
    this.link.style.transform = 'scale(' + lerp(.8, 1, l) + ')';
    this.link.style.opacity = clamp01(seg(t, .4, .55));
    const w = eo(seg(t, .05, .45));
    this.words.style.opacity = w;
    this.words.style.transform = 'translateY(' + lerp(36, 0, w) + 'px)';
  },
});
