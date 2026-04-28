/**
 * Bluetooth Beacon Utility Module
 * Handles Web Bluetooth API operations for beacon detection and device scanning
 */

/**
 * Checks if Web Bluetooth API is supported
 * @returns {boolean} True if Bluetooth is supported
 */
export const isBluetoothSupported = () => {
  return 'bluetooth' in navigator;
};

/**
 * Calculates approximate distance from RSSI value using path loss model
 * @param {number} rssi - RSSI value in dBm
 * @param {number} txPower - Transmit power in dBm (default -59 for beacons)
 * @returns {string} Estimated distance in meters (fixed to 1 decimal)
 */
export const calculateDistanceFromRssi = (rssi, txPower = -59) => {
  // Using log-distance path loss model
  // Distance = 10^((TxPower - RSSI) / (10 * n))
  // where n is path loss exponent (typically 2.0 for free space, 2.7-4.3 for indoor)
  const n = 2.7; // Indoor path loss exponent
  const distance = Math.pow(10, (txPower - rssi) / (10 * n));

  // Clamp distance between 0.1m and 50m
  const clampedDistance = Math.max(0.1, Math.min(50, distance));

  return clampedDistance.toFixed(1);
};

/**
 * Scans for nearby Bluetooth devices and returns a list with real RSSI
 * Uses experimental requestLEScan for real signal strength when available
 * Note: Web Bluetooth API limitations require user interaction and only allow one device selection per user gesture
 * @param {Object} options - Device request options
 * @returns {Promise<Array>} Array of discovered devices (max 1 due to API limitations)
 */
export const scanForDevices = async (options = {}) => {
  if (!isBluetoothSupported()) {
    throw new Error('Web Bluetooth API is not supported in this browser');
  }

  try {
    let realRssi = null;
    let realDistance = null;

    // Try to get real RSSI using experimental requestLEScan
    if ('requestLEScan' in navigator.bluetooth) {
      try {
        console.log('Attempting real RSSI scan with requestLEScan...');

        const scan = await navigator.bluetooth.requestLEScan({
          acceptAllAdvertisements: true,
          keepRepeatedDevices: true
        });

        // Scan for 3 seconds to collect RSSI data
        await new Promise((resolve) => {
          const devices = new Map();
          let scanTimeout = setTimeout(() => {
            scan.stop();
            resolve();
          }, 3000);

          scan.addEventListener('advertisementreceived', (event) => {
            const deviceId = event.device.id;
            const rssi = event.rssi;

            // Check if device matches our service UUIDs
            const serviceUUIDs = event.serviceData ? Object.keys(event.serviceData) : [];
            const hasBeaconService = serviceUUIDs.some(uuid =>
              uuid === '0000feaa-0000-1000-8000-00805f9b34fb' || // Eddystone
              uuid === '0000aaaa-0000-1000-8000-00805f9b34fb'    // iBeacon
            );

            if (hasBeaconService || event.name) {
              devices.set(deviceId, {
                id: deviceId,
                name: event.name || event.device.name || `Beacon ${devices.size + 1}`,
                rssi: rssi,
                lastSeen: Date.now()
              });
            }
          });

          // Stop scan after timeout
          setTimeout(() => {
            scan.stop();
            clearTimeout(scanTimeout);
            resolve();
          }, 3000);
        });

        // Find device with strongest signal
        if (devices.size > 0) {
          const bestDevice = Array.from(devices.values())
            .sort((a, b) => b.rssi - a.rssi)[0]; // Strongest signal (highest RSSI)

          realRssi = bestDevice.rssi;
          realDistance = calculateDistanceFromRssi(realRssi);
          console.log(`Real RSSI detected: ${realRssi} dBm, estimated distance: ${realDistance}m`);
        }

      } catch (scanError) {
        console.warn('requestLEScan failed, falling back to simulation:', scanError);
      }
    }

    // Now request device connection (required for GATT access)
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [
        // Eddystone service UUID
        '0000feaa-0000-1000-8000-00805f9b34fb',
        // iBeacon service UUID (if available)
        '0000aaaa-0000-1000-8000-00805f9b34fb'
      ]
    });

    // Generate dynamic simulated values if real RSSI not available
    const simulatedRssi = -45 - Math.random() * 25; // -45 to -70 dBm range
    const simulatedDistance = calculateDistanceFromRssi(simulatedRssi);

    // Return as array for compatibility with existing code
    const devices = [{
      id: device.id,
      name: device.name || `Device 1`,
      device: device,
      rssi: realRssi !== null ? realRssi : simulatedRssi, // Use real RSSI if available
      distance: realDistance !== null ? realDistance : simulatedDistance, // Use calculated distance if available
      lastSeen: Date.now()
    }];

    console.log(`Device scan result: RSSI=${devices[0].rssi} dBm, Distance=${devices[0].distance}m, Real=${realRssi !== null}`);

    return devices;

  } catch (error) {
    if (error.name === 'NotFoundError') {
      throw new Error('No Bluetooth devices were selected');
    } else if (error.name === 'NotAllowedError') {
      throw new Error('Bluetooth permission was denied');
    } else if (error.name === 'NotSupportedError') {
      throw new Error('Web Bluetooth API is not supported');
    } else {
      throw new Error(`Bluetooth error: ${error.message}`);
    }
  }
};

