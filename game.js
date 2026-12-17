import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const phrases = [
  'اللهم صلِّ وسلم على نبينا محمد',
  'أستغفر الله',
  'الحمد لله',
  'سبحان الله',
  'الله أكبر'
];

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x160d1b);
scene.fog = new THREE.Fog(0x160d1b, 18, 75);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 150);
camera.position.set(0, 5.2, 9.5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xb9c8ff, 0x40120b, 1.45));
const keyLight = new THREE.DirectionalLight(0xffd2a0, 2.2);
keyLight.position.set(-5, 12, 7);
keyLight.castShadow = true;
scene.add(keyLight);

const lava = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180),
  new THREE.MeshStandardMaterial({
    color: 0xff3b12,
    emissive: 0xc51d00,
    emissiveIntensity: 1.4,
    roughness: 0.65
  })
);
lava.rotation.x = -Math.PI / 2;
lava.position.y = -1.45;
scene.add(lava);

const lavaGlow = new THREE.PointLight(0xff3b12, 3.2, 28);
lavaGlow.position.set(0, 1.5, -5);
scene.add(lavaGlow);

const platforms = [];
const platformMat = new THREE.MeshStandardMaterial({ color: 0x77717a, roughness: 0.9 });
const edgeMat = new THREE.MeshStandardMaterial({
  color: 0xff7b36,
  emissive: 0x9d2b09,
  emissiveIntensity: 0.6
});

function makePlatform(z, x = 0, width = 2.8) {
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.65, 2.6), platformMat);
  top.position.y = -0.15;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  const rim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.12, 2.68), edgeMat);
  rim.position.y = 0.22;
  group.add(rim);

  group.position.set(x, 0, z);
  scene.add(group);
  platforms.push({ group, z, x, width, landed: false });
  return group;
}

for (let i = 0; i < 9; i++) {
  makePlatform(-i * 4.0, i === 0 ? 0 : (Math.random() - 0.5) * 1.1);
}

const player = new THREE.Group();
const body = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.34, 0.75, 5, 10),
  new THREE.MeshStandardMaterial({ color: 0x28b7c8, roughness: 0.55 })
);
body.position.y = 0.72;
body.castShadow = true;
player.add(body);

const head = new THREE.Mesh(
  new THREE.SphereGeometry(0.28, 16, 12),
  new THREE.MeshStandardMaterial({ color: 0xffd0a5 })
);
head.position.y = 1.45;
head.castShadow = true;
player.add(head);

const eyeMat = new THREE.MeshStandardMaterial({ color: 0x17131b });
for (const x of [-0.1, 0.1]) {
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
  eye.position.set(x, 1.48, 0.245);
  player.add(eye);
}
scene.add(player);

let running = false;
let gameEnded = false;
let jumpCount = 0;
let phraseIndex = 0;
let inAir = false;
let yVelocity = 0;
let targetX = 0;
let nextJumpTimer = 0;
let lastTime = 0;
let soundEnabled = true;
let currentPlatform = platforms[0];
let targetPlatform = null;

player.position.set(0, 0, 0.15);

const jumpsEl = document.getElementById('jumps');
const phraseEl = document.getElementById('phrase');
const progressEl = document.getElementById('progress');
const overlay = document.getElementById('overlay');
const gameOver = document.getElementById('gameOver');
const soundBtn = document.getElementById('soundBtn');
const startBtn = document.getElementById('startBtn');
const retryBtn = document.getElementById('retryBtn');

function speak(text) {
  if (!soundEnabled || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ar-SA';
  utter.rate = 0.88;
  utter.pitch = 1;
  const voices = speechSynthesis.getVoices();
  const arabic = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('ar'));
  if (arabic) utter.voice = arabic;
  speechSynthesis.speak(utter);
}

function updateHud() {
  jumpsEl.textContent = jumpCount;
  phraseEl.textContent = phrases[phraseIndex];
  progressEl.textContent = `${jumpCount % 100} / 100`;
}

