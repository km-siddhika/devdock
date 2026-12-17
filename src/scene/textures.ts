import * as THREE from 'three';

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function createTempleRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Weathered jungle sandstone base
  ctx.fillStyle = '#38342a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle carved stone masonry blocks (4 columns x 6 rows)
  const cols = 4;
  const rows = 6;
  const blockW = 512 / cols;
  const blockH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (blockW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * blockW + offset;
      const by = r * blockH;
      const shade = 52 + Math.floor(hash2D(c + 10, r + 20) * 26);
      const rCol = shade + 12;
      const gCol = shade + 7;
      const bCol = shade - 4;
      ctx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
      ctx.fillRect(bx + 3, by + 3, blockW - 6, blockH - 6);

      // Stone surface speckle
      for (let s = 0; s < 18; s++) {
        const sx = bx + 6 + hash2D(c * 31 + s, r * 17) * (blockW - 12);
        const sy = by + 6 + hash2D(c * 13, r * 29 + s) * (blockH - 12);
        const dark = hash2D(s, c + r) > 0.5;
        ctx.fillStyle = dark ? 'rgba(18, 16, 12, 0.24)' : 'rgba(186, 174, 144, 0.14)';
        ctx.fillRect(sx, sy, 3 + (s % 4), 2 + (s % 3));
      }

      // Moss accents near outer edges
      if (bx < 75 || bx + blockW > 437) {
        ctx.fillStyle = 'rgba(54, 86, 36, 0.34)';
        ctx.fillRect(bx + 2, by + 2, 16, blockH - 4);
      }
    }
  }

  // Deep mortar crevices
  ctx.strokeStyle = '#191712';
  ctx.lineWidth = 4;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * blockH);
    ctx.lineTo(512, r * blockH);
    ctx.stroke();
  }

  // Two subtle ancient lane dividers with carved chartreuse-moss inlay
  const laneLines = [171, 341];
  for (const lx of laneLines) {
    ctx.fillStyle = '#212018';
    ctx.fillRect(lx - 5, 0, 10, 512);
    ctx.fillStyle = 'rgba(163, 255, 18, 0.28)';
    for (let y = 12; y < 512; y += 64) {
      ctx.fillRect(lx - 1.5, y, 3, 28);
    }
  }

  // Outer stone curb border shadow
  ctx.fillStyle = 'rgba(10, 14, 10, 0.45)';
  ctx.fillRect(0, 0, 22, 512);
  ctx.fillRect(490, 0, 22, 512);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createCarvedStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4c4538';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal carved courses
  for (let y = 0; y < 256; y += 32) {
    const tone = 68 + Math.floor(hash2D(y, 7) * 20);
    ctx.fillStyle = `rgb(${tone + 10}, ${tone + 4}, ${tone - 8})`;
    ctx.fillRect(0, y + 2, 256, 28);
    ctx.fillStyle = 'rgba(20, 18, 13, 0.42)';
    ctx.fillRect(0, y, 256, 3);
  }

  // Geometric Mayan/Temple chevron band across center
  ctx.fillStyle = '#2d291f';
  ctx.fillRect(0, 108, 256, 40);
  ctx.strokeStyle = 'rgba(163, 255, 18, 0.48)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= 256; x += 32) {
    ctx.moveTo(x, 136);
    ctx.lineTo(x + 16, 118);
    ctx.lineTo(x + 32, 136);
  }
  ctx.stroke();

  // Weathering grain
  for (let i = 0; i < 160; i++) {
    const gx = hash2D(i, 3) * 256;
    const gy = hash2D(i, 9) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 18, 12, 0.25)' : 'rgba(200, 188, 155, 0.12)';
    ctx.fillRect(gx, gy, 4, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createEmberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 220, 1)');
  grad.addColorStop(0.35, 'rgba(163, 255, 18, 0.85)');
  grad.addColorStop(0.75, 'rgba(245, 158, 11, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
