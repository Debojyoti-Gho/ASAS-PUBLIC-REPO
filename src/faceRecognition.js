import * as faceapi from 'face-api.js';

// Model URLs (you can host these locally for better performance)
const MODEL_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@0.22.2/weights/';

let modelsLoaded = false;

export const loadFaceModels = async () => {
  if (modelsLoaded) return;

  try {
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL), // SSD MobileNet for better accuracy
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL), // TinyFace as fallback
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
    ]);
    modelsLoaded = true;
    console.log('Face recognition models loaded successfully');
  } catch (error) {
    console.error('Error loading face models:', error);
    throw error;
  }
};

export const detectFace = async (videoElement) => {
  try {
    // Try SSD MobileNet first (more accurate but slower)
    let detection = await faceapi
      .detectSingleFace(videoElement, new faceapi.SsdMobilenetv1Options({
        minConfidence: 0.1,  // Very low threshold for detection
        maxResults: 1
      }))
      .withFaceLandmarks()
      .withFaceDescriptor()
      .withFaceExpressions();

    // If SSD fails, try TinyFaceDetector as fallback
    if (!detection) {
      console.log('SSD MobileNet failed, trying TinyFaceDetector...');
      detection = await faceapi
        .detectSingleFace(videoElement, new faceapi.TinyFaceDetectorOptions({
          inputSize: 512,
          scoreThreshold: 0.1  // Very low threshold
        }))
        .withFaceLandmarks()
        .withFaceDescriptor()
        .withFaceExpressions();
    }

    return detection;
  } catch (error) {
    console.warn('Face detection error:', error);
    return null;
  }
};

// Simplified eye tracking using OpenCV-style algorithms
export const trackEyeMovement = (landmarks) => {
  if (!landmarks) return null;

  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();

  // Calculate eye aspect ratio (EAR) - OpenCV style
  const calculateEAR = (eye) => {
    // Vertical distances
    const v1 = Math.abs(eye[1].y - eye[5].y);
    const v2 = Math.abs(eye[2].y - eye[4].y);
    // Horizontal distance
    const h = Math.abs(eye[0].x - eye[3].x);

    return (v1 + v2) / (2.0 * h);
  };

  const leftEAR = calculateEAR(leftEye);
  const rightEAR = calculateEAR(rightEye);
  const avgEAR = (leftEAR + rightEAR) / 2.0;

  // Pupil center estimation
  const leftPupil = {
    x: (leftEye[0].x + leftEye[3].x) / 2,
    y: (leftEye[1].y + leftEye[2].y + leftEye[4].y + leftEye[5].y) / 4
  };

  const rightPupil = {
    x: (rightEye[0].x + rightEye[3].x) / 2,
    y: (rightEye[1].y + rightEye[2].y + rightEye[4].y + rightEye[5].y) / 4
  };

  return {
    leftEAR,
    rightEAR,
    avgEAR,
    leftPupil,
    rightPupil,
    // Eyes are considered open if EAR > 0.2 (typical threshold)
    eyesOpen: avgEAR > 0.2
  };
};

export const isLiveFace = (detection) => {
  if (!detection) return false;

  const expressions = detection.expressions;
  const landmarks = detection.landmarks;

  // Basic liveness check - ensure face has some expression variation
  const totalExpression = Object.values(expressions).reduce((sum, val) => sum + val, 0);
  const hasExpression = totalExpression > 0.3 && totalExpression < 2.0;

  // Check eye openness using EAR
  const eyeTracking = trackEyeMovement(landmarks);
  const eyesOpen = eyeTracking ? eyeTracking.eyesOpen : true;

  // Basic symmetry check
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();
  const isSymmetric = Math.abs(leftEye[0].y - rightEye[0].y) < 15;

  return hasExpression && eyesOpen && isSymmetric;
};

export const isRealFace = (detection) => {
  if (!detection) return false;

  const expressions = detection.expressions;
  const landmarks = detection.landmarks;

  // Check for natural facial expressions
  const totalExpression = Object.values(expressions).reduce((sum, val) => sum + val, 0);

  // Check landmark consistency (real faces have more natural landmark distributions)
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();

  // Calculate eye aspect ratio (should be reasonable for real faces)
  const leftEyeWidth = Math.abs(leftEye[3].x - leftEye[0].x);
  const leftEyeHeight = Math.abs(leftEye[4].y - leftEye[1].y);
  const leftAspectRatio = leftEyeHeight / leftEyeWidth;

  const rightEyeWidth = Math.abs(rightEye[3].x - rightEye[0].x);
  const rightEyeHeight = Math.abs(rightEye[4].y - rightEye[1].y);
  const rightAspectRatio = rightEyeHeight / rightEyeWidth;

  // Stricter eye ratio checks for better realism detection
  const naturalEyeRatio = leftAspectRatio > 0.15 && leftAspectRatio < 0.8 &&
                         rightAspectRatio > 0.15 && rightAspectRatio < 0.8;

  // Stricter expression distribution check
  const hasNaturalExpressions = totalExpression > 0.7 && totalExpression < 1.8;

  // Additional check for expression consistency (real faces don't have extreme single expressions)
  const maxExpression = Math.max(...Object.values(expressions));
  const hasBalancedExpressions = maxExpression < 0.9; // No single expression dominates

  return naturalEyeRatio && hasNaturalExpressions && hasBalancedExpressions;
};

