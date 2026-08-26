const Bodies = Matter.Bodies;

function createLevel2(towerCenterX, baseY, dropOffsetY, woodStyle) {

    const towerBlocks = [

        // =========================
        // LEFT SUPPORT SECTION
        // =========================

        Bodies.rectangle(
            towerCenterX - 120,
            baseY - dropOffsetY,
            20,
            100,
            woodStyle
        ),

        Bodies.rectangle(
            towerCenterX - 60,
            baseY - dropOffsetY,
            20,
            100,
            woodStyle
        ),

        // Left top connector
        Bodies.rectangle(
            towerCenterX - 90,
            baseY - 60 - dropOffsetY,
            120,
            20,
            woodStyle
        ),

        // =========================
        // CENTER SUPPORT SECTION
        // =========================

        Bodies.rectangle(
            towerCenterX - 20,
            baseY - dropOffsetY,
            20,
            120,
            woodStyle
        ),

        Bodies.rectangle(
            towerCenterX + 40,
            baseY - dropOffsetY,
            20,
            120,
            woodStyle
        ),

        // Center connector
        Bodies.rectangle(
            towerCenterX + 10,
            baseY - 75 - dropOffsetY,
            140,
            20,
            woodStyle
        ),

        // =========================
        // RIGHT SUPPORT SECTION
        // =========================

        Bodies.rectangle(
            towerCenterX + 100,
            baseY - dropOffsetY,
            20,
            100,
            woodStyle
        ),

        Bodies.rectangle(
            towerCenterX + 160,
            baseY - dropOffsetY,
            20,
            100,
            woodStyle
        ),

        // Right connector
        Bodies.rectangle(
            towerCenterX + 130,
            baseY - 60 - dropOffsetY,
            120,
            20,
            woodStyle
        ),

        // =========================
        // SECOND FLOOR
        // =========================

        // Left second supports
        Bodies.rectangle(
            towerCenterX - 90,
            baseY - 150 - dropOffsetY,
            20,
            90,
            woodStyle
        ),

        Bodies.rectangle(
            towerCenterX - 30,
            baseY - 150 - dropOffsetY,
            20,
            90,
            woodStyle
        ),

        // Center second supports
        Bodies.rectangle(
            towerCenterX + 30,
            baseY - 170 - dropOffsetY,
            20,
            90,
            woodStyle
        ),

        Bodies.rectangle(
            towerCenterX + 90,
            baseY - 170 - dropOffsetY,
            20,
            90,
            woodStyle
        ),

        // Second floor connector
        Bodies.rectangle(
            towerCenterX,
            baseY - 225 - dropOffsetY,
            260,
            20,
            woodStyle
        ),

        // =========================
        // TOP SECTION
        // =========================

        Bodies.rectangle(
            towerCenterX - 40,
            baseY - 300 - dropOffsetY,
            20,
            80,
            woodStyle
        ),

        Bodies.rectangle(
            towerCenterX + 40,
            baseY - 300 - dropOffsetY,
            20,
            80,
            woodStyle
        ),

        // Final top plank
        Bodies.rectangle(
            towerCenterX,
            baseY - 355 - dropOffsetY,
            140,
            18,
            woodStyle
        )
    ];

    return towerBlocks;
}

export default createLevel2;