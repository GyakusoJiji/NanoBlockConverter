/**
 * Physical constants for genuine Kawada NanoBlock bricks.
 * Horizontal stud pitch is 4.0 mm, while vertical brick body height (stacking pitch)
 * is 3.2 mm (making the aspect ratio 5:4 horizontal:vertical, plus 1.8 mm top stud = 5.0 mm total).
 */
export const STUD_PITCH_MM = 4.0;
export const LAYER_HEIGHT_MM = 3.2;
export const STUD_DIAMETER_MM = 2.4;
export const STUD_HEIGHT_MM = 1.8;
export const TOTAL_BRICK_HEIGHT_MM = LAYER_HEIGHT_MM + STUD_HEIGHT_MM; // 5.0 mm
export const BRICK_CLEARANCE_MM = 0.14; // Inset per side for crisp visual seam lines
export const STUD_RADIAL_SEGMENTS = 16;
export const ROUND_RADIAL_SEGMENTS = 24;

export const MAX_GRID_STUDS = 48;
export const DEFAULT_TARGET_STUDS = 18;
