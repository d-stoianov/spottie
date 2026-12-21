window.W ||= {};
W.beat = 60 / 120;
// The plan: each scene's camera and its soft lights. Screens, photos and words are HTML on top (they follow W.cam).
W.plan = { v: 1,
  palette: ['ground', 'main', 'second', 'accent', 'glow', 'panel'],
  scenes: [
    { id: 'folder', set: 'studio', note: 'A shared folder window, scrolling on and on', cam: { zoom: 1 },
      things: [
        { id: 'orba', label: 'Coral light', kind: 'circle', at: [880, 420, 760, 760], y: [[0, 440, 'inOutSine'], [4, 400]], color: 'main', depth: 2 },
        { id: 'orbb', label: 'Blush light', kind: 'circle', at: [160, 1560, 900, 900], y: [[0, 1540, 'inOutSine'], [4, 1580]], color: 'accent', depth: 1.5 } ] },
    { id: 'home', set: 'studio', note: 'Photos land in a spottie album, then the library of every event', cam: { zoom: 1 },
      things: [
        { id: 'orba', label: 'Coral light', kind: 'circle', at: [900, 360, 820, 820], color: 'main', depth: 2 },
        { id: 'orbb', label: 'Blush light', kind: 'circle', at: [140, 1600, 980, 980], color: 'accent', depth: 1.5 } ] },
    { id: 'share', set: 'studio', note: 'The album as one link and a QR code', cam: { zoom: 1 },
      things: [
        { id: 'orba', label: 'Coral light', kind: 'circle', at: [200, 520, 820, 820], x: [[0, 240, 'outCubic'], [2, 180]], color: 'main', depth: 2 },
        { id: 'orbb', label: 'Blush light', kind: 'circle', at: [920, 1500, 900, 900], color: 'accent', depth: 1.5 } ] },
    { id: 'selfie', set: 'studio', note: 'A selfie on a phone, then the photos it found', cam: { zoom: 1 },
      things: [
        { id: 'orba', label: 'Coral light', kind: 'circle', at: [860, 700, 900, 900], color: 'main', depth: 2 },
        { id: 'orbb', label: 'Blush light', kind: 'circle', at: [180, 1400, 860, 860], color: 'accent', depth: 1.5 } ] },
    { id: 'end', set: 'end', note: 'The logo, the promise and where to try it', cam: { zoom: 1 },
      things: [
        { id: 'orba', label: 'Coral light', kind: 'circle', at: [540, 760, 1100, 1100], size: [[0, .85, 'outCubic'], [1.2, 1]], color: 'main', depth: 2 },
        { id: 'orbb', label: 'Blush light', kind: 'circle', at: [540, 1500, 1000, 1000], color: 'accent', depth: 1.5 } ] } ] };
