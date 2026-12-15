import {CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace} from 'three';

function makeTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Receiver texture canvas is unavailable');
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function plateFinish(title: string, reference: string, light = false) {
  const map = makeTexture(1024, 96, ctx => {
    ctx.fillStyle = light ? '#b5b9b8' : '#252f34';
    ctx.fillRect(0, 0, 1024, 96);
    ctx.fillStyle = light ? '#243036' : '#e1e7e5';
    ctx.font = 'bold 42px Arial, sans-serif';
    ctx.fillText(title, 18, 63);
    ctx.font = '23px Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(reference, 995, 60);
  });
  return new MeshStandardMaterial({map, roughness: 0.47, metalness: light ? 0.5 : 0.25});
}

export function pcbFinish(level: number) {
  const map = makeTexture(1024, 640, ctx => {
    ctx.fillStyle = ['#173e36', '#21493e', '#164b48', '#214647', '#20463f', '#284947'][level];
    ctx.fillRect(0, 0, 1024, 640);
    // Silk, routing bundles and plated vias printed beneath the raised components.
    ctx.lineWidth = 1.5;
    for (let bank = 0; bank < 16; bank++) {
      const fromLeft = bank % 2 === 0;
      const startX = fromLeft ? 20 : 1004;
      const direction = fromLeft ? 1 : -1;
      const offset = (bank * 53 + level * 23) % 185;
      for (let lane = 0; lane < 8; lane++) {
        const y = 16 + Math.floor(bank / 2) * 77 + lane * 4;
        const turnX = startX + direction * (60 + offset + lane * 3);
        const endX = turnX + direction * (150 + offset / 2);
        const endY = y + (bank % 4 < 2 ? 38 : -38);
        ctx.strokeStyle = lane % 3 === 0 ? '#598073' : '#3b6860';
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(turnX, y);
        ctx.lineTo(turnX + direction * 38, endY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.strokeStyle = '#c6a877';
        ctx.beginPath();
        ctx.arc(endX, endY, 2.4, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#94b1a2';
    ctx.strokeRect(11, 11, 1002, 618);
    ctx.font = 'bold 13px Consolas, monospace';
    ctx.fillStyle = '#cfdbca';
    ctx.fillText('LEOPNT  /  MODULE 0' + level, 26, 42);
    for (let i = 0; i < 22; i++) {
      const x = 110 + (i * 139 + level * 11) % 800;
      const y = 65 + (i * 89) % 492;
      ctx.font = '9px Consolas, monospace';
      ctx.fillText((i % 3 === 0 ? 'U' : 'R') + (39 + i), x, y);
      ctx.strokeRect(x, y + 5, 19, 9);
    }
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = '#bd995c';
      ctx.fillRect(55 + i * 8, 608, 4, 18);
    }
  });
  return new MeshStandardMaterial({map, metalness: 0.27, roughness: 0.49});
}

export function machinedFinish() {
  const map = makeTexture(128, 256, ctx => {
    for (let row = 0; row < 256; row++) {
      const shade = Math.round(222 + 9 * Math.sin(row * 11.73) + 6 * Math.sin(row * 2.42));
      ctx.fillStyle = 'rgb(' + [shade, shade, shade].join(',') + ')';
      ctx.fillRect(0, row, 128, 1);
    }
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(2, 3);
  return new MeshStandardMaterial({color: '#a6afb3', map, metalness: 0.78, roughness: 0.36});
}
