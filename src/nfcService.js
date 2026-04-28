/* global NDEFReader */

// Check if NFC is supported
export const isNfcSupported = () => {
  return 'NDEFReader' in window;
};

// Scan for NFC tags
export const scanNfcTag = async (onReading, onError) => {
  if (!isNfcSupported()) {
    if (onError) onError(new Error('NFC not supported on this device'));
    return null;
  }

  try {
    const ndef = new NDEFReader();
    await ndef.scan();
    
    const handleReading = ({ serialNumber, message }) => {
      // We primarily use serialNumber for identification
      // But we also pass the message in case we want to read records later
      if (onReading) {
        onReading({ serialNumber, message });
      }
    };

    const handleError = (error) => {
      if (onError) onError(error);
    };

    ndef.addEventListener("reading", handleReading);
    ndef.addEventListener("readingerror", handleError);

    return () => {
      // Cleanup function
      ndef.removeEventListener("reading", handleReading);
      ndef.removeEventListener("readingerror", handleError);
      // Note: ndef.stop() is not widely supported yet or might behave differently
      // usually abort controller is used but NDEFReader.scan() doesn't take signal in all implementations yet
    };
  } catch (error) {
    if (onError) onError(error);
    return null;
  }
};
