import type { ArchetypeDefinition, MarginDefinition } from '../game/types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let currentY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
  }
  return currentY + lineHeight;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function parsePercent(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed / 100 : fallback;
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

export async function downloadCombinedCollectibleCard(params: {
  archetype: ArchetypeDefinition;
  margin: MarginDefinition | null;
  username: string;
}): Promise<void> {
  const { archetype, margin, username } = params;
  const persona = archetype.counterPersona;

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const [artworkImg, borderImg] = await Promise.all([
    persona.imageSrc ? loadImage(persona.imageSrc) : Promise.resolve(null),
    margin?.borderImageSrc ? loadImage(margin.borderImageSrc) : Promise.resolve(null),
  ]);

  // If custom artwork and/or transparent PNG border are present, export crisp framed portrait
  if (artworkImg && borderImg && margin) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle rich dark backdrop behind the framed collectible so transparent corners look clean
    const bgGrad = ctx.createRadialGradient(540, 620, 80, 540, 675, 860);
    bgGrad.addColorStop(0, '#0E3B2E');
    bgGrad.addColorStop(1, '#041410');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Fit 3:4 portrait frame centered with breathing room for header/footer text
    const frameH = 1140;
    const frameW = Math.round(frameH * 0.75); // 855px
    const frameX = Math.round((canvas.width - frameW) / 2);
    const frameY = 76;

    const insetTop = parsePercent(margin.borderInset?.top, 0.1);
    const insetRight = parsePercent(margin.borderInset?.right, 0.1);
    const insetBottom = parsePercent(margin.borderInset?.bottom, 0.075);
    const insetLeft = parsePercent(margin.borderInset?.left, 0.1);
    const radius = parsePercent(margin.borderInset?.radius, 0.06) * frameW;

    const ix = frameX + frameW * insetLeft;
    const iy = frameY + frameH * insetTop;
    const iw = frameW * (1 - insetLeft - insetRight);
    const ih = frameH * (1 - insetTop - insetBottom);

    ctx.save();
    drawRoundedRect(ctx, ix, iy, iw, ih, radius);
    ctx.clip();
    drawImageCover(ctx, artworkImg, ix, iy, iw, ih);
    ctx.restore();

    ctx.drawImage(borderImg, frameX, frameY, frameW, frameH);

    // Minimal footer attribution beneath the frame
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ECFDF5';
    ctx.font = '700 30px "Space Grotesk", sans-serif';
    ctx.fillText(persona.name, canvas.width / 2, 1264);

    ctx.fillStyle = '#A7F3D0';
    ctx.font = '500 22px "Inter", sans-serif';
    ctx.fillText(
      `${username.slice(0, 24)}  ·  ${margin.name}`,
      canvas.width / 2,
      1304
    );

    const link = document.createElement('a');
    link.download = `muted-${persona.id}-${margin.id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    return;
  }

  // Fallback / procedural layout (also renders custom artworkImg if only avatar artwork exists)
  ctx.fillStyle = '#0B0D18';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const bgGrad = ctx.createRadialGradient(540, 320, 40, 540, 520, 760);
  bgGrad.addColorStop(0, `${persona.primaryHex}38`);
  bgGrad.addColorStop(0.5, `${persona.secondaryHex}14`);
  bgGrad.addColorStop(1, '#0B0D18');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Margin / Border Frame
  const framePrimary = margin ? margin.primaryHex : persona.primaryHex;
  const frameSecondary = margin ? margin.secondaryHex : persona.secondaryHex;

  const borderGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  borderGrad.addColorStop(0, framePrimary);
  borderGrad.addColorStop(1, frameSecondary);

  drawRoundedRect(ctx, 44, 44, canvas.width - 88, canvas.height - 88, 44);
  ctx.lineWidth = margin ? 16 : 6;
  ctx.strokeStyle = borderGrad;
  ctx.stroke();

  if (margin) {
    drawRoundedRect(ctx, 72, 72, canvas.width - 144, canvas.height - 144, 30);
    ctx.lineWidth = 3;
    ctx.strokeStyle = `${frameSecondary}88`;
    ctx.stroke();

    const corners: [number, number][] = [
      [88, 88],
      [canvas.width - 88, 88],
      [88, canvas.height - 88],
      [canvas.width - 88, canvas.height - 88],
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = framePrimary;
      ctx.fill();
    }
  }

  // Inner surface card
  drawRoundedRect(ctx, 96, 96, canvas.width - 192, canvas.height - 192, 28);
  ctx.fillStyle = '#14182AE6';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();

  // Header brand + owner
  ctx.fillStyle = '#858BA6';
  ctx.font = '600 26px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MUTED  ·  COLLECTIBLE CARD', 150, 175);

  ctx.textAlign = 'right';
  ctx.fillStyle = framePrimary;
  ctx.fillText(username.slice(0, 24), canvas.width - 150, 175);

  const cx = canvas.width / 2;
  const cy = 430;

  if (artworkImg) {
    const imgW = 300;
    const imgH = 400;
    ctx.save();
    drawRoundedRect(ctx, cx - imgW / 2, cy - imgH / 2 + 12, imgW, imgH, 24);
    ctx.clip();
    drawImageCover(ctx, artworkImg, cx - imgW / 2, cy - imgH / 2 + 12, imgW, imgH);
    ctx.restore();

    drawRoundedRect(ctx, cx - imgW / 2, cy - imgH / 2 + 12, imgW, imgH, 24);
    ctx.lineWidth = 4;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();
  } else {
    // Central luminous medallion
    const halo = ctx.createRadialGradient(cx, cy, 20, cx, cy, 210);
    halo.addColorStop(0, `${persona.primaryHex}55`);
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 210, 0, Math.PI * 2);
    ctx.fill();

    const orbGrad = ctx.createLinearGradient(cx - 120, cy - 120, cx + 120, cy + 120);
    orbGrad.addColorStop(0, persona.primaryHex);
    orbGrad.addColorStop(1, persona.secondaryHex);

    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.fillStyle = '#1D2340';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = orbGrad;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy - 76);
    ctx.lineTo(cx + 68, cy);
    ctx.lineTo(cx, cy + 76);
    ctx.lineTo(cx - 68, cy);
    ctx.closePath();
    ctx.fillStyle = `${persona.primaryHex}33`;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = orbGrad;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = orbGrad;
    ctx.fill();
  }

  // Persona Name & Counter Subtitle
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F4F5FF';
  ctx.font = '700 54px "Space Grotesk", sans-serif';
  ctx.fillText(persona.name, cx, artworkImg ? 695 : 665);

  ctx.fillStyle = persona.primaryHex;
  ctx.font = '500 26px "Inter", sans-serif';
  ctx.fillText(
    `Counter to ${archetype.name}  ·  Mastery: ${persona.mastery}`,
    cx,
    artworkImg ? 746 : 718
  );

  // Divider line
  const dividerY = artworkImg ? 788 : 764;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(180, dividerY);
  ctx.lineTo(canvas.width - 180, dividerY);
  ctx.stroke();

  // Description
  ctx.fillStyle = '#B7BAD0';
  ctx.font = '400 28px "Inter", sans-serif';
  const nextY = wrapText(ctx, persona.description, cx, dividerY + 66, 720, 42);

  // Example Quote box
  drawRoundedRect(ctx, 160, nextY + 26, canvas.width - 320, 145, 22);
  ctx.fillStyle = '#1D2340';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = `${persona.primaryHex}55`;
  ctx.stroke();

  ctx.fillStyle = '#F4F5FF';
  ctx.font = '600 28px "Space Grotesk", sans-serif';
  wrapText(ctx, persona.example, cx, nextY + 95, 640, 38);

  // Margin footer label
  ctx.fillStyle = '#858BA6';
  ctx.font = '500 22px "Inter", sans-serif';
  ctx.fillText(
    margin ? `Frame: ${margin.name} (${margin.tier})` : 'Standard Frame',
    cx,
    canvas.height - 135
  );

  const link = document.createElement('a');
  link.download = `muted-${persona.id}${margin ? `-${margin.id}` : ''}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
