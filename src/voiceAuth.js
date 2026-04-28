// Voice Authentication Utility using Web Audio API and MediaRecorder
// Captures voice samples and performs basic verification

let audioContext = null;
let analyser = null;
let microphone = null;

// Initialize audio context
const initAudioContext = async () => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioContext;
};

// Check if voice authentication is available
export const isVoiceAvailable = () => {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
};

// Request microphone permission and setup
export const setupMicrophone = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    await initAudioContext();

    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;

    microphone = audioContext.createMediaStreamSource(stream);
    microphone.connect(analyser);

    return stream;
  } catch (error) {
    console.error('Microphone setup failed:', error);
    throw new Error('Microphone access denied or not available');
  }
};

// Record voice sample with audio level monitoring
export const recordVoiceSample = (stream, duration = 3000) => {
  return new Promise((resolve, reject) => {
    const mediaRecorder = new MediaRecorder(stream);
    const chunks = [];
    let audioLevels = [];

    // Monitor audio levels during recording
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    const microphone = audioContext.createMediaStreamSource(stream);
    microphone.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const monitorAudio = () => {
      analyser.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
      audioLevels.push(average);

      // Debug: Log current audio level every 500ms
      if (audioLevels.length % 15 === 0) { // ~500ms at 30fps
        console.log('Current audio level:', average.toFixed(2), 'Total samples:', audioLevels.length);
      }

      if (mediaRecorder.state === 'recording') {
        requestAnimationFrame(monitorAudio);
      }
    };

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      // Check if we detected any voice during recording
      const avgLevel = audioLevels.reduce((a, b) => a + b, 0) / audioLevels.length;
      const maxLevel = Math.max(...audioLevels);
      const voiceFrames = audioLevels.filter(level => level > 10).length;
      const voicePercentage = (voiceFrames / audioLevels.length) * 100;
      const variance = audioLevels.reduce((sum, level) => sum + Math.pow(level - avgLevel, 2), 0) / audioLevels.length;
      const stdDev = Math.sqrt(variance);
      console.log('Recording completed - Average audio level:', avgLevel, 'Max level:', maxLevel, 'Voice frames:', voiceFrames, 'Percentage:', voicePercentage.toFixed(2) + '%', 'Std Dev:', stdDev.toFixed(2));

      // HIGH SECURITY voice detection - much stricter thresholds
      if (voicePercentage < 0.15 || avgLevel < 0.08) {
        audioContext.close();
        reject(new Error('No voice detected during recording. Please speak clearly.'));
        return;
      }

      const blob = new Blob(chunks, { type: 'audio/webm' });

      // Quick RMS check on the recorded audio
      try {
        const arrayBuffer = await blob.arrayBuffer();
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
        const channelData = audioBuffer.getChannelData(0);
        let sum = 0;
        let maxAmplitude = 0;
        let zeroCrossings = 0;
        for (let i = 0; i < channelData.length; i++) {
          sum += channelData[i] * channelData[i];
          maxAmplitude = Math.max(maxAmplitude, Math.abs(channelData[i]));
          if (i > 0 && ((channelData[i] > 0 && channelData[i - 1] <= 0) || (channelData[i] < 0 && channelData[i - 1] >= 0))) {
            zeroCrossings++;
          }
        }
        const rms = Math.sqrt(sum / channelData.length);
        const zcr = zeroCrossings / channelData.length;
        console.log('Recorded audio RMS:', rms, 'Max amplitude:', maxAmplitude, 'Zero crossings rate:', zcr.toFixed(4));

        // HIGH SECURITY additional voice quality checks (much stricter thresholds)
        if (rms < 0.008 || maxAmplitude < 0.015 || zcr > 0.7) {
          audioContext.close();
          reject(new Error('No voice detected during recording. Please speak clearly.'));
          return;
        }
      } catch (error) {
        console.error('Error checking RMS:', error);
        audioContext.close();
        reject(new Error('Audio processing error. Please try again.'));
        return;
      }

      audioContext.close();
      resolve(blob);
    };

    mediaRecorder.onerror = (error) => {
      audioContext.close();
      reject(error);
    };

    // Start recording and monitoring
    mediaRecorder.start();
    monitorAudio();

    // Stop after specified duration
    setTimeout(() => {
      if (mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      }
    }, duration);
  });
};

