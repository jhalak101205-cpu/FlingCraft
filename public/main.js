// main.js = Level 1 game entry file.
// It uses the shared game systems, but loads Level 1 tower layout.
import createLevel1 from "./levels/leve1.js";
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
resetScore();

// We use a "Set" to keep track of blocks that already fell so we don't count them twice!
let blocksThatFell = new Set();

// 15) GAME WIN/LOSE CONDITIONS
// This logic runs every single "frame" to check what is happening in the game.

let popupShown = false; // Prevents the popup from showing multiple times

Events.on(engine, "afterUpdate", function () {

    // Condition A: If the player hasn't shot yet, or the popup is already visible, do nothing.
    if (!birdWasLaunched || popupShown) {
        return;
    }

    // --- STEP 1: Check if blocks are falling ---
    let fallenBlocksCount = 0;
    
    for (let block of towerBlocks) {
        // We consider a block "fallen" if its Y position is near column bottom
        if (block.position.y > window.innerHeight - 120) {
            fallenBlocksCount++;

            // NEW FEATURE: Only add points if we haven't counted this block yet!
            if (!blocksThatFell.has(block.id)) {
                blocksThatFell.add(block.id);
                addScore(10); // Gain 10 points for every block you knock down!
            }
        }
    }

    // Almost all blocks fell down = the tower collapsed!
    const towerCollapsed = fallenBlocksCount >= towerBlocks.length - 2;

    // --- STEP 2: Check if the bird has stopped moving ---
    const birdIsStill = bird.speed < 0.2;

    // --- STEP 3: Decide which popup to show ---

    // CASE 1: VICTORY! The tower collapsed.
    if (towerCollapsed) {
        popupShown = true; 
        
        // WIN BONUS: Give the player 500 extra points for total destruction!
        addScore(500);
        saveScoreToDatabase(1); // Record Level 1 completion!

        setTimeout(function () {
            popupController.showWinPopup();
        }, 1000);
        return;
    }

    // CASE 2: The bird stopped but the tower is standing (Treat as completion now!)
    if (birdIsStill && !towerCollapsed) {
        popupShown = true;
        saveScoreToDatabase(1); // Save current score to database
        setTimeout(function () {
            popupController.showWinPopup(); // Show completion popup with next level option
        }, 1000);
    }
});
