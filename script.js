const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const levelText = document.getElementById('level-text');
const coinText = document.getElementById('coin-text');
const winScreen = document.getElementById('win-screen');
const startScreen = document.getElementById('start-screen');
const hud = document.getElementById('hud');

let globalScale = 1;
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    globalScale = canvas.height / 600;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas(); 

let currentLevel = 0;
let gameLoopId;
let isGameOver = true;
let gameStarted = false;
let coinsCollected = 0;
let totalCoinsInLevel = 0;
let cinematicMode = false;
let cinematicStartTime = 0;
let levelIntroCinematic = false;
let lastTime = 0;

const GRAVITY = 0.5;
const FRICTION = 0.82;
const MAX_SPEED = 6.0;
const JUMP_POWER = -14.0;
const ACCELERATION = 1.0;

const camera = { x: 0, y: 0 };
let projectiles = [];

// ==========================================
// PIXEL ART SPRITE ENGINE (Scaled to 5x = 80x80)
// ==========================================
const sprites = {};
function compileSprite(name, ascii, palette, pixelSize = 5) {
    const lines = ascii.trim().split('\n');
    const h = lines.length;
    const w = lines[0].length;
    const off = document.createElement('canvas');
    off.width = w * pixelSize;
    off.height = h * pixelSize;
    const octx = off.getContext('2d');
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const char = lines[y][x];
            if (palette[char]) {
                octx.fillStyle = palette[char];
                octx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
            }
        }
    }
    sprites[name] = off;
}

const pal = {
    'O': '#0f172a', 'W': '#ffffff', 'G': '#94a3b8', 'D': '#64748b',
    'B': '#0ea5e9', 'L': '#38bdf8', 'R': '#ef4444', 'Y': '#facc15',
    'P': '#ec4899', 'M': '#be185d', 'V': '#22c55e', 'A': '#14532d',
    'T': '#cbd5e1'
};

compileSprite('astro', `
...OOOOOO.......
..OOWWWWWOO.....
..OWBBLLLWOO....
.OOWBBBBBWOY....
.OOWWWWWWWOD....
.OOWWWWWWWOD....
..OOWWWWWOO.....
...OWWWWWO......
..OOWWWWWOO.....
.OODWWWWWDDO....
.ODDWWWWWDDO....
.ODDOWWWODDO....
.OOOOOWOOOOO....
...OOGOGGO......
...OOOOOOO......
`, pal, 5);

compileSprite('robot', `
......OOOO......
.....OODDDO.....
....OODDDDDO....
....ODDDDDDO....
...ODDDDDDDDO...
...ODDDDDDDDO...
...ODRODDDDDO...
...ODRRODDDDO...
...ODDDDDDDDO...
...OOOOOOOOOO...
..OOGGGGGGGGOO..
..OGOOGOGOOGOO..
..OOOOOOOOOOOO..
..OGGOGGGOGGOO..
...OOOOOOOOOO...
`, pal, 5);

compileSprite('mosquito', `
...OO......OO...
..OTTO....OTTO..
.OTTTO....OTTTO.
.OTTTO....OTTTO.
..OTTO....OTTO..
...OOOOOOOOOO...
..OOAAOAAOAAOO..
.OOAAAVVAAVAAOO.
.OOAAAOAAOAAAOO.
..OOOOOOOOOOOO..
....OO.OO.OO....
...OVVOOVVOVVO..
...OVV.OO.OVVO..
...OO......OO...
`, pal, 5);

compileSprite('boss', `
.......OOOOOOOOO........
......OPPPPPPPPPO.......
.....OMPMPMPMPMPO.......
.....OPPPPPPPPPPO.......
.....OMMMMMMMMMMO.......
.....OOOOOOOOOOOO.......
....OOGGGGGGGGGGOO......
....OGOGGGGGGOGGGO......
....OGROGGGGGOGGGO......
....OGROGOGOOGOGGO......
....OOGGGGGGGGGGOO......
....OOOOOOOOOOOOOO......
..OOOWWWWWWWWWWWWOO.....
.OODOWWWWWWWWWWWWODO....
.ODOOWWWWWWWWWWWWOOD....
.ODOOWWWOWWWOWWWWOOD....
.ODOOWWOWWWWOWWWWOOD....
..O.OWWWOWWWOWWWWO......
....OWWWOWWWOWWWWO......
....OOOOOOOOOOOOOO......
.....OODDOOODDOO........
.....OODOOOODOOO........
.....OODOO.OODOO........
.....OOOOO.OOOOO........
`, pal, 5);

// God-Tier Start Screen Stars
const hyperStars = [];
for(let i=0; i<300; i++) {
    hyperStars.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        z: Math.random() * 2000,
        size: Math.random() * 3 + 1
    });
}

const clouds = [];
for(let i = 0; i < 30; i++) {
    clouds.push({ x: Math.random() * 5000, y: Math.random() * 200, size: Math.random() * 40 + 20 });
}
const stars = [];
for(let i=0; i<150; i++) {
    stars.push({ x: Math.random() * 5000, y: Math.random() * 600, size: Math.random() * 3 + 1 });
}

const textures = {};
function createTexture(name, size, drawFn) {
    const off = document.createElement('canvas');
    off.width = size; off.height = size;
    const octx = off.getContext('2d');
    drawFn(octx, size);
    textures[name] = ctx.createPattern(off, 'repeat');
}