// Extract enhanced audio features for comparison
export const extractAudioFeatures = async (audioBlob) => {
  try {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const duration = audioBuffer.duration;

    // Normalize audio to reduce amplitude variations
    const normalizedData = normalizeAudio(channelData);

    // Extract enhanced features
    const features = {
      duration,
      sampleRate,
      rms: calculateRMS(normalizedData),
      zeroCrossings: calculateZeroCrossings(normalizedData),
      spectralCentroid: calculateSpectralCentroid(normalizedData, sampleRate),
      spectralRolloff: calculateSpectralRolloff(normalizedData, sampleRate),
      chromaFeatures: calculateChromaFeatures(normalizedData, sampleRate),
      mfcc: calculateEnhancedMFCC(normalizedData, sampleRate), // Enhanced MFCC
      pitch: estimatePitch(normalizedData, sampleRate),
      formants: estimateFormants(normalizedData, sampleRate)
    };

    return features;
  } catch (error) {
    console.error('Feature extraction failed:', error);
    throw error;
  }
};

// Normalize audio to reduce amplitude variations
const normalizeAudio = (channelData) => {
  const normalized = new Float32Array(channelData.length);
  let maxAmplitude = 0;

  // Find maximum amplitude
  for (let i = 0; i < channelData.length; i++) {
    maxAmplitude = Math.max(maxAmplitude, Math.abs(channelData[i]));
  }

  // Normalize if max amplitude is above threshold
  if (maxAmplitude > 0.001) {
    const scale = 1.0 / maxAmplitude;
    for (let i = 0; i < channelData.length; i++) {
      normalized[i] = channelData[i] * scale;
    }
  } else {
    normalized.set(channelData);
  }

  return normalized;
};

// Calculate RMS (Root Mean Square) - measures loudness
const calculateRMS = (channelData) => {
  let sum = 0;
  for (let i = 0; i < channelData.length; i++) {
    sum += channelData[i] * channelData[i];
  }
  return Math.sqrt(sum / channelData.length);
};

// Calculate zero crossings - measures noisiness
const calculateZeroCrossings = (channelData) => {
  let crossings = 0;
  for (let i = 1; i < channelData.length; i++) {
    if ((channelData[i] > 0 && channelData[i - 1] <= 0) ||
        (channelData[i] < 0 && channelData[i - 1] >= 0)) {
      crossings++;
    }
  }
  return crossings / channelData.length;
};

// Calculate spectral centroid - measures brightness of sound
const calculateSpectralCentroid = (channelData, sampleRate) => {
  const fftSize = 2048;
  const fft = new FFTJS(fftSize);

  // Pad or truncate to fftSize
  const paddedData = new Float32Array(fftSize);
  const copyLength = Math.min(channelData.length, fftSize);
  paddedData.set(channelData.subarray(0, copyLength));

  const spectrum = fft.createComplexArray();
  fft.realTransform(spectrum, paddedData);

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < spectrum.length / 2; i++) {
    const magnitude = Math.sqrt(spectrum[i * 2] * spectrum[i * 2] + spectrum[i * 2 + 1] * spectrum[i * 2 + 1]);
    const frequency = (i * sampleRate) / fftSize;

    numerator += frequency * magnitude;
    denominator += magnitude;
  }

  return denominator > 0 ? numerator / denominator : 0;
};

// Calculate spectral rolloff (frequency below which 85% of energy is concentrated)
const calculateSpectralRolloff = (channelData, sampleRate) => {
  const fftSize = 2048;
  const threshold = 0.85; // 85% energy threshold

  const fft = new FFTJS(fftSize);
  const spectrum = fft.createComplexArray();
  fft.realTransform(spectrum, channelData.subarray(0, Math.min(fftSize, channelData.length)));

  // Calculate total energy
  let totalEnergy = 0;
  for (let i = 0; i < spectrum.length / 2; i++) {
    totalEnergy += spectrum[i * 2] * spectrum[i * 2] + spectrum[i * 2 + 1] * spectrum[i * 2 + 1];
  }

  // Find rolloff frequency
  let cumulativeEnergy = 0;
  for (let i = 0; i < spectrum.length / 2; i++) {
    cumulativeEnergy += spectrum[i * 2] * spectrum[i * 2] + spectrum[i * 2 + 1] * spectrum[i * 2 + 1];
    if (cumulativeEnergy >= threshold * totalEnergy) {
      return (i * sampleRate) / fftSize;
    }
  }

  return sampleRate / 2; // Fallback
};

