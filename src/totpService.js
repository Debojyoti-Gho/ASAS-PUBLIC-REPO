import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';

/**
 * Generate a new TOTP secret for a user
 * @returns {string} Base32 encoded secret
 */
export const generateTOTPSecret = () => {
  // Generate 32 bytes of random data and encode as base32
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);

  // Simple base32 encoding (RFC 4648)
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let result = '';
  let bits = 0;
  let value = 0;

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      result += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    result += alphabet[(value << (5 - bits)) & 31];
  }

  return result;
};

/**
 * Generate a TOTP token for testing (not used in production)
 * @param {string} secret - Base32 encoded secret
 * @returns {string} TOTP token
 */
export const generateTOTPToken = (secret) => {
  const totp = new OTPAuth.TOTP({
    secret: secret,
    digits: 6,
    period: 30
  });
  return totp.generate();
};

/**
 * Verify a TOTP token against a secret
 * @param {string} token - 6-digit TOTP code
 * @param {string} secret - Base32 encoded secret
 * @returns {boolean} Whether the token is valid
 */
export const verifyTOTPToken = (token, secret) => {
  try {
    const totp = new OTPAuth.TOTP({
      secret: secret,
      digits: 6,
      period: 30
    });
    // Use window: 0 for strict 30-second validity (no grace period)
    return totp.validate({ token, window: 0 }) !== null;
  } catch (error) {
    console.error('TOTP verification error:', error);
    return false;
  }
};

/**
 * Generate QR code data URL for authenticator app
 * @param {string} secret - Base32 encoded secret
 * @param {string} accountName - Account name (email)
 * @param {string} issuer - Issuer name (app name)
 * @returns {Promise<string>} QR code data URL
 */
export const generateTOTPQRCode = async (secret, accountName, issuer = 'Teacher Dashboard') => {
  try {
    const totp = new OTPAuth.TOTP({
      issuer: issuer,
      label: accountName,
      secret: secret,
      digits: 6,
      period: 30
    });

    const otpauthURL = totp.toString();
    const qrCodeDataURL = await QRCode.toDataURL(otpauthURL, {
      width: 200,
      height: 200,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });
    return qrCodeDataURL;
  } catch (error) {
    console.error('QR code generation error:', error);
    throw error;
  }
};

/**
 * Validate TOTP token format
 * @param {string} token - Token to validate
 * @returns {boolean} Whether token format is valid
 */
export const isValidTOTPToken = (token) => {
  return /^\d{6}$/.test(token);
};