function initTextures() {
    createTexture('stone', 32, (c, s) => {
        c.fillStyle = '#1e293b'; c.fillRect(0,0,s,s);
        c.fillStyle = '#334155'; c.fillRect(0,0,16,16); c.fillRect(16,16,16,16);
        c.fillStyle = '#0ea5e9'; c.fillRect(0,16,16,2); c.fillRect(16,0,16,2);
    });
    createTexture('metal', 32, (c, s) => {
        c.fillStyle = '#3f3f46'; c.fillRect(0,0,s,s);
        c.fillStyle = '#27272a'; c.fillRect(0,30,s,2); c.fillRect(30,0,2,s);
        c.fillStyle = '#f59e0b'; c.fillRect(4,4,4,4); c.fillRect(24,4,4,4);
    });
    createTexture('crystal', 32, (c, s) => {
        c.fillStyle = '#4c1d95'; c.fillRect(0,0,s,s);
        c.fillStyle = '#6d28d9'; c.beginPath(); c.moveTo(0,0); c.lineTo(16,32); c.lineTo(32,0); c.fill();
        c.fillStyle = '#c084fc'; c.beginPath(); c.moveTo(8,0); c.lineTo(16,16); c.lineTo(24,0); c.fill();
    });
    createTexture('spikes', 32, (c, s) => {
        c.fillStyle = 'transparent'; c.fillRect(0,0,s,s);
        c.fillStyle = '#94a3b8'; c.beginPath(); c.moveTo(0,32); c.lineTo(8,8); c.lineTo(16,32); c.fill();
        c.beginPath(); c.moveTo(16,32); c.lineTo(24,8); c.lineTo(32,32); c.fill();
        c.fillStyle = '#f8fafc'; c.beginPath(); c.moveTo(0,32); c.lineTo(8,8); c.lineTo(8,32); c.fill();
        c.beginPath(); c.moveTo(16,32); c.lineTo(24,8); c.lineTo(24,32); c.fill();
    });
}
initTextures();

let particles = [];
function createParticles(x, y, color, amount, type='dust') {
    for (let i = 0; i < amount; i++) {
        particles.push({
            x: x, y: y,
            vx: (Math.random() - 0.5) * (type==='spark'?8:4),
            vy: (Math.random() - 0.5) * (type==='spark'?8:4) - 2,
            life: 1.0, color: color, size: Math.random() * (type==='spark'?4:6) + 2, type: type
        });
    }
}

function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx * dt; 
        p.y += p.vy * dt;
        if(p.type === 'spark') p.vy += 0.2 * dt; 
        p.life -= (p.type==='spark'? 0.03 : 0.05) * dt;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (let p of particles) {
        ctx.fillStyle = p.color; ctx.globalAlpha = p.life;
        if(p.type === 'spark') { ctx.shadowColor = p.color; ctx.shadowBlur = 10; }
        ctx.fillRect(p.x, p.y, p.size, p.size);
        ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1.0;
}

const player = { x: 0, y: 0, width: 40, height: 65, vx: 0, vy: 0, lastDir: 1, phrase: '' };
const keys = { ArrowLeft: false, ArrowRight: false, ArrowUp: false, Space: false };
window.addEventListener('keydown', (e) => {
    if(!cinematicMode) {
        if (e.code === 'ArrowLeft') keys.ArrowLeft = true;
        if (e.code === 'ArrowRight') keys.ArrowRight = true;
        if (e.code === 'ArrowUp' || e.code === 'Space') keys.ArrowUp = true;
    }
});
window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft') keys.ArrowLeft = false;
    if (e.code === 'ArrowRight') keys.ArrowRight = false;
    if (e.code === 'ArrowUp' || e.code === 'Space') keys.ArrowUp = false;
});

