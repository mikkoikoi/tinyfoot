// The WebGL renderer, the scene, the late-afternoon light (warm sun with soft shadows, a sky
// fill, a cool rim from behind) and the painted sky dome.

import * as THREE from 'three';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xbfe3ff, 120, 260);

  const hemi = new THREE.HemisphereLight(0xc4e2ff, 0x5d7f35, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe3b8, 2.9);
  sun.position.set(-46, 42, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  sc.left = -48;
  sc.right = 48;
  sc.top = 36;
  sc.bottom = -36;
  sc.near = 10;
  sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);

  const rim = new THREE.DirectionalLight(0xbfd8ff, 0.9);
  rim.position.set(20, 25, -50);
  scene.add(rim);

  return { scene, sun, hemi };
}

/** A vertical gradient sky with soft painted clouds, drawn once to a canvas. */
function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#5fb4ff');
  grad.addColorStop(0.55, '#a9dcff');
  grad.addColorStop(0.8, '#ffe7c4');
  grad.addColorStop(1, '#ffd2a8');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  const blob = (x, y, r) => {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(255,255,255,0.95)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const clouds = [
    [120, 140],
    [380, 90],
    [640, 160],
    [880, 110],
  ];
  for (const [x, y] of clouds) {
    for (let i = 0; i < 7; i++) blob(x + (i - 3) * 22, y + Math.sin(i * 1.7) * 10, 34 + (i % 3) * 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
