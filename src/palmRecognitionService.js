import * as faceapi from 'face-api.js';
import CryptoJS from 'crypto-js';

class PalmRecognitionService {
  constructor() {
    this.model = null;
    this.modelLoaded = false;
    this.video = null;
    this.canvas = null;
    this.ctx = null;
    this.isRunning = false;
    this.livenessData = [];
    this.palmHistory = [];
    
    this.config = {
      FAR_THRESHOLD: 0.001,
      FRR_THRESHOLD: 0.75,
      QUALITY_THRESHOLD_ENROLLMENT: 35,
      QUALITY_THRESHOLD_VERIFICATION: 50,
      LIVENESS_THRESHOLD_ENROLLMENT: 0.60,
      LIVENESS_THRESHOLD_VERIFICATION: 0.75,
      ENROLLMENT_FRAMES: 5,
      VERIFICATION_FRAMES: 4,
      FRAME_INTERVAL: 300,
      ENROLLMENT_TIMEOUT: 20000,
      VERIFICATION_TIMEOUT: 15000,
      MAX_BRIGHTNESS_VARIANCE: 40,
      MIN_HAND_CONFIDENCE: 0.60,
    };
  }

  async loadMediaPipe() {
    if (this.modelLoaded) return true;

    const cdnOptions = [
      {
        name: 'jsDelivr (latest)',
        camera: 'https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js',
        drawing: 'https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js',
        hands: 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js',
        locateFile: 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/',
      },
      {
        name: 'Google/jsDelivr (legacy)',
        camera: 'https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils@0.4/camera_utils.js',
        drawing: 'https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils@0.4/drawing_utils.js',
        hands: 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/hands.js',
        locateFile: 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/',
      },
      {
        name: 'unpkg (latest)',
        camera: 'https://unpkg.com/@mediapipe/camera_utils/camera_utils.js',
        drawing: 'https://unpkg.com/@mediapipe/drawing_utils/drawing_utils.js',
        hands: 'https://unpkg.com/@mediapipe/hands/hands.js',
        locateFile: 'https://unpkg.com/@mediapipe/hands/',
      },
    ];

    for (const cdn of cdnOptions) {
      try {
        console.log(`Attempting to load MediaPipe from ${cdn.name}...`);
        
        const scripts = [cdn.camera, cdn.drawing, cdn.hands];
        for (const script of scripts) {
          await this.loadScript(script, 20000);
        }

        await new Promise(resolve => setTimeout(resolve, 500));

        if (!window.Hands) {
          throw new Error('window.Hands not found after loading scripts');
        }

        console.log(`✓ MediaPipe loaded successfully from ${cdn.name}`);

        this.model = new window.Hands({
          locateFile: (file) => `${cdn.locateFile}${file}`,
        });

        this.model.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: this.config.MIN_HAND_CONFIDENCE,
          minTrackingConfidence: 0.7,
        });

        this.modelLoaded = true;
        return true;
      } catch (error) {
        console.warn(`Failed to load MediaPipe from ${cdn.name}:`, error.message);
        if (window.Hands) {
          delete window.Hands;
        }
        if (window.Camera) {
          delete window.Camera;
        }
      }
    }

    console.error('Failed to load MediaPipe from all CDN sources');
    throw new Error('Unable to load MediaPipe. Please check your internet connection and try again.');
  }

  loadScript(src, timeout = 15000) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        console.log(`Script already loaded: ${src}`);
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';

      let timeoutId;
      const cleanup = () => {
        clearTimeout(timeoutId);
        script.onload = null;
        script.onerror = null;
      };

      script.onload = () => {
        cleanup();
        console.log(`✓ Loaded: ${src}`);
        resolve();
      };

      script.onerror = () => {
        cleanup();
        reject(new Error(`Failed to load script: ${src}`));
      };

      timeoutId = setTimeout(() => {
        cleanup();
        script.src = '';
        document.head.removeChild(script);
        reject(new Error(`Script load timeout (${timeout}ms): ${src}`));
      }, timeout);

      document.head.appendChild(script);
    });
  }

  async initializeCamera(videoElement, canvasElement) {
    if (!this.modelLoaded) {
      throw new Error('MediaPipe not initialized');
    }

    this.video = videoElement;
    this.canvas = canvasElement;
    this.ctx = this.canvas?.getContext('2d');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.video.srcObject = stream;
      this.isRunning = true;

      return new Promise((resolve) => {
        this.video.onloadedmetadata = () => {
          this.video.play();
          resolve(true);
        };
      });
    } catch (error) {
      console.error('Camera initialization failed:', error);
      throw error;
    }
  }

  stopCamera() {
    this.isRunning = false;
    if (this.video?.srcObject) {
      this.video.srcObject.getTracks().forEach((track) => track.stop());
    }
  }

  extractPalmBiometrics(landmarks, imageData) {
    if (!landmarks || landmarks.length < 21) {
      return null;
    }

    const L = landmarks;
    const dist = (a, b) =>
      Math.hypot(a.x - b.x, a.y - b.y);

    const angle = (a, b, c) => {
      const ab = Math.hypot(b.x - a.x, b.y - a.y);
      const bc = Math.hypot(c.x - b.x, c.y - b.y);
      const ac = Math.hypot(c.x - a.x, c.y - a.y);
      return Math.acos((ab * ab + bc * bc - ac * ac) / (2 * ab * bc));
    };

    const palmCenter = {
      x: (L[9].x + L[5].x + L[17].x + L[13].x) / 4,
      y: (L[9].y + L[5].y + L[17].y + L[13].y) / 4,
    };

    const fingerLengths = {
      thumb: dist(L[2], L[4]),
      index: dist(L[6], L[8]),
      middle: dist(L[10], L[12]),
      ring: dist(L[14], L[16]),
      pinky: dist(L[18], L[20]),
    };

    const palmGeometry = {
      width: dist(L[5], L[17]),
      height: dist(L[9], L[13]),
      area: Math.abs(
        (L[5].x - L[17].x) * (L[9].y - L[13].y) -
          (L[9].x - L[13].x) * (L[5].y - L[17].y)
      ) / 2,
    };

    const fingerAngles = {
      thumb: angle(L[1], L[2], L[4]),
      index: angle(L[5], L[6], L[8]),
      middle: angle(L[9], L[10], L[12]),
      ring: angle(L[13], L[14], L[16]),
      pinky: angle(L[17], L[18], L[20]),
    };

    const knuckleProminences = {
      indexKnuckle: dist(L[5], L[6]),
      middleKnuckle: dist(L[9], L[10]),
      ringKnuckle: dist(L[13], L[14]),
      pinkyKnuckle: dist(L[17], L[18]),
    };

    const cressePatterns = this.detectCressePatterns(landmarks, imageData);
    const palmPrint = this.extractPalmPrintFeatures(landmarks, imageData);

    return {
      timestamp: Date.now(),
      fingerLengths,
      palmGeometry,
      fingerAngles,
      knuckleProminences,
      cressePatterns,
      palmPrint,
      palmCenter,
      confidence: 0.95,
      version: '2.0',
    };
  }

  detectCressePatterns(landmarks, imageData) {
    if (!imageData || !landmarks) return { detected: false, score: 0 };

    const L = landmarks;
    const data = imageData.data;
    const width = imageData.width;

    const samplePoints = [L[9], L[5], L[13], L[17], L[0]];
    const cresseIntensity = [];

    for (const point of samplePoints) {
      const pixelIdx = (Math.floor(point.y * width) + Math.floor(point.x)) * 4;
      if (pixelIdx < data.length) {
        const gray =
          (data[pixelIdx] + data[pixelIdx + 1] + data[pixelIdx + 2]) / 3;
        cresseIntensity.push(gray);
      }
    }

    const variance =
      cresseIntensity.reduce((sum, val) => sum + Math.pow(val - 128, 2), 0) /
      cresseIntensity.length;
    const cresseScore = Math.min(1, variance / 5000);

    return {
      detected: cresseScore > 0.3,
      score: cresseScore,
      patterns: this.analyzeCreases(landmarks),
    };
  }

  analyzeCreases(landmarks) {
    const L = landmarks;
    const sanitizePoint = (point) => ({
      x: point.x || 0,
      y: point.y || 0,
      z: point.z || 0,
    });

    const mainCreases = [
      {
        name: 'lifeline',
        start: sanitizePoint(L[0]),
        end: sanitizePoint(L[9]),
      },
      {
        name: 'heartline',
        start: sanitizePoint(L[5]),
        end: sanitizePoint(L[17]),
      },
      {
        name: 'headline',
        start: sanitizePoint(L[5]),
        end: sanitizePoint(L[13]),
      },
    ];

    return mainCreases.map((crease) => ({
      name: crease.name,
      start: crease.start,
      end: crease.end,
      length: Math.hypot(
        crease.end.x - crease.start.x,
        crease.end.y - crease.start.y
      ),
    }));
  }

  extractPalmPrintFeatures(landmarks, imageData) {
    if (!imageData) return { whorls: 0, loops: 0, arches: 0 };

    const L = landmarks;
    const data = imageData.data;
    const width = imageData.width;
    const height = imageData.height;

    const detectEdges = () => {
      const edges = [];
      for (let i = 1; i < width - 1; i++) {
        for (let j = 1; j < height - 1; j++) {
          const idx = (j * width + i) * 4;
          const center = data[idx];
          const neighbors = [
            data[((j - 1) * width + i) * 4],
            data[((j + 1) * width + i) * 4],
            data[(j * width + i - 1) * 4],
            data[(j * width + i + 1) * 4],
          ];
          const edgeStrength = neighbors.reduce(
            (sum, val) => sum + Math.abs(center - val),
            0
          );
          if (edgeStrength > 100) {
            edges.push({ x: i, y: j, strength: edgeStrength });
          }
        }
      }
      return edges;
    };

    const classifyPatterns = (edges) => {
      const palmBounds = {
        minX: Math.min(...Object.values(L).map((p) => p.x)),
        maxX: Math.max(...Object.values(L).map((p) => p.x)),
        minY: Math.min(...Object.values(L).map((p) => p.y)),
        maxY: Math.max(...Object.values(L).map((p) => p.y)),
      };

      const palmEdges = edges.filter(
        (e) =>
          e.x >= palmBounds.minX &&
          e.x <= palmBounds.maxX &&
          e.y >= palmBounds.minY &&
          e.y <= palmBounds.maxY
      );

      const whorls = palmEdges.filter((e) => e.strength > 250).length;
      const loops = palmEdges.filter((e) => e.strength > 150 && e.strength <= 250)
        .length;
      const arches = palmEdges.filter((e) => e.strength > 100 && e.strength <= 150)
        .length;

      return { whorls, loops, arches };
    };

    const edges = detectEdges();
    return classifyPatterns(edges);
  }

  detectLiveness(landmarks, previousLandmarks) {
    if (!previousLandmarks || !landmarks) {
      return { isLive: false, score: 0, details: 'Insufficient frames' };
    }

    const L = landmarks;
    const PL = previousLandmarks;

    const motionScore = this.calculateMotion(L, PL);
    const depthConsistency = this.analyzeDepthConsistency(L);
    const hand3DConsistency = this.checkHand3DConsistency(L);

    const score = (motionScore * 0.3 + depthConsistency * 0.3 + hand3DConsistency * 0.4);
    const isLive = score >= 0.60;

    return {
      isLive,
      score: Math.min(score, 1),
      details: {
        motion: motionScore,
        depth: depthConsistency,
        consistency: hand3DConsistency,
      },
    };
  }

  calculateMotion(landmarks, previousLandmarks) {
    let totalDisplacement = 0;
    let count = 0;

    for (let i = 0; i < Math.min(landmarks.length, previousLandmarks.length); i++) {
      const dist = Math.hypot(
        landmarks[i].x - previousLandmarks[i].x,
        landmarks[i].y - previousLandmarks[i].y
      );
      totalDisplacement += dist;
      count++;
    }

    const avgDisplacement = totalDisplacement / count;
    return Math.min(avgDisplacement * 10, 1);
  }

  analyzeDepthConsistency(landmarks) {
    const L = landmarks;
    const handedness = L[0];

    const proximityScores = [];
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) {
        const dist = Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y);
        proximityScores.push(Math.max(0, 1 - dist));
      }
    }

    const avgProximity =
      proximityScores.reduce((a, b) => a + b, 0) / proximityScores.length;
    return Math.min(avgProximity * 2, 1);
  }

  checkHand3DConsistency(landmarks) {
    const L = landmarks;
    const fingerTips = [L[4], L[8], L[12], L[16], L[20]];
    const palmBase = L[0];

    const distances = fingerTips.map((tip) =>
      Math.hypot(tip.x - palmBase.x, tip.y - palmBase.y)
    );

    const expectedRatio = [0.4, 0.7, 0.75, 0.7, 0.6];
    const maxDist = Math.max(...distances);

    const consistencyScores = distances.map((d, i) => {
      const normalized = d / maxDist;
      return 1 - Math.abs(normalized - expectedRatio[i]);
    });

    return consistencyScores.reduce((a, b) => a + b, 0) / consistencyScores.length;
  }

  async enrollPalm(progressCallback) {
    if (!this.modelLoaded) {
      throw new Error('MediaPipe not initialized. Call loadMediaPipe() first');
    }

    const enrollmentData = [];
    let frameCount = 0;
    let lastCapture = 0;
    let previousLandmarks = null;

    return new Promise((resolve, reject) => {
      const startTime = Date.now();

      const processFrame = async () => {
        if (!this.isRunning) return;

        if (Date.now() - startTime > this.config.ENROLLMENT_TIMEOUT) {
          reject(new Error('Enrollment timeout'));
          return;
        }

        try {
          if (this.video.readyState !== this.video.HAVE_ENOUGH_DATA) {
            requestAnimationFrame(processFrame);
            return;
          }

          const now = Date.now();
          if (now - lastCapture < this.config.FRAME_INTERVAL) {
            requestAnimationFrame(processFrame);
            return;
          }

          lastCapture = now;

          if (this.ctx && this.canvas) {
            this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
          }

          const results = await new Promise((res) => {
            this.model.onResults((r) => res(r));
            this.model.send({ image: this.video });
          });

          if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
            if (progressCallback) {
              progressCallback({
                status: 'no_hand',
                frameCount,
                message: 'No hand detected. Please show your palm clearly.',
              });
            }
            requestAnimationFrame(processFrame);
            return;
          }

          const landmarks = results.multiHandLandmarks[0];

          const liveness = this.detectLiveness(landmarks, previousLandmarks);
          if (liveness.score < this.config.LIVENESS_THRESHOLD_ENROLLMENT) {
            if (progressCallback) {
              progressCallback({
                status: 'liveness_check',
                frameCount,
                livenessScore: liveness.score,
                message: `Move your hand more naturally. Liveness: ${(liveness.score * 100).toFixed(0)}% (need ${(this.config.LIVENESS_THRESHOLD_ENROLLMENT * 100).toFixed(0)}%)`,
              });
            }
            previousLandmarks = landmarks;
            requestAnimationFrame(processFrame);
            return;
          }

          const imageData = this.ctx?.getImageData(
            0,
            0,
            this.canvas.width,
            this.canvas.height
          );
          const biometrics = this.extractPalmBiometrics(landmarks, imageData);

          if (!biometrics) {
            requestAnimationFrame(processFrame);
            return;
          }

          const quality = this.assessQuality(biometrics);
          if (quality < this.config.QUALITY_THRESHOLD_ENROLLMENT) {
            if (progressCallback) {
              progressCallback({
                status: 'quality_check',
                frameCount,
                quality,
                message: `Quality: ${quality}% (need ${this.config.QUALITY_THRESHOLD_ENROLLMENT}%). Adjust lighting and hand position.`,
              });
            }
            previousLandmarks = landmarks;
            requestAnimationFrame(processFrame);
            return;
          }

          enrollmentData.push({
            biometrics,
            quality,
            liveness: liveness.score,
            timestamp: now,
          });

          frameCount++;
          this.livenessData.push(liveness.score);

          if (progressCallback) {
            progressCallback({
              status: 'capturing',
              frameCount,
              quality,
              totalRequired: this.config.ENROLLMENT_FRAMES,
              message: `Capturing frame ${frameCount}/${this.config.ENROLLMENT_FRAMES}. Quality: ${quality}%`,
            });
          }

          if (frameCount >= this.config.ENROLLMENT_FRAMES) {
            this.stopCamera();

            const enrollmentRecord = {
              enrollmentDate: new Date().toISOString(),
              enrollmentVersion: '2.0',
              frames: enrollmentData,
              templateData: this.generateTemplate(enrollmentData),
              quality: this.calculateAverageQuality(enrollmentData),
              livenessScore: this.livenessData.reduce((a, b) => a + b, 0) / this.livenessData.length,
            };

            resolve(enrollmentRecord);
            return;
          }

          previousLandmarks = landmarks;
          requestAnimationFrame(processFrame);
        } catch (error) {
          this.stopCamera();
          reject(error);
        }
      };

      processFrame();
    });
  }

  assessQuality(biometrics) {
    let score = 100;

    const geometry = biometrics.palmGeometry;
    const minArea = 500;
    if (geometry.area < minArea) score -= 10;

    const fingers = Object.values(biometrics.fingerLengths);
    const avgFingerLength = fingers.reduce((a, b) => a + b, 0) / fingers.length;
    if (avgFingerLength < 30) score -= 10;

    const cressesDetected = biometrics.cressePatterns.detected ? 0 : 5;
    score -= cressesDetected;

    const palmPrint = biometrics.palmPrint;
    const totalPatterns = palmPrint.whorls + palmPrint.loops + palmPrint.arches;
    if (totalPatterns < 10) score -= 5;

    return Math.max(30, score);
  }

  calculateAverageQuality(enrollmentData) {
    const qualities = enrollmentData.map((d) => d.quality);
    return qualities.reduce((a, b) => a + b, 0) / qualities.length;
  }

  drawVeinVisualization(landmarks, biometrics) {
    if (!this.ctx || !this.canvas) return;

    const L = landmarks;
    const palmCenter = {
      x: (L[9].x + L[5].x + L[17].x + L[13].x) / 4,
      y: (L[9].y + L[5].y + L[17].y + L[13].y) / 4,
    };

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);

    const creaseColors = {
      lifeline: '#FF6B6B',
      heartline: '#4ECDC4',
      headline: '#45B7D1'
    };

    const cressePatterns = biometrics.cressePatterns?.patterns || [];
    
    this.ctx.lineWidth = 4;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    for (const crease of cressePatterns) {
      const color = creaseColors[crease.name] || '#FFD93D';
      this.ctx.strokeStyle = color;
      
      this.ctx.beginPath();
      this.ctx.moveTo(crease.start.x * this.canvas.width, crease.start.y * this.canvas.height);
      this.ctx.lineTo(crease.end.x * this.canvas.width, crease.end.y * this.canvas.height);
      this.ctx.stroke();

      this.ctx.fillStyle = color;
      this.ctx.beginPath();
      this.ctx.arc(crease.start.x * this.canvas.width, crease.start.y * this.canvas.height, 6, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.beginPath();
      this.ctx.arc(crease.end.x * this.canvas.width, crease.end.y * this.canvas.height, 6, 0, Math.PI * 2);
      this.ctx.fill();
    }

    this.ctx.strokeStyle = '#FFD93D';
    this.ctx.lineWidth = 3;
    this.ctx.globalAlpha = 0.6;
    
    for (let i = 0; i < 21; i++) {
      const lm = L[i];
      this.ctx.fillStyle = i % 4 === 0 ? '#FF6B6B' : i % 4 === 1 ? '#4ECDC4' : i % 4 === 2 ? '#45B7D1' : '#FFD93D';
      this.ctx.beginPath();
      this.ctx.arc(lm.x * this.canvas.width, lm.y * this.canvas.height, 4, 0, Math.PI * 2);
      this.ctx.fill();
    }

    this.ctx.globalAlpha = 1;

    for (let i = 0; i < 20; i++) {
      this.ctx.strokeStyle = '#45B7D1';
      this.ctx.lineWidth = 2;
      this.ctx.globalAlpha = 0.4;
      this.ctx.beginPath();
      this.ctx.moveTo(L[i].x * this.canvas.width, L[i].y * this.canvas.height);
      this.ctx.lineTo(L[i + 1].x * this.canvas.width, L[i + 1].y * this.canvas.height);
      this.ctx.stroke();
    }

    this.ctx.globalAlpha = 1;

    this.ctx.fillStyle = 'rgba(255, 215, 61, 0.3)';
    this.ctx.strokeStyle = '#FFD93D';
    this.ctx.lineWidth = 3;
    this.ctx.globalAlpha = 0.5;
    this.ctx.beginPath();
    this.ctx.arc(palmCenter.x * this.canvas.width, palmCenter.y * this.canvas.height, 50, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();
    this.ctx.globalAlpha = 1;

    this.ctx.font = 'bold 16px Arial';
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.strokeStyle = '#000000';
    this.ctx.lineWidth = 3;
    
    const labels = {
      lifeline: 'Life',
      heartline: 'Heart',
      headline: 'Head'
    };

    for (const crease of cressePatterns) {
      const label = labels[crease.name];
      if (label) {
        const midX = (crease.start.x + crease.end.x) / 2 * this.canvas.width;
        const midY = (crease.start.y + crease.end.y) / 2 * this.canvas.height;
        this.ctx.strokeText(label, midX + 5, midY - 10);
        this.ctx.fillText(label, midX + 5, midY - 10);
      }
    }
  }

  sanitizeObject(obj) {
    if (obj === null || obj === undefined) return null;
    if (typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) {
      return obj
        .map(item => this.sanitizeObject(item))
        .filter(item => item !== null && item !== undefined);
    }

    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== null && value !== undefined) {
        if (typeof value === 'number' && !Number.isFinite(value)) {
          sanitized[key] = 0;
        } else if (typeof value === 'object') {
          sanitized[key] = this.sanitizeObject(value);
        } else {
          sanitized[key] = value;
        }
      }
    }
    return sanitized;
  }

  generateTemplate(enrollmentData) {
    const avg = {};
    const keys = ['fingerLengths', 'palmGeometry', 'fingerAngles', 'knuckleProminences'];

    for (const key of keys) {
      avg[key] = {};
      const values = enrollmentData.map((d) => d.biometrics[key]);

      for (const subKey of Object.keys(values[0] || {})) {
        const subValues = values.map((v) => v[subKey]);
        avg[key][subKey] = subValues.reduce((a, b) => a + b, 0) / subValues.length;
      }
    }

    const creases = enrollmentData[0].biometrics.cressePatterns.patterns;
    const palmPrint = enrollmentData[0].biometrics.palmPrint;

    const template = {
      measurements: avg,
      creases,
      palmPrint,
      generatedAt: Date.now(),
    };

    return this.sanitizeObject(template);
  }

  async verifyPalm(enrollmentRecord, progressCallback) {
    if (!this.modelLoaded) {
      throw new Error('MediaPipe not initialized');
    }

    if (!enrollmentRecord?.templateData) {
      throw new Error('Invalid enrollment record');
    }

    const verificationFrames = [];
    let frameCount = 0;
    let lastCapture = 0;
    let previousLandmarks = null;
    let bestMatch = { score: 0, frame: null };

    return new Promise((resolve, reject) => {
      const startTime = Date.now();

      const processFrame = async () => {
        if (!this.isRunning) return;

        if (Date.now() - startTime > this.config.VERIFICATION_TIMEOUT) {
          this.stopCamera();
          reject(new Error('Verification timeout'));
          return;
        }

        try {
          if (this.video.readyState !== this.video.HAVE_ENOUGH_DATA) {
            requestAnimationFrame(processFrame);
            return;
          }

          const now = Date.now();
          if (now - lastCapture < this.config.FRAME_INTERVAL) {
            requestAnimationFrame(processFrame);
            return;
          }

          lastCapture = now;

          if (this.ctx && this.canvas) {
            this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
          }

          const results = await new Promise((res) => {
            this.model.onResults((r) => res(r));
            this.model.send({ image: this.video });
          });

          if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
            if (progressCallback) {
              progressCallback({
                status: 'no_hand',
                frameCount,
                message: 'No hand detected. Please show your palm clearly.',
              });
            }
            requestAnimationFrame(processFrame);
            return;
          }

          const landmarks = results.multiHandLandmarks[0];

          const liveness = this.detectLiveness(landmarks, previousLandmarks);
          if (liveness.score < this.config.LIVENESS_THRESHOLD_VERIFICATION) {
            if (progressCallback) {
              progressCallback({
                status: 'liveness_check',
                frameCount,
                livenessScore: liveness.score,
                message: `Move your hand to verify liveness. Score: ${(liveness.score * 100).toFixed(0)}% (need ${(this.config.LIVENESS_THRESHOLD_VERIFICATION * 100).toFixed(0)}%)`,
              });
            }
            previousLandmarks = landmarks;
            requestAnimationFrame(processFrame);
            return;
          }

          const imageData = this.ctx?.getImageData(
            0,
            0,
            this.canvas.width,
            this.canvas.height
          );
          const biometrics = this.extractPalmBiometrics(landmarks, imageData);

          if (!biometrics) {
            requestAnimationFrame(processFrame);
            return;
          }

          this.drawVeinVisualization(landmarks, biometrics);

          const quality = this.assessQuality(biometrics);
          if (quality < this.config.QUALITY_THRESHOLD_VERIFICATION) {
            if (progressCallback) {
              progressCallback({
                status: 'quality_check',
                frameCount,
                quality,
                message: `Quality: ${quality}% (need ${this.config.QUALITY_THRESHOLD_VERIFICATION}%). Keep hand steady.`,
              });
            }
            previousLandmarks = landmarks;
            requestAnimationFrame(processFrame);
            return;
          }

          const matchScore = this.compareBiometrics(
            biometrics,
            enrollmentRecord.templateData.measurements
          );

          verificationFrames.push({
            score: matchScore,
            quality,
            liveness: liveness.score,
            timestamp: now,
          });

          if (matchScore > bestMatch.score) {
            bestMatch = { score: matchScore, frame: verificationFrames.length - 1 };
          }

          frameCount++;

          if (progressCallback) {
            progressCallback({
              status: 'verifying',
              frameCount,
              matchScore: (matchScore * 100).toFixed(1),
              quality,
              message: `Frame ${frameCount}/${this.config.VERIFICATION_FRAMES}. Match: ${(matchScore * 100).toFixed(1)}%`,
            });
          }

          if (matchScore >= this.config.FRR_THRESHOLD) {
            this.stopCamera();
            resolve({
              success: true,
              matchScore,
              quality,
              livenessScore: liveness.score,
              frameNumber: frameCount,
              verificationRecord: {
                verificationDate: new Date().toISOString(),
                matchScore,
                quality,
                livenessScore: liveness.score,
              },
            });
            return;
          }

          if (frameCount >= this.config.VERIFICATION_FRAMES) {
            this.stopCamera();
            resolve({
              success: false,
              matchScore: bestMatch.score,
              quality: verificationFrames[bestMatch.frame].quality,
              livenessScore: verificationFrames[bestMatch.frame].liveness,
              frameNumber: frameCount,
              reason: `Best match ${(bestMatch.score * 100).toFixed(1)}% below threshold ${(this.config.FRR_THRESHOLD * 100).toFixed(1)}%`,
            });
            return;
          }

          previousLandmarks = landmarks;
          requestAnimationFrame(processFrame);
        } catch (error) {
          this.stopCamera();
          reject(error);
        }
      };

      processFrame();
    });
  }

  compareBiometrics(liveData, templateMeasurements) {
    let totalScore = 0;
    let componentCount = 0;

    const measurements = liveData.fingerLengths;
    const templateLengths = templateMeasurements.fingerLengths;

    let fingerError = 0;
    let fingerCount = 0;
    for (const key of Object.keys(measurements)) {
      const diff = Math.abs(measurements[key] - templateLengths[key]);
      const error = diff / Math.max(templateLengths[key], 0.001);
      fingerError += error;
      fingerCount++;
    }
    const fingerScore = Math.max(0, 1 - (fingerError / fingerCount) * 0.6);
    totalScore += fingerScore * 0.15;
    componentCount++;

    const palmGeometry = liveData.palmGeometry;
    const templateGeometry = templateMeasurements.palmGeometry;

    let geometryError = 0;
    let geometryCount = 0;
    for (const key of Object.keys(palmGeometry)) {
      const diff = Math.abs(palmGeometry[key] - templateGeometry[key]);
      const error = diff / Math.max(templateGeometry[key], 0.001);
      geometryError += error;
      geometryCount++;
    }
    const geometryScore = Math.max(0, 1 - (geometryError / geometryCount) * 0.6);
    totalScore += geometryScore * 0.15;
    componentCount++;

    const angles = liveData.fingerAngles;
    const templateAngles = templateMeasurements.fingerAngles;

    let angleError = 0;
    let angleCount = 0;
    for (const key of Object.keys(angles)) {
      const diff = Math.abs(angles[key] - templateAngles[key]);
      const error = diff / Math.PI;
      angleError += error;
      angleCount++;
    }
    const angleScore = Math.max(0, 1 - (angleError / angleCount) * 0.5);
    totalScore += angleScore * 0.20;
    componentCount++;

    const cresseScore = this.compareCreases(
      liveData.cressePatterns,
      templateMeasurements.cressePatterns
    );
    totalScore += cresseScore * 0.30;
    componentCount++;

    const printScore = this.comparePalmPrints(
      liveData.palmPrint,
      templateMeasurements.palmPrint
    );
    totalScore += printScore * 0.20;
    componentCount++;

    const finalScore = totalScore / componentCount;
    return Math.max(0, Math.min(1, finalScore));
  }

  compareCreases(liveCreases, templateCreases) {
    if (!liveCreases || !templateCreases) return 0;

    const livePatterns = liveCreases.patterns || [];
    const templatePatterns = templateCreases.patterns || [];

    if (livePatterns.length === 0 || templatePatterns.length === 0) return 0.3;

    let matchCount = 0;
    for (const liveCrease of livePatterns) {
      for (const templateCrease of templatePatterns) {
        if (liveCrease.name === templateCrease.name) {
          const lengthDiff = Math.abs(liveCrease.length - templateCrease.length);
          const lengthError = lengthDiff / Math.max(templateCrease.length, 0.001);
          if (lengthError < 0.15) {
            matchCount++;
          }
        }
      }
    }

    return matchCount / Math.max(livePatterns.length, 1);
  }

  comparePalmPrints(livePrint, templatePrint) {
    if (!livePrint || !templatePrint) return 0;

    const whirlMatch = Math.min(
      livePrint.whorls / Math.max(templatePrint.whorls, 1),
      templatePrint.whorls / Math.max(livePrint.whorls, 1)
    );
    const loopMatch = Math.min(
      livePrint.loops / Math.max(templatePrint.loops, 1),
      templatePrint.loops / Math.max(livePrint.loops, 1)
    );
    const archMatch = Math.min(
      livePrint.arches / Math.max(templatePrint.arches, 1),
      templatePrint.arches / Math.max(livePrint.arches, 1)
    );

    return (whirlMatch + loopMatch + archMatch) / 3;
  }

  async encryptBiometrics(enrollmentRecord, password) {
    try {
      const key = CryptoJS.SHA256(password).toString();
      const encrypted = CryptoJS.AES.encrypt(
        JSON.stringify(enrollmentRecord),
        key
      ).toString();
      return encrypted;
    } catch (error) {
      console.error('Encryption failed:', error);
      return JSON.stringify(enrollmentRecord);
    }
  }

  async decryptBiometrics(encryptedData, password) {
    try {
      const key = CryptoJS.SHA256(password).toString();
      const decrypted = CryptoJS.AES.decrypt(encryptedData, key).toString(
        CryptoJS.enc.Utf8
      );
      return JSON.parse(decrypted);
    } catch (error) {
      console.error('Decryption failed:', error);
      return null;
    }
  }

  setVerificationThreshold(threshold) {
    this.config.FRR_THRESHOLD = Math.max(0, Math.min(1, threshold));
  }

  setFalseAcceptanceRate(far) {
    this.config.FAR_THRESHOLD = Math.max(0.0001, Math.min(0.1, far));
  }

  getMetrics() {
    return {
      FAR: this.config.FAR_THRESHOLD,
      FRR: this.config.FRR_THRESHOLD,
      enrollmentFrames: this.config.ENROLLMENT_FRAMES,
      verificationFrames: this.config.VERIFICATION_FRAMES,
      qualityThresholdEnrollment: this.config.QUALITY_THRESHOLD_ENROLLMENT,
      qualityThresholdVerification: this.config.QUALITY_THRESHOLD_VERIFICATION,
      livenessThresholdEnrollment: this.config.LIVENESS_THRESHOLD_ENROLLMENT,
      livenessThresholdVerification: this.config.LIVENESS_THRESHOLD_VERIFICATION,
    };
  }
}

export const palmRecognition = new PalmRecognitionService();