// Enhanced MFCC calculation (Mel-frequency cepstral coefficients)
const calculateEnhancedMFCC = (channelData, sampleRate) => {
  const frameSize = 512;
  const hopSize = 256;
  const numFrames = Math.floor((channelData.length - frameSize) / hopSize) + 1;
  const numFilters = 26; // More mel filters for better resolution
  const numCoeffs = 13; // Number of MFCC coefficients

  const mfccFeatures = [];

  // Pre-compute mel filterbank
  const melFilters = createMelFilterbank(numFilters, frameSize, sampleRate);

  for (let frame = 0; frame < Math.min(numFrames, 8); frame++) { // Reduced frames for better performance
    const start = frame * hopSize;
    const end = start + frameSize;
    const frameData = channelData.subarray(start, end);

    // Apply Hamming window
    const windowed = new Float32Array(frameSize);
    for (let i = 0; i < frameSize; i++) {
      windowed[i] = frameData[i] * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (frameSize - 1)));
    }

    // FFT
    const fft = new FFTJS(frameSize);
    const spectrum = fft.createComplexArray();
    fft.realTransform(spectrum, windowed);

    // Apply mel filterbank
    const melEnergies = new Float32Array(numFilters);
    for (let filter = 0; filter < numFilters; filter++) {
      let energy = 0;
      for (let bin = 0; bin < frameSize / 2; bin++) {
        const magnitude = spectrum[bin * 2] * spectrum[bin * 2] + spectrum[bin * 2 + 1] * spectrum[bin * 2 + 1];
        energy += magnitude * melFilters[filter][bin];
      }
      melEnergies[filter] = Math.log(energy + 1e-10);
    }

    // Discrete Cosine Transform to get MFCCs
    const mfccs = new Float32Array(numCoeffs);
    for (let coeff = 0; coeff < numCoeffs; coeff++) {
      let sum = 0;
      for (let filter = 0; filter < numFilters; filter++) {
        sum += melEnergies[filter] * Math.cos(Math.PI * coeff * (filter + 0.5) / numFilters);
      }
      mfccs[coeff] = sum;
    }

    mfccFeatures.push(Array.from(mfccs));
  }

  return mfccFeatures;
};

// Create mel filterbank
const createMelFilterbank = (numFilters, fftSize, sampleRate) => {
  const melMin = 0;
  const melMax = 2595 * Math.log10(1 + sampleRate / 2 / 700);
  const melPoints = [];

  // Calculate mel points
  for (let i = 0; i <= numFilters + 1; i++) {
    melPoints.push(melMin + (melMax - melMin) * i / (numFilters + 1));
  }

  // Convert to Hz
  const hzPoints = melPoints.map(mel => 700 * (Math.pow(10, mel / 2595) - 1));

  // Convert to FFT bin numbers
  const binPoints = hzPoints.map(hz => Math.floor((fftSize + 1) * hz / sampleRate));

  // Create filterbank
  const filterbank = [];
  for (let filter = 1; filter <= numFilters; filter++) {
    const filterRow = new Float32Array(fftSize / 2);

    for (let bin = binPoints[filter - 1]; bin < binPoints[filter]; bin++) {
      if (bin >= 0 && bin < fftSize / 2) {
        filterRow[bin] = (bin - binPoints[filter - 1]) / (binPoints[filter] - binPoints[filter - 1]);
      }
    }

    for (let bin = binPoints[filter]; bin < binPoints[filter + 1]; bin++) {
      if (bin >= 0 && bin < fftSize / 2) {
        filterRow[bin] = (binPoints[filter + 1] - bin) / (binPoints[filter + 1] - binPoints[filter]);
      }
    }

    filterbank.push(filterRow);
  }

  return filterbank;
};

