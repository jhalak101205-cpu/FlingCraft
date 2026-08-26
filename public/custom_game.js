// custom_game.js
// Runs physics simulation for user-created custom levels with TNT mechanics.

import { initLevelCompletePopup } from "./logic/popup.js";
import { addScore, resetScore, saveScoreToDatabase } from "./logic/score.js";

// 1) Matter.js modules
const Engine = Matter.Engine;
const Render = Matter.Render;
const Runner = Matter.Runner;
const Bodies = Matter.Bodies;
const Body = Matter.Body;
const Composite = Matter.Composite;
const Constraint = Matter.Constraint;
const Mouse = Matter.Mouse;
const MouseConstraint = Matter.MouseConstraint;
const Events = Matter.Events;

// 2) Physics engine
const engine = Engine.create();
const world = engine.world;
engine.gravity.y = 1;

// 3) Fullscreen renderer
const render = Render.create({
  element: document.body,
  engine: engine,
  options: {
    width: window.innerWidth,
    height: window.innerHeight,
    wireframes: false,
    background: "#111111"
  }
});
Render.run(render);

// 4) Physics runner
const runner = Runner.create();
Runner.run(runner, engine);

// 5) Ground
const ground = Bodies.rectangle(
  window.innerWidth / 2,
  window.innerHeight - 30,
  window.innerWidth,
  60,
  {
    isStatic: true,
    render: { fillStyle: "#2d2d2d" }
  }
);

// 6) Physics Styles
const woodStyle = {
  friction: 0.6,
  frictionStatic: 0.9,
  restitution: 0.05,
  density: 0.0025,
  render: { fillStyle: "#b5763f" }
};

const tntStyle = {
  friction: 0.7,
  frictionStatic: 0.9,
  restitution: 0.1,
  density: 0.002,
  render: {
    fillStyle: "#c0392b",
    strokeStyle: "#ffeb3b",
    lineWidth: 3
  }
};

// 7) Slingshot and Bird
const slingAnchor = { x: 180, y: window.innerHeight - 200 };
const maxDragDistance = 120;
const launchPower = 0.22;

const bird = Bodies.circle(180, window.innerHeight - 200, 22, {
  density: 0.004,
  friction: 0.01,
  frictionAir: 0.001,
  restitution: 0.4,
  render: { fillStyle: "#e74c3c" }
});

const sling = Constraint.create({
  pointA: slingAnchor,
  bodyB: bird,
  stiffness: 0.16,
  damping: 0.03,
  render: {
    strokeStyle: "#c39b77",
    lineWidth: 6,
    visible: true
  }
});

// 8) Mouse dragging
const mouse = Mouse.create(render.canvas);
const mouseConstraint = MouseConstraint.create(engine, {
  mouse: mouse,
  constraint: {
    stiffness: 0.2,
    render: { visible: false }
  }
});
render.mouse = mouse;

Events.on(engine, "beforeUpdate", function () {
  if (sling.bodyB !== bird || mouseConstraint.body !== bird) {
    return;
  }
  const dx = bird.position.x - slingAnchor.x;
  const dy = bird.position.y - slingAnchor.y;
  const distance = Math.sqrt(dx * dx + dy * dy);

  if (distance > maxDragDistance) {
    const scale = maxDragDistance / distance;
    Body.setPosition(bird, {
      x: slingAnchor.x + dx * scale,
      y: slingAnchor.y + dy * scale
    });
    Body.setVelocity(bird, { x: 0, y: 0 });
  }
});

let birdWasLaunched = false;
Events.on(mouseConstraint, "enddrag", function (event) {
  if (event.body === bird) {
    const pullX = bird.position.x - slingAnchor.x;
    const pullY = bird.position.y - slingAnchor.y;
    const launchX = -pullX * launchPower;
    const launchY = -pullY * launchPower;

    Body.setVelocity(bird, { x: launchX, y: launchY });
    sling.bodyB = null;
    birdWasLaunched = true;
  }
});

// 9) Load Custom Placed Blocks
let customData = [];
try {
  const dataEl = document.getElementById("custom-blocks-data");
  if (dataEl && dataEl.textContent) {
    customData = JSON.parse(dataEl.textContent);
  }
} catch (e) {
  console.error("Failed to parse custom blocks:", e);
}

const customBodies = [];
const tntBodies = new Set();

// Coordinate mapping from builder canvas to full screen physics world
// Builder canvas was ~800px wide, building zone around center-right
const towerTargetCenterX = window.innerWidth * 0.72;
const groundY = window.innerHeight - 60;

if (Array.isArray(customData) && customData.length > 0) {
  // Find bounding box in relative coordinates to center properly
  let avgRelX = customData.reduce((acc, b) => acc + (b.relX || 0.5), 0) / customData.length;

  customData.forEach(b => {
    // Offset X relative to average center
    const posX = towerTargetCenterX + ((b.relX || 0.5) - avgRelX) * 450;
    // Offset Y upward from ground
    const posY = groundY - ((b.relY || 0) * 320) - (b.height / 2) - 10;

    let body;
    if (b.type === "tnt") {
      body = Bodies.rectangle(posX, posY, b.width || 45, b.height || 45, {
        ...tntStyle,
        label: "TNT"
      });
      tntBodies.add(body);
    } else {
      body = Bodies.rectangle(posX, posY, b.width || 40, b.height || 20, {
        ...woodStyle,
        label: "WOOD"
      });
    }
    customBodies.push(body);
  });
} else {
  // Fallback if empty: spawn a simple starter wood + TNT tower
  const b1 = Bodies.rectangle(towerTargetCenterX - 40, groundY - 50, 20, 90, woodStyle);
  const b2 = Bodies.rectangle(towerTargetCenterX + 40, groundY - 50, 20, 90, woodStyle);
  const tnt = Bodies.rectangle(towerTargetCenterX, groundY - 30, 45, 45, { ...tntStyle, label: "TNT" });
  const b3 = Bodies.rectangle(towerTargetCenterX, groundY - 110, 120, 20, woodStyle);
  customBodies.push(b1, b2, tnt, b3);
  tntBodies.add(tnt);
}

