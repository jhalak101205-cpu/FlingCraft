// main.js = Level 1 game entry file.
// It uses the shared game systems, but loads Level 1 tower layout.
import createLevel1 from "./levels/leve1.js";
import { initLevelCompletePopup } from "./logic/popup.js";
import { addScore, getScore, getTargetScore, resetScore, saveScoreToDatabase, updateScoreUI } from "./logic/score.js";


// 1) Pull in only the Matter.js modules we need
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

// 2) Create the physics engine and world
const engine = Engine.create();
const world = engine.world;
engine.gravity.y = 1; // default-like gravity for natural falling

// 3) Create a fullscreen renderer with a dark background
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

// 4) Start the physics runner
const runner = Runner.create();
Runner.run(runner, engine);

// 5) Create a static ground at the bottom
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

// 6) Build a simple Angry Birds style tower on the right side
// Blocks start a little above their final stack height so they settle naturally.
const towerCenterX = window.innerWidth * 0.78;
const baseY = window.innerHeight - 80;
const dropOffsetY = 60;

const woodStyle = {
  friction: 0.6,
  frictionStatic: 0.9,
  restitution: 0.05,
  density: 0.0025,
  render: { fillStyle: "#b5763f" }
};



// 7) Create one bird near the left side
const slingAnchor = { x: 180, y: window.innerHeight - 200 };
const maxDragDistance = 120; // limits excessive stretching
const launchPower = 0.22; // higher value = stronger launch impulse

const bird = Bodies.circle(180, window.innerHeight - 200, 22, {
  density: 0.004,
  friction: 0.01,
  frictionAir: 0.001, // slightly less air drag -> snappier launch
  restitution: 0.4,
  render: { fillStyle: "#e74c3c" }
});

// 8) Create a slingshot (elastic look with visible line)
const sling = Constraint.create({
  pointA: slingAnchor,
  bodyB: bird,
  stiffness: 0.16, // tighter tension for stronger slingshot feel
  damping: 0.03, // slightly less damping to keep spring snap
  render: {
    strokeStyle: "#c39b77",
    lineWidth: 6,
    visible:true
  }
});

// 9) Enable mouse dragging
const mouse = Mouse.create(render.canvas);
const mouseConstraint = MouseConstraint.create(engine, {
  mouse: mouse,
  constraint: {
    stiffness: 0.2,
    render: { visible: false }
  }
});

// Keep mouse visuals in sync with renderer
render.mouse = mouse;

// 10) Cap drag distance to keep pull realistic and controlled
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

    // zero velocity while dragging at limit to avoid jitter
    Body.setVelocity(bird, { x: 0, y: 0 });
  }
});

// 11) Release bird and apply launch speed from pull distance
let birdWasLaunched = false;
Events.on(mouseConstraint, "enddrag", function (event) {
  if (event.body === bird) {
    // Pull vector points from anchor -> bird
    const pullX = bird.position.x - slingAnchor.x;
    const pullY = bird.position.y - slingAnchor.y;

    // Launch should go opposite direction: bird -> anchor
    const launchX = -pullX * launchPower;
    const launchY = -pullY * launchPower;

    // One-time launch velocity gives clear forward momentum
    Body.setVelocity(bird, { x: launchX, y: launchY });

    sling.bodyB = null; // detach bird from slingshot
    birdWasLaunched = true;
  }
});

// 12) Create Level 1 tower from leve1.js
// createLevel1(...) returns an array of Matter bodies.
const towerBlocks = createLevel1(
    towerCenterX,
    baseY,
    dropOffsetY,
    woodStyle
);


// 13) Add everything to world
Composite.add(world, [
    ground,
    ...towerBlocks,
    bird,
    sling,
    mouseConstraint
]);

// 14) Initialize popup UI system (UI-only module)
const popupController = initLevelCompletePopup({
  nextLevelUrl: "/level2"
});