const levels = [
    {
        texture: 'stone', floorType: 'water', start: { x: 50, y: 250 }, width: 2500, skyColors: ['#0f172a', '#1e1b4b'],
        platforms: [
            { x: 0, y: 350, w: 400, h: 100 }, { x: 500, y: 300, w: 200, h: 100 },
            { x: 800, y: 250, w: 150, h: 150 }, { x: 1050, y: 200, w: 100, h: 200 },
            { x: 1300, y: 300, w: 400, h: 100 }, { x: 1900, y: 350, w: 400, h: 100 }
        ],
        hazards: [ { x: 400, y: 430, w: 100, h: 20 }, { x: 700, y: 430, w: 100, h: 20 } ],
        enemies: [ 
            { x: 1400, y: 220, w: 50, h: 50, type: 'robot', speed: 1.5, bounds: {min: 1300, max: 1670}, originalSpeed: 1.5 } 
        ],
        coins: [ { x: 580, y: 210, collected: false }, { x: 850, y: 160, collected: false }, { x: 1450, y: 180, collected: false } ],
        goal: { x: 2150, y: 280, w: 60, h: 60, type: 'slice' }
    },
    {
        texture: 'metal', floorType: 'acid', start: { x: 50, y: 150 }, width: 3500, skyColors: ['#7c2d12', '#450a0a'],
        platforms: [
            { x: 0, y: 300, w: 300, h: 100 }, { x: 400, y: 250, w: 100, h: 20 },
            { x: 600, y: 200, w: 100, h: 20 }, { x: 800, y: 150, w: 100, h: 20 },
            { x: 1100, y: 300, w: 300, h: 100 }, { x: 1500, y: 350, w: 150, h: 50 },
            { x: 1800, y: 350, w: 150, h: 50 }, { x: 2100, y: 250, w: 120, h: 20 },
            { x: 2350, y: 150, w: 120, h: 20 }, { x: 2700, y: 300, w: 600, h: 100 }
        ],
        hazards: [ { x: 300, y: 430, w: 800, h: 20 }, { x: 1400, y: 430, w: 1300, h: 20 } ],
        enemies: [
            { x: 1200, y: 220, w: 50, h: 50, type: 'robot', speed: 1.5, bounds: {min: 1100, max: 1370}, originalSpeed: 1.5 },
            { x: 1600, y: 100, w: 50, h: 50, type: 'mosquito', speed: 1.0, bounds: {min: 50, max: 150}, nextFire: 0 },
            { x: 2200, y: 80, w: 50, h: 50, type: 'mosquito', speed: 1.5, bounds: {min: 20, max: 100}, nextFire: 0 },
            { x: 2900, y: 220, w: 50, h: 50, type: 'robot', speed: 1.8, bounds: {min: 2700, max: 3200}, originalSpeed: 1.8 }
        ],
        coins: [ { x: 630, y: 130, collected: false }, { x: 1850, y: 260, collected: false }, { x: 2400, y: 70, collected: false } ],
        goal: { x: 3100, y: 230, w: 60, h: 60, type: 'slice' }
    },
    {
        texture: 'crystal', floorType: 'lava', start: { x: 50, y: 250 }, width: 4500, skyColors: ['#0f0524', '#2e1065'], 
        platforms: [
            { x: 0, y: 350, w: 300, h: 50 }, { x: 400, y: 350, w: 200, h: 50 },
            { x: 700, y: 350, w: 150, h: 50 }, { x: 950, y: 300, w: 100, h: 50 },
            { x: 1150, y: 350, w: 250, h: 50 }, { x: 1500, y: 350, w: 150, h: 50 },
            { x: 1750, y: 300, w: 150, h: 50 }, { x: 2000, y: 350, w: 200, h: 50 },
            { x: 2300, y: 350, w: 150, h: 50 }, { x: 2550, y: 250, w: 100, h: 50 },
            { x: 2750, y: 350, w: 200, h: 50 }, { x: 3050, y: 350, w: 300, h: 50 },
            { x: 3450, y: 300, w: 150, h: 50 }, { x: 3700, y: 350, w: 800, h: 50 }
        ],
        hazards: [
            { x: 300, y: 430, w: 100, h: 20 }, { x: 600, y: 430, w: 100, h: 20 },
            { x: 850, y: 430, w: 100, h: 20 }, { x: 1400, y: 430, w: 100, h: 20 },
            { x: 1650, y: 430, w: 100, h: 20 }, { x: 2200, y: 430, w: 100, h: 20 },
            { x: 2450, y: 430, w: 100, h: 20 }, { x: 2950, y: 430, w: 100, h: 20 },
            { x: 3350, y: 430, w: 100, h: 20 }
        ],
        enemies: [
            // The Boss Dr Sexo!
            { x: -300, y: 200, w: 90, h: 90, type: 'boss_dr_sexo', state: 'chasing', phraseTimer: Date.now() + 2000, currentPhrase: '' },
            { x: 1700, y: 100, w: 50, h: 50, type: 'mosquito', speed: 1.0, bounds: {min: 0, max: 200}, nextFire: 0 },
            { x: 2800, y: 150, w: 50, h: 50, type: 'mosquito', speed: 1.5, bounds: {min: 50, max: 250}, nextFire: 0 }
        ],
        coins: [
            { x: 480, y: 260, collected: false }, { x: 1250, y: 260, collected: false },
            { x: 2080, y: 260, collected: false }, { x: 2600, y: 160, collected: false },
            { x: 3150, y: 260, collected: false }
        ],
        goal: { x: 4200, y: 200, w: 120, h: 150, type: 'final_cake' }
    }
];

let activeLevels = [];
let globalYOffset = 0;

function applyYOffset() {
    globalYOffset = 50; 
    activeLevels = JSON.parse(JSON.stringify(levels));
    for (let lvl of activeLevels) {
        lvl.start.y += globalYOffset;
        lvl.goal.y += globalYOffset;
        for (let p of lvl.platforms) p.y += globalYOffset;
        for (let h of lvl.hazards) h.y += globalYOffset;
        for (let c of lvl.coins) c.y += globalYOffset;
        for (let e of lvl.enemies) {
            e.y += globalYOffset;
            if(e.bounds) { e.bounds.min += globalYOffset; e.bounds.max += globalYOffset; }
        }
    }
}

function initLevel() {
    if (currentLevel >= activeLevels.length) {
        winGame();
        return;
    }
    
    levelText.innerText = currentLevel === 2 ? 'Nivel Final' : 'NIVEL ' + (currentLevel + 1);
    const lvl = activeLevels[currentLevel];
    totalCoinsInLevel = lvl.coins.length;
    coinsCollected = 0;
    
    for(let c of lvl.coins) c.collected = false;
    
    updateCoinHUD();
    projectiles = [];
    cinematicMode = false;
    keys.ArrowLeft = false; keys.ArrowRight = false; keys.ArrowUp = false;

    player.x = lvl.start.x; player.y = lvl.start.y;
    player.vx = 0; player.vy = 0; player.lastDir = 1;
    particles = [];
    
    const vWidth = canvas.width / globalScale;
    camera.x = Math.max(0, Math.min(player.x - vWidth / 2, lvl.width - vWidth));
    
    if (currentLevel === 2) {
        let boss = lvl.enemies.find(en => en.type === 'boss_dr_sexo');
        if (boss) {
            boss.x = player.x + 300; 
            boss.y = player.y - 50; 
            boss.state = 'intro';
            boss.introTimer = Date.now();
            boss.currentPhrase = '';
            boss.creep = 0; // reset creep
        }
        levelIntroCinematic = true;
    } else {
        levelIntroCinematic = false;
    }
}

