// Both panoramas share the same 1922 × 818 composition. Work in image
// coordinates so the shoreline and beacon stay anchored through every crop.
export function drawPanorama(ctx: CanvasRenderingContext2D, image: HTMLImageElement, fir: HTMLImageElement, time: number, light: boolean) {
  const { width, height } = ctx.canvas;
  const scale = Math.max(width / image.width, Math.min(height, width * 0.78) / image.height);
  const extra = Math.max(0, height / scale - image.height);
  const phase = time * Math.PI / 30;
  ctx.save();
  ctx.translate((width - image.width * scale) * 0.55, (height - image.height * scale) * 0.45);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;

  // Extend only sky and water in portrait crops, keeping the skyline to scale.
  if (extra > 0) {
    const skyHeight = extra * 0.45;
    // Enlarge a cloud bank from the left, fading into the original sky above the beacon.
    if (skyHeight > 120) {
      const left = (image.width - width / scale) * 0.55;
      ctx.drawImage(image, 0, 0, 580, 250, left, -skyHeight, width / scale, skyHeight + 120);
      for (let y = 0; y < 120; y += 2) {
        ctx.globalAlpha = y / 120;
        ctx.drawImage(image, 0, y, image.width, 2, 0, y, image.width, 2);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.drawImage(image, 0, 0, image.width, 120, 0, -skyHeight, image.width, 120 + skyHeight);
    }
    ctx.drawImage(image, 0, 119, image.width, 432, 0, 119, image.width, 432);
  } else {
    ctx.drawImage(image, 0, 0);
  }

  // Two crossing wave trains displace the photographed reflections. Keep the
  // shoreline anchored and let the ripples spread toward the foreground.
  ctx.save();
  ctx.translate(0, 550);
  ctx.scale(1, 1 + extra * 0.55 / (image.height - 550));
  ctx.translate(0, -550);
  if (extra > 0) ctx.drawImage(image, 0, 550, image.width, 268, 0, 550, image.width, 268);
  ctx.globalAlpha = 0.76;
  for (let y = 550; y < image.height; y += 2) {
    const depth = (y - 550) / 268;
    const wave = Math.sin(90 * Math.log1p(depth * 2) - phase * 19);
    const ripple = Math.sin(y * 0.93 + phase * 27);
    const dx = (1.5 + depth * 3) * (wave + ripple * 0.65);
    const dy = (0.6 + depth) * Math.sin(y * 0.38 - phase * 16);
    ctx.drawImage(image, 0, y + dy, image.width, 2, dx, y, image.width, 2);
  }

  // Glints brighten and fade locally rather than flashing across a whole row.
  ctx.fillStyle = light ? '#fffae8' : '#ffe1b3';
  for (let i = 0; i < 440; i++) {
    const depth = (i * 0.618034) % 1;
    const crest = Math.sin(phase * (12 + i % 13) + i * 73);
    if (crest < 0.45) continue;
    const x = (i * 743) % image.width + 6 * Math.sin(phase * 11 + i);
    const y = 552 + depth * 262 + 1.2 * crest;
    ctx.globalAlpha = (crest - 0.45) * 0.42;
    ctx.fillRect(x, y, (4 + depth * 15) * crest, 0.7 + depth * 0.6);
  }
  ctx.restore();

  if (!light) {
    const glow = ctx.createRadialGradient(651, 142, 0, 651, 142, 9);
    glow.addColorStop(0, '#fff6dc');
    glow.addColorStop(0.2, '#ff3838');
    glow.addColorStop(1, '#ff182000');
    ctx.globalAlpha = Math.pow((1 + Math.cos(phase * 30)) / 2, 6);
    ctx.fillStyle = glow;
    ctx.fillRect(642, 133, 18, 18);
  }

  // A loose flock glides across the cloud break once a minute.
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = '#201e30';
  [0, 22, -12, 36, 5].forEach((offset, i) => {
    const x = time * 38 - 60 - i * 40;
    const y = 165 + offset + 30 * Math.sin(phase * 2 + i * 0.15);
    const wing = 6 * Math.sin(phase * 144 + i) * Math.max(0, Math.sin(phase * 11 + i)) - 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.68 - i * 0.05, 0.68 - i * 0.05);
    ctx.beginPath();
    ctx.moveTo(-13, wing);
    ctx.quadraticCurveTo(-6, wing - 3, 0, 0);
    ctx.quadraticCurveTo(6, wing - 3, 13, wing);
    ctx.quadraticCurveTo(6, wing, 0, 3);
    ctx.quadraticCurveTo(-6, wing, -13, wing);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();

  // Anchor the foreground to the viewport so it still frames a phone crop.
  if (!fir.complete || !fir.naturalWidth) return;
  function branch(side: number, top: number, span: number, angle: number, lag: number) {
    const wind = 0.025 * Math.sin(phase * 6 + lag) + 0.012 * Math.sin(phase * 13 + lag * 2);
    // Keep the near boughs clear of the nameplate on ultrawide screens.
    const size = Math.min(width, height * 1.6) * span;
    ctx.save();
    ctx.translate(side === 1 ? 0 : width, height * top);
    ctx.scale(side, 1);
    ctx.rotate(angle + wind);
    ctx.drawImage(fir, -size * 0.28, -size * 0.1, size, size / 2);
    ctx.restore();
  }
  branch(1, -0.04, 0.32, 0.08, 0);
  branch(1, 0.05, 0.23, 0.75, 0.7);
  branch(-1, -0.06, 0.25, 0.43, 2);
  branch(-1, 0.25, 0.19, -0.5, 2.6);
  branch(-1, 0.42, 0.14, 0.25, 3);
}