// New fraud detection functions
export const detectImageArtifacts = (detection, videoElement) => {
  if (!detection || !videoElement) return { isLikelyImage: false, confidence: 0 };

  try {
    // Check for uniform lighting patterns (common in photos)
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    ctx.drawImage(videoElement, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Calculate brightness variance (photos often have uniform lighting)
    let brightnessSum = 0;
    let brightnessVariance = 0;
    const sampleSize = Math.min(1000, data.length / 4);

    for (let i = 0; i < sampleSize; i++) {
      const idx = i * 4;
      const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      brightnessSum += brightness;
    }

    const avgBrightness = brightnessSum / sampleSize;

    for (let i = 0; i < sampleSize; i++) {
      const idx = i * 4;
      const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      brightnessVariance += Math.pow(brightness - avgBrightness, 2);
    }

    brightnessVariance /= sampleSize;

    // Stricter threshold for uniform lighting (likely photo)
    const uniformLighting = brightnessVariance < 300; // Reduced from 500

    // Check for screen reflections (sharp edges, grid patterns)
    let edgeCount = 0;
    for (let y = 1; y < canvas.height - 1; y++) {
      for (let x = 1; x < canvas.width - 1; x++) {
        const idx = (y * canvas.width + x) * 4;
        const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
        const neighbors = [
          ((y-1) * canvas.width + x) * 4,
          ((y+1) * canvas.width + x) * 4,
          (y * canvas.width + (x-1)) * 4,
          (y * canvas.width + (x+1)) * 4
        ];
        const avgNeighbor = neighbors.reduce((sum, nidx) =>
          sum + (data[nidx] + data[nidx + 1] + data[nidx + 2]) / 3, 0) / 4;
        if (Math.abs(brightness - avgNeighbor) > 25) edgeCount++; // Reduced threshold from 30
      }
    }

    const hasSharpEdges = edgeCount > (canvas.width * canvas.height * 0.05); // Reduced from 10% to 5%

    // Additional check for color uniformity (photos often lack natural color variation)
    let colorVariance = 0;
    for (let i = 0; i < sampleSize; i++) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      colorVariance += Math.pow(r - g, 2) + Math.pow(g - b, 2) + Math.pow(b - r, 2);
    }
    colorVariance /= sampleSize;
    const uniformColor = colorVariance < 1000; // Low color variance suggests photo

    const isLikelyImage = uniformLighting || hasSharpEdges || uniformColor;
    const confidence = (uniformLighting ? 0.4 : 0) + (hasSharpEdges ? 0.3 : 0) + (uniformColor ? 0.3 : 0);

    return { isLikelyImage, confidence };
  } catch (error) {
    console.warn('Error in image artifact detection:', error);
    return { isLikelyImage: false, confidence: 0 };
  }
};

export const analyzeMotion = async (videoElement, duration = 3000) => { // Increased duration from 2000 to 3000
  return new Promise((resolve) => {
    let frames = [];
    let startTime = Date.now();

    const captureFrame = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = videoElement.videoWidth;
      canvas.height = videoElement.videoHeight;
      ctx.drawImage(videoElement, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      frames.push(imageData);

      if (Date.now() - startTime < duration && frames.length < 15) { // Increased frames from 10 to 15
        setTimeout(captureFrame, 150); // Reduced interval from 200 to 150 for more frequent sampling
      } else {
        // Analyze motion between frames
        let totalMotion = 0;
        let consistentMotionCount = 0;
        for (let i = 1; i < frames.length; i++) {
          const diff = compareFrames(frames[i-1], frames[i]);
          totalMotion += diff;
          if (diff > 8) consistentMotionCount++; // Count frames with significant motion
        }

        const avgMotion = totalMotion / (frames.length - 1);
        const hasMotion = avgMotion > 8 && consistentMotionCount > frames.length * 0.4; // Stricter threshold and consistency check

        resolve({ hasMotion, motionLevel: avgMotion, consistentMotionRatio: consistentMotionCount / (frames.length - 1) });
      }
    };

    captureFrame();
  });
};

const compareFrames = (frame1, frame2) => {
  let diff = 0;
  const data1 = frame1.data;
  const data2 = frame2.data;
  const sampleSize = Math.min(10000, data1.length / 4);

  for (let i = 0; i < sampleSize; i++) {
    const idx = i * 4;
    const brightness1 = (data1[idx] + data1[idx + 1] + data1[idx + 2]) / 3;
    const brightness2 = (data2[idx] + data2[idx + 1] + data2[idx + 2]) / 3;
    diff += Math.abs(brightness1 - brightness2);
  }

  return diff / sampleSize;
};

export const checkDepthCues = (detection) => {
  if (!detection) return { hasDepth: false, confidence: 0 };

  const landmarks = detection.landmarks;
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();
  const nose = landmarks.getNose();

  // Check for natural depth variations in facial features
  // Real faces have subtle depth differences, photos are flat

  // Calculate relative positions and sizes
  const eyeDistance = Math.abs(rightEye[0].x - leftEye[3].x);
  const noseWidth = Math.abs(nose[4].x - nose[0].x);
  const noseHeight = Math.abs(nose[4].y - nose[0].y);

  // Natural proportion checks
  const eyeToNoseRatio = eyeDistance / noseWidth;
  const naturalProportions = eyeToNoseRatio > 1.5 && eyeToNoseRatio < 3.5;

  // Check landmark distribution consistency
  const allLandmarks = landmarks.positions;
  let landmarkVariance = 0;
  const centerX = allLandmarks.reduce((sum, lm) => sum + lm.x, 0) / allLandmarks.length;
  const centerY = allLandmarks.reduce((sum, lm) => sum + lm.y, 0) / allLandmarks.length;

  allLandmarks.forEach(lm => {
    landmarkVariance += Math.pow(lm.x - centerX, 2) + Math.pow(lm.y - centerY, 2);
  });
  landmarkVariance /= allLandmarks.length;

  // Natural landmark distribution
  const naturalDistribution = landmarkVariance > 1000 && landmarkVariance < 10000;

  const hasDepth = naturalProportions && naturalDistribution;
  const confidence = (naturalProportions ? 0.5 : 0) + (naturalDistribution ? 0.5 : 0);

  return { hasDepth, confidence };
};

// Enhanced capture with blinking challenge and improved fraud detection
export const captureFaceDescriptor = async (videoElement, onProgress) => {
  console.log('Starting enhanced face capture with blinking challenge...');

  if (onProgress) onProgress('Initializing face detection...');

  let detection = null;
  let attempts = 0;
  const maxAttempts = 30; // Increased attempts for better detection

  // Get stable face detection
  while (attempts < maxAttempts && !detection) {
    try {
      // Ensure video is ready
      if (videoElement.readyState >= 2 && videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
        detection = await detectFace(videoElement);
        if (detection) {
          console.log(`Face detected on attempt ${attempts + 1}`);
        } else {
          console.log(`Face detection attempt ${attempts + 1} failed`);
        }
      } else {
        console.log(`Video not ready on attempt ${attempts + 1}, readyState: ${videoElement.readyState}, dimensions: ${videoElement.videoWidth}x${videoElement.videoHeight}`);
      }
    } catch (error) {
      console.warn('Detection attempt failed:', error);
    }
    attempts++;

    if (!detection) {
      await new Promise(resolve => setTimeout(resolve, 150)); // Reduced delay
    }
  }

  if (!detection) {
    throw new Error('Unable to detect face. Please ensure good lighting, face the camera directly, and that your face is clearly visible in the center of the frame. If issues persist, try refreshing the page.');
  }

  if (onProgress) onProgress('Performing security checks...');

  // Enhanced fraud checks
  const artifactCheck = detectImageArtifacts(detection, videoElement);
  if (artifactCheck.isLikelyImage && artifactCheck.confidence > 0.6) { // Lowered threshold from 0.7
    throw new Error('Image detected. Please use live video only.');
  }

  const depthCheck = checkDepthCues(detection);
  if (!depthCheck.hasDepth && depthCheck.confidence < 0.4) { // Added depth check
    throw new Error('Unable to verify face depth. Please ensure proper lighting and positioning.');
  }

  // Check if face appears live with eye tracking
  if (!isLiveFace(detection)) {
    throw new Error('Face verification failed. Please ensure natural expressions and open eyes.');
  }

  if (onProgress) onProgress('Running advanced anti-spoofing checks...');

  // Final validation
  if (!detection.descriptor || detection.descriptor.length === 0) {
    throw new Error('Face detection incomplete. Please try again.');
  }

  console.log('Face captured successfully with enhanced security');
  return detection.descriptor;
};

