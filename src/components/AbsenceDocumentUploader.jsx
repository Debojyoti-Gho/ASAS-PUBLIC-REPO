import React, { useState, useEffect } from 'react';
import { Upload, X, FileText, Calendar, AlertCircle, CheckCircle, Trash2, Download } from 'lucide-react';
import { uploadAbsenceDocument, deleteDocument, downloadDocument, subscribeToStudentDocuments, getDocumentPreview } from '../documentService';

const AbsenceDocumentUploader = ({ studentUid }) => {
  const [documents, setDocuments] = useState([]);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [absenceDate, setAbsenceDate] = useState('');
  const [reason, setReason] = useState('');
  const [uploadMessage, setUploadMessage] = useState(null);
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeToStudentDocuments(studentUid, (docs) => {
      setDocuments(docs);
      setLoadingDocuments(false);
    });
    return unsubscribe;
  }, [studentUid]);

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setUploadMessage({ type: 'error', text: 'File size must be less than 10MB' });
        return;
      }
      setSelectedFile(file);
      setUploadMessage(null);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !absenceDate || !reason) {
      setUploadMessage({ type: 'error', text: 'Please fill all fields' });
      return;
    }

    setUploading(true);
    const result = await uploadAbsenceDocument(studentUid, selectedFile, absenceDate, reason);

    if (result.success) {
      setUploadMessage({ type: 'success', text: result.message });
      setSelectedFile(null);
      setAbsenceDate('');
      setReason('');
      setTimeout(() => {
        setShowUploadForm(false);
        setUploadMessage(null);
      }, 2000);
    } else {
      setUploadMessage({ type: 'error', text: result.message });
    }
    setUploading(false);
  };

  const handleDelete = async (documentId) => {
    if (window.confirm('Are you sure you want to delete this document?')) {
      setDeletingId(documentId);
      await deleteDocument(studentUid, documentId);
      setDeletingId(null);
    }
  };

  const getFileIcon = (fileType) => {
    if (fileType.startsWith('image/')) {
      return '🖼️';
    } else if (fileType === 'application/pdf') {
      return '📄';
    } else if (fileType.includes('word') || fileType.includes('document')) {
      return '📋';
    }
    return '📎';
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const truncateFilename = (filename) => {
    if (!filename) return '';
    const maxLength = 25;
    if (filename.length <= maxLength) return filename;

    // Split filename and extension
    const lastDotIndex = filename.lastIndexOf('.');
    if (lastDotIndex === -1) return filename.substring(0, maxLength) + '...';

    const namePart = filename.substring(0, lastDotIndex);
    const extension = filename.substring(lastDotIndex);

    if (namePart.length <= maxLength - 3) return filename;

    return namePart.substring(0, maxLength - 3) + '...' + extension;
  };

  const truncateReason = (reason) => {
    if (!reason) return '';
    const maxLength = 30;
    return reason.length > maxLength ? reason.substring(0, maxLength) + '...' : reason;
  };

  return (
    <div className="space-y-6 mt-8">
      <div className="bg-gradient-to-r from-purple-50 to-indigo-50 rounded-2xl p-6 border border-purple-100">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-gray-800 text-lg flex items-center">
            <Upload size={20} className="mr-2 text-purple-600" /> Supporting Documents for Absences
          </h3>
        </div>

        <p className="text-sm text-gray-600 mb-4">
          Upload medical certificates, approval letters, or any documents supporting your absences to help your teacher consider you for exam eligibility.
        </p>

        {/* Upload Form */}
        {showUploadForm ? (
          <div className="bg-white rounded-xl p-4 border border-purple-200 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Select Document</label>
              <div className="flex items-center justify-center w-full">
                <label className="w-full flex flex-col items-center justify-center px-4 py-6 bg-white text-blue rounded-lg shadow-lg border-2 border-purple-300 border-dashed cursor-pointer hover:bg-purple-50 transition-colors">
                  <Upload size={24} className="text-purple-600 mb-2" />
                  <span className="text-sm font-medium text-gray-700">Click to upload or drag and drop</span>
                  <span className="text-xs text-gray-500 mt-1">Images, PDF, Word documents (Max 10MB)</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx"
                    onChange={handleFileSelect}
                    disabled={uploading}
                  />
                </label>
              </div>
              {selectedFile && (
                <div className="mt-3 p-3 bg-purple-50 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-purple-600" />
                    <span className="text-sm text-gray-700">{selectedFile.name}</span>
                  </div>
                  <button
                    onClick={() => setSelectedFile(null)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date of Absence</label>
              <input
                type="date"
                value={absenceDate}
                onChange={(e) => setAbsenceDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                disabled={uploading}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Reason for Absence</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Medical consultation, Doctor appointment, Hospital admission..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 resize-none"
                rows="3"
                disabled={uploading}
              />
            </div>

            {uploadMessage && (
              <div className={`p-3 rounded-lg flex items-center gap-2 ${
                uploadMessage.type === 'success'
                  ? 'bg-green-50 border border-green-200'
                  : 'bg-red-50 border border-red-200'
              }`}>
                {uploadMessage.type === 'success' ? (
                  <CheckCircle size={18} className="text-green-600" />
                ) : (
                  <AlertCircle size={18} className="text-red-600" />
                )}
                <span className={`text-sm font-medium ${
                  uploadMessage.type === 'success' ? 'text-green-800' : 'text-red-800'
                }`}>
                  {uploadMessage.text}
                </span>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={handleUpload}
                disabled={uploading || !selectedFile}
                className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium flex items-center justify-center gap-2"
              >
                {uploading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    Upload Document
                  </>
                )}
              </button>
              <button
                onClick={() => {
                  setShowUploadForm(false);
                  setSelectedFile(null);
                  setAbsenceDate('');
                  setReason('');
                  setUploadMessage(null);
                }}
                disabled={uploading}
                className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors disabled:opacity-50 font-medium"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowUploadForm(true)}
            className="w-full px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium flex items-center justify-center gap-2"
          >
            <Upload size={18} />
            Upload New Document
          </button>
        )}

        {/* Documents List */}
        <div className="mt-6">
          <h4 className="font-semibold text-gray-800 mb-3">Your Documents ({documents.length})</h4>
          
          {loadingDocuments ? (
            <div className="text-center py-6 text-gray-500">
              <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              Loading documents...
            </div>
          ) : documents.length === 0 ? (
            <div className="bg-white rounded-lg p-6 text-center border border-gray-200">
              <FileText size={32} className="text-gray-300 mx-auto mb-2" />
              <p className="text-gray-500 text-sm">No documents uploaded yet</p>
              <p className="text-gray-400 text-xs mt-1">Upload documents to support your absence claims</p>
            </div>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white rounded-lg p-4 border border-gray-200 hover:shadow-md transition-shadow flex items-start justify-between"
                >
                  <div className="flex items-start gap-3 flex-1">
                    <div className="text-2xl">{getFileIcon(doc.fileType)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate" title={doc.fileName}>
                        {truncateFilename(doc.fileName)}
                      </p>
                      <div className="flex items-center gap-4 mt-1 text-xs text-gray-500">
                        <div className="flex items-center gap-1">
                          <Calendar size={12} />
                          {formatDate(doc.absenceDate)}
                        </div>
                        <div>Uploaded: {formatDate(doc.uploadedAt)}</div>
                      </div>
                      <p className="text-xs text-gray-600 mt-2 bg-gray-50 rounded px-2 py-1 inline-block">
                        {truncateReason(doc.reason)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-2">
                    <button
                      onClick={() => downloadDocument(doc)}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      title="Download"
                    >
                      <Download size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(doc.id, doc.filePath)}
                      disabled={deletingId === doc.id}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                      title="Delete"
                    >
                      {deletingId === doc.id ? (
                        <div className="w-4 h-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <p className="text-xs text-blue-700">
            💡 <strong>Tip:</strong> Upload medical certificates, leave approval letters, or any official documents that explain your absences. This helps your teacher make informed decisions about exam eligibility.
          </p>
        </div>
      </div>
    </div>
  );
};

export default AbsenceDocumentUploader;