function successfulLanding() {
  jumpCount++;
  speak(phrases[phraseIndex]);
  if (jumpCount % 100 === 0) {
    phraseIndex = (phraseIndex + 1) % phrases.length;
  }
  updateHud();
}

function endGame() {
  if (gameEnded) return;
  gameEnded = true;
  running = false;
  document.getElementById('finalJumps').textContent = jumpCount;
  gameOver.classList.remove('hidden');
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function resetGame() {
  jumpCount = 0;
  phraseIndex = 0;
  inAir = false;
  yVelocity = 0;
  targetX = 0;
  nextJumpTimer = 0;
  gameEnded = false;
  running = true;

  platforms.forEach(p => scene.remove(p.group));
  platforms.length = 0;
  for (let i = 0; i < 9; i++) {
    makePlatform(-i * 4.0, i === 0 ? 0 : (Math.random() - 0.5) * 1.1);
  }

  currentPlatform = platforms[0];
  targetPlatform = null;
  player.position.set(0, 0, 0.15);
  camera.position.set(0, 5.2, 9.5);
  camera.lookAt(0, 0, -4);
  updateHud();
  overlay.classList.add('hidden');
  gameOver.classList.add('hidden');
  lastTime = performance.now();
}

function startJump() {
  if (!running || inAir) return;
  targetPlatform = platforms.find(p => p.z < currentPlatform.z - 1.5 && !p.landed);
  if (!targetPlatform) {
    endGame();
    return;
  }
  inAir = true;
  yVelocity = 7.4;
  targetX = targetPlatform.x;
  targetPlatform.landed = true;
}

function update(dt) {
  if (!running) return;

  nextJumpTimer += dt;
  if (!inAir && nextJumpTimer > 0.92) {
    nextJumpTimer = 0;
    startJump();
  }

  if (inAir) {
    yVelocity -= 17 * dt;
    player.position.y += yVelocity * dt;
    player.position.x += (targetX - player.position.x) * Math.min(1, dt * 2.8);

    if (player.position.y <= 0) {
      player.position.y = 0;
      yVelocity = 0;
      inAir = false;

      const landed = targetPlatform &&
        Math.abs(targetPlatform.group.position.z) < 1.55 &&
        Math.abs(targetPlatform.x - player.position.x) < 1.25;

      if (landed) {
        currentPlatform = targetPlatform;
        successfulLanding();
        targetPlatform = null;
      } else {
        endGame();
        return;
      }
    }
  }

  const speed = 4.3;
  platforms.forEach(p => {
    p.group.position.z += speed * dt;
    p.z += speed * dt;
  });

  if (platforms.length && platforms[0].z > 3.5) {
    scene.remove(platforms[0].group);
    platforms.shift();
  }

  while (platforms.length < 9) {
    const last = platforms[platforms.length - 1];
    makePlatform(last.z - 4.0, (Math.random() - 0.5) * 1.5);
  }

  lava.position.z += speed * dt * 0.18;
  camera.position.x += (player.position.x * 0.32 - camera.position.x) * dt * 2;
  camera.lookAt(player.position.x * 0.25, 0.7, -4.0);
  player.rotation.z = (targetX - player.position.x) * -0.12;
}

function animate(t) {
  requestAnimationFrame(animate);
  const dt = Math.min((t - lastTime) / 1000 || 0, 0.04);
  lastTime = t;
  update(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

// Click is reliable on Android; the original resetGame also referenced an
// undeclared xVelocity variable, which stopped the start button with an error.
startBtn.addEventListener('click', (event) => {
  event.preventDefault();
  resetGame();
});

retryBtn.addEventListener('click', (event) => {
  event.preventDefault();
  resetGame();
});

soundBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? '🔊' : '🔇';
  if (!soundEnabled && 'speechSynthesis' in window) speechSynthesis.cancel();
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

updateHud();
