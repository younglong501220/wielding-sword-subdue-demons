import * as THREE from 'three';

export const ProceduralTextures = {
  createArenaFloorTexture(maxAnisotropy = 4): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#141920';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle stone grain
    for (let i = 0; i < 4800; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 18 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 8})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Center Bagua / Qingyuan Sword Array inscription
    ctx.save();
    ctx.translate(256, 256);

    ctx.strokeStyle = 'rgba(88, 252, 236, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(88, 252, 236, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 216, 77, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = 'rgba(88, 252, 236, 0.22)';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62);
      ctx.lineTo(Math.cos(a) * 86, Math.sin(a) * 86);
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  },

  createHanLiRobeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 24;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#196f3d';
    ctx.fillRect(0, 0, 16, 24);
    ctx.fillStyle = '#27ae60';
    ctx.fillRect(2, 2, 12, 10);
    ctx.fillStyle = '#145a32';
    ctx.fillRect(0, 0, 2, 24);
    ctx.fillRect(14, 0, 2, 24);
    ctx.fillStyle = '#82e0aa';
    ctx.fillRect(5, 1, 2, 6);
    ctx.fillRect(7, 3, 2, 6);
    ctx.fillRect(9, 1, 2, 6);
    ctx.fillStyle = '#f1c40f';
    ctx.fillRect(1, 13, 14, 2);
    ctx.fillStyle = '#58fcec';
    ctx.fillRect(7, 13, 2, 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  },

  createHanLiHeadTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#f5cba7';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#1b1e23';
    ctx.fillRect(0, 0, 16, 5);
    ctx.fillRect(0, 5, 2, 6);
    ctx.fillRect(14, 5, 2, 6);
    ctx.fillStyle = '#111111';
    ctx.fillRect(4, 8, 2, 2);
    ctx.fillRect(10, 8, 2, 2);
    ctx.fillStyle = '#58fcec';
    ctx.fillRect(5, 8, 1, 1);
    ctx.fillRect(10, 8, 1, 1);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  },

  createContactShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },
};