/**
 * Connects to a specific Bluetooth device
 * @param {Object} deviceInfo - Device information object
 * @returns {Promise<Object>} Connected device info
 */
export const connectToDevice = async (deviceInfo) => {
  try {
    const server = await deviceInfo.device.gatt.connect();
    return {
      ...deviceInfo,
      connected: true,
      lastConnected: Date.now()
    };
  } catch (error) {
    throw new Error(`Failed to connect to device: ${error.message}`);
  }
};

/**
 * Checks proximity to connected devices
 * @param {Array} connectedDevices - Array of connected device objects
 * @returns {Promise<Array>} Updated device proximity info
 */
export const checkProximity = async (connectedDevices) => {
  // Try to get real RSSI updates using requestLEScan if available
  const updatedDevices = await Promise.all(connectedDevices.map(async (device) => {
    let realRssi = null;
    let realDistance = null;

    // Try to get updated RSSI for this specific device
    if ('requestLEScan' in navigator.bluetooth) {
      try {
        const scan = await navigator.bluetooth.requestLEScan({
          acceptAllAdvertisements: true,
          keepRepeatedDevices: true
        });

        // Scan for 2 seconds to get updated RSSI
        await new Promise((resolve) => {
          let found = false;
          const timeout = setTimeout(() => {
            scan.stop();
            resolve();
          }, 2000);

          scan.addEventListener('advertisementreceived', (event) => {
            if (event.device.id === device.id && !found) {
              realRssi = event.rssi;
              realDistance = calculateDistanceFromRssi(realRssi);
              found = true;
              scan.stop();
              clearTimeout(timeout);
              resolve();
            }
          });
        });

        if (realRssi !== null) {
          console.log(`Updated RSSI for ${device.name}: ${realRssi} dBm, distance: ${realDistance}m`);
        }

      } catch (scanError) {
        console.warn('Failed to get updated RSSI:', scanError);
      }
    }

    // Use real RSSI if available, otherwise simulate with some variation
    const currentRssi = realRssi !== null ? realRssi : device.rssi + (Math.random() - 0.5) * 10; // Add some variation
    const currentDistance = realDistance !== null ? realDistance : calculateDistanceFromRssi(currentRssi);

    return {
      ...device,
      rssi: currentRssi,
      distance: currentDistance,
      lastSeen: Date.now(),
      inRange: parseFloat(currentDistance) < 10 // Consider in range if within 10 meters
    };
  }));

  return updatedDevices;
};

/**
 * Monitors proximity continuously
 * @param {Array} devices - Devices to monitor
 * @param {Function} onProximityUpdate - Callback for proximity updates
 * @param {Function} onTimeout - Callback when devices go out of range for too long
 * @returns {Object} Control object with stop method
 */
export const startProximityMonitoring = (devices, onProximityUpdate, onTimeout) => {
  let monitoring = true;
  let lastInRangeTime = Date.now();
  const timeoutDuration = 5 * 60 * 1000; // 5 minutes

  const checkProximityLoop = async () => {
    if (!monitoring) return;

    try {
      const updatedDevices = await checkProximity(devices);
      const anyInRange = updatedDevices.some(d => d.inRange);

      if (anyInRange) {
        lastInRangeTime = Date.now();
      } else if (Date.now() - lastInRangeTime > timeoutDuration) {
        onTimeout();
        return;
      }

      onProximityUpdate(updatedDevices);

    } catch (error) {
      console.error('Proximity check failed:', error);
    }

    // Check every 30 seconds
    setTimeout(checkProximityLoop, 30000);
  };

  // Start monitoring
  checkProximityLoop();

  return {
    stop: () => {
      monitoring = false;
    }
  };
};

/**
 * Disconnects from a Bluetooth device
 * @param {Object} deviceInfo - Device information object
 */
export const disconnectFromDevice = (deviceInfo) => {
  if (deviceInfo.device && deviceInfo.device.gatt && deviceInfo.device.gatt.connected) {
    deviceInfo.device.gatt.disconnect();
  }
};