function updateCoinHUD() {
    coinText.innerText = `Cristales: ${coinsCollected}/${totalCoinsInLevel}`;
}

function checkCollision(r1, r2) {
    return r1.x < r2.x + (r2.w||r2.width||20) && r1.x + (r1.w||r1.width) > r2.x &&
           r1.y < r2.y + (r2.h||r2.height||20) && r1.y + (r1.h||r1.height) > r2.y;
}

function update(dt) {
    if (isGameOver && gameStarted) return;
    if (!gameStarted) return; 
    
    const lvl = activeLevels[currentLevel];
    const vWidth = canvas.width / globalScale;
    
    if (cinematicMode) {
        player.vx *= Math.pow(0.8, dt);
        player.x += player.vx * dt; 
        player.vy += GRAVITY * dt;
        player.y += player.vy * dt;
        for (let p of lvl.platforms) {
            if (checkCollision(player, p) && player.vy > 0) {
                player.y = p.y - player.height; player.vy = 0;
            }
        }
        
        let boss = lvl.enemies.find(en => en.type === 'boss_dr_sexo');
        if (boss) {
            if (boss.state !== 'destroyed') {
                boss.state = 'destroyed';
                boss.deathTimer = Date.now();
                createParticles(boss.x + 50, boss.y + 50, '#ef4444', 200, 'spark');
            }
            let elapsed = Date.now() - boss.deathTimer;
            if (elapsed % 300 < 50) createParticles(boss.x + 50 + (Math.random()*60-30), boss.y + 50 + (Math.random()*60-30), '#facc15', 30, 'spark');
            boss.x += (Math.random() - 0.5) * 8; 
            boss.y += GRAVITY * dt * 0.2; 
        }

        if (Date.now() - cinematicStartTime > 5000) winGame();
        updateParticles(dt);
        return;
    }

    if (levelIntroCinematic) {
        player.vx = 0;
        player.vy += GRAVITY * dt;
        player.y += player.vy * dt;
        for (let p of lvl.platforms) {
            if (checkCollision(player, p) && player.vy > 0) { player.y = p.y - player.height; player.vy = 0; }
        }

        let boss = lvl.enemies.find(en => en.type === 'boss_dr_sexo');
        let elapsed = Date.now() - boss.introTimer;
        
        if (elapsed < 2000) {
            player.phrase = "no puede ser";
            boss.currentPhrase = "";
        } else if (elapsed < 5000) {
            player.phrase = "";
            boss.currentPhrase = "te vilare muajajaj";
            boss.y += Math.sin(Date.now()/50) * 3; 
        } else {
            player.phrase = "";
            boss.currentPhrase = "";
            boss.state = 'chasing';
            boss.x = player.x - 500;
            boss.y = player.y - 150;
            levelIntroCinematic = false;
        }
        
        let targetCamX = player.x + player.width/2 - vWidth / 2;
        targetCamX = Math.max(0, Math.min(targetCamX, lvl.width - vWidth));
        camera.x += (targetCamX - camera.x) * 0.1 * dt;
        updateParticles(dt);
        return;
    }

    let moving = false;
    if (keys.ArrowLeft) { player.vx -= ACCELERATION * dt; moving = true; player.lastDir = -1; }
    if (keys.ArrowRight) { player.vx += ACCELERATION * dt; moving = true; player.lastDir = 1; }

    player.vx *= Math.pow(FRICTION, dt);
    if (player.vx > MAX_SPEED) player.vx = MAX_SPEED;
    if (player.vx < -MAX_SPEED) player.vx = -MAX_SPEED;
    player.vy += GRAVITY * dt;

    if (moving && Math.abs(player.vx) > 2 && Math.random() < 0.3) {
        createParticles(player.x + player.width/2, player.y + player.height, '#38bdf8', 1, 'dust');
    }

    player.x += player.vx * dt;
    if (player.x < 0) { player.x = 0; player.vx = 0; }
    if (player.x + player.width > lvl.width) { player.x = lvl.width - player.width; player.vx = 0; }
    
    let grounded = false;
    for (let p of lvl.platforms) {
        if (checkCollision(player, p)) {
            if (player.vx > 0) player.x = p.x - player.width;
            else if (player.vx < 0) player.x = p.x + p.w;
            player.vx = 0;
        }
    }

    player.y += player.vy * dt;
    for (let p of lvl.platforms) {
        if (checkCollision(player, p)) {
            if (player.vy > 0) {
                if (player.vy > 5) createParticles(player.x + player.width/2, player.y + player.height, '#e0f2fe', 5, 'dust');
                player.y = p.y - player.height;
                grounded = true;
            } else if (player.vy < 0) { player.y = p.y + p.h; }
            player.vy = 0;
        }
    }

    if (keys.ArrowUp && grounded) {
        player.vy = JUMP_POWER;
        grounded = false;
        createParticles(player.x + player.width/2, player.y + player.height, '#e0f2fe', 10, 'dust');
    }

    for(let c of lvl.coins) {
        if(!c.collected && checkCollision(player, c)) {
            c.collected = true;
            coinsCollected++;
            sfxCoin();
            createParticles(c.x + 15, c.y + 15, '#fbbf24', 15, 'spark');
            updateCoinHUD();
        }
    }

    for (let i = projectiles.length - 1; i >= 0; i--) {
        let proj = projectiles[i];
        proj.x += proj.vx * dt;
        if (checkCollision(player, proj)) {
            createParticles(player.x + 20, player.y + 35, '#ef4444', 30, 'spark');
            initLevel(); return;
        }
        if (proj.x < camera.x - 100 || proj.x > camera.x + vWidth + 100) {
            projectiles.splice(i, 1);
        }
    }

    for(let e of lvl.enemies) {
        if (e.type === 'robot') {
            let dist = Math.abs(e.x - player.x);
            let yDist = Math.abs(e.y - player.y);
            if (dist < 400 && yDist < 100) {
                e.speed = e.x < player.x ? Math.abs(e.originalSpeed) * 1.5 : -Math.abs(e.originalSpeed) * 1.5;
            } else {
                e.speed = e.speed > 0 ? Math.abs(e.originalSpeed) : -Math.abs(e.originalSpeed);
            }
            
            e.x += e.speed * dt;
            if (e.x > e.bounds.max) { e.x = e.bounds.max; e.speed = -Math.abs(e.speed); }
            if (e.x < e.bounds.min) { e.x = e.bounds.min; e.speed = Math.abs(e.speed); }
            
            if (checkCollision(player, e)) {
                createParticles(player.x + 20, player.y + 35, '#ef4444', 30, 'spark');
                initLevel(); return;
            }
        } 
        else if (e.type === 'mosquito') {
            let targetY = player.y - 20; 
            if(Math.abs(e.x - player.x) < 600) {
                e.y += (targetY - e.y) * 0.02 * dt; 
            } else {
                e.y += e.speed * dt;
                if (e.y > e.bounds.max || e.y < e.bounds.min) e.speed *= -1;
            }
            e.x += Math.sin(Date.now()/200) * 2 * dt; 
            
            if (Date.now() > e.nextFire && Math.abs(e.x - player.x) < 500) {
                let pSpeed = e.x > player.x ? -3.5 : 3.5;
                projectiles.push({ x: e.x + 20, y: e.y + 20, w: 10, h: 10, vx: pSpeed });
                e.nextFire = Date.now() + 2000 + Math.random()*1000; 
                sfxEnemyShoot();
            }

            if (checkCollision(player, e)) {
                createParticles(player.x + 20, player.y + 35, '#ef4444', 30, 'spark');
                initLevel(); return;
            }
        }
        else if (e.type === 'boss_dr_sexo' && e.state !== 'destroyed') {
            if (!e.creep) e.creep = 0;
            e.creep += 0.8 * dt; 
            
            let targetX = player.x - 150; 
            let targetY = player.y - 80;  
            
            e.x += (targetX - e.x) * 0.03 * dt;
            e.y += (targetY - e.y) * 0.05 * dt;

            if (Date.now() > e.phraseTimer) {
                const phrases = ['sexooooo!!!', 'cerdito cerdito!', 'eheeeeeee!!!', 'te voy a violar!', 'ven aquiiii!'];
                e.currentPhrase = phrases[Math.floor(Math.random() * phrases.length)];
                e.phraseTimer = Date.now() + 1500 + Math.random() * 1500; 
                sfxBossTalk();
            }

            if (Math.random() < 0.05) createParticles(e.x+50, e.y+50, '#ef4444', 5, 'spark');

            if (checkCollision(player, e)) {
                createParticles(player.x + 20, player.y + 35, '#ef4444', 50, 'spark');
                initLevel(); return;
            }
        }
    }

    if (player.y > Math.max(vWidth, lvl.start.y) + 400) { initLevel(); return; }
    
    for (let h of lvl.hazards) {
        if (checkCollision(player, h)) {
            createParticles(player.x + 20, player.y + 35, '#ef4444', 30, 'spark');
            initLevel(); return;
        }
    }

    if (checkCollision(player, lvl.goal)) {
        if (lvl.goal.type === 'final_cake') {
            cinematicMode = true;
            cinematicStartTime = Date.now();
            let boss = lvl.enemies.find(en => en.type === 'boss_dr_sexo');
            if (boss) {
                boss.x = player.x - 120;
                boss.y = player.y - 20;
            }
            createParticles(player.x + 20, player.y + 35, '#a855f7', 100, 'spark');
        } else {
            createParticles(player.x + 20, player.y + 35, '#a855f7', 50, 'spark');
            currentLevel++;
            initLevel(); return;
        }
    }

    if(!cinematicMode) {
        let targetCamX = player.x + player.width/2 - vWidth / 2;
        targetCamX = Math.max(0, Math.min(targetCamX, lvl.width - vWidth));
        camera.x += (targetCamX - camera.x) * 0.1 * dt;
    }
}

