// src/components/PersonalSafe.jsx
import React, { useState, useEffect } from 'react';
import { uploadFile, getUserFiles, deleteFile, getTrashFiles, recoverFile, searchFiles, downloadFile, renameFile, getFilePreview } from '../personalSafeService';
import NFCFileSharing from './NFCFileSharing';
import { Lock, FileText, Trash2, Search, Upload, Download, RefreshCw, Share2, Edit2, Eye, Clock, AlertTriangle } from 'lucide-react';

const PersonalSafe = ({ userId }) => {
  const [files, setFiles] = useState([]);
  const [trashFiles, setTrashFiles] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [viewMode, setViewMode] = useState('files'); // 'files' or 'trash'
  const [showNFCSharing, setShowNFCSharing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [fileToRename, setFileToRename] = useState(null);

  useEffect(() => {
    fetchFiles();
  }, []);

  const fetchFiles = async () => {
    setLoading(true);
    const result = await getUserFiles(userId);
    if (result.success) {
      setFiles(result.files);
    }
    setLoading(false);
  };

  const fetchTrashFiles = async () => {
    setLoading(true);
    const result = await getTrashFiles(userId);
    if (result.success) {
      setTrashFiles(result.files);
    }
    setLoading(false);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    const result = await uploadFile(userId, file, file.name, file.type);
    if (result.success) {
      fetchFiles();
      alert('File uploaded successfully');
    } else {
      alert('Error uploading file');
    }
    setLoading(false);
  };

  const handleFileDelete = async (fileName) => {
    if (confirm('Are you sure you want to delete this file?')) {
      setLoading(true);
      const result = await deleteFile(userId, fileName);
      if (result.success) {
        fetchFiles();
        alert('File moved to trash successfully');
      } else {
        alert('Error deleting file');
      }
      setLoading(false);
    }
  };

  const handleFileRecover = async (fileName) => {
    setLoading(true);
    const result = await recoverFile(userId, fileName);
    if (result.success) {
      fetchTrashFiles();
      fetchFiles();
      alert('File recovered successfully');
    } else {
      alert('Error recovering file');
    }
    setLoading(false);
  };

  const handleFileDownload = async (fileName) => {
    setLoading(true);
    const result = await downloadFile(userId, fileName);
    if (result.success) {
      // Create a download link
      const link = document.createElement('a');
      link.href = result.url;
      link.download = result.fileName || fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      alert('Error downloading file');
    }
    setLoading(false);
  };

  const handleFilePreview = async (fileName) => {
    setLoading(true);
    const result = await getFilePreview(userId, fileName);
    if (result.success) {
      setPreviewFile(result.fileData);
    } else {
      alert('Error getting file preview');
    }
    setLoading(false);
  };

  const handleRenameFile = async () => {
    if (!newFileName.trim()) {
      alert('Please enter a valid file name');
      return;
    }

    setLoading(true);
    const result = await renameFile(userId, fileToRename, newFileName);
    if (result.success) {
      fetchFiles();
      setShowRenameModal(false);
      setNewFileName('');
      setFileToRename(null);
      alert('File renamed successfully');
    } else {
      alert('Error renaming file');
    }
    setLoading(false);
  };

  const handleSearch = async () => {
    if (!searchTerm.trim()) {
      fetchFiles();
      return;
    }

    setLoading(true);
    const result = await searchFiles(userId, searchTerm);
    if (result.success) {
      setFiles(result.files);
    }
    setLoading(false);
  };

  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    setSearchTerm('');
    setPreviewFile(null);
    if (mode === 'trash') {
      fetchTrashFiles();
    } else {
      fetchFiles();
    }
  };

  const getFileIcon = (fileType) => {
    if (fileType.includes('pdf')) return '📄';
    if (fileType.includes('image')) return '🖼️';
    if (fileType.includes('excel') || fileType.includes('spreadsheet')) return '📊';
    if (fileType.includes('word') || fileType.includes('document')) return '📝';
    if (fileType.includes('text')) return '📋';
    return '📁';
  };

  const formatFileSize = (size) => {
    if (!size) return 'Unknown';
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)} KB`;
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return 'Unknown';
    return new Date(timestamp).toLocaleString();
  };

  const getFilePreviewContent = (fileData) => {
    if (!fileData) return null;

    // For text files
    if (fileData.fileType.includes('text') || fileData.fileType.includes('json') || fileData.fileType.includes('csv')) {
      try {
        const decodedData = atob(fileData.fileData);
        return (
          <div className="text-preview">
            <pre className="whitespace-pre-wrap text-sm">{decodedData}</pre>
          </div>
        );
      } catch (e) {
        return <p className="text-red-500">Error decoding text content</p>;
      }
    }

    // For images
    if (fileData.fileType.includes('image')) {
      try {
        const imageData = `data:${fileData.fileType};base64,${fileData.fileData}`;
        return (
          <div className="image-preview">
            <img src={imageData} alt={fileData.fileName} className="max-w-full max-h-96 mx-auto" />
          </div>
        );
      } catch (e) {
        return <p className="text-red-500">Error loading image</p>;
      }
    }

    // For PDFs - enhanced preview with embedded viewer
    if (fileData.fileType.includes('pdf')) {
      try {
        const pdfData = `data:application/pdf;base64,${fileData.fileData}`;
        return (
          <div className="pdf-preview">
            <div className="bg-gray-100 rounded-lg p-4 mb-4">
              <embed
                src={pdfData}
                type="application/pdf"
                width="100%"
                height="500"
                className="rounded-lg"
              />
            </div>
            <p className="text-center text-sm text-gray-600 mb-4">
              PDF preview above. For best experience, download the file.
            </p>
            <div className="text-center">
              <button
                onClick={() => handleFileDownload(fileData.fileName)}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors mx-auto"
              >
                <Download size={18} />
                Download PDF
              </button>
            </div>
          </div>
        );
      } catch (e) {
        return (
          <div className="pdf-preview">
            <p className="text-center py-8 text-red-500">Error loading PDF preview</p>
            <div className="text-center">
              <button
                onClick={() => handleFileDownload(fileData.fileName)}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors mx-auto"
              >
                <Download size={18} />
                Download PDF
              </button>
            </div>
          </div>
        );
      }
    }

    // For Excel/Spreadsheet files
    if (fileData.fileType.includes('excel') || fileData.fileType.includes('spreadsheet') ||
        fileData.fileType.includes('xlsx') || fileData.fileType.includes('xls')) {
      return (
        <div className="excel-preview">
          <div className="bg-green-50 border border-green-200 rounded-lg p-6 mb-4">
            <div className="flex items-center justify-center mb-4">
              <div className="w-16 h-16 bg-green-100 rounded-lg flex items-center justify-center">
                <span className="text-2xl">📊</span>
              </div>
            </div>
            <h4 className="text-lg font-semibold text-green-800 text-center mb-2">
              Excel Spreadsheet
            </h4>
            <p className="text-sm text-green-600 text-center">
              {fileData.fileName}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div className="bg-white p-3 rounded border">
                <p className="text-gray-500">File Type</p>
                <p className="font-medium text-green-700">{fileData.fileType}</p>
              </div>
              <div className="bg-white p-3 rounded border">
                <p className="text-gray-500">Size</p>
                <p className="font-medium text-green-700">{formatFileSize(fileData.fileData?.length || 0)}</p>
              </div>
            </div>
          </div>
          <p className="text-center text-sm text-gray-600 mb-4">
            Excel files cannot be previewed directly in browser. Please download to view and edit.
          </p>
          <div className="text-center">
            <button
              onClick={() => handleFileDownload(fileData.fileName)}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors mx-auto"
            >
              <Download size={18} />
              Download Excel File
            </button>
          </div>
        </div>
      );
    }

    // For Word/Documents
    if (fileData.fileType.includes('word') || fileData.fileType.includes('document') ||
        fileData.fileType.includes('docx') || fileData.fileType.includes('doc')) {
      return (
        <div className="word-preview">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-4">
            <div className="flex items-center justify-center mb-4">
              <div className="w-16 h-16 bg-blue-100 rounded-lg flex items-center justify-center">
                <span className="text-2xl">📝</span>
              </div>
            </div>
            <h4 className="text-lg font-semibold text-blue-800 text-center mb-2">
              Word Document
            </h4>
            <p className="text-sm text-blue-600 text-center">
              {fileData.fileName}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div className="bg-white p-3 rounded border">
                <p className="text-gray-500">File Type</p>
                <p className="font-medium text-blue-700">{fileData.fileType}</p>
              </div>
              <div className="bg-white p-3 rounded border">
                <p className="text-gray-500">Size</p>
                <p className="font-medium text-blue-700">{formatFileSize(fileData.fileData?.length || 0)}</p>
              </div>
            </div>
          </div>
          <p className="text-center text-sm text-gray-600 mb-4">
            Word documents cannot be previewed directly in browser. Please download to view and edit.
          </p>
          <div className="text-center">
            <button
              onClick={() => handleFileDownload(fileData.fileName)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors mx-auto"
            >
              <Download size={18} />
              Download Word Document
            </button>
          </div>
        </div>
      );
    }

    // For other file types
    return (
      <div className="other-preview">
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 mb-4">
          <div className="flex items-center justify-center mb-4">
            <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center">
              <span className="text-2xl">📁</span>
            </div>
          </div>
          <h4 className="text-lg font-semibold text-gray-800 text-center mb-2">
            {fileData.fileType.includes('pdf') ? 'PDF Document' :
             fileData.fileType.includes('excel') || fileData.fileType.includes('spreadsheet') ? 'Spreadsheet' :
             fileData.fileType.includes('word') || fileData.fileType.includes('document') ? 'Document' : 'File'}
          </h4>
          <p className="text-sm text-gray-600 text-center">
            {fileData.fileName}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div className="bg-white p-3 rounded border">
              <p className="text-gray-500">File Type</p>
              <p className="font-medium text-gray-700">{fileData.fileType}</p>
            </div>
            <div className="bg-white p-3 rounded border">
              <p className="text-gray-500">Size</p>
              <p className="font-medium text-gray-700">{formatFileSize(fileData.fileData?.length || 0)}</p>
            </div>
          </div>
        </div>
        <p className="text-center text-sm text-gray-600 mb-4">
          This file type cannot be previewed directly in browser. Please download to view.
        </p>
        <div className="text-center">
          <button
            onClick={() => handleFileDownload(fileData.fileName)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors mx-auto"
          >
            <Download size={18} />
            Download File
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="personal-safe-container bg-white rounded-2xl shadow-xl p-6 max-w-6xl mx-auto max-h-[80vh] overflow-y-auto">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800 flex items-center">
          <Lock className="mr-3 text-indigo-600" size={24} />
          Personal Safe
        </h2>
        <button
          onClick={() => setShowNFCSharing(true)}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-green-500 to-teal-500 hover:from-green-600 hover:to-teal-600 text-white font-medium rounded-lg transition-all shadow-md hover:shadow-lg"
          title="Share files via NFC"
        >
          <Share2 size={18} />
          NFC Share
        </button>
      </div>

      {/* View Mode Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => handleViewModeChange('files')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg font-medium transition-all ${
            viewMode === 'files'
              ? 'bg-indigo-600 text-white shadow-lg'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <FileText size={18} />
          My Files
        </button>
        <button
          onClick={() => handleViewModeChange('trash')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg font-medium transition-all ${
            viewMode === 'trash'
              ? 'bg-red-600 text-white shadow-lg'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <Trash2 size={18} />
          Trash
        </button>
      </div>

      {/* File Preview Modal */}
      {previewFile && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[80vh] overflow-y-auto p-6 shadow-2xl border border-gray-200 relative">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-gray-800 flex items-center">
                <Eye className="mr-2 text-indigo-600" size={20} />
                Preview: {previewFile.fileName}
              </h3>
              <button
                onClick={() => setPreviewFile(null)}
                className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
              >
                <span className="text-xl">×</span>
              </button>
            </div>
            
            <div className="file-info bg-gray-50 rounded-lg p-4 mb-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-500">File Name</p>
                  <p className="font-medium text-gray-800">{previewFile.fileName}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">File Type</p>
                  <p className="font-medium text-gray-800">{previewFile.fileType}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Uploaded</p>
                  <p className="font-medium text-gray-800">{formatDate(previewFile.uploadTimestamp)}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Size</p>
                  <p className="font-medium text-gray-800">{formatFileSize(previewFile.fileData?.length || 0)}</p>
                </div>
              </div>
            </div>
            
            <div className="preview-content bg-gray-50 rounded-lg p-4 max-h-[400px] overflow-y-auto">
              {getFilePreviewContent(previewFile)}
            </div>
            
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => {
                  setPreviewFile(null);
                  handleFileDownload(previewFile.fileName);
                }}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
              >
                <Download size={18} />
                Download
              </button>
              <button
                onClick={() => {
                  setPreviewFile(null);
                  setFileToRename(previewFile.fileName);
                  setNewFileName(previewFile.fileName);
                  setShowRenameModal(true);
                }}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Edit2 size={18} />
                Rename
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-200 relative">
            <div className="text-center mb-4">
              <h3 className="text-xl font-bold text-gray-800 flex items-center justify-center">
                <Edit2 className="mr-2 text-blue-600" size={20} />
                Rename File
              </h3>
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">New File Name</label>
              <input
                type="text"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Enter new file name"
              />
            </div>
            
            <div className="flex gap-2">
              <button
                onClick={handleRenameFile}
                disabled={loading}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {loading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                ) : (
                  <>
                    <Edit2 size={18} />
                    Rename
                  </>
                )}
              </button>
              <button
                onClick={() => {
                  setShowRenameModal(false);
                  setNewFileName('');
                  setFileToRename(null);
                }}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative">
          <input
            type="text"
            placeholder="Search files by name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
            className="w-full pl-12 pr-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
          />
          <div className="absolute left-4 top-1/2 transform -translate-y-1/2">
            <Search className="text-gray-400" size={20} />
          </div>
          <button
            onClick={handleSearch}
            className="absolute right-2 top-1/2 transform -translate-y-1/2 p-2 text-indigo-600 hover:text-indigo-800"
          >
            <Search size={20} />
          </button>
        </div>
      </div>

      {/* File Upload */}
      <div className="mb-6">
        <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-indigo-300 rounded-lg hover:border-indigo-400 transition-all cursor-pointer bg-indigo-50 hover:bg-indigo-100">
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            <Upload className="text-indigo-500 mb-2" size={32} />
            <p className="mb-2 text-sm text-gray-500">
              <span className="font-semibold text-indigo-600">Click to upload</span> or drag and drop
            </p>
            <p className="text-xs text-gray-400">PDF, Images, Documents, Spreadsheets, etc.</p>
          </div>
          <input
            type="file"
            onChange={handleFileUpload}
            className="hidden"
            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.txt"
          />
        </label>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex justify-center items-center py-8">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      )}

      {/* Empty State */}
      {!loading && (
        <div className="file-list max-h-[50vh] overflow-y-auto">
          {viewMode === 'files' ? (
            files.length === 0 ? (
              <div className="text-center py-8">
                <FileText className="mx-auto text-gray-300 mb-4" size={48} />
                <p className="text-gray-400">No files found. Upload your first file!</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {files.map((file, index) => (
                  <div key={index} className="file-card bg-white border border-gray-200 rounded-lg p-4 hover:shadow-lg transition-all">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 flex items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 text-xl">
                        {getFileIcon(file.fileType)}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-800 truncate" title={file.fileName}>
                          {file.fileName.length > 15 ? file.fileName.substring(0, 7) + '...' + file.fileName.substring(file.fileName.length - 8) : file.fileName}
                        </h3>
                        <p className="text-xs text-gray-500 truncate" title={file.fileType}>
                          {file.fileType.length > 25 ? file.fileType.substring(0, 25) + '...' : file.fileType}
                        </p>
                        <p className="text-xs text-gray-400 truncate" title={formatDate(file.uploadTimestamp)}>
                          {formatDate(file.uploadTimestamp)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-col gap-2">
                      <button
                        onClick={() => handleFilePreview(file.fileName)}
                        className="flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
                        title="Preview file"
                      >
                        <Eye size={16} />
                        Preview
                      </button>
                      <button
                        onClick={() => handleFileDownload(file.fileName)}
                        className="flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                        title="Download file"
                      >
                        <Download size={16} />
                        Download
                      </button>
                      <button
                        onClick={() => handleFileDelete(file.fileName)}
                        className="flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                        title="Delete file"
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            trashFiles.length === 0 ? (
              <div className="text-center py-8">
                <Trash2 className="mx-auto text-gray-300 mb-4" size={48} />
                <p className="text-gray-400">No files in trash. Deleted files will appear here.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {trashFiles.map((file, index) => (
                  <div key={index} className="file-card bg-white border border-gray-200 rounded-lg p-4 hover:shadow-lg transition-all">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 flex items-center justify-center rounded-lg bg-red-100 text-red-600 text-xl">
                        {getFileIcon(file.fileType)}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-800 truncate" title={file.fileName}>
                          {file.fileName.length > 15 ? file.fileName.substring(0, 7) + '...' + file.fileName.substring(file.fileName.length - 8) : file.fileName}
                        </h3>
                        <p className="text-xs text-gray-500 truncate" title={file.fileType}>
                          {file.fileType.length > 25 ? file.fileType.substring(0, 25) + '...' : file.fileType}
                        </p>
                        <p className="text-xs text-gray-400 truncate" title={formatDate(file.deleteTimestamp)}>
                          {formatDate(file.deleteTimestamp)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className={`flex items-center justify-between p-2 rounded-lg mb-2 ${file.daysRemaining > 0 ? 'bg-yellow-50' : 'bg-red-50'}`}>
                        <div className="flex items-center">
                          <Clock className="text-yellow-600 mr-2" size={16} />
                          <span className={`text-sm font-medium ${file.daysRemaining > 0 ? 'text-yellow-700' : 'text-red-700'}`}>
                            {file.daysRemaining > 0 
                              ? `${file.daysRemaining} days remaining for recovery`
                              : 'Will be permanently deleted soon'}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleFileRecover(file.fileName)}
                        className="w-full flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium text-green-600 bg-green-50 rounded-lg hover:bg-green-100 transition-colors"
                        title="Recover file"
                      >
                        <RefreshCw size={16} />
                        Recover
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* NFC File Sharing Modal */}
      {showNFCSharing && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6 shadow-2xl border border-gray-200 relative">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-gray-800 flex items-center">
                <Share2 className="mr-2 text-green-600" size={20} />
                NFC File Sharing
              </h3>
              <button
                onClick={() => setShowNFCSharing(false)}
                className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
              >
                <span className="text-xl">×</span>
              </button>
            </div>
            <NFCFileSharing userId={userId} onClose={() => setShowNFCSharing(false)} />
          </div>
        </div>
      )}
    </div>
  );
};

export default PersonalSafe;