// 14.5) SCORE SYSTEM SETUP
const LEVEL_NUMBER = 1;
resetScore();
const targetScore = getTargetScore(LEVEL_NUMBER);
updateScoreUI(LEVEL_NUMBER);

// Record initial settled positions of blocks so we only score player-caused damage
const initialBlockY = new Map();
setTimeout(() => {
  for (const block of towerBlocks) {
    initialBlockY.set(block.id, block.position.y);
  }
}, 800);

let blocksHit = new Set();
let blocksTipped = new Set();
let blocksFallen = new Set();
let launchTime = 0;

// Award impact points when the bird or fast-moving debris hits tower blocks
Events.on(engine, "collisionStart", function (event) {
  if (!birdWasLaunched || popupShown) return;
  for (const pair of event.pairs) {
    const { bodyA, bodyB } = pair;
    for (const block of towerBlocks) {
      if (bodyA === block || bodyB === block) {
        const other = bodyA === block ? bodyB : bodyA;
        const impactSpeed = Math.max(block.speed || 0, other.speed || 0);
        if (!blocksHit.has(block.id) && (other === bird || impactSpeed > 1.8)) {
          blocksHit.add(block.id);
          addScore(25); // 25 pts for direct/chain impact
        }
      }
    }
  }
});

// 15) GAME WIN/LOSE CONDITIONS
let popupShown = false;

Events.on(engine, "afterUpdate", function () {
    if (!birdWasLaunched || popupShown) {
        return;
    }

    if (!launchTime) {
        launchTime = Date.now();
    }

    // --- STEP 1: Evaluate block displacement, tipping, and falling ---
    let fallenBlocksCount = 0;

    for (const block of towerBlocks) {
        const startY = initialBlockY.get(block.id) ?? block.position.y;
        const droppedDistance = block.position.y - startY;
        const angle = Math.abs(block.angle);
        const isOnGround = block.position.y > window.innerHeight - 135;

        // Tipped or significantly displaced block: +35 pts
        if (!blocksTipped.has(block.id) && (angle > 0.35 || droppedDistance > 25)) {
            blocksTipped.add(block.id);
            addScore(35);
        }

        // Completely knocked down / fallen block: +50 pts
        if (isOnGround || angle > 0.75 || droppedDistance > 55) {
            fallenBlocksCount++;
            if (!blocksFallen.has(block.id)) {
                blocksFallen.add(block.id);
                addScore(50);
            }
        }
    }

    // Majority of blocks knocked down = full stronghold collapse!
    const towerCollapsed = fallenBlocksCount >= Math.ceil(towerBlocks.length * 0.65);

    // --- STEP 2: Check if physics have settled or bird went off-screen ---
    const birdOffScreen =
        bird.position.x > window.innerWidth + 100 ||
        bird.position.x < -100 ||
        bird.position.y > window.innerHeight + 100;

    const allBlocksSettled = towerBlocks.every(b => b.speed < 0.25);
    const birdSettled = (bird.speed < 0.22 && allBlocksSettled) || birdOffScreen;
    const timedOut = Date.now() - launchTime > 6500;

    // --- STEP 3: Decide outcome once collapsed or settled ---
    if (towerCollapsed || (birdSettled && Date.now() - launchTime > 1200) || timedOut) {
        popupShown = true;

        // Award collapse bonus if the stronghold was toppled
        if (towerCollapsed) {
            addScore(350);
        }

        const finalScore = getScore();
        const passed = finalScore >= targetScore && fallenBlocksCount >= 3;

        saveScoreToDatabase(LEVEL_NUMBER, passed);

        setTimeout(function () {
            if (passed) {
                popupController.showWinPopup({
                    score: finalScore,
                    targetScore,
                    isNewHigh: finalScore > targetScore
                });
            } else {
                popupController.showRetryPopup({
                    score: finalScore,
                    targetScore
                });
            }
        }, 900);
    }
});