function drawSpeechBubble(x, y, text, isFading = false, elapsed = 0) {
    ctx.save();
    let alpha = 1.0;
    let offset = 0;
    if (isFading) {
        offset = Math.min(elapsed / 50, 50); 
        alpha = Math.max(0, 1 - (elapsed / 3500));
    }
    ctx.globalAlpha = alpha;
    ctx.translate(x, y - offset);
    
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    
    ctx.beginPath(); ctx.roundRect(-80, -30, 160, 25, 5); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -5); ctx.lineTo(0, 5); ctx.lineTo(10, -5); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, -17);
    ctx.restore();
}

function drawFloor() {
    const lvl = activeLevels[currentLevel];
    let floorY = globalYOffset + 450; 
    let t = Date.now() / 300;
    const vWidth = canvas.width / globalScale;
    const vHeight = canvas.height / globalScale;
    
    ctx.save();
    
    let basePat = textures['stone'];
    if(lvl.floorType === 'acid') basePat = textures['metal'];
    ctx.fillStyle = basePat;
    ctx.fillRect(0, floorY, lvl.width, 30);
    
    let topColor, midColor, foamColor;
    if (lvl.floorType === 'lava') {
        topColor = '#ea580c'; midColor = '#f97316'; foamColor = '#fef08a';
    } else if (lvl.floorType === 'acid') {
        topColor = '#166534'; midColor = '#22c55e'; foamColor = '#bbf7d0';
    } else { 
        topColor = '#0369a1'; midColor = '#0ea5e9'; foamColor = '#bae6fd';
    }

    ctx.fillStyle = topColor;
    ctx.fillRect(0, floorY + 30, lvl.width, vHeight);
    
    ctx.fillStyle = midColor;
    for(let i=Math.floor(camera.x/40); i<(camera.x+vWidth)/40; i++) {
        let wave = Math.sin(t + i) * 10;
        ctx.fillRect(i*40, floorY + 30 + wave, 40, 20);
    }
    
    ctx.fillStyle = foamColor;
    for(let i=Math.floor(camera.x/60); i<(camera.x+vWidth)/60; i++) {
        let wave2 = Math.cos(t*1.5 + i) * 15;
        if (Math.abs(Math.sin(i*123)) < 0.2) {
            ctx.shadowBlur = 10; ctx.shadowColor = foamColor;
            ctx.fillRect(i*60 + 10, floorY + 40 + wave2, 10, 5);
        }
    }
    
    ctx.restore();
}