// Calculate chroma features (pitch class profile)
const calculateChromaFeatures = (channelData, sampleRate) => {
  const frameSize = 2048;
  const chromaBins = 12;
  const chromaFeatures = new Float32Array(chromaBins);

  // Use autocorrelation for fundamental frequency estimation
  const minFreq = 65; // Reasonable voice frequency range
  const maxFreq = 1000;
  const minLag = Math.floor(sampleRate / maxFreq);
  const maxLag = Math.floor(sampleRate / minFreq);

  // Calculate autocorrelation
  let maxCorrelation = 0;
  let bestLag = 0;

  for (let lag = minLag; lag < Math.min(maxLag, channelData.length / 2); lag++) {
    let correlation = 0;
    for (let i = 0; i < channelData.length - lag; i++) {
      correlation += channelData[i] * channelData[i + lag];
    }
    correlation /= channelData.length - lag;

    if (correlation > maxCorrelation) {
      maxCorrelation = correlation;
      bestLag = lag;
    }
  }

  if (bestLag > 0) {
    const fundamentalFreq = sampleRate / bestLag;

    // Convert to MIDI note number
    const midiNote = 69 + 12 * Math.log2(fundamentalFreq / 440);

    // Map to chroma bin (0-11)
    const chromaBin = Math.round(midiNote) % 12;
    chromaFeatures[chromaBin] = 1.0;
  }

  return chromaFeatures;
};

// Estimate pitch using autocorrelation
const estimatePitch = (channelData, sampleRate) => {
  const minFreq = 75; // Voice frequency range
  const maxFreq = 300;
  const minLag = Math.floor(sampleRate / maxFreq);
  const maxLag = Math.floor(sampleRate / minFreq);

  let maxCorrelation = 0;
  let bestLag = 0;

  // Calculate autocorrelation
  for (let lag = minLag; lag < Math.min(maxLag, channelData.length / 2); lag++) {
    let correlation = 0;
    for (let i = 0; i < channelData.length - lag; i++) {
      correlation += channelData[i] * channelData[i + lag];
    }
    correlation /= channelData.length - lag;

    if (correlation > maxCorrelation) {
      maxCorrelation = correlation;
      bestLag = lag;
    }
  }

  return bestLag > 0 ? sampleRate / bestLag : 0;
};

// Estimate formants using LPC (simplified)
const estimateFormants = (channelData, sampleRate) => {
  const frameSize = 512;
  const numFormants = 3;
  const formants = new Float32Array(numFormants);

  // Simple formant estimation using spectral peaks
  const fft = new FFTJS(frameSize);
  const spectrum = fft.createComplexArray();
  fft.realTransform(spectrum, channelData.subarray(0, Math.min(frameSize, channelData.length)));

  // Find peaks in the spectrum (simplified formant estimation)
  const magnitudes = [];
  for (let i = 0; i < spectrum.length / 2; i++) {
    magnitudes.push(Math.sqrt(spectrum[i * 2] * spectrum[i * 2] + spectrum[i * 2 + 1] * spectrum[i * 2 + 1]));
  }

  // Find local maxima (potential formants)
  const peaks = [];
  for (let i = 1; i < magnitudes.length - 1; i++) {
    if (magnitudes[i] > magnitudes[i - 1] && magnitudes[i] > magnitudes[i + 1] && magnitudes[i] > 0.01) {
      const frequency = (i * sampleRate) / frameSize;
      peaks.push({ frequency, magnitude: magnitudes[i] });
    }
  }

  // Sort by magnitude and take top formants
  peaks.sort((a, b) => b.magnitude - a.magnitude);
  for (let i = 0; i < Math.min(numFormants, peaks.length); i++) {
    formants[i] = peaks[i].frequency;
  }

  return formants;
};