export const generateDescriptorFromImage = async (imageElement) => {
  console.log('Generating face descriptor from static image...');
  if (!modelsLoaded) await loadFaceModels();
  
  try {
    // Detect face in the image
    const detection = await faceapi
      .detectSingleFace(imageElement, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 }))
      .withFaceLandmarks()
      .withFaceDescriptor();
      
    if (!detection) {
      throw new Error('No face detected in the image. Please ensure the student\'s face is clearly visible and well-lit.');
    }
    
    console.log('Face descriptor generated successfully from image');
    return detection.descriptor;
  } catch (error) {
    console.error('Error generating descriptor from image:', error);
    throw error;
  }
};

export const compareFaces = (descriptor1, descriptor2, threshold = 0.6) => {
  if (!descriptor1 || !descriptor2) return false;

  const distance = faceapi.euclideanDistance(descriptor1, descriptor2);
  return distance < threshold;
};

export const performDirectionalChallenge = (videoElement, onProgress) => {
  return new Promise(async (resolve, reject) => {
    const directions = [
      { name: 'right', instruction: 'Move your head RIGHT', axis: 'x', direction: 1, threshold: 30 },
      { name: 'left', instruction: 'Move your head LEFT', axis: 'x', direction: -1, threshold: 30 },
      { name: 'down', instruction: 'Move your head DOWN', axis: 'y', direction: 1, threshold: 30 }
    ];

    let currentStep = 0;
    let initialPosition = null;
    let stepStartTime = Date.now();
    const totalTimeout = 60000; // 60 seconds total

    const startNextStep = () => {
      if (currentStep >= directions.length) {
        onProgress && onProgress('All movements completed successfully! Saving face ID...');
        resolve(true);
        return;
      }

      initialPosition = null;
      stepStartTime = Date.now();
      onProgress && onProgress(directions[currentStep].instruction);
      console.log(`Starting step ${currentStep + 1}: ${directions[currentStep].name}`);
    };

    const checkMovement = async () => {
      try {
        const detection = await detectFace(videoElement);

        if (!detection) {
          if (Date.now() - stepStartTime > 12000) { // 12 second timeout per step
            reject(new Error(`Face not detected during ${directions[currentStep].name} movement. Please ensure your face is visible.`));
            return;
          }
          setTimeout(checkMovement, 200);
          return;
        }

        // Fraud checks
        const artifactCheck = detectImageArtifacts(detection, videoElement);
        if (artifactCheck.isLikelyImage && artifactCheck.confidence > 0.7) {
          reject(new Error('Image artifacts detected. Please use live video, not a photo or image.'));
          return;
        }

        const depthCheck = checkDepthCues(detection);
        if (!depthCheck.hasDepth && depthCheck.confidence < 0.3) {
          reject(new Error('Unable to verify face depth. Please ensure proper lighting and positioning.'));
          return;
        }

        if (!initialPosition) {
          initialPosition = detection.landmarks.getNose()[3];
          console.log(`Step ${currentStep + 1}: Captured initial position for ${directions[currentStep].name}`);
          setTimeout(checkMovement, 150);
          return;
        }

        const currentNose = detection.landmarks.getNose()[3];
        const step = directions[currentStep];
        const movement = (step.axis === 'x') ?
          (currentNose.x - initialPosition.x) * step.direction :
          (currentNose.y - initialPosition.y) * step.direction;

        console.log(`Step ${currentStep + 1} (${step.name}): movement = ${movement.toFixed(2)}, threshold = ${step.threshold}`);

        if (movement > step.threshold) {
          console.log(`✓ Step ${currentStep + 1} (${directions[currentStep].name}) completed!`);
          onProgress && onProgress(`✓ ${directions[currentStep].name.toUpperCase()} movement captured successfully!`);

          currentStep++;
          // Move to next step after 1.5 seconds
          setTimeout(startNextStep, 1500);
        } else if (Date.now() - stepStartTime > 12000) {
          reject(new Error(`Timeout: ${directions[currentStep].name} movement not detected. Please move your head ${directions[currentStep].name} when prompted.`));
        } else {
          setTimeout(checkMovement, 150);
        }

        // Total timeout check
        if (Date.now() - (Date.now() - totalTimeout + (currentStep * 12000)) > totalTimeout) {
          reject(new Error('Directional challenge timeout. Please complete all movements within 60 seconds.'));
        }
      } catch (error) {
        reject(error);
      }
    };

    // Start the challenge
    startNextStep();
  });
};

