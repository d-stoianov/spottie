const { seg, eo, eob, lerp, clamp01 } = kit;
kit.scene('end', {
  init(kit) {
    const H = kit.H, tall = W.tall(kit) > 1.5;
    const top = tall ? 260 : 70, bot = tall ? 430 : 70;
    const lw = tall ? 760 : 640;
    kit.css('.end-logo-light { display:var(--lk-light, block) } .end-logo-dark { display:var(--lk-dark, none) }');
    const ground = kit.h(
      '<div class="ground">' +
        '<div class="shot end-shot">' +
          '<div style="position:absolute;left:80px;right:80px;top:' + top + 'px;bottom:' + bot + 'px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:' + (tall ? 64 : 44) + 'px;text-align:center">' +
            '<div class="end-logo" style="width:' + lw + 'px">' +
              '<img class="end-logo-light" src="' + kit.assets.url('lockup.png') + '" alt="spottie" style="width:100%;height:auto">' +
              '<img class="end-logo-dark" src="' + kit.assets.url('lockup-dark.png') + '" alt="spottie" style="width:100%;height:auto">' +
            '</div>' +
            '<div class="words end-words" style="position:relative;align-items:center;gap:' + (tall ? 40 : 30) + 'px">' +
              '<h1 class="line end-line" style="font-size:' + (tall ? 104 : 88) + 'px;max-width:900px">Every event photo, one home.</h1>' +
              '<p class="end-cta" style="padding:22px 44px;border-radius:999px;background:var(--second);color:var(--ground);font-size:' + (tall ? 46 : 40) + 'px;font-weight:700">Try it free at spottie.co</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>');
    kit.stage.append(ground);
    this.bg = FX.backdrop(kit, { into: ground, flat: 'var(--ground)', label: 'The end card' });
    this.back = this.bg.paint((c, d, f) => W.room(c, d, f));
    this.things = W.run(kit, 'end', this.bg, { orba: W.orb, orbb: W.orb });
    this.front = this.bg.paint((c, d, f) => W.finish(c, f));
    this.shot = ground.querySelector('.end-shot');
    this.logo = ground.querySelector('.end-logo');
    this.line = ground.querySelector('.end-line');
    this.cta = ground.querySelector('.end-cta');
  },
  render(t) {
    const cam = W.cam('end', t);
    this.back({ cam, key: 'end', seed: 3 });
    this.things(t);
    this.front({});
    W.follow(this.shot, cam, kit);
    const l = eob(seg(t, 0, .5), 1.3);
    this.logo.style.transform = 'scale(' + lerp(.85, 1, l) + ')';
    this.logo.style.opacity = clamp01(seg(t, 0, .25));
    const w = eo(seg(t, .3, .7));
    this.line.style.opacity = w;
    this.line.style.transform = 'translateY(' + lerp(36, 0, w) + 'px)';
    const c = eob(seg(t, .65, 1.05), 1.4);
    this.cta.style.opacity = clamp01(seg(t, .65, .8));
    this.cta.style.transform = 'scale(' + lerp(.85, 1, c) + ')';
  },
});