function drawBackground() {
    if (!gameStarted) {
        const t = Date.now() / 1000;
        ctx.fillStyle = '#050212';
        ctx.fillRect(0, 0, canvas.width/globalScale, canvas.height/globalScale);
        
        ctx.save();
        ctx.translate(canvas.width/globalScale/2, canvas.height/globalScale/2);
        for(let s of hyperStars) {
            let z = ((s.z - t * 800) % 2000 + 2000) % 2000;
            if(z === 0) z = 1;
            
            let x = (s.x - window.innerWidth/2) * (2000 / z);
            let y = (s.y - window.innerHeight/2) * (2000 / z);
            let r = s.size * (2000 / z) * 0.5;
            
            ctx.fillStyle = `rgba(255, 255, 255, ${1 - z/2000})`;
            if(r > 0) ctx.fillRect(x, y, r, r);
        }
        ctx.restore();
        return;
    }

    const lvl = activeLevels[currentLevel];
    const vWidth = canvas.width / globalScale;
    const vHeight = canvas.height / globalScale;
    
    let bgGradient = ctx.createLinearGradient(0, 0, 0, vHeight);
    bgGradient.addColorStop(0, lvl.skyColors[0]);
    bgGradient.addColorStop(1, lvl.skyColors[1]);
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, vWidth, vHeight);

    ctx.save();
    if (currentLevel === 0) { 
        ctx.fillStyle = '#ffffff';
        for(let s of stars) {
            let cx = s.x - camera.x * 0.05;
            if (cx > -10 && cx < vWidth + 10) ctx.fillRect(cx, s.y, s.size, s.size);
        }
        for(let c of clouds) {
            let cx = c.x - camera.x * 0.1;
            if (cx > -200 && cx < vWidth + 200) {
                ctx.fillRect(cx, c.y, c.size, c.size/2);
                ctx.fillRect(cx-c.size/4, c.y+c.size/4, c.size*1.5, c.size/2);
            }
        }
    } 
    else if (currentLevel === 1) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        for(let c of clouds) {
            let cx = c.x - camera.x * 0.15;
            if (cx > -200 && cx < vWidth + 200) ctx.fillRect(cx, c.y, c.size*2, 12);
        }
    }
    else if (currentLevel === 2) { 
        ctx.fillStyle = '#ffffff';
        for(let i=0; i<200; i++) {
            let cx = (clouds[i%clouds.length].x * (i%3+1) - camera.x * 0.03) % vWidth;
            if (cx < 0) cx += vWidth;
            let cy = (clouds[i%clouds.length].y * 2) % (vHeight - 200);
            ctx.globalAlpha = Math.random() > 0.9 ? 0.8 : 0.3;
            ctx.shadowBlur = Math.random() > 0.8 ? 5 : 0;
            ctx.shadowColor = '#fff';
            ctx.fillRect(cx, cy, (i%5===0?4:2), (i%5===0?4:2));
        }
        ctx.globalAlpha = 1.0;
        ctx.shadowBlur = 0;
    }
    ctx.restore();
}

function drawPlayer(x, y, dir, moving) {
    ctx.save();
    ctx.translate(x + 17, y + 30); 
    let bounce = moving ? Math.sin(Date.now() / 100) * 3 : 0;
    ctx.translate(0, bounce);
    ctx.scale(dir, 1);
    ctx.drawImage(sprites['astro'], -40, -40);
    ctx.restore();
    if (player.phrase) {
        drawSpeechBubble(x + 20, y - 15, player.phrase);
    }
}

function drawEnemy(e) {
    if (e.type === 'boss_dr_sexo') {
        drawDrSexo(e);
        return;
    }
    ctx.save();
    ctx.translate(e.x + 30, e.y + 30);
    let dir = player.x > e.x ? 1 : -1;
    let bounce = (e.type === 'mosquito') ? Math.sin(Date.now()/150)*5 : Math.sin(Date.now()/100)*2;
    ctx.translate(0, bounce);
    ctx.scale(dir, 1);
    let spriteName = e.type === 'robot' ? 'robot' : 'mosquito';
    ctx.drawImage(sprites[spriteName], -40, -40);
    ctx.restore();
}

