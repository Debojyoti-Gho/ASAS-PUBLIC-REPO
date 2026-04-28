import { ref, push, get, onValue, update, set } from 'firebase/database';
import { db } from './firebaseConfig';

/**
 * Submits a new unfortunate event report
 * @param {Object} eventData - The event details
 * @returns {Promise<Object>} Result of the operation
 */
export const submitUnfortunateEvent = async (eventData) => {
  try {
    const eventRef = ref(db, 'unfortunateEvents');
    const timestamp = Date.now();
    const isoDate = new Date().toISOString();
    // Set initial validity to 1 day from creation
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + 1);

    const newEvent = {
      ...eventData,
      timestamp,
      createdAt: isoDate,
      updatedAt: isoDate,
      status: 'submitted',
      validUntil: validUntil.toISOString(),
      validityDays: 1
    };

    const result = await push(eventRef, newEvent);
    
    // Log initial audit trail
    await logEventAuditTrail(
      result.key, 
      'SUBMITTED', 
      'Initial event report submitted', 
      eventData.reportedBy
    );

    return {
      success: true,
      eventId: result.key,
      message: 'Unfortunate event reported successfully'
    };
  } catch (error) {
    console.error('Error submitting unfortunate event:', error);
    return { success: false, message: error.message };
  }
};

/**
 * Logs an entry in the audit trail for a specific event
 * @param {string} eventId - The ID of the event
 * @param {string} action - The action performed
 * @param {string} details - Additional details about the action
 * @param {Object} actor - Who performed the action { uid, name, role }
 */
export const logEventAuditTrail = async (eventId, action, details, actor) => {
  try {
    const auditRef = ref(db, `unfortunateEventAudit/${eventId}`);
    const auditEntry = {
      action,
      details,
      actor,
      timestamp: Date.now(),
      createdAt: new Date().toISOString()
    };
    await push(auditRef, auditEntry);
  } catch (error) {
    console.error('Error logging audit trail:', error);
  }
};

/**
 * Listens for all unfortunate events
 * @param {Function} callback - Callback function with events array
 * @returns {Function} Unsubscribe function
 */
export const listenToUnfortunateEvents = (callback) => {
  const eventRef = ref(db, 'unfortunateEvents');
  return onValue(eventRef, (snapshot) => {
    if (snapshot.exists()) {
      const data = snapshot.val();
      const events = Object.entries(data).map(([id, val]) => ({
        id,
        ...val
      }));
      callback(events.sort((a, b) => b.timestamp - a.timestamp));
    } else {
      callback([]);
    }
  });
};

/**
 * Listens for audit trail of a specific event
 * @param {string} eventId - The ID of the event
 * @param {Function} callback - Callback function with audit array
 * @returns {Function} Unsubscribe function
 */
export const listenToEventAuditTrail = (eventId, callback) => {
  const auditRef = ref(db, `unfortunateEventAudit/${eventId}`);
  return onValue(auditRef, (snapshot) => {
    if (snapshot.exists()) {
      const data = snapshot.val();
      const audit = Object.values(data).sort((a, b) => b.timestamp - a.timestamp);
      callback(audit);
    } else {
      callback([]);
    }
  });
};

/**
 * Updates an existing unfortunate event
 * @param {string} eventId - The ID of the event
 * @param {Object} updateData - Data to update
 * @param {Object} actor - Who performed the update
 * @returns {Promise<Object>} Result of the operation
 */
export const updateUnfortunateEvent = async (eventId, updateData, actor) => {
  try {
    const eventRef = ref(db, `unfortunateEvents/${eventId}`);
    
    const finalUpdate = {
      ...updateData,
      updatedAt: new Date().toISOString()
    };

    await update(eventRef, finalUpdate);
    
    // Log audit trail for update
    await logEventAuditTrail(
      eventId, 
      'UPDATED', 
      `Event details updated: ${Object.keys(updateData).join(', ')}`, 
      actor
    );

    return {
      success: true,
      message: 'Unfortunate event updated successfully'
    };
  } catch (error) {
    console.error('Error updating unfortunate event:', error);
    return { success: false, message: error.message };
  }
};

/**
 * Extends the validity of an unfortunate event
 * @param {string} eventId - The ID of the event
 * @param {number} additionalDays - Number of days to extend validity
 * @param {Object} actor - Who performed the extension
 * @returns {Promise<Object>} Result of the operation
 */
export const extendEventValidity = async (eventId, additionalDays, actor) => {
  try {
    const eventRef = ref(db, `unfortunateEvents/${eventId}`);

    // Get current event data
    const snapshot = await get(eventRef);
    if (!snapshot.exists()) {
      return { success: false, message: 'Event not found' };
    }

    const currentEvent = snapshot.val();
    // For backward compatibility, if no validUntil, assume 1 day from creation
    const currentValidUntil = currentEvent.validUntil
      ? new Date(currentEvent.validUntil)
      : new Date(new Date(currentEvent.createdAt).getTime() + (24 * 60 * 60 * 1000));

    const newValidUntil = new Date(currentValidUntil);
    newValidUntil.setDate(newValidUntil.getDate() + additionalDays);

    const newValidityDays = (currentEvent.validityDays || 1) + additionalDays;

    const updateData = {
      validUntil: newValidUntil.toISOString(),
      validityDays: newValidityDays,
      updatedAt: new Date().toISOString()
    };

    await update(eventRef, updateData);

    // Log audit trail for extension
    await logEventAuditTrail(
      eventId,
      'EXTENDED',
      `Validity extended by ${additionalDays} day(s). New expiry: ${newValidUntil.toLocaleDateString()}`,
      actor
    );

    return {
      success: true,
      message: `Event validity extended by ${additionalDays} day(s)`,
      newValidUntil: newValidUntil.toISOString()
    };
  } catch (error) {
    console.error('Error extending event validity:', error);
    return { success: false, message: error.message };
  }
};

/**
 * Deletes an unfortunate event
 * @param {string} eventId - The ID of the event
 * @returns {Promise<Object>} Result of the operation
 */
export const deleteUnfortunateEvent = async (eventId) => {
  try {
    const eventRef = ref(db, `unfortunateEvents/${eventId}`);
    const auditRef = ref(db, `unfortunateEventAudit/${eventId}`);

    await set(eventRef, null);
    await set(auditRef, null);

    return {
      success: true,
      message: 'Unfortunate event deleted successfully'
    };
  } catch (error) {
    console.error('Error deleting unfortunate event:', error);
    return { success: false, message: error.message };
  }
};