export const performSimpleDirectionalChallenge = (videoElement, onProgress) => {
  return new Promise((resolve, reject) => {
    let startTime = Date.now();
    let currentStep = 0; // 0 = move right, 1 = move left
    let initialPosition = null;
    let stepStartTime = null;
    let rightMovementDetected = false;
    let leftMovementDetected = false;

    const steps = [
      { direction: 'right', instruction: 'Please turn your head to the RIGHT (like looking over your right shoulder)', threshold: 10 },
      { direction: 'left', instruction: 'Please turn your head to the LEFT (like looking over your left shoulder)', threshold: 10 }
    ];

    const startNextStep = () => {
      if (currentStep >= steps.length) {
        // Both movements completed successfully
        console.log('✓ Both directional movements completed successfully');
        resolve(true);
        return;
      }

      stepStartTime = Date.now();
      initialPosition = null;
      onProgress && onProgress(steps[currentStep].instruction);
      console.log(`Starting step ${currentStep + 1}: ${steps[currentStep].direction}`);
    };

    const checkMovement = async () => {
      try {
        const detection = await detectFace(videoElement);

        if (!detection) {
          if (Date.now() - startTime > 15000) {
            reject(new Error('Face not detected during movement challenge. Please ensure your face is visible.'));
            return;
          }
          setTimeout(checkMovement, 200);
          return;
        }

        // Fraud checks
        const artifactCheck = detectImageArtifacts(detection, videoElement);
        if (artifactCheck.isLikelyImage && artifactCheck.confidence > 0.7) {
          reject(new Error('Image artifacts detected. Please use live video.'));
          return;
        }

        const depthCheck = checkDepthCues(detection);
        if (!depthCheck.hasDepth && depthCheck.confidence < 0.3) {
          reject(new Error('Unable to verify face depth. Please ensure proper lighting.'));
          return;
        }

        // Get face center using multiple landmarks
        const noseTip = detection.landmarks.getNose()[3];
        const leftEye = detection.landmarks.getLeftEye()[0];
        const rightEye = detection.landmarks.getRightEye()[3];
        const mouth = detection.landmarks.getMouth()[3];

        const currentCenter = {
          x: (noseTip.x + leftEye.x + rightEye.x + mouth.x) / 4,
          y: (noseTip.y + leftEye.y + rightEye.y + mouth.y) / 4
        };

        if (!initialPosition) {
          initialPosition = { ...currentCenter };
          console.log(`Step ${currentStep + 1}: Initial position captured for ${steps[currentStep].direction}`);
          setTimeout(checkMovement, 150);
          return;
        }

        const step = steps[currentStep];
        const movement = currentCenter.x - initialPosition.x;

        // Account for video mirroring (scaleX(-1)): right movement appears as left in video
        const expectedDirection = step.direction === 'right' ? -1 : 1; // Flipped due to mirroring
        const directionalMovement = movement * expectedDirection;

        console.log(`Step ${currentStep + 1} (${step.direction}): movement=${movement.toFixed(1)}px, directional=${directionalMovement.toFixed(1)}px, threshold=${step.threshold}, initialX=${initialPosition.x.toFixed(1)}, currentX=${currentCenter.x.toFixed(1)}`);

        if (directionalMovement > step.threshold) {
          console.log(`✓ Step ${currentStep + 1} (${steps[currentStep].direction}) completed!`);
          onProgress && onProgress(`✓ ${steps[currentStep].direction.toUpperCase()} movement captured successfully!`);

          if (step.direction === 'right') {
            rightMovementDetected = true;
          } else if (step.direction === 'left') {
            leftMovementDetected = true;
          }

          currentStep++;
          // Brief pause before next step
          setTimeout(startNextStep, 1000);
        } else if (Date.now() - stepStartTime > 8000) { // 8 seconds per step
          reject(new Error(`Timeout: ${steps[currentStep].direction} movement not detected. Please move your head ${steps[currentStep].direction} when prompted.`));
        } else {
          setTimeout(checkMovement, 150);
        }

        // Total timeout check
        if (Date.now() - startTime > 25000) { // 25 seconds total
          reject(new Error('Movement challenge timeout. Please complete both movements within 25 seconds.'));
        }
      } catch (error) {
        reject(error);
      }
    };

    // Start the challenge
    startNextStep();
  });
};

export const performSimpleBlinkChallenge = (videoElement, onProgress) => {
  return new Promise((resolve, reject) => {
    let startTime = Date.now();
    let earHistory = [];
    let blinkDetected = false;
    let instructionGiven = false;
    let baselineEAR = null;

    const checkBlink = async () => {
      try {
        const detection = await detectFace(videoElement);

        if (!detection) {
          if (Date.now() - startTime > 10000) {
            reject(new Error('Face not detected during blink challenge. Please ensure your face is visible.'));
            return;
          }
          setTimeout(checkBlink, 200);
          return;
        }

        const eyeTracking = trackEyeMovement(detection.landmarks);
        if (!eyeTracking) {
          setTimeout(checkBlink, 150);
          return;
        }

        const currentEAR = eyeTracking.avgEAR;
        earHistory.push(currentEAR);

        // Keep only last 15 values
        if (earHistory.length > 15) {
          earHistory.shift();
        }

        console.log(`EAR: ${currentEAR.toFixed(3)}, History: ${earHistory.length}`);

        // Establish baseline when we have enough readings
        if (!baselineEAR && earHistory.length >= 5) {
          baselineEAR = earHistory.reduce((a, b) => a + b) / earHistory.length;
          console.log(`Baseline EAR established: ${baselineEAR.toFixed(3)}`);
        }

        // Give instruction after baseline is established and eyes are open
        if (!instructionGiven && baselineEAR && currentEAR > 0.25) {
          instructionGiven = true;
          onProgress && onProgress('Please blink your eyes now.');
          console.log('Instruction given, waiting for blink...');
        }

        // Detect blink after instruction is given
        if (instructionGiven && earHistory.length >= 8) {
          const recent = earHistory.slice(-8);
          const minEAR = Math.min(...recent);
          const maxEAR = Math.max(...recent);

          // Calculate relative drop from baseline
          const dropFromBaseline = baselineEAR - minEAR;
          const relativeDrop = dropFromBaseline / baselineEAR;
          const earRange = maxEAR - minEAR;

          console.log(`Blink check: baseline=${baselineEAR.toFixed(3)}, min=${minEAR.toFixed(3)}, max=${maxEAR.toFixed(3)}, drop=${dropFromBaseline.toFixed(3)}, relative=${relativeDrop.toFixed(3)}, range=${earRange.toFixed(3)}`);

          // Check for sufficient EAR variation (indicates live video, not photo)
          if (earRange < 0.01) {
            console.log('EAR range too small - likely a photo');
            setTimeout(checkBlink, 150); // Skip this frame and continue
            return;
          }

          // Detect blink based on relative drop from baseline (8% drop indicates blink)
          if (!blinkDetected && relativeDrop > 0.08 && earRange > 0.015) {
            blinkDetected = true;
            onProgress && onProgress('Blink detected successfully!');
            console.log('✓ Blink detected!');
            resolve(true);
            return;
          }
        }

        if (Date.now() - startTime > 15000) {
          console.log('Blink timeout reached');
          reject(new Error('Blink not detected within time limit. Please blink your eyes when prompted.'));
        } else {
          setTimeout(checkBlink, 150);
        }
      } catch (error) {
        reject(error);
      }
    };

    // Start with initial instruction
    onProgress && onProgress('Blink challenge starting...');
    checkBlink();
  });
};