// 10) Add all bodies to physics world
Composite.add(world, [
  ground,
  ...customBodies,
  bird,
  sling,
  mouseConstraint
]);

// 11) TNT EXPLOSION SYSTEM
const explodedTNTs = new Set();

function explodeTNT(tntBody) {
  if (explodedTNTs.has(tntBody)) return;
  explodedTNTs.add(tntBody);

  const tntPos = tntBody.position;
  const blastRadius = 280;
  const blastPower = 0.18;

  // Add explosion bonus points!
  addScore(250);

  // Apply radial blast force to all surrounding bodies
  const allBodies = Composite.allBodies(world);
  allBodies.forEach(b => {
    if (b === ground || b === tntBody) return;

    const dx = b.position.x - tntPos.x;
    const dy = b.position.y - tntPos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < blastRadius && dist > 1) {
      // Force falls off with distance
      const forceMag = blastPower * (1 - dist / blastRadius) / (b.mass || 1);
      const forceVector = {
        x: (dx / dist) * forceMag * (b.mass || 1),
        y: ((dy / dist) - 0.4) * forceMag * (b.mass || 1) // slight upward blast lift
      };
      Body.applyForce(b, b.position, forceVector);

      // Chain reaction if another TNT is caught in blast!
      if (tntBodies.has(b) && !explodedTNTs.has(b) && dist < blastRadius * 0.8) {
        setTimeout(() => explodeTNT(b), 120);
      }
    }
  });

  // Visual blast particles via custom render event
  spawnExplosionParticles(tntPos.x, tntPos.y);

  // Remove TNT from world
  setTimeout(() => {
    Composite.remove(world, tntBody);
  }, 50);
}

// Collision listener for TNT impacts
Events.on(engine, "collisionStart", function (event) {
  const pairs = event.pairs;
  for (let i = 0; i < pairs.length; i++) {
    const { bodyA, bodyB } = pairs[i];

    if (tntBodies.has(bodyA) || tntBodies.has(bodyB)) {
      const tnt = tntBodies.has(bodyA) ? bodyA : bodyB;
      const other = tnt === bodyA ? bodyB : bodyA;

      // Explode if hit by bird or high-speed collision
      if (other === bird || other.speed > 1.5 || tnt.speed > 1.5) {
        explodeTNT(tnt);
      }
    }
  }
});

// Custom TNT Text & Particle Rendering
const explosionParticles = [];

function spawnExplosionParticles(x, y) {
  for (let i = 0; i < 24; i++) {
    const angle = (Math.PI * 2 * i) / 24;
    const speed = 4 + Math.random() * 8;
    explosionParticles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      size: 6 + Math.random() * 8,
      color: Math.random() > 0.5 ? "#ffeb3b" : (Math.random() > 0.5 ? "#ff5722" : "#ffffff"),
      alpha: 1,
      life: 30
    });
  }
}

Events.on(render, "afterRender", function () {
  const ctx = render.context;

  // Render "TNT" text on active TNT crates
  tntBodies.forEach(tnt => {
    if (!explodedTNTs.has(tnt) && tnt.position) {
      ctx.save();
      ctx.translate(tnt.position.x, tnt.position.y);
      ctx.rotate(tnt.angle);
      ctx.font = "bold 13px 'Alfa Slab One', cursive";
      ctx.fillStyle = "#ffeb3b";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TNT", 0, 0);
      ctx.restore();
    }
  });

  // Render explosion shockwave particles
  for (let i = explosionParticles.length - 1; i >= 0; i--) {
    const p = explosionParticles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.2; // gravity
    p.alpha -= 1 / p.life;

    if (p.alpha <= 0) {
      explosionParticles.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
});

// 12) Popup Controller & Win Condition
const popupController = initLevelCompletePopup({
  nextLevelUrl: "/builder"
});
resetScore();

let fallenBlocks = new Set();
let victoryTriggered = false;

Events.on(engine, "afterUpdate", function () {
  if (!birdWasLaunched || victoryTriggered) return;

  // Check fallen blocks
  let fallenCount = 0;
  customBodies.forEach(block => {
    if (block.position && block.position.y > window.innerHeight - 120) {
      fallenCount++;
      if (!fallenBlocks.has(block.id)) {
        fallenBlocks.add(block.id);
        addScore(20);
      }
    }
  });

  const allFallen = fallenCount >= Math.max(1, customBodies.length - 1);
  const birdStill = bird.speed < 0.25;

  if (allFallen || (birdStill && fallenCount > 0)) {
    victoryTriggered = true;
    addScore(500);
    saveScoreToDatabase(1);

    setTimeout(() => {
      popupController.showWinPopup();
    }, 1000);
  }
});
