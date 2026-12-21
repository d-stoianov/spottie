const { seg, eo, eob, lerp, clamp01 } = kit;
const SELFIE_FOUND = ['r8.jpg', 'r9.jpg', 'selfie.jpg', 'r5.jpg', 'r2.jpg', 'r6.jpg'];
kit.scene('selfie', {
  init(kit) {
    const H = kit.H, tall = W.tall(kit) > 1.5, square = H <= 1100;
    // The phone stays whole: below the words when tall, beside them when square.
    let ph, px, py, words;
    if (tall) { ph = 940; py = 560; px = (kit.W - ph * .48) / 2; words = 'left:80px;right:80px;top:270px'; }
    else if (square) { ph = 740; py = 290; px = (kit.W - ph * .48) / 2; words = 'left:80px;right:80px;top:60px'; }
    else { ph = 1000; py = 300; px = (kit.W - ph * .48) / 2; words = 'left:80px;right:80px;top:60px'; }
    const pw = ph * .48;
    const R = pw * .36;
    let found = '';
    SELFIE_FOUND.forEach((f, i) => { found += W.pic(kit, f, 'selfie-found', 'position:static;width:100%;aspect-ratio:1/1;border-radius:10px'); });
    const circ = 2 * Math.PI * (R + 14);
    this.circ = circ;
    const ground = kit.h(
      '<div class="ground">' +
        '<div class="shot selfie-shot">' +
          '<div class="selfie-phone" style="position:absolute;left:' + px + 'px;top:' + py + 'px;width:' + pw + 'px;height:' + ph + 'px;border-radius:' + pw * .15 + 'px;background:#0b1220;padding:' + pw * .035 + 'px;box-shadow:0 50px 100px -30px color-mix(in srgb, var(--ink) 65%, transparent), inset 0 0 0 3px #2a3550">' +
            '<div style="position:relative;width:100%;height:100%;border-radius:' + pw * .12 + 'px;overflow:hidden;background:var(--panel)">' +
              // the camera, with the guide circle and its scan ring
              '<div class="selfie-cam" style="position:absolute;inset:0">' +
                // The camera screen: dark, with the guest's face sharp and centred in the guide circle (as in the app).
                '<div style="position:absolute;left:50%;top:44%;width:' + 2 * R + 'px;height:' + 2 * R + 'px;margin:' + -R + 'px 0 0 ' + -R + 'px;border-radius:50%;overflow:hidden;background:#0d1526">' +
                  W.pic(kit, 'selfie-face.jpg', 'selfie-live', 'left:0;top:0;width:100%;height:100%;border-radius:0') + '</div>' +
                '<svg viewBox="0 0 ' + (2 * R + 40) + ' ' + (2 * R + 40) + '" style="position:absolute;left:50%;top:44%;width:' + (2 * R + 40) + 'px;height:' + (2 * R + 40) + 'px;margin:' + (-R - 20) + 'px 0 0 ' + (-R - 20) + 'px;transform:rotate(-90deg)"><circle cx="' + (R + 20) + '" cy="' + (R + 20) + '" r="' + (R + 14) + '" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="6"/><circle class="selfie-ring" cx="' + (R + 20) + '" cy="' + (R + 20) + '" r="' + (R + 14) + '" fill="none" style="stroke:var(--main)" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + circ + '" stroke-dashoffset="' + circ + '"/></svg>' +
              '</div>' +
              // the results
              '<div class="selfie-res" style="position:absolute;inset:0;padding:' + pw * .09 + 'px ' + pw * .06 + 'px;display:flex;flex-direction:column;gap:18px">' +
                '<p style="font-family:var(--display, var(--sans));font-size:' + Math.round(pw * .085) + 'px;font-weight:800;line-height:1.05;color:#ffffff">Found you in 14 photos</p>' +
                '<div class="selfie-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' + found + '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="words selfie-words" style="' + words + '"><h1 class="line" style="font-size:' + (tall ? 104 : 88) + 'px">One selfie finds yours.</h1></div>' +
      '</div>');
    kit.stage.append(ground);
    this.bg = FX.backdrop(kit, { into: ground, flat: 'var(--ground)', label: 'The studio' });
    this.back = this.bg.paint((c, d, f) => W.room(c, d, f));
    this.things = W.run(kit, 'selfie', this.bg, { orba: W.orb, orbb: W.orb });
    this.front = this.bg.paint((c, d, f) => W.finish(c, f));
    this.shot = ground.querySelector('.selfie-shot');
    this.phone = ground.querySelector('.selfie-phone');
    this.ring = ground.querySelector('.selfie-ring');
    this.cam = ground.querySelector('.selfie-cam');
    this.res = ground.querySelector('.selfie-res');
    this.found = [...ground.querySelectorAll('.selfie-found')];
    this.words = ground.querySelector('.selfie-words');
    this.line = ground.querySelector('.selfie-words .line');
  },
  render(t) {
    const cam = W.cam('selfie', t);
    this.back({ cam, key: 'studio', seed: 7 });
    this.things(t);
    this.front({});
    W.follow(this.shot, cam, kit);
    const p = eo(seg(t, -.2, .35));
    this.phone.style.transform = 'translateY(' + lerp(90, 0, p) + 'px)';
    this.phone.style.opacity = clamp01(p * 2);
    // The ring fills while the guest holds still, then the photos appear.
    this.ring.setAttribute('stroke-dashoffset', String(this.circ * (1 - clamp01(seg(t, .15, 1.2)))));
    const sw = eo(seg(t, 1.2, 1.45));
    this.cam.style.opacity = 1 - sw;
    this.res.style.opacity = sw;
    this.found.forEach((el, i) => {
      const e = eob(seg(t, 1.3 + i * .06, 1.6 + i * .06), 1.5);
      el.style.transform = 'scale(' + lerp(.7, 1, e) + ')';
      el.style.opacity = clamp01(seg(t, 1.3 + i * .06, 1.45 + i * .06));
    });
    const w = eo(seg(t, .05, .45));
    this.line.style.opacity = w;
    this.line.style.transform = 'translateY(' + lerp(36, 0, w) + 'px)';
  },
});
