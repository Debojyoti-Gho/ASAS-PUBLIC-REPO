import { db } from './firebaseConfig';
import { ref as dbRef, set, onValue, off } from 'firebase/database';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ]
};

let peerConnections = new Map();
let dataChannels = new Map();

export const initiatePeerConnection = async (localUserId, remoteUserId, connectionId) => {
  try {
    const peerId = `${localUserId}_${remoteUserId}`;

    if (peerConnections.has(peerId)) {
      return {
        success: true,
        peerId,
        message: 'P2P connection already exists'
      };
    }

    const peerConnection = new RTCPeerConnection(ICE_SERVERS);

    peerConnection.onicecandidate = async (event) => {
      if (event.candidate) {
        try {
          await set(dbRef(db, `webrtc/${connectionId}/iceCandidates/${Date.now()}`), {
            candidate: event.candidate.candidate,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
            sdpMid: event.candidate.sdpMid,
            from: localUserId,
            timestamp: Date.now()
          });
        } catch (error) {
          console.warn('Failed to store ICE candidate:', error);
        }
      }
    };

    peerConnection.onconnectionstatechange = async () => {
      if (peerConnection.connectionState === 'connected') {
        try {
          await set(dbRef(db, `webrtc/${connectionId}/status`), {
            state: 'connected',
            timestamp: Date.now()
          });
        } catch (error) {
          console.warn('Failed to update connection status:', error);
        }
      } else if (peerConnection.connectionState === 'failed' || peerConnection.connectionState === 'disconnected') {
        closePeerConnection(peerId);
      }
    };

    const dataChannel = peerConnection.createDataChannel('fileTransfer', {
      ordered: true
    });
    setupDataChannel(peerId, dataChannel);

    peerConnection.ondatachannel = (event) => {
      setupDataChannel(peerId, event.channel);
    };

    peerConnections.set(peerId, peerConnection);

    return {
      success: true,
      peerId,
      peerConnection
    };
  } catch (error) {
    console.error('Failed to initiate peer connection:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

export const createOffer = async (peerId) => {
  try {
    const peerConnection = peerConnections.get(peerId);
    if (!peerConnection) {
      return { success: false, error: 'Peer connection not found' };
    }

    const offer = await peerConnection.createOffer({
      offerToReceiveData: true
    });

    await peerConnection.setLocalDescription(offer);

    return {
      success: true,
      offer: {
        type: offer.type,
        sdp: offer.sdp
      }
    };
  } catch (error) {
    console.error('Failed to create offer:', error);
    return { success: false, error: error.message };
  }
};

export const createAnswer = async (peerId, offer) => {
  try {
    const peerConnection = peerConnections.get(peerId);
    if (!peerConnection) {
      return { success: false, error: 'Peer connection not found' };
    }

    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));

    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    return {
      success: true,
      answer: {
        type: answer.type,
        sdp: answer.sdp
      }
    };
  } catch (error) {
    console.error('Failed to create answer:', error);
    return { success: false, error: error.message };
  }
};

export const handleAnswer = async (peerId, answer) => {
  try {
    const peerConnection = peerConnections.get(peerId);
    if (!peerConnection) {
      return { success: false, error: 'Peer connection not found' };
    }

    await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));

    return { success: true };
  } catch (error) {
    console.error('Failed to handle answer:', error);
    return { success: false, error: error.message };
  }
};

export const addIceCandidate = async (peerId, candidate) => {
  try {
    const peerConnection = peerConnections.get(peerId);
    if (!peerConnection) {
      return { success: false, error: 'Peer connection not found' };
    }

    if (candidate.candidate) {
      await peerConnection.addIceCandidate(
        new RTCIceCandidate({
          candidate: candidate.candidate,
          sdpMLineIndex: candidate.sdpMLineIndex,
          sdpMid: candidate.sdpMid
        })
      );
    }

    return { success: true };
  } catch (error) {
    console.error('Failed to add ICE candidate:', error);
    return { success: false, error: error.message };
  }
};

const setupDataChannel = (peerId, dataChannel) => {
  dataChannel.onopen = () => {
    console.log('Data channel opened for', peerId);
  };

  dataChannel.onclose = () => {
    console.log('Data channel closed for', peerId);
    dataChannels.delete(peerId);
  };

  dataChannel.onerror = (error) => {
    console.error('Data channel error:', error);
  };

  dataChannels.set(peerId, dataChannel);
};

export const sendDataOverP2P = async (peerId, data) => {
  try {
    const dataChannel = dataChannels.get(peerId);
    if (!dataChannel || dataChannel.readyState !== 'open') {
      return { success: false, error: 'Data channel not available' };
    }

    dataChannel.send(JSON.stringify(data));
    return { success: true };
  } catch (error) {
    console.error('Failed to send data over P2P:', error);
    return { success: false, error: error.message };
  }
};

export const listenToP2PData = (peerId, callback) => {
  const checkDataChannel = setInterval(() => {
    const dataChannel = dataChannels.get(peerId);
    if (dataChannel && dataChannel.readyState === 'open') {
      dataChannel.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          callback(data);
        } catch (error) {
          console.error('Failed to parse P2P message:', error);
        }
      };
      clearInterval(checkDataChannel);
    }
  }, 100);

  return () => clearInterval(checkDataChannel);
};

export const closePeerConnection = (peerId) => {
  try {
    const peerConnection = peerConnections.get(peerId);
    if (peerConnection) {
      peerConnection.close();
      peerConnections.delete(peerId);
    }

    const dataChannel = dataChannels.get(peerId);
    if (dataChannel) {
      dataChannel.close();
      dataChannels.delete(peerId);
    }

    return { success: true };
  } catch (error) {
    console.error('Failed to close peer connection:', error);
    return { success: false, error: error.message };
  }
};

export const getPeerConnectionStats = async (peerId) => {
  try {
    const peerConnection = peerConnections.get(peerId);
    if (!peerConnection) {
      return { success: false, error: 'Peer connection not found' };
    }

    const stats = await peerConnection.getStats();
    const connectionState = peerConnection.connectionState;

    let bandwidth = 0;
    stats.forEach(report => {
      if (report.type === 'inbound-rtp' || report.type === 'outbound-rtp') {
        bandwidth += report.bytesReceived || report.bytesSent || 0;
      }
    });

    return {
      success: true,
      stats: {
        connectionState,
        bandwidth,
        timestamp: Date.now()
      }
    };
  } catch (error) {
    console.error('Failed to get peer stats:', error);
    return { success: false, error: error.message };
  }
};

export const getActivePeerConnections = () => {
  return Array.from(peerConnections.entries()).map(([peerId, conn]) => ({
    peerId,
    state: conn.connectionState,
    iceState: conn.iceConnectionState
  }));
};