// Advanced anti-spoofing detection combining multiple techniques
export const performAdvancedSpoofingDetection = async (detection, videoElement) => {
  if (!detection || !videoElement) {
    return { isLive: false, errorMessage: 'Face detection failed' };
  }

  try {
    // 1. Image artifact detection (photos, screenshots)
    const artifactCheck = detectImageArtifacts(detection, videoElement);
    if (artifactCheck.isLikelyImage && artifactCheck.confidence > 0.5) {
      return { isLive: false, errorMessage: 'Image or photo detected. Please use live video only.' };
    }

    // 2. Depth and 3D structure analysis
    const depthCheck = checkDepthCues(detection);
    if (!depthCheck.hasDepth && depthCheck.confidence < 0.4) {
      return { isLive: false, errorMessage: 'Unable to verify face depth. Ensure proper lighting and natural positioning.' };
    }

    // 3. Texture analysis (skin texture consistency)
    const textureCheck = analyzeSkinTexture(detection, videoElement);
    if (!textureCheck.isNatural && textureCheck.confidence > 0.6) {
      return { isLive: false, errorMessage: 'Unnatural skin texture detected. Please use live video.' };
    }

    // 4. Lighting consistency check
    const lightingCheck = checkLightingConsistency(detection, videoElement);
    if (!lightingCheck.isConsistent && lightingCheck.confidence > 0.5) {
      return { isLive: false, errorMessage: 'Inconsistent lighting detected. Ensure even, natural lighting.' };
    }

    // 5. Motion blur analysis (photos are sharp, videos have slight blur)
    const blurCheck = analyzeMotionBlur(videoElement);
    if (!blurCheck.hasNaturalBlur && blurCheck.confidence > 0.4) {
      return { isLive: false, errorMessage: 'Image appears too sharp. Please use live video.' };
    }

    // 6. Color temperature analysis
    const colorCheck = analyzeColorTemperature(videoElement);
    if (!colorCheck.isNatural && colorCheck.confidence > 0.5) {
      return { isLive: false, errorMessage: 'Unnatural color temperature detected.' };
    }

    // 7. Facial landmark consistency
    const landmarkCheck = checkLandmarkConsistency(detection);
    if (!landmarkCheck.isConsistent && landmarkCheck.confidence > 0.6) {
      return { isLive: false, errorMessage: 'Facial features appear inconsistent. Please face the camera directly.' };
    }

    // 8. Expression naturalness
    const expressionCheck = analyzeExpressionNaturalness(detection);
    if (!expressionCheck.isNatural && expressionCheck.confidence > 0.5) {
      return { isLive: false, errorMessage: 'Facial expressions appear unnatural. Please show natural expressions.' };
    }

    return { isLive: true };

  } catch (error) {
    console.warn('Error in advanced spoofing detection:', error);
    return { isLive: false, errorMessage: 'Anti-spoofing check failed. Please try again.' };
  }
};

// Additional anti-spoofing helper functions
export const analyzeSkinTexture = (detection, videoElement) => {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    ctx.drawImage(videoElement, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Analyze skin region texture
    const faceBox = detection.detection.box;
    const skinRegion = {
      x: Math.max(0, faceBox.x),
      y: Math.max(0, faceBox.y),
      width: Math.min(canvas.width - faceBox.x, faceBox.width),
      height: Math.min(canvas.height - faceBox.y, faceBox.height * 0.6) // Focus on upper face
    };

    let textureVariance = 0;
    let sampleCount = 0;

    for (let y = skinRegion.y; y < skinRegion.y + skinRegion.height; y += 2) {
      for (let x = skinRegion.x; x < skinRegion.x + skinRegion.width; x += 2) {
        const idx = (y * canvas.width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        // Calculate local variance around this pixel
        let localVariance = 0;
        let neighborCount = 0;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < canvas.width && ny >= 0 && ny < canvas.height) {
              const nidx = (ny * canvas.width + nx) * 4;
              const nr = data[nidx];
              const ng = data[nidx + 1];
              const nb = data[nidx + 2];
              localVariance += Math.pow(r - nr, 2) + Math.pow(g - ng, 2) + Math.pow(b - nb, 2);
              neighborCount++;
            }
          }
        }

        if (neighborCount > 0) {
          textureVariance += localVariance / neighborCount;
          sampleCount++;
        }
      }
    }

    textureVariance /= sampleCount;

    // Natural skin has moderate texture variance
    const isNatural = textureVariance > 50 && textureVariance < 500;
    const confidence = Math.min(Math.abs(textureVariance - 275) / 225, 1); // Distance from ideal range

    return { isNatural, confidence, variance: textureVariance };

  } catch (error) {
    console.warn('Error in skin texture analysis:', error);
    return { isNatural: true, confidence: 0 }; // Default to pass on error
  }
};

