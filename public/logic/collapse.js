// collapse.js
// This file ONLY detects whether a tower is considered collapsed.
// It does not know anything about popup UI.

function checkCollapse(engine, towerBlocks) {
  if (!towerBlocks || towerBlocks.length === 0) {
    return false;
  }

  let fallenBlocks = 0;
  // Some Matter.js setups do not define world.bounds.
  // Use viewport height as a safe fallback for collapse checks.
  const groundY = engine?.world?.bounds?.max?.y ?? window.innerHeight;

  for (const block of towerBlocks) {
    const angle = Math.abs(block.angle);
    const speed = block.speed;
    const isLowOnScreen = block.position.y > groundY - 170;

    // Consider a block "fallen" if:
    // - it has tipped a lot, OR
    // - it has dropped low near ground,
    // and it is moving slowly (settled after collapse).
    if ((angle > 0.75 || isLowOnScreen) && speed < 0.35) {
      fallenBlocks += 1;
    }
  }

  // Level is complete when most tower blocks have fallen/settled.
  const requiredFallenBlocks = Math.ceil(towerBlocks.length * 0.7);
  return fallenBlocks >= requiredFallenBlocks;
}

export default checkCollapse;