function drawDrSexo(e) {
    ctx.save();
    ctx.translate(e.x + 50, e.y + 50); 
    
    if (e.state === 'destroyed') {
        let elapsed = Date.now() - e.deathTimer || 0; 
        
        ctx.fillStyle = '#1e293b'; ctx.fillRect(-30, 25, 60, 10); 
        ctx.fillStyle = '#475569'; ctx.fillRect(-20, 10, 40, 15);
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-15, 0, 30, 20);
        
        ctx.fillStyle = (Math.floor(Date.now()/100)%2===0) ? '#ef4444' : '#facc15'; 
        ctx.fillRect(-10, -10, 15, 15); 
        ctx.fillRect(15, 15, 8, 8); 
        
        let cinematicElapsed = Date.now() - cinematicStartTime;
        drawSpeechBubble(0, -20, "no torcion testicular!!", true, cinematicElapsed);
        ctx.restore();
        return;
    }

    let dir = player.x > e.x ? 1 : -1;
    let bounce = Math.sin(Date.now() / 100) * 6; 
    ctx.translate(0, bounce);
    ctx.scale(dir, 1);

    ctx.drawImage(sprites['boss'], -60, -60);

    ctx.restore(); 
    
    if (e.state === 'chasing' && e.currentPhrase) {
        drawSpeechBubble(e.x + 50, e.y - 15, e.currentPhrase);
    }
}

function drawCoin(x, y) {
    ctx.save(); ctx.translate(x + 10, y + 10);
    let float = Math.sin(Date.now() / 200) * 5; ctx.translate(0, float);
    let rot = Date.now() / 500; ctx.rotate(rot);
    ctx.fillStyle = '#d946ef'; ctx.shadowBlur = 15; ctx.shadowColor = '#c084fc';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(10, 0); ctx.lineTo(0, 10); ctx.lineTo(-10, 0); ctx.fill();
    ctx.fillStyle = '#fdf4ff'; ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(5, 0); ctx.lineTo(0, 5); ctx.lineTo(-5, 0); ctx.fill();
    ctx.restore();
}