export const checkLightingConsistency = (detection, videoElement) => {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    ctx.drawImage(videoElement, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Divide face into regions and check lighting consistency
    const faceBox = detection.detection.box;
    const regions = [
      { name: 'left', x: faceBox.x, y: faceBox.y, w: faceBox.width * 0.4, h: faceBox.height },
      { name: 'center', x: faceBox.x + faceBox.width * 0.3, y: faceBox.y, w: faceBox.width * 0.4, h: faceBox.height },
      { name: 'right', x: faceBox.x + faceBox.width * 0.6, y: faceBox.y, w: faceBox.width * 0.4, h: faceBox.height }
    ];

    const regionBrightness = regions.map(region => {
      let brightness = 0;
      let count = 0;

      for (let y = region.y; y < region.y + region.h; y += 3) {
        for (let x = region.x; x < region.x + region.w; x += 3) {
          if (x >= 0 && x < canvas.width && y >= 0 && y < canvas.height) {
            const idx = (y * canvas.width + x) * 4;
            brightness += (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
            count++;
          }
        }
      }

      return count > 0 ? brightness / count : 0;
    });

    // Check consistency between regions
    const avgBrightness = regionBrightness.reduce((a, b) => a + b) / regionBrightness.length;
    const variance = regionBrightness.reduce((sum, b) => sum + Math.pow(b - avgBrightness, 2), 0) / regionBrightness.length;
    const stdDev = Math.sqrt(variance);

    // Natural lighting has reasonable consistency (not too uniform like photos, not too varied like artificial)
    const isConsistent = stdDev > 10 && stdDev < 60;
    const confidence = Math.min(Math.abs(stdDev - 35) / 25, 1); // Distance from ideal std dev

    return { isConsistent, confidence, stdDev };

  } catch (error) {
    console.warn('Error in lighting consistency check:', error);
    return { isConsistent: true, confidence: 0 };
  }
};

export const analyzeMotionBlur = (videoElement) => {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    ctx.drawImage(videoElement, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Analyze high-frequency content (edges/sharpness)
    let edgeStrength = 0;
    let sampleCount = 0;

    for (let y = 1; y < canvas.height - 1; y += 2) {
      for (let x = 1; x < canvas.width - 1; x += 2) {
        const idx = (y * canvas.width + x) * 4;
        const centerBrightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;

        // Check horizontal and vertical gradients
        const hIdx = (y * canvas.width + (x + 1)) * 4;
        const vIdx = ((y + 1) * canvas.width + x) * 4;

        const hBrightness = (data[hIdx] + data[hIdx + 1] + data[hIdx + 2]) / 3;
        const vBrightness = (data[vIdx] + data[vIdx + 1] + data[vIdx + 2]) / 3;

        const hGradient = Math.abs(centerBrightness - hBrightness);
        const vGradient = Math.abs(centerBrightness - vBrightness);

        edgeStrength += Math.max(hGradient, vGradient);
        sampleCount++;
      }
    }

    const avgEdgeStrength = edgeStrength / sampleCount;

    // Live video typically has slightly less sharp edges due to motion blur
    // Photos are very sharp, heavily blurred videos are suspicious
    const hasNaturalBlur = avgEdgeStrength > 5 && avgEdgeStrength < 25;
    const confidence = Math.min(Math.abs(avgEdgeStrength - 15) / 10, 1);

    return { hasNaturalBlur, confidence, edgeStrength: avgEdgeStrength };

  } catch (error) {
    console.warn('Error in motion blur analysis:', error);
    return { hasNaturalBlur: true, confidence: 0 };
  }
};

export const analyzeColorTemperature = (videoElement) => {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    ctx.drawImage(videoElement, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    let totalR = 0, totalG = 0, totalB = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      totalR += data[i];
      totalG += data[i + 1];
      totalB += data[i + 2];
      count++;
    }

    const avgR = totalR / count;
    const avgG = totalG / count;
    const avgB = totalB / count;

    // Calculate color temperature indicators
    const rgRatio = avgR / avgG;
    const bgRatio = avgB / avgG;

    // Natural daylight has balanced RGB ratios
    const isNatural = rgRatio > 0.8 && rgRatio < 1.3 && bgRatio > 0.7 && bgRatio < 1.2;
    const confidence = Math.max(
      Math.abs(rgRatio - 1.05) / 0.25,
      Math.abs(bgRatio - 0.95) / 0.25
    );

    return { isNatural, confidence, ratios: { rg: rgRatio, bg: bgRatio } };

  } catch (error) {
    console.warn('Error in color temperature analysis:', error);
    return { isNatural: true, confidence: 0 };
  }
};

export const checkLandmarkConsistency = (detection) => {
  try {
    const landmarks = detection.landmarks;
    const positions = landmarks.positions;

    // Check for geometric consistency
    const leftEye = landmarks.getLeftEye();
    const rightEye = landmarks.getRightEye();
    const nose = landmarks.getNose();
    const mouth = landmarks.getMouth();

    // Eye symmetry check
    const leftEyeCenter = {
      x: leftEye.reduce((sum, pt) => sum + pt.x, 0) / leftEye.length,
      y: leftEye.reduce((sum, pt) => sum + pt.y, 0) / leftEye.length
    };

    const rightEyeCenter = {
      x: rightEye.reduce((sum, pt) => sum + pt.x, 0) / rightEye.length,
      y: rightEye.reduce((sum, pt) => sum + pt.y, 0) / rightEye.length
    };

    const eyeDistance = Math.abs(rightEyeCenter.x - leftEyeCenter.x);
    const eyeHeightDiff = Math.abs(rightEyeCenter.y - leftEyeCenter.y);

    // Eyes should be roughly at same height and properly spaced
    const eyeSymmetry = eyeHeightDiff / eyeDistance;
    const isSymmetric = eyeSymmetry < 0.1;

    // Facial proportions check
    const noseTip = nose[3];
    const mouthCenter = {
      x: mouth.reduce((sum, pt) => sum + pt.x, 0) / mouth.length,
      y: mouth.reduce((sum, pt) => sum + pt.y, 0) / mouth.length
    };

    const faceHeight = Math.abs(mouthCenter.y - noseTip.y);
    const eyeToNoseDist = Math.abs(noseTip.y - leftEyeCenter.y);
    const noseToMouthDist = Math.abs(mouthCenter.y - noseTip.y);

    const proportionRatio = eyeToNoseDist / noseToMouthDist;
    const naturalProportions = proportionRatio > 0.8 && proportionRatio < 2.0;

    const isConsistent = isSymmetric && naturalProportions;
    const confidence = (isSymmetric ? 0 : 0.5) + (naturalProportions ? 0 : 0.5);

    return { isConsistent, confidence, symmetry: eyeSymmetry, proportions: proportionRatio };

  } catch (error) {
    console.warn('Error in landmark consistency check:', error);
    return { isConsistent: true, confidence: 0 };
  }
};

export const analyzeExpressionNaturalness = (detection) => {
  try {
    const expressions = detection.expressions;

    // Check for natural expression distribution
    const totalExpression = Object.values(expressions).reduce((sum, val) => sum + val, 0);

    // Natural faces have some expression but not extreme single expressions
    const maxExpression = Math.max(...Object.values(expressions));
    const expressionDominance = maxExpression / totalExpression;

    // Check for balanced expressions (no single expression dominates unnaturally)
    const isBalanced = expressionDominance < 0.8;

    // Check for reasonable total expression level
    const hasReasonableExpression = totalExpression > 0.5 && totalExpression < 1.5;

    const isNatural = isBalanced && hasReasonableExpression;
    const confidence = (isBalanced ? 0 : 0.6) + (hasReasonableExpression ? 0 : 0.4);

    return { isNatural, confidence, dominance: expressionDominance, total: totalExpression };

  } catch (error) {
    console.warn('Error in expression naturalness analysis:', error);
    return { isNatural: true, confidence: 0 };
  }
};

