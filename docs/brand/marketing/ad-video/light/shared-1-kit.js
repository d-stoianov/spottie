window.W ||= {};
// spottie's look: a warm canvas lit by soft coral and blush light, out-of-focus brand shapes far behind,
// and the product's real cards and photos sharp on top.
W.tones = () => ({ ground: W.col('ground'), main: W.col('main'), accent: W.col('accent'), glow: W.col('glow'), second: W.col('second') });

// The studio behind every shot: a lit gradient, big soft rounded shapes like the logo's, and fine grain.
W.room = (c, d, f) => {
  const C = W.tones(), w = f.W * 1.3, h = f.H * 1.3, x0 = (f.W - w) / 2 - (d.cam?.x ?? 0) * .25, y0 = (f.H - h) / 2 - (d.cam?.y ?? 0) * .25;
  c.drawImage(FX.lens('room-' + (d.key || 'a') + '-' + f.W + 'x' + f.H, f, w, h, 26, g => {
    g.fillStyle = FX.lin(g, 0, 0, 0, h, FX.mixHex(C.ground, C.glow, .35), C.ground, FX.mixHex(C.ground, C.accent, .25));
    g.fillRect(0, 0, w, h);
    const r = FX.rng(d.seed ?? 7);
    // far, soft rounded squares in the brand's colors, like the logo's cards stacked
    for (let i = 0; i < 9; i++) {
      const s = (.18 + r() * .22) * Math.min(w, h), u = r() * w, v = r() * h, a = (r() - .5) * .5;
      g.save(); g.translate(u, v); g.rotate(a);
      g.fillStyle = FX.rgba(i % 3 === 0 ? C.main : i % 3 === 1 ? C.accent : C.glow, .16 + r() * .14);
      g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s, s * .28); g.fill(); g.restore();
    }
    for (let i = 0; i < 26; i++) { FX.glow(g, r() * w, r() * h, 18 + r() * 40, FX.shade(C.glow, .3), .35); }
    FX.glow(g, w * .78, h * .18, Math.max(w, h) * .45, C.accent, .55);
    FX.glow(g, w * .15, h * .86, Math.max(w, h) * .4, C.glow, .5);
  }), x0, y0, w, h);
};
// One soft light: a coral or blush glow, out of focus, drifting with depth.
W.orb = (c, o, f) => {
  c.globalAlpha *= o.show;
  const r = Math.max(o.w, o.h) / 2;
  c.fillStyle = FX.rad(c, 0, 0, 0, r, [0, FX.rgba(o.color, .5)], [.45, FX.rgba(o.color, .22)], [1, FX.rgba(o.color, 0)]);
  c.beginPath(); c.arc(0, 0, r, 0, FX.TAU); c.fill();
};
W.finish = (c, f) => { FX.vignette(c, f, .08); FX.grain(c, f, .025); };

// HTML helpers for the product's cards and photos.
W.pic = (kit, file, cls, style = '') => '<img class="pic ' + cls + '" src="' + kit.assets.url(file) + '" alt="" style="' + style + '">';
// The screens follow the painted camera, so their shadows and the light move together.
W.follow = (el, cam, kit) => { el.style.transform = 'scale(' + cam.zoom + ') translate(' + (-cam.x) + 'px,' + (-cam.y) + 'px) rotate(.06deg)'; };
// How tall the frame is: 1 for 9:16, smaller for 4:5 and square.
W.tall = kit => kit.H / kit.W;
