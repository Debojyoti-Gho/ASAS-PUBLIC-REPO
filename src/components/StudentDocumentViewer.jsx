import React, { useState, useEffect } from 'react';
import { FileText, Calendar, Eye, Download, FileImage, FileSpreadsheet, File } from 'lucide-react';
import { getStudentDocuments } from '../documentService';

const StudentDocumentViewer = ({ studentUid, studentName }) => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPreview, setSelectedPreview] = useState(null);
  const [csvData, setCsvData] = useState(null);
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvRows, setCsvRows] = useState([]);

  useEffect(() => {
    const loadDocuments = async () => {
      setLoading(true);
      const docs = await getStudentDocuments(studentUid);
      setDocuments(docs);
      setLoading(false);
    };
    loadDocuments();
  }, [studentUid]);

  const getFileIcon = (fileType) => {
    if (fileType.startsWith('image/')) {
      return '🖼️';
    } else if (fileType === 'application/pdf') {
      return '📄';
    } else if (fileType.includes('word') || fileType.includes('document')) {
      return '📋';
    } else if (fileType.includes('excel') || fileType.includes('spreadsheet')) {
      return '📊';
    } else if (fileType.includes('csv') || fileType.includes('text/csv')) {
      return '📈';
    } else if (fileType.includes('powerpoint') || fileType.includes('presentation')) {
      return '📽️';
    } else if (fileType.includes('zip') || fileType.includes('archive')) {
      return '🗜️';
    } else if (fileType.includes('text/')) {
      return '📝';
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
    const maxLength = 20;
    if (filename.length <= maxLength) return filename;

    const lastDotIndex = filename.lastIndexOf('.');
    if (lastDotIndex === -1) return filename.substring(0, maxLength) + '...';

    const namePart = filename.substring(0, lastDotIndex);
    const extension = filename.substring(lastDotIndex);

    if (namePart.length <= maxLength - 3) return filename;

    return namePart.substring(0, maxLength - 3) + '...' + extension;
  };

  const truncateReason = (reason) => {
    if (!reason) return '';
    const maxLength = 25;
    return reason.length > maxLength ? reason.substring(0, maxLength) + '...' : reason;
  };

  const handlePreview = (doc) => {
    setSelectedPreview(doc);
    
    // Parse CSV data if it's a CSV file
    if (doc.fileType.includes('csv') || doc.fileName.toLowerCase().endsWith('.csv')) {
      parseCSVData(doc.fileContent);
    } else {
      setCsvData(null);
      setCsvHeaders([]);
      setCsvRows([]);
    }
  };

  const parseCSVData = (csvContent) => {
    try {
      const lines = csvContent.split('\n').filter(line => line.trim());
      if (lines.length === 0) return;
      
      const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
      const rows = lines.slice(1).map(line => {
        const values = line.split(',').map(v => v.trim().replace(/"/g, ''));
        return headers.map((_, index) => values[index] || '');
      });
      
      setCsvHeaders(headers);
      setCsvRows(rows);
      setCsvData(csvContent);
    } catch (error) {
      console.error('Error parsing CSV:', error);
      setCsvData(null);
      setCsvHeaders([]);
      setCsvRows([]);
    }
  };

  const renderDocumentPreview = (doc) => {
    if (doc.fileType.startsWith('image/')) {
      return (
        <img
          src={doc.fileContent}
          alt={doc.fileName}
          className="max-w-full h-auto rounded-lg"
          onError={(e) => {
            e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="300"%3E%3Crect fill="%23f0f0f0" width="400" height="300"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%23999" font-family="Arial" font-size="20"%3E[Image Preview Not Available]%3C/text%3E%3C/svg%3E';
          }}
        />
      );
    } else if (doc.fileType === 'application/pdf') {
      return (
        <div className="w-full h-96 border border-gray-300 rounded-lg overflow-hidden">
          <iframe
            src={doc.fileContent}
            className="w-full h-full"
            title={doc.fileName}
            onError={(e) => {
              e.target.style.display = 'none';
              e.target.nextSibling.style.display = 'flex';
            }}
          />
          <div className="hidden w-full h-96 items-center justify-center bg-gray-50">
            <div className="text-center">
              <FileText size={48} className="text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">PDF Preview Not Available</p>
              <p className="text-sm text-gray-500 mt-2">PDF preview requires browser support</p>
            </div>
          </div>
        </div>
      );
    } else if (doc.fileType.includes('csv') || doc.fileName.toLowerCase().endsWith('.csv')) {
      return (
        <div className="w-full">
          {csvHeaders.length > 0 ? (
            <div className="overflow-x-auto max-h-96 border border-gray-200 rounded-lg">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    {csvHeaders.map((header, index) => (
                      <th key={index} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-r border-gray-200 last:border-r-0">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {csvRows.slice(0, 20).map((row, rowIndex) => (
                    <tr key={rowIndex} className="hover:bg-gray-50">
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="px-4 py-2 text-sm text-gray-900 border-r border-gray-200 last:border-r-0 max-w-xs truncate">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-gray-50 rounded-lg p-8 text-center border-2 border-dashed border-gray-300">
              <FileSpreadsheet size={48} className="text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">Parsing CSV data...</p>
            </div>
          )}
          {csvRows.length > 20 && (
            <p className="text-xs text-gray-500 mt-2 text-center">
              Showing first 20 rows of {csvRows.length} total rows
            </p>
          )}
        </div>
      );
    } else if (doc.fileType.includes('word') || doc.fileType.includes('document') ||
               doc.fileName.toLowerCase().endsWith('.doc') || doc.fileName.toLowerCase().endsWith('.docx')) {
      return (
        <div className="bg-gray-50 rounded-lg p-8 text-center border-2 border-dashed border-gray-300">
          <FileText size={48} className="text-blue-500 mx-auto mb-3" />
          <p className="text-gray-600 font-medium">Microsoft Word Document</p>
          <p className="text-sm text-gray-500 mt-2">Word document preview not available in browser</p>
          <p className="text-xs text-gray-400 mt-2">Download the file to view its contents</p>
        </div>
      );
    } else if (doc.fileType.includes('excel') || doc.fileType.includes('spreadsheet') ||
               doc.fileName.toLowerCase().endsWith('.xls') || doc.fileName.toLowerCase().endsWith('.xlsx')) {
      return (
        <div className="bg-gray-50 rounded-lg p-8 text-center border-2 border-dashed border-gray-300">
          <FileSpreadsheet size={48} className="text-green-500 mx-auto mb-3" />
          <p className="text-gray-600 font-medium">Microsoft Excel Spreadsheet</p>
          <p className="text-sm text-gray-500 mt-2">Excel preview not available in browser</p>
          <p className="text-xs text-gray-400 mt-2">Download the file to view its contents</p>
        </div>
      );
    } else if (doc.fileType.includes('powerpoint') || doc.fileType.includes('presentation') ||
               doc.fileName.toLowerCase().endsWith('.ppt') || doc.fileName.toLowerCase().endsWith('.pptx')) {
      return (
        <div className="bg-gray-50 rounded-lg p-8 text-center border-2 border-dashed border-gray-300">
          <File size={48} className="text-orange-500 mx-auto mb-3" />
          <p className="text-gray-600 font-medium">PowerPoint Presentation</p>
          <p className="text-sm text-gray-500 mt-2">Presentation preview not available in browser</p>
          <p className="text-xs text-gray-400 mt-2">Download the file to view its contents</p>
        </div>
      );
    } else if (doc.fileType.includes('text/') || doc.fileName.toLowerCase().endsWith('.txt')) {
      return (
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <div className="max-h-96 overflow-y-auto">
            <pre className="text-sm text-gray-800 whitespace-pre-wrap font-mono">
              {doc.fileContent.length > 2000 ? doc.fileContent.substring(0, 2000) + '...' : doc.fileContent}
            </pre>
          </div>
          {doc.fileContent.length > 2000 && (
            <p className="text-xs text-gray-500 mt-2">Showing first 2000 characters</p>
          )}
        </div>
      );
    } else {
      return (
        <div className="bg-gray-50 rounded-lg p-8 text-center border-2 border-dashed border-gray-300">
          <File size={48} className="text-gray-400 mx-auto mb-3" />
          <p className="text-gray-600 font-medium">{doc.fileName}</p>
          <p className="text-sm text-gray-500 mt-2">Preview not available for this file type</p>
          <p className="text-xs text-gray-400 mt-2">Type: {doc.fileType}</p>
          <p className="text-xs text-gray-400">Download the file to view its contents</p>
        </div>
      );
    }
  };

  if (loading) {
    return (
      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 text-center">
        <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <p className="text-sm text-gray-500">Loading documents...</p>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 text-center">
        <FileText size={24} className="text-gray-300 mx-auto mb-2" />
        <p className="text-sm text-gray-500">No supporting documents</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-bold text-gray-900">Supporting Documents ({documents.length})</h4>
        <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full font-medium">Evidence</span>
      </div>

      {documents.map((doc) => (
        <div
          key={doc.id}
          className="bg-white rounded-lg p-3 border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all"
        >
          <div className="flex items-start gap-2">
            <div className="text-xl flex-shrink-0">{getFileIcon(doc.fileType)}</div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-gray-900 truncate" title={doc.fileName}>
                {truncateFilename(doc.fileName)}
              </p>
              <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                <Calendar size={12} />
                {formatDate(doc.absenceDate)}
              </div>
              <p className="text-xs text-gray-600 mt-1 bg-gray-50 rounded px-2 py-1 inline-block">
                {truncateReason(doc.reason)}
              </p>
            </div>
            <button
              onClick={() => handlePreview(doc)}
              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors flex-shrink-0"
              title="View"
            >
              <Eye size={14} />
            </button>
          </div>
        </div>
      ))}

      {/* Document Preview Modal */}
      {selectedPreview && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-gray-900 truncate" title={selectedPreview.fileName}>
                  {selectedPreview.fileName}
                </h3>
                <div className="flex items-center gap-4 mt-1">
                  <p className="text-sm text-gray-500">{selectedPreview.reason}</p>
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-full">
                    {selectedPreview.fileType}
                  </span>
                </div>
                {studentName && (
                  <p className="text-xs text-gray-400 mt-1">Student: {studentName}</p>
                )}
              </div>
              <button
                onClick={() => setSelectedPreview(null)}
                className="text-gray-400 hover:text-gray-600 ml-4"
              >
                ✕
              </button>
            </div>

            <div className="p-6">
              {renderDocumentPreview(selectedPreview)}
            </div>

            <div className="border-t border-gray-200 p-4 flex gap-3">
              <button
                onClick={() => {
                  const link = document.createElement('a');
                  link.href = selectedPreview.fileContent;
                  link.download = selectedPreview.fileName;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                <Download size={16} />
                Download File
              </button>
              <button
                onClick={() => setSelectedPreview(null)}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentDocumentViewer;
