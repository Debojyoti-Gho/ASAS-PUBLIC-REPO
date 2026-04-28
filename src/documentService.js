import { db } from './firebaseConfig';
import { ref as dbRef, set, get, remove, push, onValue } from 'firebase/database';

export const uploadAbsenceDocument = async (studentUid, file, absenceDate, reason) => {
  try {
    // Convert file to base64
    const fileReader = new FileReader();
    const fileContent = await new Promise((resolve, reject) => {
      fileReader.onload = (event) => resolve(event.target.result);
      fileReader.onerror = (error) => reject(error);
      fileReader.readAsDataURL(file);
    });

    const docRef = push(dbRef(db, `absenceDocuments/${studentUid}`));
    await set(docRef, {
      fileName: file.name,
      uploadedAt: new Date().toISOString(),
      absenceDate,
      reason,
      fileType: file.type,
      fileContent: fileContent, // Store base64 encoded content
      documentId: docRef.key
    });

    return {
      success: true,
      documentId: docRef.key,
      message: 'Document uploaded successfully'
    };
  } catch (error) {
    console.error('Error uploading document:', error);
    return {
      success: false,
      message: error.message
    };
  }
};

export const getStudentDocuments = async (studentUid) => {
  try {
    const snapshot = await get(dbRef(db, `absenceDocuments/${studentUid}`));
    if (snapshot.exists()) {
      const documents = [];
      snapshot.forEach(child => {
        documents.push({
          ...child.val(),
          id: child.key
        });
      });
      return documents.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
    }
    return [];
  } catch (error) {
    console.error('Error fetching documents:', error);
    return [];
  }
};

export const subscribeToStudentDocuments = (studentUid, callback) => {
  try {
    const unsubscribe = onValue(dbRef(db, `absenceDocuments/${studentUid}`), (snapshot) => {
      if (snapshot.exists()) {
        const documents = [];
        snapshot.forEach(child => {
          documents.push({
            ...child.val(),
            id: child.key
          });
        });
        callback(documents.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)));
      } else {
        callback([]);
      }
    });
    return unsubscribe;
  } catch (error) {
    console.error('Error subscribing to documents:', error);
    return () => {};
  }
};

export const deleteDocument = async (studentUid, documentId) => {
  try {
    // Simply remove the document from RTDB
    await remove(dbRef(db, `absenceDocuments/${studentUid}/${documentId}`));

    return {
      success: true,
      message: 'Document deleted successfully'
    };
  } catch (error) {
    console.error('Error deleting document:', error);
    return {
      success: false,
      message: error.message
    };
  }
};

export const getDocumentPreview = async (documentData) => {
  try {
    // Return the base64 content directly for preview
    return documentData.fileContent;
  } catch (error) {
    console.error('Error getting document preview:', error);
    return null;
  }
};

export const downloadDocument = async (documentData) => {
  try {
    // Convert base64 to blob and download
    const byteCharacters = atob(documentData.fileContent.split(',')[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], {type: documentData.fileType});

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = documentData.fileName;
    a.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error downloading document:', error);
  }
};
