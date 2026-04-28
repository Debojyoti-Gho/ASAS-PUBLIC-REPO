import { db } from './firebaseConfig';
import { ref as dbRef, set, update, remove, onValue, off } from 'firebase/database';

const TRANSFERS_PATH = 'fileTransfers';
const CHUNK_SIZE = 64 * 1024;

const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const initiateFileTransfer = async (file, fromUserId, toUserId, connectionId) => {
  try {
    const transferId = `${fromUserId}_${toUserId}_${Date.now()}`;

    let base64Data = '';
    let uploadedBytes = 0;

    const base64 = await fileToBase64(file);
    base64Data = base64.split(',')[1];

    const totalBytes = Math.ceil((base64Data.length * 3) / 4);
    const totalChunks = Math.ceil(base64Data.length / CHUNK_SIZE);

    await set(dbRef(db, `${TRANSFERS_PATH}/${transferId}`), {
      transferId,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      fromUserId,
      toUserId,
      connectionId,
      status: 'uploading',
      progress: 0,
      totalChunks,
      uploadedChunks: 0,
      bytesTransferred: 0,
      totalBytes,
      uploadStartedAt: Date.now(),
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000
    });

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, base64Data.length);
      const chunk = base64Data.substring(start, end);

      await set(dbRef(db, `${TRANSFERS_PATH}/${transferId}/chunks/${i}`), {
        data: chunk,
        index: i,
        timestamp: Date.now()
      });

      uploadedBytes += chunk.length;
      const progress = Math.round((uploadedBytes / base64Data.length) * 100);

      await update(dbRef(db, `${TRANSFERS_PATH}/${transferId}`), {
        progress,
        uploadedChunks: i + 1,
        bytesTransferred: uploadedBytes,
        lastUpdated: Date.now()
      });
    }

    await update(dbRef(db, `${TRANSFERS_PATH}/${transferId}`), {
      status: 'completed',
      progress: 100,
      uploadCompletedAt: Date.now()
    });

    return {
      success: true,
      transferId,
      fileName: file.name,
      fileSize: file.size
    };
  } catch (error) {
    console.error('File transfer failed:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

export const listenToTransferProgress = (transferId, callback) => {
  const transferRef = dbRef(db, `${TRANSFERS_PATH}/${transferId}`);

  const listener = onValue(transferRef, (snapshot) => {
    if (snapshot.exists()) {
      callback(snapshot.val());
    }
  });

  return () => off(transferRef, listener);
};

export const downloadTransferredFile = async (transferId, fileName) => {
  try {
    const snapshot = await new Promise((resolve) => {
      const listener = onValue(dbRef(db, `${TRANSFERS_PATH}/${transferId}/chunks`), resolve, { onlyOnce: true });
    });

    if (!snapshot.exists()) {
      return { success: false, error: 'File chunks not found' };
    }

    const chunks = snapshot.val();
    let base64Data = '';

    const sortedChunks = Object.values(chunks).sort((a, b) => a.index - b.index);
    for (const chunk of sortedChunks) {
      base64Data += chunk.data;
    }

    const binaryString = atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const blob = new Blob([bytes]);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    return { success: true };
  } catch (error) {
    console.error('Download failed:', error);
    return { success: false, error: error.message };
  }
};

export const cancelFileTransfer = async (transferId) => {
  try {
    await remove(dbRef(db, `${TRANSFERS_PATH}/${transferId}`));
    return { success: true };
  } catch (error) {
    console.error('Failed to cancel transfer:', error);
    return { success: false, error: error.message };
  }
};

export const getTransferInfo = async (transferId) => {
  try {
    return new Promise((resolve) => {
      const listener = onValue(
        dbRef(db, `${TRANSFERS_PATH}/${transferId}`),
        (snapshot) => {
          off(dbRef(db, `${TRANSFERS_PATH}/${transferId}`), listener);
          if (snapshot.exists()) {
            resolve({ success: true, data: snapshot.val() });
          } else {
            resolve({ success: false, error: 'Transfer not found' });
          }
        },
        { onlyOnce: true }
      );
    });
  } catch (error) {
    console.error('Failed to get transfer info:', error);
    return { success: false, error: error.message };
  }
};

export const cleanupExpiredTransfers = async () => {
  try {
    return new Promise((resolve) => {
      const listener = onValue(
        dbRef(db, TRANSFERS_PATH),
        async (snapshot) => {
          off(dbRef(db, TRANSFERS_PATH), listener);

          if (!snapshot.exists()) {
            resolve({ success: true });
            return;
          }

          const now = Date.now();
          const transfers = snapshot.val();

          for (const [transferId, transfer] of Object.entries(transfers)) {
            if (transfer.expiresAt && now > transfer.expiresAt) {
              await cancelFileTransfer(transferId);
            }
          }

          resolve({ success: true });
        },
        { onlyOnce: true }
      );
    });
  } catch (error) {
    console.error('Cleanup failed:', error);
    return { success: false, error: error.message };
  }
};

export const listenToReceivedFiles = (userId, callback) => {
  const transfersRef = dbRef(db, TRANSFERS_PATH);

  const listener = onValue(transfersRef, (snapshot) => {
    if (!snapshot.exists()) {
      callback([]);
      return;
    }

    const allTransfers = snapshot.val();
    const receivedFiles = Object.entries(allTransfers)
      .filter(([key, transfer]) => {
        return (
          transfer &&
          typeof transfer === 'object' &&
          !key.includes('chunks') &&
          transfer.toUserId === userId &&
          transfer.status === 'completed'
        );
      })
      .map(([, transfer]) => transfer);

    callback(receivedFiles);
  });

  return () => off(transfersRef, listener);
};