function drawCakeSlice(x, y) {
    ctx.save(); ctx.translate(x, y + Math.sin(Date.now()/200)*4);
    ctx.fillStyle = '#fde047'; ctx.fillRect(0, 20, 40, 30);
    ctx.fillStyle = '#fef08a'; ctx.fillRect(5, 25, 30, 20);
    ctx.fillStyle = '#ec4899'; ctx.fillRect(-5, 10, 50, 15);
    ctx.fillStyle = '#f472b6'; ctx.fillRect(0, 12, 40, 5);
    ctx.fillStyle = '#be185d'; ctx.fillRect(0, 25, 10, 10); ctx.fillRect(20, 25, 8, 15); ctx.fillRect(35, 25, 5, 8);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(20, 5, 8, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(18, 3, 2, 0, Math.PI*2); ctx.fill();
    ctx.restore();
}

function drawFinalCake(x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#64748b'; ctx.fillRect(-20, 130, 160, 20);
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(-15, 130, 150, 5);
    ctx.fillStyle = '#475569'; ctx.fillRect(50, 150, 20, 10);

    ctx.fillStyle = '#eab308'; ctx.fillRect(0, 80, 120, 50);
    ctx.fillStyle = '#fef08a'; ctx.fillRect(5, 85, 110, 10);
    ctx.fillStyle = '#be185d'; ctx.fillRect(-5, 70, 130, 20); 
    ctx.fillStyle = '#ec4899'; ctx.fillRect(-5, 70, 130, 10); 
    
    ctx.fillStyle = '#facc15'; ctx.fillRect(20, 30, 80, 50);
    ctx.fillStyle = '#fef08a'; ctx.fillRect(25, 35, 70, 10);
    ctx.fillStyle = '#86198f'; ctx.fillRect(15, 20, 90, 20);
    ctx.fillStyle = '#d946ef'; ctx.fillRect(15, 20, 90, 10);
    
    ctx.fillStyle = '#fef3c7'; ctx.fillRect(40, -10, 40, 40);
    ctx.fillStyle = '#fffbeb'; ctx.fillRect(45, -5, 30, 10);
    ctx.fillStyle = '#7e22ce'; ctx.fillRect(35, -20, 50, 15);
    ctx.fillStyle = '#a855f7'; ctx.fillRect(35, -20, 50, 8);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(45, -40, 6, 20); ctx.fillRect(69, -40, 6, 20);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(49, -40, 2, 20); ctx.fillRect(73, -40, 2, 20);
    
    ctx.fillStyle = '#ef4444'; 
    let flicker = Math.sin(Date.now()/50)*2;
    ctx.beginPath(); ctx.ellipse(48, -45 + flicker, 4, 8, 0, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(72, -45 - flicker, 4, 8, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#facc15'; 
    ctx.beginPath(); ctx.ellipse(48, -45 + flicker, 2, 4, 0, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(72, -45 - flicker, 2, 4, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.save();
    ctx.scale(globalScale, globalScale);

    drawBackground();

    if(isGameOver && !gameStarted) {
        ctx.restore();
        return;
    }

    if (!activeLevels[currentLevel]) { ctx.restore(); return; }
    const lvl = activeLevels[currentLevel];
    
    ctx.save();
    ctx.translate(-Math.floor(camera.x), 0);

    drawFloor();

    let pat = textures[lvl.texture];
    for (let p of lvl.platforms) {
        ctx.fillStyle = pat; ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(p.x, p.y+p.h-6, p.w, 6);
    }

    let spikePat = textures['spikes'];
    for (let h of lvl.hazards) {
        ctx.fillStyle = spikePat; ctx.fillRect(h.x, h.y, h.w, h.h);
    }

    for(let c of lvl.coins) { if(!c.collected) drawCoin(c.x, c.y); }

    if (lvl.goal.type === 'final_cake') {
        drawFinalCake(lvl.goal.x, lvl.goal.y);
    } else {
        drawCakeSlice(lvl.goal.x, lvl.goal.y);
    }

    for(let e of lvl.enemies) drawEnemy(e);
    
    ctx.fillStyle = '#22c55e';
    ctx.shadowBlur = 10; ctx.shadowColor = '#4ade80';
    for(let proj of projectiles) {
        ctx.fillRect(proj.x, proj.y, proj.w, proj.h);
    }
    ctx.shadowBlur = 0;

    drawParticles();

    if (!isGameOver) {
        let moving = Math.abs(player.vx) > 0.5 && !cinematicMode;
        drawPlayer(player.x, player.y, player.lastDir, moving);
    }

    ctx.restore(); 
    ctx.restore(); 
}

function gameLoop(currentTime) {
    if (!lastTime) lastTime = currentTime;
    let dt = (currentTime - lastTime) / (1000 / 60); 
    lastTime = currentTime;
    
    if (dt > 3) dt = 3;

    update(dt);
    draw();
    
    gameLoopId = requestAnimationFrame(gameLoop);
}

let audioCtx;
let masterGain;
let musicInterval;
let menuMusicInterval;
let oscillators = [];

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.6; // Increased global volume for better audibility
        masterGain.connect(audioCtx.destination);
    }
}

function stopMusic() {
    clearInterval(musicInterval);
    clearInterval(menuMusicInterval);
    menuMusicInterval = null;
    oscillators.forEach(osc => { try { osc.stop(); } catch(e) {} });
    oscillators = [];
}

function playTone(freq, type, duration, vol=0.05) {
    initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    // Smooth ADSR envelope to remove clicking/static
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(vol, audioCtx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    oscillators.push(osc);
    setTimeout(() => {
        const idx = oscillators.indexOf(osc);
        if (idx > -1) oscillators.splice(idx, 1);
        try { osc.stop(); } catch(e) {}
    }, duration * 1000 + 50);
}

function playSweep(freq1, freq2, type, duration, vol=0.1) {
    initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    
    osc.frequency.setValueAtTime(freq1, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq2, audioCtx.currentTime + duration);
    
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(vol, audioCtx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    setTimeout(() => {
        try { osc.stop(); } catch(e) {}
    }, duration * 1000 + 50);
}

function sfxJump() { playSweep(300, 600, 'sine', 0.2, 0.1); }
function sfxCoin() { 
    playTone(900, 'sine', 0.1, 0.1); 
    setTimeout(()=>playTone(1200, 'sine', 0.2, 0.1), 100); 
}
function sfxEnemyShoot() { playSweep(400, 100, 'triangle', 0.15, 0.1); }
function sfxBossTalk() { playSweep(200, 80, 'triangle', 0.3, 0.1); }
function sfxWin() {
    [440, 554, 659, 880].forEach((f, i) => {
        setTimeout(() => playTone(f, 'triangle', 0.3, 0.1), i * 150);
    });
}

function startMenuMusic() {
    initAudio();
    if (audioCtx.state === 'suspended' || menuMusicInterval || gameStarted) return;
    let step = 0;
    const arp = [261.63, 329.63, 392.00, 523.25, 392.00, 329.63];
    menuMusicInterval = setInterval(() => {
        if (gameStarted) { clearInterval(menuMusicInterval); return; }
        playTone(arp[step % arp.length], 'sine', 0.3, 0.08);
        if (step % 2 === 0) playTone(130.81, 'triangle', 0.4, 0.08);
        step++;
    }, 300);
}

// Start menu music on first user interaction (browser policy)
window.addEventListener('click', () => {
    if (!gameStarted && !menuMusicInterval) {
        initAudio();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        startMenuMusic();
    }
}, {once: true});

const melody = [440, 494, 523, 587, 659, 587, 523, 494, 440, 330, 440, 523, 659, 523, 440, 330];
const bass = [220, 220, 220, 220, 196, 196, 196, 196, 174, 174, 174, 174, 164, 164, 164, 164];

function startMusic() {
    initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    clearInterval(musicInterval);
    let step = 0;
    
    musicInterval = setInterval(() => {
        if (!gameStarted || isGameOver || cinematicMode) return;
        
        let m = melody[step % 16];
        let b = bass[step % 16];
        
        if (currentLevel === 2) {
            m *= 1.5; b *= 1.5; 
        }
        
        if (m) playTone(m, 'triangle', 0.1, 0.08);
        if (step % 2 === 0 && b) playTone(b, 'triangle', 0.2, 0.09);
        if (step % 4 === 0) playSweep(150, 40, 'sine', 0.1, 0.15); // Synth kick
        
        step++;
    }, currentLevel === 2 ? 100 : 130);
}

window.winGame = function() {
    isGameOver = true;
    winScreen.classList.remove('hidden');
    hud.classList.add('hidden');
    stopMusic();
    sfxWin();
};

window.startGame = function() {
    applyYOffset();
    startScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    currentLevel = 0;
    isGameOver = false;
    gameStarted = true;
    startMusic();
    initLevel();
};

window.restartGame = function() {
    applyYOffset();
    currentLevel = 0;
    isGameOver = false;
    winScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    startMusic();
    initLevel();
};

// Initial setup
applyYOffset();
gameLoop(performance.now());
