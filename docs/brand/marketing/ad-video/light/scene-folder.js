const { seg, eo, eio, lerp, clamp01 } = kit;
const FOLDER_THUMBS = ['r1.jpg', 'p-dance.jpg', 'r3.jpg', 'p-toast.jpg', 'r5.jpg', 'p-tent.jpg', 'r7.jpg', 'p-laugh.jpg', 'r2.jpg', 'p-birthday.jpg', 'r6.jpg', 'p-concert.jpg', 'r9.jpg', 'p-picnic.jpg', 'r4.jpg', 'p-wedding.jpg'];
const ROW = 92;
kit.scene('folder', {
  init(kit) {
    const H = kit.H, tall = W.tall(kit) > 1.5;
    this.top = tall ? 620 : 300; this.bot = tall ? H - 430 : H - 70;
    this.tall = tall;
    const h = this.bot - this.top;
    this.rows = Math.ceil((h - 190) / ROW) + 2;
    let rows = '';
    for (let j = 0; j < this.rows; j++) {
      rows += '<div class="folder-row" style="position:absolute;left:0;right:0;height:' + ROW + 'px;display:flex;align-items:center;gap:22px;padding:0 34px;border-bottom:2px solid var(--line)">' +
        W.pic(kit, FOLDER_THUMBS[j % FOLDER_THUMBS.length], 'folder-thumb', 'position:static;width:62px;height:62px;border-radius:10px;flex:none') +
        '<span class="folder-name" style="flex:1;font-size:30px;font-weight:600;color:var(--ink)">IMG_4021.jpg</span>' +
        '<span class="folder-size" style="font-size:26px;color:var(--muted);font-variant-numeric:tabular-nums">4.2 MB</span></div>';
    }
    const ground = kit.h(
      '<div class="ground">' +
        '<div class="shot folder-shot">' +
          '<div class="card folder-win" style="left:70px;right:70px;top:' + this.top + 'px;height:' + h + 'px;overflow:hidden">' +
            '<div style="position:absolute;left:0;right:0;top:0;height:104px;display:flex;align-items:center;gap:18px;padding:0 34px;border-bottom:2px solid var(--line);background:var(--card);z-index:2">' +
              '<span style="width:52px;height:40px;border-radius:8px;background:color-mix(in srgb, var(--muted) 35%, var(--card));flex:none"></span>' +
              '<span style="flex:1;font-size:34px;font-weight:700;color:var(--ink)">Party photos (shared)</span>' +
              '<span class="folder-count" style="font-size:28px;font-weight:600;color:var(--muted)">1,847 items</span></div>' +
            '<div style="position:absolute;left:0;right:0;top:104px;height:70px;display:flex;align-items:center;padding:0 34px 0 118px;font-size:24px;font-weight:600;color:var(--muted);border-bottom:2px solid var(--line);background:var(--card);z-index:2"><span style="flex:1">Name</span><span>Size</span></div>' +
            '<div class="folder-list" style="position:absolute;left:0;right:22px;top:174px;bottom:0;overflow:hidden">' + rows + '</div>' +
            '<div style="position:absolute;right:8px;top:186px;bottom:12px;width:10px;border-radius:5px;background:color-mix(in srgb, var(--muted) 15%, transparent)"><div class="folder-thumbbar" style="position:absolute;left:0;right:0;height:14px;border-radius:5px;background:color-mix(in srgb, var(--muted) 70%, transparent)"></div></div>' +
          '</div>' +
        '</div>' +
        '<div class="words folder-w1" style="left:80px;right:80px;top:' + (tall ? 270 : 60) + 'px"><h1 class="line">1,847 party photos.</h1></div>' +
        '<div class="words folder-w2" style="left:80px;right:80px;top:' + (tall ? 270 : 60) + 'px"><h1 class="line">Nobody finds theirs.</h1></div>' +
      '</div>');
    kit.stage.append(ground);
    this.bg = FX.backdrop(kit, { into: ground, flat: 'var(--ground)', label: 'The studio' });
    this.back = this.bg.paint((c, d, f) => W.room(c, d, f));
    this.things = W.run(kit, 'folder', this.bg, { orba: W.orb, orbb: W.orb });
    this.front = this.bg.paint((c, d, f) => W.finish(c, f));
    this.shot = ground.querySelector('.folder-shot');
    this.win = ground.querySelector('.folder-win');
    this.rowEls = [...ground.querySelectorAll('.folder-row')];
    this.names = [...ground.querySelectorAll('.folder-name')];
    this.sizes = [...ground.querySelectorAll('.folder-size')];
    this.bar = ground.querySelector('.folder-thumbbar');
    this.w1 = ground.querySelector('.folder-w1');
    this.w2 = ground.querySelector('.folder-w2');
    this.listH = h - 190;
  },
  render(t) {
    const cam = W.cam('folder', t);
    this.back({ cam, key: 'studio', seed: 7 });
    this.things(t);
    this.front({});
    W.follow(this.shot, cam, kit);
    // The window rises in, then the list scrolls: slowly, then faster and faster, and never ends.
    const rise = eo(seg(t, -.5, .45));
    this.win.style.transform = 'translateY(' + lerp(120, 0, rise) + 'px)';
    this.win.style.opacity = rise;
    const a = Math.max(0, t - .3);
    const scroll = a < 1.6 ? 140 * a : 224 + 140 * (a - 1.6) + 420 * (a - 1.6) ** 2;
    const first = Math.floor(scroll / ROW), off = scroll - first * ROW;
    this.rowEls.forEach((el, j) => {
      const i = first + j;
      el.style.transform = 'translateY(' + (j * ROW - off) + 'px)';
      this.names[j].textContent = 'IMG_' + (4021 + i) + '.jpg';
      this.sizes[j].textContent = (2.1 + ((i * 37) % 31) / 10).toFixed(1) + ' MB';
    });
    this.bar.style.top = (clamp01(scroll / (1847 * ROW)) * 100).toFixed(2) + '%';
    // Words: the count, then the problem.
    const in1 = eo(seg(t, -.5, .3)), out1 = eio(seg(t, 1.75, 2.05));
    this.w1.style.opacity = in1 * (1 - out1);
    this.w1.style.transform = 'translateY(' + (lerp(40, 0, in1) - 30 * out1) + 'px)';
    const in2 = eo(seg(t, 2.05, 2.45));
    this.w2.style.opacity = in2;
    this.w2.style.transform = 'translateY(' + lerp(40, 0, in2) + 'px)';
  },
});