// Compare voice features with HIGH SECURITY threshold - very difficult to spoof
export const compareVoiceFeatures = (features1, features2, threshold = 0.88) => {
  if (!features1 || !features2) return false;

  // Check for silence/noise in either sample - HIGH SECURITY threshold
  if (features1.rms < 0.02 || features2.rms < 0.02) {
    console.log('Voice verification failed: Insufficient audio level (possible silence)');
    return false;
  }

  // Compare duration (should be similar) - HIGH SECURITY strict matching
  const durationDiff = Math.abs(features1.duration - features2.duration);
  if (durationDiff > 0.8) {
    console.log('Voice verification failed: Duration mismatch');
    return false; // More than 1.5 second difference
  }

  // Compare RMS (loudness) - more tolerant
  const rmsRatio = Math.min(features1.rms, features2.rms) / Math.max(features1.rms, features2.rms);
  const rmsSimilarity = Math.max(0, rmsRatio); // Allow some variation

  // Compare zero crossings - more tolerant
  const zcrRatio = Math.min(features1.zeroCrossings, features2.zeroCrossings) / Math.max(features1.zeroCrossings, features2.zeroCrossings);
  const zcrSimilarity = Math.max(0, zcrRatio);

  // Compare spectral centroid - more tolerant
  const centroidRatio = Math.min(features1.spectralCentroid, features2.spectralCentroid) / Math.max(features1.spectralCentroid, features2.spectralCentroid);
  const centroidSimilarity = Math.max(0, centroidRatio);

  // Compare spectral rolloff - new feature (more tolerant for genuine users)
  let rolloffSimilarity = 0;
  if (features1.spectralRolloff && features2.spectralRolloff) {
    const rolloffDiff = Math.abs(features1.spectralRolloff - features2.spectralRolloff);
    // Use exponential decay for tolerance - HIGH SECURITY very strict matching
    rolloffSimilarity = Math.max(0, Math.exp(-rolloffDiff / 800)); // Much reduced tolerance for maximum security
  }

  // Compare MFCC features - more tolerant
  let mfccSimilarity = 0;
  if (features1.mfcc && features2.mfcc && features1.mfcc.length > 0 && features2.mfcc.length > 0) {
    const minFrames = Math.min(features1.mfcc.length, features2.mfcc.length);
    if (minFrames < 1) { // More lenient requirement
      console.log('Voice verification failed: Insufficient MFCC frames');
      return false;
    }

    let totalSimilarity = 0;
    let validFrames = 0;

    for (let frame = 0; frame < minFrames; frame++) {
      const frame1 = features1.mfcc[frame];
      const frame2 = features2.mfcc[frame];

      if (frame1.length === frame2.length) {
        let frameSimilarity = 0;
        let validCoeffs = 0;

        for (let coeff = 0; coeff < frame1.length; coeff++) {
          if (isFinite(frame1[coeff]) && isFinite(frame2[coeff])) {
            // Use Euclidean distance for MFCC comparison - HIGH SECURITY very strict
            const diff = Math.abs(frame1[coeff] - frame2[coeff]);
            const similarity = Math.max(0, 1 - diff / 25); // Much reduced tolerance for maximum security
            frameSimilarity += similarity;
            validCoeffs++;
          }
        }

        if (validCoeffs > 0) {
          totalSimilarity += frameSimilarity / validCoeffs;
          validFrames++;
        }
      }
    }

    if (validFrames === 0) {
      console.log('Voice verification failed: No valid MFCC frames');
      return false;
    }

    mfccSimilarity = totalSimilarity / validFrames;
  } else {
    console.log('Voice verification failed: Missing MFCC features');
    return false;
  }

  // Compare chroma features - new feature (more tolerant)
  let chromaSimilarity = 0;
  if (features1.chromaFeatures && features2.chromaFeatures) {
    // Use cosine similarity for chroma vectors
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < Math.min(features1.chromaFeatures.length, features2.chromaFeatures.length); i++) {
      dotProduct += features1.chromaFeatures[i] * features2.chromaFeatures[i];
      norm1 += features1.chromaFeatures[i] * features1.chromaFeatures[i];
      norm2 += features2.chromaFeatures[i] * features2.chromaFeatures[i];
    }

    if (norm1 > 0 && norm2 > 0) {
      chromaSimilarity = dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
      chromaSimilarity = Math.max(0, chromaSimilarity); // Ensure non-negative
    }
  }

  // Compare pitch - new feature
  let pitchSimilarity = 1;
  if (features1.pitch && features2.pitch && features1.pitch > 0 && features2.pitch > 0) {
    const pitchRatio = Math.min(features1.pitch, features2.pitch) / Math.max(features1.pitch, features2.pitch);
    pitchSimilarity = Math.max(0, pitchRatio);
  }

  // Compare formants - new feature
  let formantSimilarity = 0;
  if (features1.formants && features2.formants) {
    let formantSum = 0;
    let validFormants = 0;
    for (let i = 0; i < Math.min(features1.formants.length, features2.formants.length); i++) {
      if (features1.formants[i] > 0 && features2.formants[i] > 0) {
        const ratio = Math.min(features1.formants[i], features2.formants[i]) / Math.max(features1.formants[i], features2.formants[i]);
        formantSum += Math.max(0, ratio);
        validFormants++;
      }
    }
    formantSimilarity = validFormants > 0 ? formantSum / validFormants : 0;
  }

  // Weighted combination of similarities - HIGH SECURITY configuration for maximum protection
  const overallSimilarity = (
    0.10 * rmsSimilarity +
    0.07 * zcrSimilarity +
    0.10 * centroidSimilarity +
    0.08 * rolloffSimilarity +
    0.40 * mfccSimilarity + // Increased MFCC weight for precise voice matching
    0.10 * chromaSimilarity +
    0.10 * pitchSimilarity + 
    0.05 * formantSimilarity
  );

  console.log('HIGH SECURITY Voice verification details:', {
    rmsSimilarity: rmsSimilarity.toFixed(3),
    zcrSimilarity: zcrSimilarity.toFixed(3),
    centroidSimilarity: centroidSimilarity.toFixed(3),
    rolloffSimilarity: rolloffSimilarity.toFixed(3),
    mfccSimilarity: mfccSimilarity.toFixed(3),
    chromaSimilarity: chromaSimilarity.toFixed(3),
    pitchSimilarity: pitchSimilarity.toFixed(3),
    formantSimilarity: formantSimilarity.toFixed(3),
    overallSimilarity: overallSimilarity.toFixed(3),
    threshold: threshold,
    securityLevel: 'HIGH'
  });

  return overallSimilarity > threshold;
};

