// src/personalSafeService.js
import { db } from './firebaseConfig';
import { ref, push, get, update, remove } from 'firebase/database';

// Convert file to Base64
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]); // Get only the Base64 data
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// Convert Base64 to file
const base64ToFile = (base64Data, fileName, fileType) => {
  const byteCharacters = atob(base64Data);
  const byteArrays = [];
  
  for (let offset = 0; offset < byteCharacters.length; offset += 512) {
    const slice = byteCharacters.slice(offset, offset + 512);
    const byteNumbers = new Array(slice.length);
    for (let i = 0; i < slice.length; i++) {
      byteNumbers[i] = slice.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    byteArrays.push(byteArray);
  }
  
  const blob = new Blob(byteArrays, { type: fileType });
  return new File([blob], fileName, { type: fileType });
};

// Upload a file to Firebase RTDB as Base64
const uploadFile = async (userId, file, fileName, fileType) => {
  try {
    const base64Data = await fileToBase64(file);
    
    const fileMetadata = {
      userId,
      fileName,
      fileType,
      fileData: base64Data,
      uploadTimestamp: new Date().toISOString(),
      isDeleted: false
    };
    
    await push(ref(db, `personalSafe/${userId}/files`), fileMetadata);
    return { success: true, message: 'File uploaded successfully' };
  } catch (error) {
    console.error('Error uploading file:', error);
    return { success: false, message: 'Error uploading file' };
  }
};

// Download a file from Firebase RTDB
export const downloadFile = async (userId, fileName) => {
  try {
    const filesRef = ref(db, `personalSafe/${userId}/files`);
    const snapshot = await get(filesRef);
    
    if (snapshot.exists()) {
      const files = snapshot.val();
      for (const key in files) {
        if (files[key].fileName === fileName) {
          const fileData = files[key];
          const file = base64ToFile(fileData.fileData, fileData.fileName, fileData.fileType);
          const url = URL.createObjectURL(file);
          return { success: true, url, fileName: fileData.fileName };
        }
      }
    }
    
    return { success: false, message: 'File not found' };
  } catch (error) {
    console.error('Error downloading file:', error);
    return { success: false, message: 'Error downloading file' };
  }
};

// Delete a file by moving it to the trash
const deleteFile = async (userId, fileName) => {
  try {
    const filesRef = ref(db, `personalSafe/${userId}/files`);
    const snapshot = await get(filesRef);
    
    if (snapshot.exists()) {
      const files = snapshot.val();
      for (const key in files) {
        if (files[key].fileName === fileName) {
          const fileData = files[key];
          
          // Move the file metadata to the trash collection
          const trashMetadata = {
            ...fileData,
            deleteTimestamp: new Date().toISOString(),
            isDeleted: true
          };
          
          await push(ref(db, `personalSafe/${userId}/trash`), trashMetadata);
          await remove(ref(db, `personalSafe/${userId}/files/${key}`));
          
          return { success: true, message: 'File moved to trash successfully' };
        }
      }
    }
    
    return { success: false, message: 'File not found' };
  } catch (error) {
    console.error('Error deleting file:', error);
    return { success: false, message: 'Error deleting file' };
  }
};

// Recover a file from the trash
const recoverFile = async (userId, fileName) => {
  try {
    const trashRef = ref(db, `personalSafe/${userId}/trash`);
    const snapshot = await get(trashRef);
    
    if (snapshot.exists()) {
      const trashFiles = snapshot.val();
      for (const key in trashFiles) {
        if (trashFiles[key].fileName === fileName) {
          const fileData = trashFiles[key];
          
          // Move the file metadata back to the files collection
          const recoveredMetadata = {
            ...fileData,
            isDeleted: false
          };
          
          await push(ref(db, `personalSafe/${userId}/files`), recoveredMetadata);
          await remove(ref(db, `personalSafe/${userId}/trash/${key}`));
          
          return { success: true, message: 'File recovered successfully' };
        }
      }
    }
    
    return { success: false, message: 'File not found in trash' };
  } catch (error) {
    console.error('Error recovering file:', error);
    return { success: false, message: 'Error recovering file' };
  }
};

// Rename a file
const renameFile = async (userId, oldFileName, newFileName) => {
  try {
    const filesRef = ref(db, `personalSafe/${userId}/files`);
    const snapshot = await get(filesRef);
    
    if (snapshot.exists()) {
      const files = snapshot.val();
      for (const key in files) {
        if (files[key].fileName === oldFileName) {
          // Update the file name
          const updates = {};
          updates[`${key}/fileName`] = newFileName;
          
          await update(ref(db, `personalSafe/${userId}/files`), updates);
          return { success: true, message: 'File renamed successfully' };
        }
      }
    }
    
    return { success: false, message: 'File not found' };
  } catch (error) {
    console.error('Error renaming file:', error);
    return { success: false, message: 'Error renaming file' };
  }
};

// Get file preview data
export const getFilePreview = async (userId, fileName) => {
  try {
    const filesRef = ref(db, `personalSafe/${userId}/files`);
    const snapshot = await get(filesRef);
    
    if (snapshot.exists()) {
      const files = snapshot.val();
      for (const key in files) {
        if (files[key].fileName === fileName) {
          return { success: true, fileData: files[key] };
        }
      }
    }
    
    return { success: false, message: 'File not found' };
  } catch (error) {
    console.error('Error getting file preview:', error);
    return { success: false, message: 'Error getting file preview' };
  }
};

// Get all files for a user
export const getUserFiles = async (userId) => {
  try {
    const filesRef = ref(db, `personalSafe/${userId}/files`);
    const snapshot = await get(filesRef);
    
    const files = [];
    if (snapshot.exists()) {
      const filesData = snapshot.val();
      for (const key in filesData) {
        files.push(filesData[key]);
      }
    }
    
    return { success: true, files };
  } catch (error) {
    console.error('Error getting user files:', error);
    return { success: false, message: 'Error getting user files' };
  }
};

// Get all files in the trash for a user
export const getTrashFiles = async (userId) => {
  try {
    const trashRef = ref(db, `personalSafe/${userId}/trash`);
    const snapshot = await get(trashRef);
    
    const files = [];
    if (snapshot.exists()) {
      const trashFiles = snapshot.val();
      const now = new Date();
      
      for (const key in trashFiles) {
        const file = trashFiles[key];
        const deleteTime = new Date(file.deleteTimestamp);
        const timeDiff = now.getTime() - deleteTime.getTime();
        const daysRemaining = Math.ceil((30 * 24 * 60 * 60 * 1000 - timeDiff) / (24 * 60 * 60 * 1000));
        
        files.push({
          ...file,
          daysRemaining: daysRemaining > 0 ? daysRemaining : 0
        });
      }
    }
    
    return { success: true, files };
  } catch (error) {
    console.error('Error getting trash files:', error);
    return { success: false, message: 'Error getting trash files' };
  }
};

// Search for files by name or type
export const searchFiles = async (userId, searchTerm) => {
  try {
    const filesRef = ref(db, `personalSafe/${userId}/files`);
    const snapshot = await get(filesRef);
    
    const files = [];
    if (snapshot.exists()) {
      const filesData = snapshot.val();
      for (const key in filesData) {
        const file = filesData[key];
        if (file.fileName.includes(searchTerm)) {
          files.push(file);
        }
      }
    }
    
    return { success: true, files };
  } catch (error) {
    console.error('Error searching files:', error);
    return { success: false, message: 'Error searching files' };
  }
};

// Permanently delete files older than 30 days from the trash
const cleanupTrash = async (userId) => {
  try {
    const trashRef = ref(db, `personalSafe/${userId}/trash`);
    const snapshot = await get(trashRef);
    
    if (snapshot.exists()) {
      const trashFiles = snapshot.val();
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      
      for (const key in trashFiles) {
        const fileData = trashFiles[key];
        const deleteTime = new Date(fileData.deleteTimestamp);
        
        if (deleteTime <= thirtyDaysAgo) {
          await remove(ref(db, `personalSafe/${userId}/trash/${key}`));
        }
      }
    }
    
    return { success: true, message: 'Trash cleanup completed successfully' };
  } catch (error) {
    console.error('Error cleaning up trash:', error);
    return { success: false, message: 'Error cleaning up trash' };
  }
};

export { uploadFile, deleteFile, recoverFile, cleanupTrash, renameFile };