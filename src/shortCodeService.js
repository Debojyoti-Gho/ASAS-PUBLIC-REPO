import { ref, get } from 'firebase/database';
import { db } from './firebaseConfig';

/**
 * Check if a short code is already in use by another teacher
 * @param {string} shortCode - The short code to check
 * @param {string} currentTeacherUid - The UID of the current teacher (to exclude from check)
 * @returns {Promise<Object>} Result object with duplicate status and suggestions
 */
export const checkShortCodeAvailability = async (shortCode, currentTeacherUid) => {
  try {
    if (!shortCode || typeof shortCode !== 'string') {
      return {
        available: false,
        message: 'Short code must be a non-empty string',
        suggestions: []
      };
    }

    // Clean and normalize the short code
    const cleanedShortCode = shortCode.trim().toUpperCase();

    // Get all teachers from Firebase
    const teachersRef = ref(db, 'teachers');
    const snapshot = await get(teachersRef);

    if (!snapshot.exists()) {
      return {
        available: true,
        message: 'Short code is available',
        suggestions: []
      };
    }

    const teachersData = snapshot.val();
    const shortCodesInUse = [];

    // Collect all short codes currently in use (excluding current teacher)
    Object.entries(teachersData).forEach(([uid, teacher]) => {
      if (uid !== currentTeacherUid && teacher.profile?.shortCode) {
        const existingShortCode = teacher.profile.shortCode.trim().toUpperCase();
        shortCodesInUse.push(existingShortCode);
      }
    });

    // Check if the short code is already in use
    const isDuplicate = shortCodesInUse.includes(cleanedShortCode);

    if (!isDuplicate) {
      return {
        available: true,
        message: 'Short code is available',
        suggestions: []
      };
    }

    // Generate suggestions if the short code is already in use
    const suggestions = generateShortCodeSuggestions(cleanedShortCode, shortCodesInUse);

    return {
      available: false,
      message: 'Short code is already in use by another teacher',
      suggestions: suggestions
    };

  } catch (error) {
    console.error('Error checking short code availability:', error);
    return {
      available: false,
      message: error.message || 'Failed to check short code availability',
      suggestions: []
    };
  }
};

/**
 * Generate alternative short code suggestions
 * @param {string} originalShortCode - The original short code that has a conflict
 * @param {Array<string>} existingShortCodes - Array of existing short codes to avoid
 * @returns {Array<string>} Array of suggested short codes
 */
export const generateShortCodeSuggestions = (originalShortCode, existingShortCodes) => {
  const suggestions = [];
  const baseSet = new Set(existingShortCodes.map(code => code.toUpperCase()));

  // Add the original short code to the set to avoid suggesting it again
  baseSet.add(originalShortCode.toUpperCase());

  // Extract name parts from the original short code (assuming it might be name-based)
  // For example, if original is "JHONDOE", we can try variations
  const nameParts = extractNameParts(originalShortCode);

  // Generate suggestions based on different patterns
  // 1. Try different combinations of name parts (without numbers)
  if (nameParts.length > 1 && suggestions.length < 5) {
    // Try first letter of first name + full last name
    if (nameParts[0].length > 0 && nameParts[1].length > 0) {
      const firstInitial = nameParts[0][0];
      const lastName = nameParts[1];
      const suggestion = `${firstInitial}${lastName}`;
      if (!baseSet.has(suggestion)) {
        suggestions.push(suggestion);
        baseSet.add(suggestion);
      }
    }

    // Try first 2 letters of first name + first 2 letters of last name
    if (nameParts[0].length >= 2 && nameParts[1].length >= 2 && suggestions.length < 5) {
      const firstPart = nameParts[0].substring(0, 2);
      const secondPart = nameParts[1].substring(0, 2);
      const suggestion = `${firstPart}${secondPart}`;
      if (!baseSet.has(suggestion)) {
        suggestions.push(suggestion);
        baseSet.add(suggestion);
      }
    }

    // Try just initials
    if (nameParts[0].length > 0 && nameParts[1].length > 0 && suggestions.length < 5) {
      const firstInitial = nameParts[0][0];
      const lastInitial = nameParts[1][0];
      const suggestion = `${firstInitial}${lastInitial}`;
      if (!baseSet.has(suggestion)) {
        suggestions.push(suggestion);
        baseSet.add(suggestion);
      }
    }
  }

  // 2. Try adding prefix variations (without numbers)
  if (suggestions.length < 5) {
    const prefixes = ['T', 'TC', 'PR', 'INS'];

    for (const prefix of prefixes) {
      if (suggestions.length >= 5) break;
      const suggestion = `${prefix}${originalShortCode}`;
      if (!baseSet.has(suggestion)) {
          suggestions.push(suggestion);
          baseSet.add(suggestion);
      }
    }
  }

  // 3. Try adding suffix variations (only letters, no numbers)
  if (suggestions.length < 5) {
    const suffixes = ['A', 'B', 'X', 'Y', 'Z'];

    for (const suffix of suffixes) {
      if (suggestions.length >= 5) break;
      const suggestion = `${originalShortCode}${suffix}`;
      if (!baseSet.has(suggestion)) {
        suggestions.push(suggestion);
        baseSet.add(suggestion);
      }
    }
  }

  // 4. If we still don't have enough suggestions, try alternative name-based variations
  if (suggestions.length < 5) {
    // Try full first name + first letter of last name
    if (nameParts.length > 1 && nameParts[0].length > 0 && nameParts[1].length > 0) {
      const suggestion = `${nameParts[0]}${nameParts[1][0]}`;
      if (!baseSet.has(suggestion)) {
        suggestions.push(suggestion);
        baseSet.add(suggestion);
      }
    }
  }

  // 5. If still not enough, try removing vowels or other transformations
  while (suggestions.length < 5) {
    // Try removing vowels from the original
    const noVowels = originalShortCode.replace(/[AEIOU]/g, '');
    if (noVowels !== originalShortCode && !baseSet.has(noVowels)) {
      suggestions.push(noVowels);
      baseSet.add(noVowels);
    }
    
    // Try adding a common suffix if we still need more
    const commonSuffixes = ['JR', 'SR', 'II', 'III'];
    for (const suffix of commonSuffixes) {
      if (suggestions.length >= 5) break;
      const suggestion = `${originalShortCode}${suffix}`;
      if (!baseSet.has(suggestion)) {
        suggestions.push(suggestion);
        baseSet.add(suggestion);
      }
    }
    
    // If we still don't have enough, break to avoid infinite loop
    break;
  }

  return suggestions.slice(0, 5); // Return up to 5 suggestions
};

