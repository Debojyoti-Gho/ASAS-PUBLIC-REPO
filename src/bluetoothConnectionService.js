const BLUETOOTH_SERVICE_UUID = 'a9a19e51-1a1a-5f5f-90c8-9c89b1e0a6b1';
const BLUETOOTH_CHAR_WRITE = 'a9a19e51-1a1a-5f5f-90c8-9c89b1e0a6b2';
const BLUETOOTH_CHAR_NOTIFY = 'a9a19e51-1a1a-5f5f-90c8-9c89b1e0a6b3';

let activeConnections = new Map();

export const isBluetoothAvailable = () => {
  return 'bluetooth' in navigator;
};

export const initiateBluetoothPairing = async (targetDevice) => {
  if (!isBluetoothAvailable()) {
    return { 
      success: false, 
      error: 'Bluetooth not available. Use File Transfer instead.' 
    };
  }

  try {
    const device = await navigator.bluetooth.requestDevice({
      filters: [
        { services: [BLUETOOTH_SERVICE_UUID] },
        { namePrefix: 'Attendance' }
      ],
      optionalServices: [BLUETOOTH_SERVICE_UUID],
      acceptAllDevices: false
    });

    if (!device) {
      return { 
        success: false, 
        error: 'No Bluetooth devices found. Make sure the other device is in pairing mode.' 
      };
    }

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(BLUETOOTH_SERVICE_UUID);
    const writeChar = await service.getCharacteristic(BLUETOOTH_CHAR_WRITE);
    const notifyChar = await service.getCharacteristic(BLUETOOTH_CHAR_NOTIFY);

    await notifyChar.startNotifications();

    const connectionId = `${targetDevice.userId}_${Date.now()}`;
    activeConnections.set(connectionId, {
      device,
      server,
      writeChar,
      notifyChar,
      targetDevice,
      connectedAt: Date.now()
    });

    return { success: true, connectionId, device };
  } catch (error) {
    console.error('Bluetooth pairing failed:', error);
    const errorMessage = error.name === 'NotFoundError' 
      ? 'No Bluetooth device selected or device not found.'
      : error.name === 'SecurityError'
      ? 'Bluetooth pairing requires HTTPS or localhost.'
      : error.message || 'Bluetooth pairing failed.';
    return { success: false, error: errorMessage };
  }
};

export const sendDataOverBluetooth = async (connectionId, data) => {
  try {
    const connection = activeConnections.get(connectionId);
    if (!connection) {
      return { success: false, error: 'Connection not found' };
    }

    const encoder = new TextEncoder();
    const encodedData = encoder.encode(JSON.stringify(data));

    if (encodedData.length > 512) {
      return { success: false, error: 'Data too large (max 512 bytes)' };
    }

    await connection.writeChar.writeValue(encodedData);

    return { success: true };
  } catch (error) {
    console.error('Failed to send data over Bluetooth:', error);
    return { success: false, error: error.message };
  }
};

export const listenBluetoothData = (connectionId, callback) => {
  const connection = activeConnections.get(connectionId);
  if (!connection) return () => {};

  const handleNotification = (event) => {
    const decoder = new TextDecoder('utf-8');
    const data = decoder.decode(event.target.value);
    
    try {
      const parsedData = JSON.parse(data);
      callback(parsedData);
    } catch (error) {
      console.error('Failed to parse Bluetooth data:', error);
    }
  };

  connection.notifyChar.addEventListener('characteristicvaluechanged', handleNotification);

  return () => {
    connection.notifyChar.removeEventListener('characteristicvaluechanged', handleNotification);
  };
};

export const disconnectBluetooth = async (connectionId) => {
  try {
    const connection = activeConnections.get(connectionId);
    if (!connection) {
      return { success: false, error: 'Connection not found' };
    }

    await connection.notifyChar.stopNotifications();
    connection.server.disconnect();
    activeConnections.delete(connectionId);

    return { success: true };
  } catch (error) {
    console.error('Failed to disconnect Bluetooth:', error);
    return { success: false, error: error.message };
  }
};

export const transferFileOverBluetooth = async (connectionId, file, onProgress) => {
  try {
    const connection = activeConnections.get(connectionId);
    if (!connection) {
      return { success: false, error: 'Connection not found' };
    }

    const reader = new FileReader();
    
    return new Promise((resolve) => {
      reader.onload = async (event) => {
        try {
          const fileData = event.target.result;
          const chunkSize = 480;
          const totalChunks = Math.ceil(fileData.byteLength / chunkSize);

          const metadata = {
            type: 'file_transfer_start',
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type,
            totalChunks,
            timestamp: Date.now()
          };

          await sendDataOverBluetooth(connectionId, metadata);

          for (let i = 0; i < totalChunks; i++) {
            const start = i * chunkSize;
            const end = Math.min(start + chunkSize, fileData.byteLength);
            const chunk = fileData.slice(start, end);

            const chunkData = {
              type: 'file_chunk',
              chunkIndex: i,
              totalChunks,
              data: btoa(String.fromCharCode(...new Uint8Array(chunk)))
            };

            await sendDataOverBluetooth(connectionId, chunkData);

            if (onProgress) {
              onProgress(((i + 1) / totalChunks) * 100);
            }
          }

          const endData = {
            type: 'file_transfer_complete',
            fileName: file.name,
            checksum: calculateChecksum(fileData)
          };

          await sendDataOverBluetooth(connectionId, endData);

          resolve({ success: true, fileName: file.name });
        } catch (error) {
          resolve({ success: false, error: error.message });
        }
      };

      reader.onerror = () => {
        resolve({ success: false, error: 'Failed to read file' });
      };

      reader.readAsArrayBuffer(file);
    });
  } catch (error) {
    console.error('File transfer failed:', error);
    return { success: false, error: error.message };
  }
};

const calculateChecksum = (data) => {
  let checksum = 0;
  const uint8 = new Uint8Array(data);
  for (let i = 0; i < uint8.length; i++) {
    checksum = (checksum + uint8[i]) % 256;
  }
  return checksum;
};

export const getActiveConnections = () => {
  return Array.from(activeConnections.entries()).map(([id, conn]) => ({
    connectionId: id,
    targetUser: conn.targetDevice.fullName,
    connectedAt: conn.connectedAt
  }));
};
