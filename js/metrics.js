/**
 * Facial Analysis & Feature Scoring Metrics Engine
 * Client-side 3D Landmark Geometry Calculations
 */

import { LANDMARK_INDICES } from './landmarks.js';

const GOLDEN_RATIO = 1.61803398875;

/**
 * 2D Euclidean Distance
 */
function distance2D(p1, p2) {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Perpendicular distance of point P from a line passing through LineA and LineB
 */
function perpendicularDistance(p, lineA, lineB) {
  const num = Math.abs((lineB.y - lineA.y) * p.x - (lineB.x - lineA.x) * p.y + lineB.x * lineA.y - lineB.y * lineA.x);
  const den = Math.hypot(lineB.y - lineA.y, lineB.x - lineA.x);
  return den === 0 ? 0 : num / den;
}

/**
 * Calculate angle in degrees between three points (A -> B -> C) centered at B
 */
function calculateAngle(a, b, c) {
  const ab = { x: a.x - b.x, y: a.y - b.y };
  const cb = { x: c.x - b.x, y: c.y - b.y };
  
  const dot = ab.x * cb.x + ab.y * cb.y;
  const magAB = Math.hypot(ab.x, ab.y);
  const magCB = Math.hypot(cb.x, cb.y);

  if (magAB * magCB === 0) return 0;
  
  const cosTheta = Math.max(-1, Math.min(1, dot / (magAB * magCB)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

/**
 * Normalizes landmark points to compensate for head roll tilt
 */
function getNormalizedLandmarks(landmarks, width, height) {
  // Convert relative coordinates [0..1] to pixel coordinates if needed
  return landmarks.map(pt => ({
    x: pt.x * width,
    y: pt.y * height,
    z: pt.z ? pt.z * width : 0
  }));
}

/**
 * Main Analysis Entry Point
 * @param {Array} rawLandmarks - Array of 468 objects {x, y, z}
 * @param {number} width - Canvas/Video width
 * @param {number} height - Canvas/Video height
 */
export function analyzeFacialLandmarks(rawLandmarks, width = 640, height = 480) {
  if (!rawLandmarks || rawLandmarks.length < 468) {
    return null;
  }

  const pts = getNormalizedLandmarks(rawLandmarks, width, height);

  // Key reference points
  const hairline = pts[LANDMARK_INDICES.hairline];
  const glabella = pts[LANDMARK_INDICES.glabella];
  const noseTip = pts[LANDMARK_INDICES.noseTip];
  const subnasale = pts[LANDMARK_INDICES.subnasale];
  const chin = pts[LANDMARK_INDICES.chin];
  
  const cheekLeft = pts[LANDMARK_INDICES.cheekLeft];
  const cheekRight = pts[LANDMARK_INDICES.cheekRight];
  
  const jawLeft = pts[LANDMARK_INDICES.jawLeft];
  const jawRight = pts[LANDMARK_INDICES.jawRight];
  
  const foreheadLeft = pts[LANDMARK_INDICES.foreheadLeft];
  const foreheadRight = pts[LANDMARK_INDICES.foreheadRight];

  // -------------------------------------------------------------
  // 1. SYMMETRY ANALYSIS
  // -------------------------------------------------------------
  const centralAxisStart = hairline;
  const centralAxisEnd = chin;
  
  let totalSymmetryDiffRatio = 0;
  const symmetryPairsDetails = [];

  LANDMARK_INDICES.symmetricPairs.forEach(pair => {
    const leftPt = pts[pair.left];
    const rightPt = pts[pair.right];
    
    const distLeft = perpendicularDistance(leftPt, centralAxisStart, centralAxisEnd);
    const distRight = perpendicularDistance(rightPt, centralAxisStart, centralAxisEnd);
    
    const avgDist = (distLeft + distRight) / 2;
    const diff = Math.abs(distLeft - distRight);
    const relativeDiff = avgDist > 0 ? diff / avgDist : 0;
    
    totalSymmetryDiffRatio += relativeDiff;
    
    const pairScore = Math.max(0, Math.min(100, Math.round(100 * (1 - relativeDiff * 1.5))));
    symmetryPairsDetails.push({
      feature: pair.name,
      score: pairScore,
      leftDist: distLeft.toFixed(1),
      rightDist: distRight.toFixed(1)
    });
  });

  const avgSymmetryDiffRatio = totalSymmetryDiffRatio / LANDMARK_INDICES.symmetricPairs.length;
  // Convert variance to percentage symmetry (100% = perfect symmetry)
  const symmetryScore = Math.max(50, Math.min(99.8, Math.round(100 * (1 - avgSymmetryDiffRatio * 1.2) * 10) / 10));

  // -------------------------------------------------------------
  // 2. FACIAL RATIOS & GOLDEN RATIO ALIGNMENT
  // -------------------------------------------------------------
  const totalFaceLength = distance2D(hairline, chin);
  const faceWidthCheek = distance2D(cheekLeft, cheekRight);
  const foreheadWidth = distance2D(foreheadLeft, foreheadRight);
  const jawWidth = distance2D(jawLeft, jawRight);

  // Length to Width Ratio (Ideal ~1.618)
  const lengthToWidthRatio = faceWidthCheek > 0 ? totalFaceLength / faceWidthCheek : 1.4;
  const goldenRatioLengthDiff = Math.abs(lengthToWidthRatio - GOLDEN_RATIO) / GOLDEN_RATIO;
  const lengthRatioScore = Math.max(60, Math.min(100, Math.round(100 * (1 - goldenRatioLengthDiff * 0.8))));

  // Rule of Thirds
  const upperThird = distance2D(hairline, glabella);
  const middleThird = distance2D(glabella, subnasale);
  const lowerThird = distance2D(subnasale, chin);
  const totalThirds = upperThird + middleThird + lowerThird;

  const upperPct = totalThirds > 0 ? (upperThird / totalThirds) * 100 : 33.3;
  const middlePct = totalThirds > 0 ? (middleThird / totalThirds) * 100 : 33.3;
  const lowerPct = totalThirds > 0 ? (lowerThird / totalThirds) * 100 : 33.3;

  // Thirds variance from ideal 33.33% each
  const thirdsVariance = (Math.abs(upperPct - 33.33) + Math.abs(middlePct - 33.33) + Math.abs(lowerPct - 33.33)) / 3;
  const thirdsHarmonyScore = Math.max(55, Math.min(100, Math.round(100 - thirdsVariance * 2.2)));

  // Rule of Fifths (Eye Width vs Inter-ocular vs Face Width)
  const leftEyeWidth = distance2D(pts[LANDMARK_INDICES.leftEye.outer], pts[LANDMARK_INDICES.leftEye.inner]);
  const rightEyeWidth = distance2D(pts[LANDMARK_INDICES.rightEye.outer], pts[LANDMARK_INDICES.rightEye.inner]);
  const interocularDist = distance2D(pts[LANDMARK_INDICES.leftEye.inner], pts[LANDMARK_INDICES.rightEye.inner]);
  
  const avgEyeWidth = (leftEyeWidth + rightEyeWidth) / 2;
  const idealFifthWidth = faceWidthCheek / 5;
  const eyeFifthVariance = Math.abs(avgEyeWidth - idealFifthWidth) / idealFifthWidth;
  const ruleOfFifthsScore = Math.max(60, Math.min(100, Math.round(100 * (1 - eyeFifthVariance * 0.7))));

  // Mouth to Nose Width Ratio (Ideal ~1.618)
  const mouthWidth = distance2D(pts[LANDMARK_INDICES.mouthLeft], pts[LANDMARK_INDICES.mouthRight]);
  const noseWidth = distance2D(pts[LANDMARK_INDICES.noseLeftWing], pts[LANDMARK_INDICES.noseRightWing]);
  const mouthToNoseRatio = noseWidth > 0 ? mouthWidth / noseWidth : GOLDEN_RATIO;
  const mouthNoseGoldenDiff = Math.abs(mouthToNoseRatio - GOLDEN_RATIO) / GOLDEN_RATIO;
  const mouthNoseScore = Math.max(60, Math.min(100, Math.round(100 * (1 - mouthNoseGoldenDiff * 0.7))));

  // Combined Golden Ratio Alignment Score
  const goldenRatioScore = Math.round(
    lengthRatioScore * 0.4 + thirdsHarmonyScore * 0.3 + ruleOfFifthsScore * 0.15 + mouthNoseScore * 0.15
  );

  // -------------------------------------------------------------
  // 3. FACE SHAPE CLASSIFICATION
  // -------------------------------------------------------------
  const shapeResult = classifyFaceShape({
    lengthToWidthRatio,
    foreheadWidth,
    cheekWidth: faceWidthCheek,
    jawWidth,
    totalLength: totalFaceLength,
    pts
  });

  // -------------------------------------------------------------
  // 4. CURVE & ANGULARITY INDEX
  // -------------------------------------------------------------
  const leftGonialAngle = calculateAngle(cheekLeft, jawLeft, chin);
  const rightGonialAngle = calculateAngle(cheekRight, jawRight, chin);
  const avgGonialAngle = (leftGonialAngle + rightGonialAngle) / 2;

  // Angularity vs Curved Classification
  // Sharp jawline angle (approx 100° - 118°) = High Chiseled Index
  // Soft round jawline angle (approx 125° - 145°) = Curved / Soft Index
  let chiseledScore = 70;
  if (avgGonialAngle > 0) {
    chiseledScore = Math.max(40, Math.min(98, Math.round(100 - (avgGonialAngle - 100) * 1.4)));
  }
  const contourType = chiseledScore >= 75 ? 'Chiseled / Angular' : chiseledScore >= 60 ? 'Harmoniously Sculpted' : 'Soft / Softly Curved';

  // -------------------------------------------------------------
  // 5. OVERALL HARMONY RATING
  // -------------------------------------------------------------
  const overallHarmonyScore = Math.round(
    symmetryScore * 0.38 + goldenRatioScore * 0.37 + thirdsHarmonyScore * 0.25
  );

  // -------------------------------------------------------------
  // 6. PERSONALIZED RECOMMENDATIONS
  // -------------------------------------------------------------
  const recommendations = getPersonalizedRecommendations(shapeResult.shape, chiseledScore);

  return {
    overallHarmonyScore: Math.min(99, Math.max(65, overallHarmonyScore)),
    faceShape: shapeResult.shape,
    faceShapeDesc: shapeResult.description,
    faceShapeIcon: shapeResult.icon,
    
    metrics: {
      symmetryScore,
      goldenRatioScore,
      thirdsHarmonyScore,
      chiseledScore,
      ruleOfFifthsScore
    },

    ratios: {
      lengthToWidthRatio: lengthToWidthRatio.toFixed(2),
      lengthRatioScore,
      upperThirdPct: upperPct.toFixed(1),
      middleThirdPct: middlePct.toFixed(1),
      lowerThirdPct: lowerPct.toFixed(1),
      mouthToNoseRatio: mouthToNoseRatio.toFixed(2),
      gonialAngleDeg: avgGonialAngle.toFixed(1),
      foreheadVsCheekVsJaw: `${Math.round(foreheadWidth)}px / ${Math.round(faceWidthCheek)}px / ${Math.round(jawWidth)}px`
    },

    contour: {
      type: contourType,
      jawlineAngle: `${avgGonialAngle.toFixed(1)}°`,
      definition: chiseledScore >= 75 ? 'High definition jawline with sharp structural angles' : 'Smooth, soft transition with gentle curves'
    },

    symmetryBreakdown: symmetryPairsDetails,
    recommendations
  };
}

/**
 * Categorize Face Shape by comparing key dimensions
 */
function classifyFaceShape({ lengthToWidthRatio, foreheadWidth, cheekWidth, jawWidth, totalLength, pts }) {
  const foreheadToCheek = foreheadWidth / cheekWidth;
  const jawToCheek = jawWidth / cheekWidth;

  // Oval: Length/Width ~ 1.35-1.5, Cheek > Forehead > Jaw
  if (lengthToWidthRatio >= 1.35 && lengthToWidthRatio <= 1.55 && foreheadToCheek >= 0.82 && jawToCheek < 0.85) {
    return {
      shape: 'Oval',
      description: 'Ideal structural proportion with a gently tapered jawline and slightly wider cheekbones.',
      icon: 'sparkles'
    };
  }

  // Heart: Forehead significantly wider than jaw, tapered narrow chin
  if (foreheadToCheek >= 0.90 && jawToCheek < 0.78) {
    return {
      shape: 'Heart',
      description: 'Striking width across the forehead and cheekbones tapering elegantly down to a delicate chin.',
      icon: 'heart'
    };
  }

  // Square: Length/Width ~ 1.1-1.3, Forehead ~ Cheek ~ Jaw, strong angular jaw corners
  if (lengthToWidthRatio < 1.35 && jawToCheek >= 0.85 && foreheadToCheek >= 0.85) {
    return {
      shape: 'Square',
      description: 'Strong, chiseled architectural framework with near-equal width across forehead, cheeks, and jaw.',
      icon: 'square'
    };
  }

  // Round: Length/Width < 1.25, Cheek is widest, soft rounded jaw
  if (lengthToWidthRatio < 1.30 && jawToCheek < 0.85 && foreheadToCheek < 0.9) {
    return {
      shape: 'Round',
      description: 'Youthful, harmonious soft curves with equal length and width proportions.',
      icon: 'circle'
    };
  }

  // Diamond: Cheek is noticeably wider than both forehead & jaw, prominent cheekbones
  if (cheekWidth > foreheadWidth * 1.08 && cheekWidth > jawWidth * 1.12) {
    return {
      shape: 'Diamond',
      description: 'High, prominent cheekbones with sculpted contours tapering towards forehead and chin.',
      icon: 'gem'
    };
  }

  // Oblong / Rectangle: Long vertical length, balanced width
  if (lengthToWidthRatio > 1.55) {
    return {
      shape: 'Oblong',
      description: 'Elongated, majestic facial verticality with balanced parallel contours.',
      icon: 'rectangle-vertical'
    };
  }

  // Default fallback to balanced Oval
  return {
    shape: 'Oval',
    description: 'Harmonious classic balance with smooth cheek-to-jaw transition.',
    icon: 'sparkles'
  };
}

/**
 * Provide personalized aesthetic, haircut, eyewear & grooming tips
 */
function getPersonalizedRecommendations(faceShape, chiseledScore) {
  const baseRecs = {
    Oval: {
      hairstyles: ['Textured pompadour or crop', 'Curtain bangs or long layers', 'Side-swept quiff'],
      eyewear: ['Square or rectangular geometric frames', 'Classic Wayfarers', 'Bold angular browline frames'],
      contouring: ['Subtle highlight on cheekbones', 'Soft bronzer along temples to preserve natural balance'],
      styleNote: 'Your balanced proportions allow you to comfortably wear almost any frame or haircut style.'
    },
    Square: {
      hairstyles: ['Soft layered lob or long curls', 'Messy textured top with short faded sides', 'Off-center parted styles'],
      eyewear: ['Round or oval curved frames', 'Aviators', 'Rimless or soft edge frames to soften jawline angles'],
      contouring: ['Soften jawline corners with subtle dark contour', 'Highlight center of forehead and chin'],
      styleNote: 'Round and curved eyewear creates a stunning aesthetic contrast against your structured jawline.'
    },
    Round: {
      hairstyles: ['High volume pompadour or slicked back', 'Asymmetrical long bob', 'High top drop fade'],
      eyewear: ['Rectangular & sharp angular frames', 'Cat-eye geometric frames', 'Wide square frames'],
      contouring: ['Contour along jawline and under cheekbones to add angularity', 'Highlight chin bridge'],
      styleNote: 'Angular glasses and high-volume hairstyles add vertical structure and elegant length.'
    },
    Heart: {
      hairstyles: ['Chin-length textured bob', 'Side parted shoulder waves', 'Medium textured fringe'],
      eyewear: ['Lightweight rimless frames', 'Bottom-heavy frame shapes', 'Oval & rounded aviators'],
      contouring: ['Contour side temples to reduce forehead width', 'Highlight lower jawline to widen chin look'],
      styleNote: 'Bottom-heavy or rounded frames balance your broader forehead and pointed chin beautifully.'
    },
    Diamond: {
      hairstyles: ['Side-swept bangs with chin layers', 'Textured textured crop with volume at temples', 'Full shoulder bob'],
      eyewear: ['Cat-eye frames', 'Oval & clubmaster browline frames', 'Wide round glasses'],
      contouring: ['Soften prominent cheekbones with light contour', 'Highlight temples and jawline corners'],
      styleNote: 'Cat-eye and browline frames draw gorgeous attention to your striking, high cheekbones.'
    },
    Oblong: {
      hairstyles: ['Fringe bangs or wavy curtain cuts', 'Wide textured side volume', 'Mid-length layers'],
      eyewear: ['Oversized square frames', 'Tall decorative temple frames', 'Wide wayfarers'],
      contouring: ['Contour hairline top and chin tip to visually shorten length', 'Blush horizontally across cheeks'],
      styleNote: 'Wide and oversized frames visually break up facial length and create flattering horizontal balance.'
    }
  };

  const rec = baseRecs[faceShape] || baseRecs.Oval;
  
  return {
    ...rec,
    groomingTip: chiseledScore > 72 
      ? 'Clean shave or stubble highlights your natural jawline structure.' 
      : 'A neatly lined beard or tapered fade can add extra angular definition to your jaw contour.'
  };
}
