// main2.js
// This is the Level 2 game entry file.
//
// Why separate file?
// - Level 1 and Level 2 share the same game systems (bird, sling, physics, popup, collapse).
// - But each level can load a DIFFERENT tower generator.
// - Keeping one main file per level is beginner-friendly and easy to scale.

import createLevel2 from "./levels/level2.js";
import checkCollapse from "./logic/collapse.js";
import { initLevelCompletePopup } from "./logic/popup.js";
import { addScore, resetScore, saveScoreToDatabase } from "./logic/score.js";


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

// 12) Create Level 2 tower from level2.js
// createLevel2(...) returns an array of Matter bodies (tower blocks).
const towerBlocks = createLevel2(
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
  nextLevelUrl: "/comingsoon" // Level 3 is under construction!
});

// 14.5) SCORE SYSTEM SETUP
resetScore();

// Unique Set to avoid double-counting points
let blocksThatFell = new Set();

// 15) GAME WIN/LOSE CONDITIONS
let popupShown = false; // Flag to ensure we only trigger the popup once.

Events.on(engine, "afterUpdate", function () {
    // A. Don't do anything until the player actually launches the bird.
    if (!birdWasLaunched || popupShown) {
        return;
    }

    // B. Check if blocks have fallen
    let fallenCount = 0;
    for (let block of towerBlocks) {
        if (block.position.y > window.innerHeight - 120) {
            fallenCount++;

            // Every block you destroy adds 10 points!
            if (!blocksThatFell.has(block.id)) {
                blocksThatFell.add(block.id);
                addScore(10);
            }
        }
    }

    // Check if the total fallen count is enough for a WIN
    const towerCollapsed = fallenCount >= towerBlocks.length - 2;

    // C. Check if the bird has come to a stop.
    const birdStopped = bird.speed < 0.2;

    // --- DECISION TIME ---

    // [WIN]: If the tower collapses, show the victory screen!
    if (towerCollapsed) {
        popupShown = true;

        // LEVEL 2 BONUS: 500 points for a successful siege!
        addScore(500);
        saveScoreToDatabase(2); // Record Level 2 completion!

        setTimeout(function () {
            popupController.showWinPopup();
        }, 1000);
        return;
    }

    // Treat the bird stopping as completion as well!
    if (birdStopped && !towerCollapsed) {
        popupShown = true;
        saveScoreToDatabase(2); // Save current score to database
        setTimeout(function () {
            popupController.showWinPopup(); // Show completion popup
        }, 1000);
    }
});
