import React, { useState, useEffect, useRef } from 'react';
import { initPresence, stopPresence, getCurrentUserData, getCurrentPosition } from '../presenceService';
import { sendConnectionRequest, acceptConnectionRequest, rejectConnectionRequest, listenToConnectionRequests, listenToConnections, updateConnectionBluetooth, removeConnection } from '../connectionService';
import { sendMessage, listenToMessages, deleteMessage } from '../messagingService';
import { initiateBluetoothPairing } from '../bluetoothConnectionService';
import { initiateFileTransfer, listenToTransferProgress, downloadTransferredFile, getTransferInfo } from '../firebaseFileTransferService';
import { X, Send, Bluetooth, CheckCircle, XCircle, Upload, Users, Loader, Download, Compass, MapPin } from 'lucide-react';
import Map3D from './Map3D';

const RadarModal = ({ isOpen, onClose, userId, userType }) => {
  const canvasRef = useRef(null);
  const [discoveredDevices, setDiscoveredDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [activeTab, setActiveTab] = useState('radar');
  const [connectionRequests, setConnectionRequests] = useState([]);
  const [activeConnections, setActiveConnections] = useState([]);
  const [activeConnection, setActiveConnection] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [bluetoothConnecting, setBluetoothConnecting] = useState(false);
  const [transferInProgress, setTransferInProgress] = useState(null);
  const [transferProgress, setTransferProgress] = useState(0);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editingContent, setEditingContent] = useState('');
  const [imageUrls, setImageUrls] = useState({});
  const [currentPosition, setCurrentPosition] = useState({ latitude: 0, longitude: 0 });
  const currentUserData = getCurrentUserData();
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      initPresence(userId, userType, setDiscoveredDevices);
      
      const unsubscribeRequests = listenToConnectionRequests(userId, setConnectionRequests);
      const unsubscribeConnections = listenToConnections(userId, setActiveConnections);
      
      return () => {
        unsubscribeRequests();
        unsubscribeConnections();
      };
    } else {
      stopPresence();
    }
  }, [isOpen, userId, userType]);

  useEffect(() => {
    if (activeConnection) {
      const unsubscribeMessages = listenToMessages(activeConnection.connectionId, setChatMessages);
      return () => unsubscribeMessages();
    }
  }, [activeConnection]);

  useEffect(() => {
    if (isOpen) {
      const interval = setInterval(() => {
        setCurrentPosition(getCurrentPosition());
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    if (!canvasRef.current || !isOpen || activeTab !== 'radar') return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const maxRadius = Math.min(centerX, centerY) - 20;

    let animationId;
    let angle = 0;

    const drawRadar = () => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 0.8;
      [4, 3, 2, 1].forEach((divisor) => {
        ctx.beginPath();
        ctx.arc(centerX, centerY, (maxRadius / divisor), 0, Math.PI * 2);
        ctx.stroke();
      });

      for (let i = 0; i < 360; i += 90) {
        const rad = (i * Math.PI) / 180;
        const x1 = centerX + Math.cos(rad) * maxRadius * 0.95;
        const y1 = centerY + Math.sin(rad) * maxRadius * 0.95;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      const sweepGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      sweepGradient.addColorStop(0, 'rgba(34, 197, 94, 0.2)');
      sweepGradient.addColorStop(0.5, 'rgba(34, 197, 94, 0.05)');
      sweepGradient.addColorStop(1, 'rgba(34, 197, 94, 0)');
      
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.fillStyle = sweepGradient;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxRadius, -Math.PI / 12, Math.PI / 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      discoveredDevices.forEach((device) => {
        const normalizedDistance = (device.distance / 50) * maxRadius;
        const rad = (device.angle * Math.PI) / 180;

        const x = centerX + Math.cos(rad) * normalizedDistance;
        const y = centerY + Math.sin(rad) * normalizedDistance;

        const color = device.userType === 'student' ? '#ec4899' : '#3b82f6';
        const pulseSize = 4 + Math.sin(Date.now() / 200) * 1.5;

        ctx.fillStyle = color;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.arc(x, y, pulseSize * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, pulseSize, 0, Math.PI * 2);
        ctx.fill();

        if (selectedDevice?.sessionId === device.sessionId) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, pulseSize + 6, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', centerX, centerY + 5);

      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 4, 0, Math.PI * 2);
      ctx.stroke();

      angle = (angle + 2) % 360;
    };

    const animate = () => {
      drawRadar();
      animationId = requestAnimationFrame(animate);
    };

    animate();
    return () => cancelAnimationFrame(animationId);
  }, [activeTab, discoveredDevices, selectedDevice, isOpen]);

  const handleCanvasClick = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    for (const device of discoveredDevices) {
      const maxRadius = Math.min(centerX, centerY) - 20;
      const normalizedDistance = (device.distance / 50) * maxRadius;
      const rad = (device.angle * Math.PI) / 180;

      const deviceX = centerX + Math.cos(rad) * normalizedDistance;
      const deviceY = centerY + Math.sin(rad) * normalizedDistance;

      const dist = Math.sqrt((x - deviceX) ** 2 + (y - deviceY) ** 2);
      if (dist < 12) {
        setSelectedDevice(device);
        return;
      }
    }

    setSelectedDevice(null);
  };

  const handleSendRequest = async () => {
    if (!selectedDevice || !currentUserData) return;

    const existingConnection = activeConnections.find(
      conn => (conn.user1 === selectedDevice.userId && conn.user2 === userId) ||
              (conn.user2 === selectedDevice.userId && conn.user1 === userId)
    );

    if (existingConnection) {
      alert('You are already connected with this user. Go to Connects tab to chat.');
      return;
    }

    const existingRequest = connectionRequests.find(
      req => req.fromUserId === selectedDevice.userId && req.toUserId === userId
    );

    if (existingRequest) {
      alert('You already have a pending request from this user. Check your Requests tab.');
      return;
    }

    const pendingFromMe = connectionRequests.find(
      req => req.fromUserId === userId && req.toUserId === selectedDevice.userId && req.status === 'pending'
    );

    if (pendingFromMe) {
      alert('You already sent a request to this user. Please wait for their response.');
      return;
    }

    const result = await sendConnectionRequest(userId, selectedDevice.userId, {
      fullName: currentUserData.fullName,
      email: currentUserData.email,
      department: currentUserData.department,
      profilePicture: currentUserData.profilePicture,
      userType
    });

    if (result.success) {
      alert('Connection request sent!');
      setSelectedDevice(null);
    } else {
      alert('Failed to send connection request. Please try again.');
    }
  };

  const handleAcceptRequest = async (request) => {
    const result = await acceptConnectionRequest(request.requestId, request.fromUserId, userId, request.fromUserData);
    if (result.success) {
      setActiveConnection({ 
        connectionId: result.connectionId, 
        targetUser: request.fromUserData,
        user1: request.fromUserId,
        user2: userId 
      });
      setActiveTab('chat');
    }
  };

  const handleSendMessage = async () => {
    if (!messageInput.trim() || !activeConnection) return;

    const toUserId = activeConnection.targetUser?.userId ||
                      (activeConnection.user1 === userId ? activeConnection.user2 : activeConnection.user1);

    const result = await sendMessage(
      activeConnection.connectionId,
      userId,
      toUserId,
      messageInput,
      'text'
    );

    if (result.success) {
      setMessageInput('');
    }
  };

  const handleDeleteMessage = async (messageId) => {
    if (!activeConnection) return;
    const result = await deleteMessage(activeConnection.connectionId, messageId);
    if (result.success) {
      // Message will be removed from chatMessages via listener
    } else {
      alert('Failed to delete message');
    }
  };

  const handleEditMessage = (messageId, content) => {
    setEditingMessageId(messageId);
    setEditingContent(content);
  };

  const handleSaveEdit = async () => {
    if (!editingContent.trim() || !activeConnection || !editingMessageId) return;
    // Since no updateMessage, delete and send new
    await handleDeleteMessage(editingMessageId);
    const toUserId = activeConnection.targetUser?.userId ||
                      (activeConnection.user1 === userId ? activeConnection.user2 : activeConnection.user1);
    await sendMessage(activeConnection.connectionId, userId, toUserId, editingContent, 'text');
    setEditingMessageId(null);
    setEditingContent('');
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingContent('');
  };

  const handleRemoveConnection = async (connectionId) => {
    const result = await removeConnection(connectionId);
    if (result.success) {
      // Connection will be removed from activeConnections via listener
    } else {
      alert('Failed to remove connection');
    }
  };

  const handleBluetoothConnect = async () => {
    if (!activeConnection) return;

    setBluetoothConnecting(true);
    const result = await initiateBluetoothPairing(selectedDevice || { userId: 'unknown' });

    if (result.success) {
      await updateConnectionBluetooth(activeConnection.connectionId, {
        connected: true,
        deviceInfo: result.device
      });
      alert('✓ Bluetooth paired! Ready for direct file transfer.');
    } else {
      alert(`ℹ ${result.error}\n\nFor web-based communication, use the File button instead.`);
    }

    setBluetoothConnecting(false);
  };

  const getImageUrl = async (transferId) => {
    try {
      const { db } = await import('../firebaseConfig');
      const { ref, onValue, off } = await import('firebase/database');

      const chunksRef = ref(db, `fileTransfers/${transferId}/chunks`);
      const snapshot = await new Promise((resolve) => {
        const listener = onValue(chunksRef, resolve, { onlyOnce: true });
      });

      if (!snapshot.exists()) return null;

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
      return URL.createObjectURL(blob);
    } catch (error) {
      console.error('Failed to get image URL:', error);
      return null;
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !activeConnection) return;

    const toUserId = activeConnection.targetUser?.userId || 
                     (activeConnection.user1 === userId ? activeConnection.user2 : activeConnection.user1);

    setTransferInProgress({
      fileName: file.name,
      fileSize: file.size,
      status: 'uploading',
      transferId: null
    });

    const result = await initiateFileTransfer(file, userId, toUserId, activeConnection.connectionId);

    if (result.success) {
      setTransferInProgress({
        fileName: result.fileName,
        fileSize: file.size,
        status: 'completed',
        transferId: result.transferId
      });

      const msgResult = await sendMessage(
        activeConnection.connectionId,
        userId,
        toUserId,
        `📁 ${result.fileName}`,
        'file',
        {
          fileName: result.fileName,
          fileSize: file.size,
          transferId: result.transferId,
          fileType: file.type
        }
      );

      if (msgResult.success) {
        setTimeout(() => {
          setTransferInProgress(null);
          setTransferProgress(0);
        }, 2000);
      } else {
        console.error('Failed to send file message:', msgResult.error);
        setTransferInProgress({
          fileName: file.name,
          fileSize: file.size,
          status: 'failed',
          error: 'File uploaded but message failed to save'
        });

        setTimeout(() => {
          setTransferInProgress(null);
          setTransferProgress(0);
        }, 3000);
      }
    } else {
      setTransferInProgress({
        fileName: file.name,
        fileSize: file.size,
        status: 'failed',
        error: result.error
      });

      setTimeout(() => {
        setTransferInProgress(null);
        setTransferProgress(0);
      }, 3000);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (transferInProgress?.transferId && transferInProgress.status === 'uploading') {
      const unsubscribe = listenToTransferProgress(transferInProgress.transferId, (data) => {
        setTransferProgress(Math.round(data.progress || 0));

        if (data.status === 'completed') {
          setTransferInProgress(prev => ({
            ...prev,
            status: 'completed'
          }));
        }
      });

      return () => unsubscribe();
    }
  }, [transferInProgress?.transferId, transferInProgress?.status]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-end justify-center z-50 p-4 sm:items-center">
      <div className="bg-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md h-[90vh] sm:h-auto sm:max-h-[85vh] overflow-hidden flex flex-col">
        <div className="flex justify-between items-center bg-slate-800 px-4 py-3 border-b border-slate-700">
          <h2 className="text-lg font-bold text-white">Proximity</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col">
          {activeTab === 'chat' && activeConnection ? (
            <div className="flex flex-col h-full">
              <div className="bg-slate-800 border-b border-slate-700 px-4 py-3">
                <p className="text-white font-semibold text-sm">{activeConnection.targetUser?.fullName || 'Connected'}</p>
                <p className="text-xs text-slate-400">Chat</p>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {chatMessages.length === 0 ? (
                  <p className="text-slate-400 text-center py-8 text-sm">No messages yet</p>
                ) : (
                  chatMessages.map((msg) => (
                    <div
                      key={msg.messageId}
                      className={`flex ${msg.fromUserId === userId ? 'justify-end' : 'justify-start'}`}
                    >
                      {msg.type === 'file' ? (
                        <div
                          className={`max-w-xs px-3 py-2 rounded-lg text-sm ${
                            msg.fromUserId === userId
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-700 text-slate-100 border border-slate-600'
                          }`}
                        >
                          {msg.metadata?.fileType?.startsWith('image/') ? (
                            <div>
                              <img
                                src={imageUrls[msg.metadata.transferId] || ''}
                                alt={msg.metadata.fileName}
                                className="max-w-full h-auto rounded"
                                onLoad={() => {
                                  if (!imageUrls[msg.metadata.transferId]) {
                                    getImageUrl(msg.metadata.transferId).then(url => {
                                      if (url) setImageUrls(prev => ({ ...prev, [msg.metadata.transferId]: url }));
                                    });
                                  }
                                }}
                              />
                              <p className="break-words font-semibold flex items-center gap-2 mt-2">
                                📁 {msg.metadata?.fileName || 'File'}
                              </p>
                            </div>
                          ) : (
                            <p className="break-words font-semibold flex items-center gap-2">
                              📁 {msg.metadata?.fileName || 'File'}
                            </p>
                          )}
                          <p className="text-xs opacity-70 mt-1">
                            {(msg.metadata?.fileSize / 1024).toFixed(2)} KB
                          </p>
                          {msg.fromUserId !== userId && msg.metadata?.transferId && (
                            <button
                              onClick={() => downloadTransferredFile(msg.metadata.transferId, msg.metadata.fileName)}
                              className="mt-2 w-full px-2 py-1 bg-emerald-500 hover:bg-emerald-600 text-xs font-semibold rounded transition flex items-center justify-center gap-1"
                            >
                              <Download size={12} /> Download
                            </button>
                          )}
                          {msg.fromUserId === userId && (
                            <div className="flex gap-1 mt-2">
                              <button
                                onClick={() => handleDeleteMessage(msg.messageId)}
                                className="px-2 py-1 bg-red-500 hover:bg-red-600 text-xs font-semibold rounded transition"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                          <p className="text-xs opacity-70 mt-1">
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      ) : (
                        <div
                          className={`max-w-xs px-3 py-2 rounded-lg text-sm ${
                            msg.fromUserId === userId
                              ? 'bg-emerald-500 text-white'
                              : 'bg-slate-800 text-slate-100 border border-slate-700'
                          }`}
                        >
                          {editingMessageId === msg.messageId ? (
                            <div>
                              <input
                                type="text"
                                value={editingContent}
                                onChange={(e) => setEditingContent(e.target.value)}
                                onKeyPress={(e) => e.key === 'Enter' && handleSaveEdit()}
                                className="w-full bg-slate-600 border border-slate-500 text-white text-sm px-2 py-1 rounded mb-1"
                              />
                              <div className="flex gap-1">
                                <button
                                  onClick={handleSaveEdit}
                                  className="px-2 py-1 bg-green-500 hover:bg-green-600 text-xs font-semibold rounded transition"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={handleCancelEdit}
                                  className="px-2 py-1 bg-gray-500 hover:bg-gray-600 text-xs font-semibold rounded transition"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <p className="break-words">{msg.content}</p>
                              {msg.fromUserId === userId && (
                                <div className="flex gap-1 mt-2">
                                  <button
                                    onClick={() => handleEditMessage(msg.messageId, msg.content)}
                                    className="px-2 py-1 bg-blue-500 hover:bg-blue-600 text-xs font-semibold rounded transition"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleDeleteMessage(msg.messageId)}
                                    className="px-2 py-1 bg-red-500 hover:bg-red-600 text-xs font-semibold rounded transition"
                                  >
                                    Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                          <p className="text-xs opacity-70 mt-1">
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      )}
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-slate-700 bg-slate-800 p-3 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                    placeholder="Message..."
                    className="flex-1 bg-slate-700 border border-slate-600 text-white text-sm px-3 py-2 rounded-lg focus:outline-none focus:border-emerald-500 transition"
                  />
                  <button
                    onClick={handleSendMessage}
                    className="p-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition"
                  >
                    <Send size={16} />
                  </button>
                </div>

                {transferInProgress && (
                  <div className="bg-slate-700 border border-slate-600 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {transferInProgress.status === 'uploading' && <Loader size={14} className="animate-spin flex-shrink-0" />}
                        {transferInProgress.status === 'completed' && <CheckCircle size={14} className="text-emerald-400 flex-shrink-0" />}
                        {transferInProgress.status === 'failed' && <XCircle size={14} className="text-red-400 flex-shrink-0" />}
                        <span className="text-xs text-slate-300 truncate">{transferInProgress.fileName}</span>
                      </div>
                      {transferInProgress.status === 'uploading' && (
                        <span className="text-xs text-slate-400 flex-shrink-0">{transferProgress}%</span>
                      )}
                    </div>
                    {transferInProgress.status === 'uploading' && (
                      <div className="w-full bg-slate-600 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                          style={{ width: `${transferProgress}%` }}
                        />
                      </div>
                    )}
                    {transferInProgress.status === 'completed' && (
                      <p className="text-xs text-emerald-400">✓ Upload complete</p>
                    )}
                    {transferInProgress.status === 'failed' && (
                      <p className="text-xs text-red-400">{transferInProgress.error || 'Transfer failed'}</p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleBluetoothConnect}
                    disabled={bluetoothConnecting}
                    className="p-2 bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-medium rounded-lg transition flex items-center justify-center gap-1"
                  >
                    <Bluetooth size={14} /> {bluetoothConnecting ? 'Wait...' : 'BT'}
                  </button>
                  <label className={`p-2 text-white text-xs font-medium rounded-lg transition flex items-center justify-center gap-1 ${
                    transferInProgress?.status === 'uploading'
                      ? 'bg-purple-600 opacity-50 cursor-not-allowed'
                      : 'bg-purple-500 hover:bg-purple-600 cursor-pointer'
                  }`}>
                    <Upload size={14} /> File
                    <input
                      ref={fileInputRef}
                      type="file"
                      onChange={handleFileUpload}
                      className="hidden"
                      disabled={transferInProgress?.status === 'uploading'}
                    />
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-hidden flex flex-col">
              <div className="flex-1 overflow-y-auto p-4">
                {activeTab === 'radar' && (
                  <div className="flex flex-col gap-4 h-full">
                    <div className="flex justify-center">
                      <div className="border border-slate-700 rounded-xl bg-slate-950 p-3">
                        <canvas
                          ref={canvasRef}
                          width={220}
                          height={220}
                          onClick={handleCanvasClick}
                          className="cursor-pointer rounded-lg"
                        />
                        <div className="mt-2 text-xs text-slate-400 flex justify-between gap-2">
                           <p>📍 <span className="text-emerald-400 font-semibold">{discoveredDevices.length}</span></p>
                           <p>📏 0-50m</p>
                           <p><MapPin size={10} /> {currentPosition.latitude.toFixed(6)}, {currentPosition.longitude.toFixed(6)}</p>
                         </div>
                      </div>
                    </div>

                    {discoveredDevices.length > 0 && (
                      <div className="border-t border-slate-700 pt-3">
                        <h3 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">
                          Nearby ({discoveredDevices.length})
                        </h3>
                        <div className="flex gap-2 overflow-x-auto pb-2">
                          {discoveredDevices.map((device) => (
                            <div
                              key={device.sessionId}
                              onClick={() => setSelectedDevice(device)}
                              className={`flex-shrink-0 p-2 rounded-lg cursor-pointer transition ${
                                selectedDevice?.sessionId === device.sessionId
                                  ? 'bg-amber-500 border border-amber-400'
                                  : 'bg-slate-800 border border-slate-700 hover:bg-slate-700'
                              }`}
                            >
                              <div className="w-16 text-center">
                                <div
                                  className="w-2 h-2 rounded-full mx-auto mb-1"
                                  style={{
                                    backgroundColor: device.userType === 'student' ? '#ec4899' : '#3b82f6'
                                  }}
                                />
                                <p className="text-white text-xs font-semibold truncate">{device.fullName.split(' ')[0]}</p>
                                <p className="text-xs text-slate-400">{device.distance.toFixed(1)}m</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedDevice && (
                      <div className="border-t border-slate-700 pt-3">
                        <div className="bg-gradient-to-r from-indigo-900 to-purple-900 rounded-lg p-3 border border-indigo-700">
                          <div className="flex items-start gap-3 mb-3">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-400 to-violet-400 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                              {selectedDevice.fullName?.charAt(0) || 'U'}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h3 className="text-sm font-bold text-white truncate">{selectedDevice.fullName}</h3>
                              <p className="text-xs text-slate-300 truncate">{selectedDevice.email}</p>
                              <p className="text-xs text-slate-400 mt-1">{selectedDevice.department}</p>
                            </div>
                          </div>

                          <button
                            onClick={handleSendRequest}
                            className="w-full p-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white text-sm font-semibold rounded-lg transition"
                          >
                            Connect Request
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'map3d' && (
                  <div className="w-full h-full flex flex-col">
                    <Map3D
                      discoveredDevices={discoveredDevices}
                      selectedDevice={selectedDevice}
                      userId={userId}
                      currentPosition={{ x: 0, z: 0 }}
                    />
                  </div>
                )}

                {activeTab === 'requests' && (
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-3 uppercase tracking-wider">
                      Requests {connectionRequests.length > 0 && <span className="text-red-400">({connectionRequests.length})</span>}
                    </h3>
                    {connectionRequests.length === 0 ? (
                      <p className="text-slate-400 text-center py-8 text-sm">No pending requests</p>
                    ) : (
                      <div className="space-y-3 max-h-96 overflow-y-auto">
                        {connectionRequests.map((req) => (
                          <div key={req.requestId} className="bg-slate-800 border border-slate-700 rounded-lg p-3">
                            <div className="flex items-start gap-3 mb-2">
                              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-400 to-rose-400 flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
                                {req.fromUserData?.fullName?.charAt(0) || 'U'}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-white font-semibold text-sm truncate">{req.fromUserData?.fullName}</p>
                                <p className="text-xs text-slate-400 truncate">{req.fromUserData?.email}</p>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleAcceptRequest(req)}
                                className="flex-1 p-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-medium rounded-lg transition"
                              >
                                Accept
                              </button>
                              <button
                                onClick={() => rejectConnectionRequest(req.requestId)}
                                className="flex-1 p-2 bg-red-500 hover:bg-red-600 text-white text-xs font-medium rounded-lg transition"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'connections' && (
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-3 uppercase tracking-wider">Active Connections</h3>
                    {activeConnections.length === 0 ? (
                      <p className="text-slate-400 text-center py-8 text-sm">No active connections</p>
                    ) : (
                      <div className="space-y-2 max-h-96 overflow-y-auto">
                        {activeConnections.map((conn) => {
                          const otherUserId = conn.user1 === userId ? conn.user2 : conn.user1;
                          const userData = conn.user1 === userId ? conn.user1Data : conn.user2Data;
                          const targetUser = {
                            userId: otherUserId,
                            fullName: userData?.fullName || 'Connected',
                            email: userData?.email || '',
                            department: userData?.department || ''
                          };
                          
                          return (
                            <div
                              key={conn.connectionId}
                              className="p-3 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition relative"
                            >
                              <div
                                onClick={() => {
                                  setActiveConnection({
                                    ...conn,
                                    targetUser
                                  });
                                  setActiveTab('chat');
                                }}
                                className="cursor-pointer"
                              >
                                <p className="text-white font-semibold text-sm">💬 {targetUser.fullName}</p>
                                <p className="text-xs text-slate-400">Tap to chat</p>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveConnection(conn.connectionId);
                                }}
                                className="absolute top-2 right-2 p-1 bg-red-500 hover:bg-red-600 text-white text-xs rounded transition"
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="bg-slate-800 border-t border-slate-700 px-2 py-2 flex gap-1 justify-center">
          {!activeTab.includes('chat') && (
            <>
              <button
                onClick={() => setActiveTab('radar')}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  activeTab === 'radar'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                📡 Radar
              </button>
              <button
                onClick={() => setActiveTab('map3d')}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  activeTab === 'map3d'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                🗺️ 3D Map
              </button>
              <button
                onClick={() => setActiveTab('requests')}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition relative ${
                  activeTab === 'requests'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                🔔 Requests
                {connectionRequests.length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                    {connectionRequests.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab('connections')}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  activeTab === 'connections'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                👥 Connects
              </button>
            </>
          )}
          {activeTab === 'chat' && (
            <button
              onClick={() => {
                setActiveTab('connections');
                setActiveConnection(null);
              }}
              className="flex-1 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-medium transition"
            >
              ← Back
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RadarModal;