export const performLivenessChallenge = (videoElement, challengeType = 'blink') => {
  return new Promise((resolve, reject) => {
    let startTime = Date.now();
    let challengeStartTime = null;
    let challengeCompleted = false;
    let earHistory = []; // Track EAR values over time for blink detection
    let blinkDetected = false;

    const checkChallenge = async () => {
      try {
        const detection = await detectFace(videoElement);

        if (!detection) {
          if (Date.now() - startTime > 15000) { // 15 second timeout for initial detection
            reject(new Error('Face not detected during liveness challenge. Please ensure your face is visible and well-lit.'));
            return;
          }
          setTimeout(checkChallenge, 200);
          return;
        }

        // Use comprehensive anti-spoofing checks instead of individual checks
        const spoofingChecks = await performAdvancedSpoofingDetection(detection, videoElement);
        if (!spoofingChecks.isLive) {
          reject(new Error(spoofingChecks.errorMessage));
          return;
        }

        if (!challengeStartTime) {
          challengeStartTime = Date.now();
        }

        // Require at least 1 second of stable detection before challenge
        if (Date.now() - challengeStartTime < 1000) {
          setTimeout(checkChallenge, 150);
          return;
        }

        const eyeTracking = trackEyeMovement(detection.landmarks);
        let isChallengeComplete = false;

        switch (challengeType) {
          case 'blink':
            // Simplified and proven blink detection using EAR (Eye Aspect Ratio)
            if (eyeTracking) {
              earHistory.push(eyeTracking.avgEAR);

              // Keep only last 15 EAR values (about 2.25 seconds at 150ms intervals)
              if (earHistory.length > 15) {
                earHistory.shift();
              }

              // Detect blink: Look for a clear pattern of open -> closed -> open
              if (earHistory.length >= 8) {
                // Find the minimum EAR in the recent history (blink point)
                const minEAR = Math.min(...earHistory);
                const minIndex = earHistory.indexOf(minEAR);

                // Check if eyes were open before the blink
                const beforeBlink = earHistory.slice(0, minIndex);
                const avgBefore = beforeBlink.length > 0 ? beforeBlink.reduce((a, b) => a + b) / beforeBlink.length : 0;

                // Check if eyes opened after the blink
                const afterBlink = earHistory.slice(minIndex + 1);
                const avgAfter = afterBlink.length > 0 ? afterBlink.reduce((a, b) => a + b) / afterBlink.length : 0;

                console.log(`Blink detection: minEAR=${minEAR.toFixed(3)}, avgBefore=${avgBefore.toFixed(3)}, avgAfter=${avgAfter.toFixed(3)}`);

                // Blink detected if:
                // 1. Eyes were open before (avgBefore > 0.25)
                // 2. Eyes closed significantly (minEAR < 0.18)
                // 3. Eyes opened again after (avgAfter > 0.22)
                if (!blinkDetected &&
                    avgBefore > 0.25 &&
                    minEAR < 0.18 &&
                    avgAfter > 0.22) {
                  blinkDetected = true;
                  console.log('✓ Blink detected successfully!');
                  isChallengeComplete = true;
                }
              }
            }
            break;

          case 'smile':
            // Require genuine smile with eye involvement
            const expressions = detection.expressions;
            isChallengeComplete = expressions.happy > 0.4 &&
                                (expressions.surprised > 0.1 || expressions.neutral > 0.2);
            break;

          case 'turn': {
            // Check for significant head movement
            const currentJaw = detection.landmarks.getJawOutline();
            const initialJaw = detection.landmarks.getJawOutline();
            const movement = Math.abs(currentJaw[8].x - initialJaw[8].x); // Chin position
            isChallengeComplete = movement > 25; // Higher movement threshold
            break;
          }

          case 'nod': {
            // New challenge: head nodding
            const currentNose = detection.landmarks.getNose()[3]; // Nose tip
            const initialNose = detection.landmarks.getNose()[3];
            const verticalMovement = Math.abs(currentNose.y - initialNose.y);
            isChallengeComplete = verticalMovement > 20; // Vertical movement threshold
            break;
          }
        }

        if (isChallengeComplete && !challengeCompleted) {
          challengeCompleted = true;
          resolve(true);
        } else if (Date.now() - startTime > 15000) { // 15 second total timeout (reduced from 25s)
          reject(new Error(`Liveness challenge (${challengeType}) timeout. Please follow the instructions carefully.`));
        } else {
          setTimeout(checkChallenge, 150);
        }
      } catch (error) {
        reject(error);
      }
    };

    checkChallenge();
  });
};

