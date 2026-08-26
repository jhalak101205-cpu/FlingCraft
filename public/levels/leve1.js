const Bodies = Matter.Bodies;

function createLevel1(towerCenterX, baseY, dropOffsetY, woodStyle) {

const towerBlocks = [
    // Bottom layer (mostly vertical supports)
    Bodies.rectangle(towerCenterX - 55, baseY - dropOffsetY, 20, 90, woodStyle),
    Bodies.rectangle(towerCenterX - 10, baseY - dropOffsetY + 4, 20, 90, woodStyle),
    Bodies.rectangle(towerCenterX + 35, baseY - dropOffsetY - 3, 20, 90, woodStyle),
  
    // First horizontal connector
    Bodies.rectangle(towerCenterX - 10, baseY - 58 - dropOffsetY, 130, 20, woodStyle),
  
    // Middle layer (slight spacing differences make it less stable)
    Bodies.rectangle(towerCenterX - 50, baseY - 120 - dropOffsetY, 20, 90, woodStyle),
    Bodies.rectangle(towerCenterX - 2, baseY - 124 - dropOffsetY, 20, 90, woodStyle),
    Bodies.rectangle(towerCenterX + 46, baseY - 118 - dropOffsetY, 20, 90, woodStyle),
  
    // Second horizontal connector
    Bodies.rectangle(towerCenterX + 4, baseY - 180 - dropOffsetY, 140, 20, woodStyle),
  
    // Top layer (narrower and slightly offset for realistic wobble)
    Bodies.rectangle(towerCenterX - 26, baseY - 240 - dropOffsetY, 20, 85, woodStyle),
    Bodies.rectangle(towerCenterX + 22, baseY - 236 - dropOffsetY, 20, 85, woodStyle),
    Bodies.rectangle(towerCenterX + 2, baseY - 292 - dropOffsetY, 95, 18, woodStyle)
  ];

  return towerBlocks;
}
//   module.exports = createLevel1;
export default createLevel1;
