const { seg, eo, eio, lerp, clamp01 } = kit;
const HOME_GRID = ['r1.jpg', 'r2.jpg', 'r3.jpg', 'r4.jpg', 'r5.jpg', 'r6.jpg', 'r7.jpg', 'r8.jpg', 'r9.jpg'];
const HOME_TILES = [
  { file: 'r1.jpg', name: 'Rooftop party', n: '18 photos' },
  { file: 'p-wedding.jpg', name: 'Wedding', n: '2,412 photos' },
  { file: 'p-birthday.jpg', name: 'Birthday', n: '316 photos' },
  { file: 'p-concert.jpg', name: 'Festival', n: '1,094 photos' },
  { file: 'p-picnic.jpg', name: 'Picnic', n: '204 photos' },
  { file: 'p-tent.jpg', name: 'Summer party', n: '873 photos' },
];
kit.scene('home', {
  init(kit) {
    const H = kit.H, tall = W.tall(kit) > 1.5;
    const A = tall ? 640 : 350, B = tall ? H - 430 : H - 60, X = 70, WD = kit.W - 140;
    const cols = tall || H > 1100 ? 2 : 3, rows = 6 / cols, gap = 30;
    const tw = (WD - gap * (cols - 1)) / cols, th = (B - A - gap * (rows - 1)) / rows;
    this.big = { x: X, y: A, w: WD, h: B - A };
    this.rects = HOME_TILES.map((_, i) => ({ x: X + (i % cols) * (tw + gap), y: A + Math.floor(i / cols) * (th + gap), w: tw, h: th }));
    const size = tall ? 112 : 88;
    // The album's photo grid, in percent so it shrinks with the album.
    let grid = '';
    HOME_GRID.forEach((f, i) => {
      const c = i % 3, r = Math.floor(i / 3);
      grid += W.pic(kit, f, 'home-photo', 'left:calc(' + (c * 33.333) + '% + ' + (c === 0 ? 0 : 7) + 'px);top:calc(' + (r * 33.333) + '% + ' + (r === 0 ? 0 : 7) + 'px);width:calc(33.333% - 14px);height:calc(33.333% - 14px);border-radius:12px');
    });
    let tiles = '';
    HOME_TILES.forEach((tl, i) => {
      if (i === 0) return;
      const r = this.rects[i];
      tiles += '<div class="home-tile" style="position:absolute;left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px;border-radius:28px;overflow:hidden;background:var(--panel);box-shadow:0 30px 70px -30px color-mix(in srgb, var(--ink) 55%, transparent)">' +
        W.pic(kit, tl.file, 'home-cover', 'left:0;top:0;width:100%;height:100%;border-radius:0') +
        '<div style="position:absolute;inset:0;background:linear-gradient(to top, color-mix(in srgb, #0d1526 88%, transparent) 0%, color-mix(in srgb, #0d1526 30%, transparent) 45%, transparent 70%)"></div>' +
        '<div class="words" style="left:26px;right:20px;bottom:22px;gap:2px"><p style="font-size:36px;font-weight:700;color:#ffffff;line-height:1.1">' + tl.name + '</p><p style="font-size:26px;font-weight:600;color:#e6e9f0">' + tl.n + '</p></div></div>';
    });
    const t0 = HOME_TILES[0];
    const ground = kit.h(
      '<div class="ground">' +
        '<div class="shot home-shot">' + tiles +
          '<div class="home-album" style="position:absolute;border-radius:36px;overflow:hidden;background:var(--panel);box-shadow:0 40px 90px -30px color-mix(in srgb, var(--ink) 60%, transparent)">' +
            '<div class="home-head" style="position:absolute;left:0;right:0;top:0;height:120px;display:flex;align-items:center;gap:20px;padding:0 34px">' +
              '<img src="' + kit.assets.url('mark.png') + '" alt="" style="width:64px;height:64px">' +
              '<span style="flex:1;font-size:40px;font-weight:700;color:#ffffff">' + t0.name + '</span>' +
              '<span style="font-size:28px;font-weight:600;color:#c9d1e0">' + t0.n + '</span></div>' +
            '<div class="home-grid" style="position:absolute;left:24px;right:24px;top:120px;bottom:24px">' + grid + '</div>' +
            '<div class="home-label" style="position:absolute;inset:0">' +
              '<div style="position:absolute;inset:0;background:linear-gradient(to top, color-mix(in srgb, #0d1526 88%, transparent) 0%, color-mix(in srgb, #0d1526 30%, transparent) 45%, transparent 70%)"></div>' +
              '<div class="words" style="left:26px;right:20px;bottom:22px;gap:2px"><p style="font-size:36px;font-weight:700;color:#ffffff;line-height:1.1">' + t0.name + '</p><p style="font-size:26px;font-weight:600;color:#e6e9f0">' + t0.n + '</p></div></div>' +
          '</div>' +
        '</div>' +
        '<div class="words home-words" style="left:80px;right:80px;top:' + (tall ? 270 : 60) + 'px"><h1 class="line" style="font-size:' + size + 'px">Keep every event in spottie.</h1><p class="sub home-sub">Up to 100 GB of photo storage</p></div>' +
      '</div>');
    kit.stage.append(ground);
    this.bg = FX.backdrop(kit, { into: ground, flat: 'var(--ground)', label: 'The studio' });
    this.back = this.bg.paint((c, d, f) => W.room(c, d, f));
    this.things = W.run(kit, 'home', this.bg, { orba: W.orb, orbb: W.orb });
    this.front = this.bg.paint((c, d, f) => W.finish(c, f));
    this.shot = ground.querySelector('.home-shot');
    this.album = ground.querySelector('.home-album');
    this.head = ground.querySelector('.home-head');
    this.gridEl = ground.querySelector('.home-grid');
    this.label = ground.querySelector('.home-label');
    this.photos = [...ground.querySelectorAll('.home-photo')];
    this.tiles = [...ground.querySelectorAll('.home-tile')];
    this.words = ground.querySelector('.home-words');
    this.line = ground.querySelector('.home-words .line');
    this.sub = ground.querySelector('.home-sub');
    this.rnd = kit.rng(11);
    this.spin = HOME_GRID.map(() => (this.rnd() - .5) * 24);
  },
  render(t) {
    const cam = W.cam('home', t);
    this.back({ cam, key: 'studio', seed: 7 });
    this.things(t);
    this.front({});
    W.follow(this.shot, cam, kit);
    // The album: big while the photos land, then it settles into the library beside every other event.
    const k = eio(seg(t, 2.1, 3.0)), a = this.big, b = this.rects[0];
    const r = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) };
    Object.assign(this.album.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    this.head.style.opacity = 1 - clamp01(k * 2.5);
    this.gridEl.style.top = lerp(120, 0, k) + 'px';
    this.gridEl.style.left = this.gridEl.style.right = lerp(24, 0, k) + 'px';
    this.gridEl.style.bottom = lerp(24, 0, k) + 'px';
    this.label.style.opacity = clamp01((k - .55) / .45);
    // The photos fly up from the folder below and land, one after another.
    this.photos.forEach((p, i) => {
      const e = eo(seg(t, -.25 + i * .08, .35 + i * .08));
      p.style.transform = 'translateY(' + lerp(900, 0, e) + 'px) scale(' + lerp(.55, 1, e) + ') rotate(' + lerp(this.spin[i], 0, e) + 'deg)';
      p.style.opacity = clamp01(e * 3);
      // once small, the first photo becomes the album's cover
      p.style.borderRadius = lerp(12, 0, k) + 'px';
      if (i > 0) p.style.opacity = clamp01(e * 3) * (1 - clamp01((k - .2) / .4));
    });
    this.photos[0].style.width = 'calc(' + lerp(33.333, 100, k) + '% - ' + lerp(14, 0, k) + 'px)';
    this.photos[0].style.height = 'calc(' + lerp(33.333, 100, k) + '% - ' + lerp(14, 0, k) + 'px)';
    // The other events arrive around it.
    this.tiles.forEach((el, i) => {
      const e = eo(seg(t, 2.5 + i * .1, 3.1 + i * .1));
      el.style.opacity = e;
      el.style.transform = 'translateY(' + lerp(60, 0, e) + 'px) scale(' + lerp(.92, 1, e) + ')';
    });
    const wl = eo(seg(t, .35, .8)), ws = eo(seg(t, 1.2, 1.6));
    this.line.style.opacity = wl; this.line.style.transform = 'translateY(' + lerp(40, 0, wl) + 'px)';
    this.sub.style.opacity = ws; this.sub.style.transform = 'translateY(' + lerp(24, 0, ws) + 'px)';
  },
});