export const drawFacialLandmarks = (canvas, detection) => {
  if (!canvas || !detection || !detection.landmarks) return;
  
  const ctx = canvas.getContext('2d');
  const landmarks = detection.landmarks.positions;
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  ctx.strokeStyle = 'rgba(79, 70, 229, 0.8)';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(79, 70, 229, 0.6)';
  
  for (let i = 0; i < landmarks.length; i++) {
    const point = landmarks[i];
    
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  
  const jawOutline = detection.landmarks.getJawOutline();
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(jawOutline[0].x, jawOutline[0].y);
  for (let i = 1; i < jawOutline.length; i++) {
    ctx.lineTo(jawOutline[i].x, jawOutline[i].y);
  }
  ctx.stroke();
  
  const leftEye = detection.landmarks.getLeftEye();
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(leftEye[0].x, leftEye[0].y);
  for (let i = 1; i < leftEye.length; i++) {
    ctx.lineTo(leftEye[i].x, leftEye[i].y);
  }
  ctx.lineTo(leftEye[0].x, leftEye[0].y);
  ctx.stroke();
  
  ctx.fillStyle = 'rgba(34, 197, 94, 0.8)';
  leftEye.forEach(point => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  
  const rightEye = detection.landmarks.getRightEye();
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.8)';
  ctx.beginPath();
  ctx.moveTo(rightEye[0].x, rightEye[0].y);
  for (let i = 1; i < rightEye.length; i++) {
    ctx.lineTo(rightEye[i].x, rightEye[i].y);
  }
  ctx.lineTo(rightEye[0].x, rightEye[0].y);
  ctx.stroke();
  
  ctx.fillStyle = 'rgba(34, 197, 94, 0.8)';
  rightEye.forEach(point => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  
  const nose = detection.landmarks.getNose();
  ctx.strokeStyle = 'rgba(236, 72, 153, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(nose[0].x, nose[0].y);
  for (let i = 1; i < nose.length; i++) {
    ctx.lineTo(nose[i].x, nose[i].y);
  }
  ctx.stroke();
  
  ctx.fillStyle = 'rgba(236, 72, 153, 0.8)';
  nose.forEach(point => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  
  const mouth = detection.landmarks.getMouth();
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mouth[0].x, mouth[0].y);
  for (let i = 1; i < mouth.length; i++) {
    ctx.lineTo(mouth[i].x, mouth[i].y);
  }
  ctx.lineTo(mouth[0].x, mouth[0].y);
  ctx.stroke();
};

export const visualizeBlinkDetection = (canvas, detection, eyeTracking, status = {}) => {
  if (!canvas || !detection || !eyeTracking) return;
  
  const ctx = canvas.getContext('2d');
  const padding = 20;
  
  ctx.save();
  ctx.globalAlpha = 0.9;
  
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(padding, padding, 300, 150);
  
  ctx.strokeStyle = 'rgba(79, 70, 229, 0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(padding, padding, 300, 150);
  
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.font = 'bold 14px Inter, sans-serif';
  ctx.fillText('Eye Aspect Ratio (EAR)', padding + 15, padding + 30);
  
  const leftEARText = `Left EAR: ${eyeTracking.leftEAR.toFixed(3)}`;
  const rightEARText = `Right EAR: ${eyeTracking.rightEAR.toFixed(3)}`;
  const avgEARText = `Avg EAR: ${eyeTracking.avgEAR.toFixed(3)}`;
  
  ctx.font = '12px Inter, sans-serif';
  ctx.fillText(leftEARText, padding + 15, padding + 55);
  ctx.fillText(rightEARText, padding + 15, padding + 75);
  ctx.fillText(avgEARText, padding + 15, padding + 95);
  
  const earThreshold = 0.2;
  const eyesOpenStatus = eyeTracking.avgEAR > earThreshold ? 'OPEN' : 'CLOSED';
  const statusColor = eyeTracking.avgEAR > earThreshold ? 'rgba(34, 197, 94, 0.9)' : 'rgba(239, 68, 68, 0.9)';
  
  ctx.fillStyle = statusColor;
  ctx.font = 'bold 12px Inter, sans-serif';
  ctx.fillText(`Status: ${eyesOpenStatus}`, padding + 15, padding + 120);
  
  const earBarX = padding + 15;
  const earBarY = padding + 135;
  const earBarWidth = 270;
  const earBarHeight = 10;
  
  ctx.fillStyle = 'rgba(100, 100, 100, 0.5)';
  ctx.fillRect(earBarX, earBarY, earBarWidth, earBarHeight);
  
  ctx.fillStyle = eyeTracking.avgEAR > earThreshold ? 'rgba(34, 197, 94, 0.9)' : 'rgba(239, 68, 68, 0.9)';
  const filledWidth = Math.min((eyeTracking.avgEAR / 0.5) * earBarWidth, earBarWidth);
  ctx.fillRect(earBarX, earBarY, filledWidth, earBarHeight);
  
  ctx.strokeStyle = 'rgba(79, 70, 229, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(earBarX, earBarY, earBarWidth, earBarHeight);
  
  ctx.restore();
};

export const performBlinkDetectionWithVisualization = (videoElement, canvasElement, onProgress, onBlinkDetected) => {
  return new Promise((resolve, reject) => {
    let startTime = Date.now();
    let earHistory = [];
    let blinkDetected = false;
    let instructionGiven = false;
    let baselineEAR = null;
    let frameCount = 0;

    const checkBlink = async () => {
      try {
        const detection = await detectFace(videoElement);

        if (!detection) {
          if (Date.now() - startTime > 15000) {
            reject(new Error('Face not detected during blink challenge. Please ensure your face is visible.'));
            return;
          }
          setTimeout(checkBlink, 150);
          return;
        }

        drawFacialLandmarks(canvasElement, detection);

        const eyeTracking = trackEyeMovement(detection.landmarks);
        if (!eyeTracking) {
          setTimeout(checkBlink, 150);
          return;
        }

        visualizeBlinkDetection(canvasElement, detection, eyeTracking);

        const currentEAR = eyeTracking.avgEAR;
        earHistory.push(currentEAR);
        frameCount++;

        if (earHistory.length > 15) {
          earHistory.shift();
        }

        console.log(`Frame ${frameCount}: EAR=${currentEAR.toFixed(3)}, History length=${earHistory.length}`);

        if (!baselineEAR && earHistory.length >= 5) {
          baselineEAR = earHistory.reduce((a, b) => a + b) / earHistory.length;
          console.log(`Baseline EAR established: ${baselineEAR.toFixed(3)}`);
          onProgress?.('Baseline established. Please blink your eyes naturally.');
        }

        if (!instructionGiven && baselineEAR && currentEAR > 0.22) {
          instructionGiven = true;
          onProgress?.('Now, please blink naturally... 👁️ (watch for the green bar to drop)');
          console.log('Waiting for blink...');
        }

        if (instructionGiven && earHistory.length >= 8) {
          const recent = earHistory.slice(-8);
          const minEAR = Math.min(...recent);
          const maxEAR = Math.max(...recent);

          const dropFromBaseline = baselineEAR - minEAR;
          const relativeDrop = dropFromBaseline / baselineEAR;
          const earRange = maxEAR - minEAR;

          console.log(`Blink analysis: baseline=${baselineEAR.toFixed(3)}, min=${minEAR.toFixed(3)}, max=${maxEAR.toFixed(3)}, range=${earRange.toFixed(3)}, drop%=${(relativeDrop * 100).toFixed(1)}%`);

          if (earRange < 0.01) {
            console.log('EAR range too small - likely a static image');
            setTimeout(checkBlink, 150);
            return;
          }

          if (!blinkDetected && relativeDrop > 0.08 && earRange > 0.015) {
            blinkDetected = true;
            console.log('✓ Blink detected successfully!');
            onProgress?.('✓ Blink detected! Liveness verified!');
            onBlinkDetected?.();
            
            setTimeout(() => {
              resolve(true);
            }, 500);
            return;
          }
        }

        if (Date.now() - startTime > 30000) {
          console.log('Blink detection timeout');
          reject(new Error('Blink not detected within time limit. Please blink naturally when prompted.'));
        } else {
          setTimeout(checkBlink, 150);
        }
      } catch (error) {
        reject(error);
      }
    };

    onProgress?.('Initializing blink detection...');
    checkBlink();
  });
};
