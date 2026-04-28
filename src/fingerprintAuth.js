// WebAuthn-based Fingerprint Authentication Utility
// Uses the browser's built-in biometric authentication

const FINGERPRINT_RP = {
  name: "Attendance Management System",
  id: window.location.hostname
};

const FINGERPRINT_CHALLENGE = new Uint8Array(32);
window.crypto.getRandomValues(FINGERPRINT_CHALLENGE);

const FINGERPRINT_USER = {
  name: "student@college.edu",
  displayName: "Student User",
  id: new Uint8Array(16)
};
window.crypto.getRandomValues(FINGERPRINT_USER.id);

// Check if fingerprint authentication is available
export const isFingerprintAvailable = async () => {
  if (!window.PublicKeyCredential) {
    return false;
  }

  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    return available;
  } catch (error) {
    console.warn('Error checking fingerprint availability:', error);
    return false;
  }
};

// Register fingerprint during user registration
export const registerFingerprint = async (userId, userEmail, userName) => {
  try {
    // Check availability first
    const available = await isFingerprintAvailable();
    if (!available) {
      throw new Error('Fingerprint authentication is not available on this device.');
    }

    // Create user-specific data
    const user = {
      name: userEmail,
      displayName: userName,
      id: new Uint8Array(16)
    };
    window.crypto.getRandomValues(user.id);

    // Create credential creation options
    const credentialCreationOptions = {
      challenge: FINGERPRINT_CHALLENGE,
      rp: FINGERPRINT_RP,
      user: user,
      pubKeyCredParams: [
        { alg: -7, type: "public-key" }, // ES256
        { alg: -257, type: "public-key" } // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        requireResidentKey: false
      },
      timeout: 60000,
      attestation: "direct"
    };

    // Create the credential
    const credential = await navigator.credentials.create({
      publicKey: credentialCreationOptions
    });

    if (!credential) {
      throw new Error('Fingerprint registration was cancelled or failed.');
    }

    // Convert credential to storable format
    const credentialData = {
      id: credential.id,
      rawId: arrayBufferToBase64(credential.rawId),
      type: credential.type,
      response: {
        attestationObject: arrayBufferToBase64(credential.response.attestationObject),
        clientDataJSON: arrayBufferToBase64(credential.response.clientDataJSON)
      }
    };

    console.log('Fingerprint registered successfully');
    return credentialData;

  } catch (error) {
    console.error('Fingerprint registration error:', error);

    if (error.name === 'NotAllowedError') {
      throw new Error('Fingerprint registration was cancelled. Please try again.');
    } else if (error.name === 'NotSupportedError') {
      throw new Error('Fingerprint authentication is not supported on this device.');
    } else if (error.name === 'SecurityError') {
      throw new Error('Fingerprint registration requires a secure connection (HTTPS).');
    } else {
      throw new Error(error.message || 'Fingerprint registration failed. Please try again.');
    }
  }
};

