// src/nfcFileTransferService.js

// Check if NFC is supported
const isNFCSupported = () => {
  return 'NDEFReader' in window;
};

// Initialize NFC reader
const initializeNFCReader = async () => {
  if (!isNFCSupported()) {
    console.error('NFC is not supported in this browser');
    return null;
  }

  try {
    const reader = new window.NDEFReader();
    await reader.scan();
    console.log('NFC reader initialized and scanning for tags');
    return reader;
  } catch (error) {
    console.error('Error initializing NFC reader:', error);
    return null;
  }
};

// Write file data to NFC tag
const writeFileToNFC = async (fileData, fileName, fileType) => {
  if (!isNFCSupported()) {
    console.error('NFC is not supported in this browser');
    return { success: false, message: 'NFC not supported' };
  }

  try {
    const reader = new window.NDEFReader();
    await reader.scan();

    // Prepare the data to write
    const data = {
      fileName,
      fileType,
      fileData,
      timestamp: new Date().toISOString()
    };

    // Convert data to JSON string
    const jsonData = JSON.stringify(data);

    // Write data to NFC tag
    const message = new TextEncoder().encode(jsonData);
    await reader.write({ records: [{ recordType: 'text', data: message }] });

    console.log('File data written to NFC tag successfully');
    return { success: true, message: 'File written to NFC tag successfully' };
  } catch (error) {
    console.error('Error writing file to NFC tag:', error);
    return { success: false, message: 'Error writing to NFC tag' };
  }
};

// Read file data from NFC tag
const readFileFromNFC = async () => {
  if (!isNFCSupported()) {
    console.error('NFC is not supported in this browser');
    return { success: false, message: 'NFC not supported' };
  }

  try {
    const reader = new window.NDEFReader();
    await reader.scan();

    // Listen for NFC tag
    reader.onreading = (event) => {
      const message = event.message;
      const record = message.records[0];

      if (record.recordType === 'text') {
        const textDecoder = new TextDecoder();
        const jsonData = textDecoder.decode(record.data);
        const fileData = JSON.parse(jsonData);

        console.log('File data read from NFC tag:', fileData);
        return { success: true, fileData };
      }
    };

    console.log('Waiting for NFC tag to be scanned...');
  } catch (error) {
    console.error('Error reading file from NFC tag:', error);
    return { success: false, message: 'Error reading from NFC tag' };
  }
};

// Share file via NFC
const shareFileViaNFC = async (file, fileName, fileType) => {
  try {
    // Convert file to Base64
    const base64Data = await fileToBase64(file);
    
    // Write file data to NFC tag
    const result = await writeFileToNFC(base64Data, fileName, fileType);
    
    if (result.success) {
      console.log('File shared via NFC successfully');
      return { success: true, message: 'File shared via NFC successfully' };
    } else {
      console.error('Failed to share file via NFC');
      return { success: false, message: 'Failed to share file via NFC' };
    }
  } catch (error) {
    console.error('Error sharing file via NFC:', error);
    return { success: false, message: 'Error sharing file via NFC' };
  }
};

// Receive file via NFC
const receiveFileViaNFC = async () => {
  try {
    // Read file data from NFC tag
    const result = await readFileFromNFC();
    
    if (result.success) {
      console.log('File received via NFC successfully');
      return { success: true, fileData: result.fileData };
    } else {
      console.error('Failed to receive file via NFC');
      return { success: false, message: 'Failed to receive file via NFC' };
    }
  } catch (error) {
    console.error('Error receiving file via NFC:', error);
    return { success: false, message: 'Error receiving file via NFC' };
  }
};

// Helper function to convert file to Base64
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]); // Get only the Base64 data
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export { isNFCSupported, initializeNFCReader, shareFileViaNFC, receiveFileViaNFC };