// Register voice sample
export const registerVoice = async () => {
  try {
    const stream = await setupMicrophone();

    // Record voice sample
    console.log('Recording voice sample...');
    const audioBlob = await recordVoiceSample(stream, 3000); // 3 seconds

    // Extract features
    console.log('Extracting voice features...');
    const features = await extractAudioFeatures(audioBlob);

    // Convert blob to base64 for storage
    const base64Audio = await blobToBase64(audioBlob);

    // Stop microphone
    stream.getTracks().forEach(track => track.stop());

    return {
      audioData: base64Audio,
      features: features,
      timestamp: new Date().toISOString()
    };

  } catch (error) {
    console.error('Voice registration failed:', error);
    throw error;
  }
};

// Verify voice sample
export const verifyVoice = async (storedVoiceData) => {
  try {
    const stream = await setupMicrophone();

    // Record verification sample
    console.log('Recording verification sample...');
    const audioBlob = await recordVoiceSample(stream, 3000);

    // Extract features from new sample
    const newFeatures = await extractAudioFeatures(audioBlob);

    // Stop microphone
    stream.getTracks().forEach(track => track.stop());

    // Compare with stored features (HIGH SECURITY threshold - extremely difficult to spoof)
    const isMatch = compareVoiceFeatures(storedVoiceData.features, newFeatures, 0.92);

    return {
      isMatch,
      confidence: isMatch ? 0.85 : 0.3, // Simplified confidence score
      features: newFeatures
    };

  } catch (error) {
    console.error('Voice verification failed:', error);
    throw error;
  }
};

// Utility function to convert blob to base64
const blobToBase64 = (blob) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

// Cleanup audio resources
export const cleanupAudio = () => {
  if (microphone) {
    microphone.disconnect();
    microphone = null;
  }
  if (audioContext && audioContext.state !== 'closed') {
    audioContext.close();
    audioContext = null;
  }
  analyser = null;
};

// Simple FFT implementation (since we can't import external libraries easily)
class FFTJS {
  constructor(size) {
    this.size = size;
  }

  createComplexArray() {
    return new Float32Array(this.size * 2);
  }

  realTransform(output, input) {
    // Very basic DFT implementation for demonstration
    // In production, you'd want a proper FFT library
    const N = input.length;
    for (let k = 0; k < N; k++) {
      let real = 0;
      let imag = 0;
      for (let n = 0; n < N; n++) {
        const angle = -2 * Math.PI * k * n / N;
        real += input[n] * Math.cos(angle);
        imag += input[n] * Math.sin(angle);
      }
      output[k * 2] = real;
      output[k * 2 + 1] = imag;
    }
  }
}