// Verify fingerprint during login (supports multiple credentials and mobile verification)
export const verifyFingerprint = async (storedCredentialIds) => {
  try {
    // Check availability first
    const available = await isFingerprintAvailable();
    if (!available) {
      throw new Error('Fingerprint authentication is not available on this device.');
    }

    // Prepare credential request options
    const credentialRequestOptions = {
      challenge: FINGERPRINT_CHALLENGE,
      userVerification: "required",
      timeout: 60000
    };

    // Handle desktop verification with stored credentials
    // Ensure we have an array of credential IDs
    const credentialIds = Array.isArray(storedCredentialIds) ? storedCredentialIds : (storedCredentialIds ? [storedCredentialIds] : []);
    const validCredentialIds = credentialIds.filter(id => id && typeof id === 'string' && id.trim());

    if (validCredentialIds.length > 0) {
      // If we have specific credentials, restrict to them
      credentialRequestOptions.allowCredentials = validCredentialIds.map(id => ({
        id: base64ToArrayBuffer(id),
        type: "public-key",
        transports: ["internal"]
      }));
      console.log(`Starting fingerprint verification with ${validCredentialIds.length} allowed credentials`);
    } else {
      // For mobile/discovery verification, allow any fingerprint on the device
      console.log('Starting discovery-mode fingerprint verification');
    }

    try {
      // Get the credential
      const credential = await navigator.credentials.get({
        publicKey: credentialRequestOptions
      });

      if (credential) {
        // Return credential data
        const credentialData = {
          id: credential.id,
          rawId: arrayBufferToBase64(credential.rawId),
          type: credential.type,
          response: {
            authenticatorData: arrayBufferToBase64(credential.response.authenticatorData),
            clientDataJSON: arrayBufferToBase64(credential.response.clientDataJSON),
            signature: arrayBufferToBase64(credential.response.signature),
            userHandle: credential.response.userHandle ? arrayBufferToBase64(credential.response.userHandle) : null
          }
        };

        console.log('Fingerprint verified successfully');
        return credentialData;
      } else {
        throw new Error('Fingerprint verification was cancelled or failed.');
      }
    } catch (innerError) {
      // If specific credentials failed (e.g. "no passkeys available"), 
      // and we had specific credentials, try one more time without them (discovery mode)
      // but only if it was a NotAllowedError or NotFoundError which often happens across devices
      if (validCredentialIds.length > 0 && (innerError.name === 'NotAllowedError' || innerError.name === 'NotFoundError')) {
        console.warn('Specific credentials failed, retrying in discovery mode...');
        delete credentialRequestOptions.allowCredentials;
        
        const retryCredential = await navigator.credentials.get({
          publicKey: credentialRequestOptions
        });
        
        if (retryCredential) {
          return {
            id: retryCredential.id,
            rawId: arrayBufferToBase64(retryCredential.rawId),
            type: retryCredential.type,
            response: {
              authenticatorData: arrayBufferToBase64(retryCredential.response.authenticatorData),
              clientDataJSON: arrayBufferToBase64(retryCredential.response.clientDataJSON),
              signature: arrayBufferToBase64(retryCredential.response.signature),
              userHandle: retryCredential.response.userHandle ? arrayBufferToBase64(retryCredential.response.userHandle) : null
            }
          };
        }
      }
      throw innerError;
    }

  } catch (error) {
    console.error('Fingerprint verification error:', error);

    if (error.name === 'NotAllowedError') {
      throw new Error('Fingerprint verification was cancelled. Please try again.');
    } else if (error.name === 'NotSupportedError') {
      throw new Error('Fingerprint authentication is not supported on this device.');
    } else if (error.name === 'SecurityError') {
      throw new Error('Fingerprint verification requires a secure connection (HTTPS).');
    } else {
      throw new Error(error.message || 'Fingerprint verification failed. Please try again.');
    }
  }
};

// Utility functions for base64 conversion
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToArrayBuffer(base64) {
  // Handle base64url format (replace - with +, _ with /, add padding)
  let base64Standard = base64.replace(/-/g, '+').replace(/_/g, '/');
  while (base64Standard.length % 4) {
    base64Standard += '=';
  }
  const binaryString = window.atob(base64Standard);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

// Check if user has registered fingerprints (supports multiple credentials)
export const hasRegisteredFingerprint = async (storedCredentialIds) => {
  if (!storedCredentialIds || (Array.isArray(storedCredentialIds) && storedCredentialIds.length === 0)) return false;

  // Ensure we have an array
  const credentialIds = Array.isArray(storedCredentialIds) ? storedCredentialIds : [storedCredentialIds];
  const validCredentialIds = credentialIds.filter(id => id); // Filter out null/undefined

  if (validCredentialIds.length === 0) return false;

  try {
    const available = await isFingerprintAvailable();
    if (!available) return false;

    // Try each credential to see if any are available
    for (const credentialId of validCredentialIds) {
      try {
        const credentialRequestOptions = {
          challenge: FINGERPRINT_CHALLENGE,
          allowCredentials: [{
            id: base64ToArrayBuffer(credentialId),
            type: "public-key",
            transports: ["internal"]
          }],
          userVerification: "required",
          timeout: 1000 // Short timeout just for checking
        };

        const credential = await navigator.credentials.get({
          publicKey: credentialRequestOptions
        });

        if (credential) {
          return true; // At least one credential is available
        }
      } catch {
        // This credential failed, try the next one
        continue;
      }
    }

    return false; // None of the credentials worked
  } catch {
    return false;
  }
};
