/**
 * Advanced Device Fingerprinting Utility
 * Generates robust device IDs based on hardware and browser characteristics
 * Similar to algorithms used in popular banking and security apps
 */

import CryptoJS from 'crypto-js';

// Device fingerprinting components
const fingerprintComponents = {
  // Hardware characteristics
  screen: () => ({
    width: screen.width,
    height: screen.height,
    colorDepth: screen.colorDepth,
    pixelRatio: window.devicePixelRatio,
    availWidth: screen.availWidth,
    availHeight: screen.availHeight,
    orientation: screen.orientation?.type || 'unknown'
  }),

  // Canvas fingerprinting (GPU-based)
  canvas: () => {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillText('Device Fingerprint Test', 2, 2);
      ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
      ctx.fillRect(100, 5, 80, 20);
      return canvas.toDataURL();
    } catch (e) {
      return 'canvas-failed';
    }
  },

  // WebGL fingerprinting
  webgl: () => {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return 'webgl-not-supported';

      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        vendor: gl.getParameter(gl.VENDOR),
        renderer: gl.getParameter(gl.RENDERER),
        version: gl.getParameter(gl.VERSION),
        shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
        debugVendor: debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : 'unknown',
        debugRenderer: debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : 'unknown'
      };
    } catch (e) {
      return 'webgl-failed';
    }
  },

  // Browser and system characteristics
  navigator: () => ({
    userAgent: navigator.userAgent,
    language: navigator.language,
    languages: navigator.languages?.join(','),
    platform: navigator.platform,
    cookieEnabled: navigator.cookieEnabled,
    doNotTrack: navigator.doNotTrack,
    hardwareConcurrency: navigator.hardwareConcurrency,
    maxTouchPoints: navigator.maxTouchPoints,
    deviceMemory: navigator.deviceMemory
  }),

  // Timezone and locale
  timezone: () => ({
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    timezoneOffset: new Date().getTimezoneOffset()
  }),

  // Audio context fingerprinting
  audio: () => {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const analyser = audioContext.createAnalyser();
      oscillator.connect(analyser);
      analyser.connect(audioContext.destination);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      analyser.getByteFrequencyData(dataArray);

      oscillator.frequency.setValueAtTime(10000, audioContext.currentTime);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.1);

      return Array.from(dataArray.slice(0, 10)).join(',');
    } catch (e) {
      return 'audio-failed';
    }
  },

  // Battery API (if available)
  battery: async () => {
    try {
      if ('getBattery' in navigator) {
        const battery = await navigator.getBattery();
        return {
          charging: battery.charging,
          chargingTime: battery.chargingTime,
          dischargingTime: battery.dischargingTime,
          level: Math.round(battery.level * 100) / 100
        };
      }
      return 'battery-not-supported';
    } catch (e) {
      return 'battery-failed';
    }
  },

  // Connection information
  connection: () => {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!connection) return 'connection-not-supported';

    return {
      effectiveType: connection.effectiveType,
      downlink: connection.downlink,
      rtt: connection.rtt,
      saveData: connection.saveData
    };
  },

  // Plugins (legacy but still useful)
  plugins: () => {
    const plugins = [];
    for (let i = 0; i < navigator.plugins.length; i++) {
      plugins.push(navigator.plugins[i].name);
    }
    return plugins.sort().join(',');
  },

  // Touch capabilities
  touch: () => ({
    touchSupport: 'ontouchstart' in window,
    maxTouchPoints: navigator.maxTouchPoints || 0,
    touchEvent: typeof TouchEvent !== 'undefined'
  }),

  // Geolocation availability
  geolocation: () => ({
    geolocation: 'geolocation' in navigator
  }),

  // WebRTC capabilities
  webrtc: () => ({
    rtcPeerConnection: typeof RTCPeerConnection !== 'undefined',
    rtcDataChannel: typeof RTCDataChannel !== 'undefined'
  })
};

/**
 * Generate a comprehensive device fingerprint
 * @returns {Promise<string>} SHA-256 hash of device characteristics
 */
export const generateDeviceFingerprint = async () => {
  try {
    // Collect all fingerprint components
    const components = {};

    // Synchronous components
    components.screen = fingerprintComponents.screen();
    components.navigator = fingerprintComponents.navigator();
    components.timezone = fingerprintComponents.timezone();
    components.canvas = fingerprintComponents.canvas();
    components.webgl = fingerprintComponents.webgl();
    components.connection = fingerprintComponents.connection();
    components.plugins = fingerprintComponents.plugins();
    components.touch = fingerprintComponents.touch();
    components.geolocation = fingerprintComponents.geolocation();
    components.webrtc = fingerprintComponents.webrtc();

    // Asynchronous components
    components.audio = fingerprintComponents.audio();
    components.battery = await fingerprintComponents.battery();

    // Create a deterministic string representation
    const fingerprintString = JSON.stringify(components, Object.keys(components).sort());

    // Generate SHA-256 hash
    const hash = CryptoJS.SHA256(fingerprintString).toString();

    // Create device ID with prefix and truncated hash for readability
    const deviceId = 'DEV-' + hash.substring(0, 16).toUpperCase();

    return deviceId;
  } catch (error) {
    console.error('Device fingerprinting failed:', error);
    // Fallback to a simpler fingerprint if advanced fails
    const fallback = navigator.userAgent + screen.width + screen.height + new Date().getTimezoneOffset();
    const hash = CryptoJS.SHA256(fallback).toString();
    return 'DEV-' + hash.substring(0, 16).toUpperCase();
  }
};

/**
 * Verify if current device matches stored fingerprint
 * @param {string} storedDeviceId - Device ID stored during registration
 * @returns {Promise<boolean>} Whether device matches
 */
export const verifyDeviceFingerprint = async (storedDeviceId) => {
  try {
    const currentDeviceId = await generateDeviceFingerprint();
    return currentDeviceId === storedDeviceId;
  } catch (error) {
    console.error('Device verification failed:', error);
    return false;
  }
};

/**
 * Get current device fingerprint for storage
 * @returns {Promise<string>} Device fingerprint
 */
export const getCurrentDeviceFingerprint = async () => {
  return await generateDeviceFingerprint();
};

/**
 * Enhanced device ID generation with entropy boost
 * Adds additional entropy to prevent collisions
 */
export const generateEnhancedDeviceId = async () => {
  const baseFingerprint = await generateDeviceFingerprint();

  // Add timestamp entropy (changes every few hours to allow for system updates)
  const timestamp = Math.floor(Date.now() / (1000 * 60 * 60 * 4)); // 4-hour windows
  const entropy = Math.random().toString(36).substring(2, 8);

  const enhancedString = `${baseFingerprint}-${timestamp}-${entropy}`;
  const hash = CryptoJS.SHA256(enhancedString).toString();

  return 'DEV-' + hash.substring(0, 16).toUpperCase();
};