/**
 * Extract name parts from a short code (assuming it might be name-based)
 * @param {string} shortCode - The short code to analyze
 * @returns {Array<string>} Array of name parts (first name, last name, etc.)
 */
const extractNameParts = (shortCode) => {
  // Try to split by common patterns in name-based short codes
  // Pattern 1: First letters followed by last name (e.g., JHONDOE, JDOE)
  // Pattern 2: First name + last name initial (e.g., JOHND)
  // Pattern 3: Initials only (e.g., JD)

  const parts = [];

  // If the short code is 2 characters, it's likely initials
  if (shortCode.length === 2) {
    parts.push(shortCode[0]);
    parts.push(shortCode[1]);
    return parts;
  }

  // Try to find where the name might split (look for capital letters after first position)
  for (let i = 1; i < shortCode.length - 1; i++) {
    // If we find a capital letter that could indicate start of last name
    if (i > 0 && isNaN(parseInt(shortCode[i]))) {
      const firstPart = shortCode.substring(0, i);
      const secondPart = shortCode.substring(i);
      
      // Only consider this a valid split if both parts are reasonable lengths
      if (firstPart.length >= 2 && secondPart.length >= 2) {
        parts.push(firstPart);
        parts.push(secondPart);
        return parts;
      }
    }
  }

  // If no obvious split found, try first 2 letters as first part, rest as second
  if (shortCode.length > 2) {
    parts.push(shortCode.substring(0, 2));
    parts.push(shortCode.substring(2));
    return parts;
  }

  // Fallback: return the whole short code as single part
  return [shortCode];
};

/**
 * Validate a short code format
 * @param {string} shortCode - The short code to validate
 * @returns {Object} Validation result
 */
export const validateShortCodeFormat = (shortCode) => {
  if (!shortCode || typeof shortCode !== 'string') {
    return {
      valid: false,
      message: 'Short code must be a non-empty string'
    };
  }

  const cleanedShortCode = shortCode.trim();

  if (cleanedShortCode.length < 2) {
    return {
      valid: false,
      message: 'Short code must be at least 2 characters long'
    };
  }

  if (cleanedShortCode.length > 20) {
    return {
      valid: false,
      message: 'Short code must be 20 characters or less'
    };
  }

  // Check if the short code contains only letters and numbers
  if (!/^[a-zA-Z0-9]+$/.test(cleanedShortCode)) {
    return {
      valid: false,
      message: 'Short code can only contain letters and numbers (no spaces or special characters)'
    };
  }

  return {
    valid: true,
    message: 'Short code format is valid'
  };
};