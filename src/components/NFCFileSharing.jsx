// src/components/NFCFileSharing.jsx
import React, { useState, useEffect } from 'react';
import { isNFCSupported, initializeNFCReader, shareFileViaNFC, receiveFileViaNFC } from '../nfcFileTransferService';
import { uploadFile, getUserFiles } from '../personalSafeService';
import { Share2, Smartphone, Wifi, AlertTriangle, CheckCircle, XCircle, Upload, Download, FileText, Folder } from 'lucide-react';

const NFCFileSharing = ({ userId, onClose }) => {
  const [nfcSupported, setNfcSupported] = useState(false);
  const [nfcReader, setNfcReader] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState(''); // 'success', 'error', 'info'
  const [userFiles, setUserFiles] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [showExistingFiles, setShowExistingFiles] = useState(false);

  useEffect(() => {
    // Check if NFC is supported
    setNfcSupported(isNFCSupported());
    
    // Initialize NFC reader
    if (isNFCSupported()) {
      initializeNFCReader().then(reader => {
        if (reader) {
          setNfcReader(reader);
        }
      });
    }
  }, []);

  // Fetch user files from personal safe
  const fetchUserFiles = async () => {
    setLoadingFiles(true);
    try {
      const result = await getUserFiles(userId);
      if (result.success) {
        setUserFiles(result.files);
      } else {
        setMessage('Failed to load files from Personal Safe');
        setMessageType('error');
      }
    } catch (error) {
      console.error('Error fetching user files:', error);
      setMessage('Error loading files from Personal Safe');
      setMessageType('error');
    } finally {
      setLoadingFiles(false);
    }
  };

  // Handle selecting an existing file from personal safe
  const handleSelectExistingFile = (fileData) => {
    const file = base64ToFile(fileData.fileData, fileData.fileName, fileData.fileType);
    setSelectedFile(file);
    setMessage(`Selected file: ${fileData.fileName} from Personal Safe`);
    setMessageType('info');
    setShowExistingFiles(false);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      setMessage(`Selected file: ${file.name}`);
      setMessageType('info');
    }
  };

  const handleShareFile = async () => {
    if (!selectedFile) {
      setMessage('Please select a file to share');
      setMessageType('error');
      return;
    }

    setSharing(true);
    setMessage('Preparing to share file via NFC...');
    setMessageType('info');

    try {
      const result = await shareFileViaNFC(selectedFile, selectedFile.name, selectedFile.type);
      
      if (result.success) {
        setMessage('File shared successfully via NFC!');
        setMessageType('success');
      } else {
        setMessage(`Failed to share file: ${result.message}`);
        setMessageType('error');
      }
    } catch (error) {
      console.error('Error sharing file:', error);
      setMessage('Error sharing file via NFC');
      setMessageType('error');
    } finally {
      setSharing(false);
    }
  };

  const handleReceiveFile = async () => {
    setReceiving(true);
    setMessage('Waiting for NFC tag to receive file...');
    setMessageType('info');

    try {
      const result = await receiveFileViaNFC();
      
      if (result.success) {
        setMessage('File received successfully via NFC!');
        setMessageType('success');
        
        // Upload the received file to Personal Safe
        const file = base64ToFile(result.fileData.fileData, result.fileData.fileName, result.fileData.fileType);
        const uploadResult = await uploadFile(userId, file, result.fileData.fileName, result.fileData.fileType);
        
        if (uploadResult.success) {
          setMessage('File saved to Personal Safe successfully!');
          setMessageType('success');
        } else {
          setMessage(`Failed to save file to Personal Safe: ${uploadResult.message}`);
          setMessageType('error');
        }
      } else {
        setMessage(`Failed to receive file: ${result.message}`);
        setMessageType('error');
      }
    } catch (error) {
      console.error('Error receiving file:', error);
      setMessage('Error receiving file via NFC');
      setMessageType('error');
    } finally {
      setReceiving(false);
    }
  };

  // Helper function to convert Base64 to file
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

  return (
    <div className="nfc-file-sharing">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800 flex items-center justify-center">
          <Share2 className="mr-3 text-green-600" size={24} />
          NFC File Sharing
        </h2>
        <p className="text-gray-500 mt-2">Share files instantly by bringing devices together</p>
      </div>

      {!nfcSupported ? (
        <div className="nfc-not-supported bg-yellow-50 border border-yellow-200 rounded-lg p-6 mb-6">
          <div className="flex items-center justify-center mb-4">
            <AlertTriangle className="text-yellow-500 mr-3" size={24} />
            <h3 className="text-lg font-semibold text-yellow-800">NFC Not Supported</h3>
          </div>
          <p className="text-yellow-700 mb-4">
            NFC is not supported in your browser or device. Please use a compatible device and browser to use this feature.
          </p>
          <div className="bg-yellow-100 rounded-lg p-4">
            <h4 className="font-semibold text-yellow-800 mb-2">Compatible Devices:</h4>
            <ul className="text-yellow-700 text-sm space-y-1">
              <li>• Android devices with NFC support</li>
              <li>• Chrome browser on Android</li>
              <li>• Edge browser on Android</li>
            </ul>
          </div>
        </div>
      ) : (
        <div className="nfc-supported">
          {/* File Selection */}
          <div className="file-select bg-gray-50 rounded-lg p-4 mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">Select File to Share</label>

            {/* File Selection Options */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              {/* Upload New File */}
              <label className="flex flex-col items-center justify-center h-24 border-2 border-dashed border-gray-300 rounded-lg hover:border-gray-400 transition-all cursor-pointer bg-white">
                <div className="flex flex-col items-center justify-center pt-4 pb-3">
                  <Upload className="text-gray-400 mb-2" size={24} />
                  <p className="text-sm text-gray-500 text-center">
                    <span className="font-semibold text-indigo-600">Upload new file</span>
                  </p>
                </div>
                <input
                  type="file"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>

              {/* Select from Personal Safe */}
              <button
                onClick={() => {
                  setShowExistingFiles(!showExistingFiles);
                  if (!userFiles.length && !loadingFiles) {
                    fetchUserFiles();
                  }
                }}
                className={`flex flex-col items-center justify-center h-24 border-2 border-dashed border-gray-300 rounded-lg hover:border-gray-400 transition-all cursor-pointer bg-white ${loadingFiles ? 'opacity-50 cursor-wait' : ''}`}
                disabled={loadingFiles}
              >
                <div className="flex flex-col items-center justify-center pt-4 pb-3">
                  <Folder className="text-gray-400 mb-2" size={24} />
                  <p className="text-sm text-gray-500 text-center">
                    <span className="font-semibold text-indigo-600">Select from Personal Safe</span>
                  </p>
                </div>
              </button>
            </div>

            {/* Existing Files List */}
            {showExistingFiles && (
              <div className="existing-files bg-white rounded-lg border border-gray-200 p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-gray-800">Your Personal Safe Files</h3>
                  <button
                    onClick={() => setShowExistingFiles(false)}
                    className="text-gray-400 hover:text-gray-600 transition-colors"
                    title="Close"
                  >
                    <XCircle size={20} />
                  </button>
                </div>

                {loadingFiles ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500"></div>
                    <span className="ml-3 text-gray-600">Loading files...</span>
                  </div>
                ) : userFiles.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <p>No files found in your Personal Safe</p>
                    <p className="text-sm mt-1">Upload files first to use this feature</p>
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto">
                    <div className="grid grid-cols-1 gap-3">
                      {userFiles.map((file, index) => (
                        <button
                          key={index}
                          onClick={() => handleSelectExistingFile(file)}
                          className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors border border-transparent hover:border-indigo-200"
                        >
                          <div className="flex items-center">
                            <FileText className="text-indigo-500 mr-3" size={18} />
                            <div className="text-left">
                              <p className="font-medium text-gray-800 truncate max-w-xs">{file.fileName}</p>
                              <p className="text-xs text-gray-500">{file.fileType}</p>
                            </div>
                          </div>
                          <div className="text-xs text-gray-400">
                            {new Date(file.uploadTimestamp).toLocaleDateString()}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedFile && (
              <div className="mt-3 flex items-center justify-between bg-white rounded-lg p-3 border border-gray-200">
                <div className="flex items-center">
                  <FileText className="text-indigo-500 mr-3" size={20} />
                  <div>
                    <p className="font-medium text-gray-800 truncate max-w-xs">{selectedFile.name}</p>
                    <p className="text-xs text-gray-500">{selectedFile.type}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedFile(null)}
                  className="text-red-500 hover:text-red-700 transition-colors"
                  title="Remove file"
                >
                  <XCircle size={20} />
                </button>
              </div>
            )}
          </div>

          {/* NFC Actions */}
          <div className="nfc-actions grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <button
              onClick={handleShareFile}
              disabled={sharing || !selectedFile}
              className={`flex flex-col items-center justify-center gap-3 py-6 px-4 rounded-xl font-medium transition-all border-2 ${
                sharing || !selectedFile
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-green-50 text-green-600 border-green-200 hover:bg-green-100 hover:border-green-300'
              }`}
            >
              <div className="w-12 h-12 flex items-center justify-center rounded-full bg-green-100 text-green-600">
                {sharing ? (
                  <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-green-500"></div>
                ) : (
                  <Share2 size={24} />
                )}
              </div>
              <span>{sharing ? 'Sharing...' : 'Share File via NFC'}</span>
              <p className="text-xs text-green-500 text-center max-w-xs">
                Bring devices together to share the selected file
              </p>
            </button>

            <button
              onClick={handleReceiveFile}
              disabled={receiving}
              className={`flex flex-col items-center justify-center gap-3 py-6 px-4 rounded-xl font-medium transition-all border-2 ${
                receiving
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100 hover:border-blue-300'
              }`}
            >
              <div className="w-12 h-12 flex items-center justify-center rounded-full bg-blue-100 text-blue-600">
                {receiving ? (
                  <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-blue-500"></div>
                ) : (
                  <Download size={24} />
                )}
              </div>
              <span>{receiving ? 'Receiving...' : 'Receive File via NFC'}</span>
              <p className="text-xs text-blue-500 text-center max-w-xs">
                Bring devices together to receive a file
              </p>
            </button>
          </div>

          {/* Status Message */}
          {message && (
            <div className={`message p-4 rounded-lg mb-6 flex items-center gap-3 ${
              messageType === 'success' ? 'bg-green-50 border border-green-200 text-green-800'
              : messageType === 'error' ? 'bg-red-50 border border-red-200 text-red-800'
              : 'bg-blue-50 border border-blue-200 text-blue-800'
            }`}>
              {messageType === 'success' && <CheckCircle className="text-green-500" size={20} />}
              {messageType === 'error' && <XCircle className="text-red-500" size={20} />}
              {messageType === 'info' && <Wifi className="text-blue-500" size={20} />}
              <span className="text-sm">{message}</span>
            </div>
          )}

          {/* NFC Instructions */}
          <div className="nfc-instructions bg-indigo-50 rounded-lg p-4 border border-indigo-200">
            <h3 className="font-semibold text-indigo-800 mb-3 flex items-center">
              <Smartphone className="mr-2 text-indigo-600" size={20} />
              How to Use NFC File Sharing
            </h3>
            <ol className="text-sm text-indigo-700 space-y-2">
              <li className="flex items-start">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold mr-3 mt-0.5">1</span>
                Select a file to share from your Personal Safe or device storage
              </li>
              <li className="flex items-start">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold mr-3 mt-0.5">2</span>
                Click the "Share File via NFC" button
              </li>
              <li className="flex items-start">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold mr-3 mt-0.5">3</span>
                Bring the two devices close together (within a few centimeters)
              </li>
              <li className="flex items-start">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold mr-3 mt-0.5">4</span>
                The file will be transferred automatically
              </li>
              <li className="flex items-start">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold mr-3 mt-0.5">5</span>
                On the receiving device, click "Receive File via NFC" to save the file
              </li>
            </ol>

            <div className="mt-4 bg-indigo-100 rounded-lg p-3">
              <h4 className="font-semibold text-indigo-800 mb-1">Tips:</h4>
              <ul className="text-sm text-indigo-700 space-y-1">
                <li>• Ensure NFC is enabled on both devices</li>
                <li>• Keep devices close until transfer is complete</li>
                <li>• Received files are automatically saved to your Personal Safe</li>
                <li>• Works best with smaller files for faster transfer</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Close Button */}
      <div className="mt-6 flex justify-end">
        <button
          onClick={onClose}
          className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default NFCFileSharing;