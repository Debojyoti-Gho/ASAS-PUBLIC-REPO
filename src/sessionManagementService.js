import { auth, db } from './firebaseConfig';
import { ref, set, get, update, remove, onValue } from 'firebase/database';
import { signOut } from 'firebase/auth';

const INACTIVITY_TIMEOUT = 5 * 60 * 1000; // 5 minutes
const WARNING_THRESHOLD = 2 * 60 * 1000; // Show warning at 2 minutes remaining
const SESSION_CHECK_INTERVAL = 10 * 1000; // Check every 10 seconds

class SessionManager {
  constructor() {
    this.sessionId = null;
    this.userId = null;
    this.userEmail = null;
    this.userType = null; // 'student' or 'teacher'
    this.sessionStartTime = null;
    this.lastActivityTime = null;
    this.inactivityTimer = null;
    this.sessionCheckTimer = null;
    this.conflictCallback = null;
    this.inactivityWarningCallback = null;
    this.inactivityTimeoutCallback = null;
    this.sessionDataUnsubscribe = null;
    this.isEnabled = true;
    this.boundRecordActivity = null;
    this.initSettingsListener();
  }

  /**
   * Initialize settings listener
   */
  initSettingsListener() {
    const settingsRef = ref(db, 'settings/sessionManagementEnabled');
    onValue(settingsRef, (snapshot) => {
      const val = snapshot.val();
      const wasEnabled = this.isEnabled;
      this.isEnabled = val !== false; // Default to true if null/undefined
      
      console.log(`Session management setting changed: ${this.isEnabled}`);

      if (this.sessionId) {
        if (this.isEnabled && !wasEnabled) {
          // Re-enable monitoring
          console.log('Session management re-enabled - restarting monitors');
          this.startInactivityTracking();
          this.startSessionCheck();
          this.monitorSessionConflicts();
        } else if (!this.isEnabled && wasEnabled) {
          // Disable monitoring
          console.log('Session management disabled - stopping monitors');
          this.clearTimers();
          if (this.sessionDataUnsubscribe) {
            this.sessionDataUnsubscribe();
            this.sessionDataUnsubscribe = null;
          }
        }
      }
    });
  }

  /**
   * Initialize a new session
   */
  async initializeSession(userId, userEmail, userType, deviceId) {
    try {
      // Check for existing active sessions with retries
      let existingSession = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        existingSession = await this.checkExistingSession(userId, userType);
        if (existingSession) {
          console.warn(`Existing session detected on attempt ${attempt + 1}:`, existingSession);
          break;
        }
        // Small delay before retry
        if (attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      if (existingSession) {
        // Check if this is the same session (browser refresh/reload)
        const storedSessionId = sessionStorage.getItem(`${userId}_sessionId`);
        if (storedSessionId === existingSession.sessionId) {
          console.log('✅ Detected same session (browser refresh) - allowing re-entry');
          this.sessionId = existingSession.sessionId;
          this.userId = userId;
          this.userEmail = userEmail;
          this.userType = userType;
          this.sessionStartTime = existingSession.startTime;
          this.lastActivityTime = Date.now();
          
          // Update last activity
          const userSessionRef = ref(db, `${userType === 'teacher' ? 'teachers' : 'users'}/${userId}/activeSession`);
          await update(userSessionRef, {
            lastActivityTime: this.lastActivityTime
          });
          
          // Resume monitoring
          this.monitorSessionConflicts();
          this.startInactivityTracking();
          this.startSessionCheck();
          
          return { success: true, sessionId: this.sessionId, isResumedSession: true };
        }
        
        console.warn('Session initialization blocked - another session already active', existingSession);
        return { success: false, message: 'Another session already active', hasExistingSession: true };
      }

      this.userId = userId;
      this.userEmail = userEmail;
      this.userType = userType;
      this.sessionId = `${userId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      this.sessionStartTime = Date.now();
      this.lastActivityTime = Date.now();

      // Save session to Firebase
      const sessionRef = ref(db, `sessions/${this.sessionId}`);
      await set(sessionRef, {
        sessionId: this.sessionId,
        userId,
        userEmail,
        userType,
        deviceId,
        startTime: this.sessionStartTime,
        lastActivityTime: this.lastActivityTime,
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      // Save to user's active session
      const userSessionRef = ref(db, `${userType === 'teacher' ? 'teachers' : 'users'}/${userId}/activeSession`);
      await set(userSessionRef, {
        sessionId: this.sessionId,
        startTime: this.sessionStartTime,
        lastActivityTime: this.lastActivityTime
      });

      // Store sessionId in sessionStorage for browser refresh detection
      sessionStorage.setItem(`${userId}_sessionId`, this.sessionId);

      // Start monitoring for session conflicts (simultaneous sessions)
      if (this.isEnabled) {
        this.monitorSessionConflicts();
      }

      // Start inactivity tracking
      if (this.isEnabled) {
        this.startInactivityTracking();
      }

      // Start periodic session check
      if (this.isEnabled) {
        this.startSessionCheck();
      }

      // Log session creation
      await this.logSessionActivity('SESSION_CREATED', {
        deviceId,
        userAgent: navigator.userAgent
      });

      return { success: true, sessionId: this.sessionId };
    } catch (error) {
      console.error('Error initializing session:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Check if user has an existing active session
   */
  async checkExistingSession(userId, userType) {
    try {
      if (!this.isEnabled) {
        console.log('Session management disabled - skipping existing session check');
        return null;
      }

      console.log(`🔍 Checking for existing session - userId: ${userId}, userType: ${userType}`);

      const userRef = ref(db, `${userType === 'teacher' ? 'teachers' : 'users'}/${userId}/activeSession`);
      const snapshot = await get(userRef);
      
      console.log(`✓ Firebase check completed - exists: ${snapshot.exists()}`);

      if (snapshot.exists()) {
        const existingSession = snapshot.val();
        console.log('📋 Existing session found:', {
          sessionId: existingSession.sessionId,
          startTime: new Date(existingSession.startTime).toISOString(),
          lastActivity: new Date(existingSession.lastActivityTime).toISOString()
        });

        const sessionStartTime = existingSession.startTime;
        const lastActivityTime = existingSession.lastActivityTime;
        const sessionAge = Date.now() - sessionStartTime;
        const timeSinceLastActivity = Date.now() - lastActivityTime;
        
        console.log(`⏱️  Session age: ${sessionAge / 1000 / 60} minutes`);
        console.log(`⏱️  Time since last activity: ${timeSinceLastActivity / 1000} seconds`);
        
        // If session is older than 24 hours, it's stale - clean it up
        if (sessionAge > 24 * 60 * 60 * 1000) {
          console.log('🧹 Session is stale (>24h) - cleaning up');
          await remove(userRef);
          return null;
        }
        
        // If no activity for >10 minutes, assume browser crashed/closed without proper logout
        if (timeSinceLastActivity > 10 * 60 * 1000) {
          console.log('🧹 Session has no activity for >10min - likely abandoned, cleaning up');
          await remove(userRef);
          return null;
        }
        
        console.warn('🚨 ACTIVE SESSION EXISTS - blocking new login');
        return existingSession;
      }

      console.log('✅ No existing session found - new login allowed');
      return null;
    } catch (error) {
      console.error('Error checking existing session:', error);
      return null;
    }
  }

  /**
   * End current session
   */
  async endSession(reason = 'USER_LOGOUT') {
    try {
      if (this.sessionId && this.userId) {
        // Log session end
        await this.logSessionActivity('SESSION_ENDED', { reason });

        // Update session status in Firebase
        const sessionRef = ref(db, `sessions/${this.sessionId}`);
        await update(sessionRef, {
          status: 'ended',
          endTime: Date.now(),
          endReason: reason,
          duration: Date.now() - this.sessionStartTime,
          updatedAt: new Date().toISOString()
        });

        // Remove from user's active session
        const userSessionRef = ref(
          db,
          `${this.userType === 'teacher' ? 'teachers' : 'users'}/${this.userId}/activeSession`
        );
        await remove(userSessionRef);

        // Clean up timers
        this.clearTimers();

        // Unsubscribe from session monitoring
        if (this.sessionDataUnsubscribe) {
          this.sessionDataUnsubscribe();
          this.sessionDataUnsubscribe = null;
        }
      }

      // Clear session data to prevent any lingering operations
      const userIdToCleanup = this.userId;
      this.sessionId = null;
      this.userId = null;
      this.userEmail = null;
      this.userType = null;

      // Clear sessionStorage entry for browser refresh detection
      if (userIdToCleanup) {
        sessionStorage.removeItem(`${userIdToCleanup}_sessionId`);
      }

      return { success: true };
    } catch (error) {
      console.error('Error ending session:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Track user activity
   */
  async recordActivity(activityType = 'USER_INTERACTION') {
    try {
      if (!this.sessionId) return;

      const now = Date.now();
      const timeSinceLastActivity = now - this.lastActivityTime;

      // Only update if 5 seconds have passed since last activity (throttle)
      // UNLESS it's a specific activity type like USER_RESUMED_SESSION
      if (activityType === 'USER_INTERACTION' && timeSinceLastActivity < 5000) return;

      // Skip session tracking if session management is disabled
      if (!this.isEnabled) return;

      this.lastActivityTime = now;

      // Update in Firebase
      const sessionRef = ref(db, `sessions/${this.sessionId}`);
      await update(sessionRef, {
        lastActivityTime: now,
        updatedAt: new Date().toISOString()
      });

      // Update user's session record
      const userSessionRef = ref(
        db,
        `${this.userType === 'teacher' ? 'teachers' : 'users'}/${this.userId}/activeSession`
      );
      await update(userSessionRef, {
        lastActivityTime: now
      });

      // Log specific activities
      if (activityType !== 'USER_INTERACTION') {
        await this.logSessionActivity(activityType, { timestamp: now });
      }

      // Reset inactivity warning if warning was shown
      if (this.inactivityWarningCallback) {
        this.inactivityWarningCallback(false, 0); // Hide warning
      }

      // Reset inactivity timer
      this.resetInactivityTimer();
    } catch (error) {
      console.error('Error recording activity:', error);
    }
  }

  /**
   * Get session duration in seconds
   */
  getSessionDuration() {
    if (!this.sessionStartTime) return 0;
    return Math.floor((Date.now() - this.sessionStartTime) / 1000);
  }

  /**
   * Get time until inactivity timeout (in milliseconds)
   */
  getTimeUntilTimeout() {
    if (!this.isEnabled) return Infinity;
    if (!this.lastActivityTime) return 0;
    const timeElapsed = Date.now() - this.lastActivityTime;
    return Math.max(0, INACTIVITY_TIMEOUT - timeElapsed);
  }

  /**
   * Get session info
   */
  getSessionInfo() {
    return {
      sessionId: this.sessionId,
      userId: this.userId,
      userEmail: this.userEmail,
      userType: this.userType,
      sessionDuration: this.getSessionDuration(),
      timeUntilTimeout: this.getTimeUntilTimeout(),
      isActive: !!this.sessionId,
      startTime: this.sessionStartTime,
      lastActivityTime: this.lastActivityTime
    };
  }

  /**
   * Start inactivity tracking
   */
  startInactivityTracking() {
    if (!this.isEnabled) return;
    this.setupActivityListeners();
    this.resetInactivityTimer();
  }

  /**
   * Setup global activity listeners to reset timeout on user interaction
   */
  setupActivityListeners() {
    if (typeof window === 'undefined') return;
    
    // Only setup once
    if (this.boundRecordActivity) return;
    
    // Bind the listener to this instance
    this.boundRecordActivity = (e) => {
      // Don't record activity for timer-related interactions or elements marked with data-no-activity
      // This matches the logic previously in SessionTimer component but makes it global
      if (e && e.target && typeof e.target.closest === 'function') {
        if (e.target.closest('[data-no-activity="true"]') || e.target.closest('.session-timer-container')) {
          return;
        }
      }
      
      this.recordActivity('USER_INTERACTION');
    };
    
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    
    events.forEach(event => {
      // Use capture: true to ensure we catch events even if children stop propagation
      // Use passive: true for performance as we don't call preventDefault()
      document.addEventListener(event, this.boundRecordActivity, { capture: true, passive: true });
    });
    
    console.log('✅ Global activity listeners established (Capture phase)');
  }

  /**
   * Remove global activity listeners
   */
  removeActivityListeners() {
    if (typeof window === 'undefined' || !this.boundRecordActivity) return;
    
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    
    events.forEach(event => {
      document.removeEventListener(event, this.boundRecordActivity, { capture: true });
    });
    
    this.boundRecordActivity = null;
    console.log('🧹 Global activity listeners removed');
  }

  /**
   * Reset inactivity timer
   */
  resetInactivityTimer() {
    if (!this.isEnabled) return;
    
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
    }

    this.inactivityTimer = setTimeout(() => {
      this.handleInactivityTimeout();
    }, INACTIVITY_TIMEOUT);
  }

  /**
   * Handle inactivity timeout
   */
  async handleInactivityTimeout() {
    console.warn('Session inactive timeout triggered');

    if (this.inactivityTimeoutCallback) {
      this.inactivityTimeoutCallback();
    }

    // Automatically end session and logout
    await this.endSession('INACTIVITY_TIMEOUT');
    
    if (auth.currentUser) {
      await signOut(auth);
    }
  }

  /**
   * Start periodic session check
   */
  startSessionCheck() {
    if (!this.isEnabled) return;
    if (this.sessionCheckTimer) clearInterval(this.sessionCheckTimer);

    this.sessionCheckTimer = setInterval(async () => {
      if (!this.sessionId || !auth.currentUser) return;

      try {
        const sessionRef = ref(db, `sessions/${this.sessionId}`);
        const snapshot = await get(sessionRef);

        if (!snapshot.exists()) {
          // Session was deleted from another place
          await this.handleSessionConflict();
          return;
        }

        // Check if another session has overwritten this one
        const userSessionRef = ref(
          db,
          `${this.userType === 'teacher' ? 'teachers' : 'users'}/${this.userId}/activeSession`
        );
        const userSessionSnapshot = await get(userSessionRef);

        if (userSessionSnapshot.exists()) {
          const activeSession = userSessionSnapshot.val();
          if (activeSession.sessionId !== this.sessionId) {
            // Another session is active
            await this.handleSessionConflict();
          }
        }
      } catch (error) {
        console.error('Error checking session:', error);
      }
    }, SESSION_CHECK_INTERVAL);
  }

  /**
   * Monitor for session conflicts (simultaneous sessions) with real-time listener
   */
  monitorSessionConflicts() {
    if (!this.isEnabled) return;
    try {
      const userSessionRef = ref(
        db,
        `${this.userType === 'teacher' ? 'teachers' : 'users'}/${this.userId}/activeSession`
      );

      console.log(`Setting up real-time conflict monitoring for session ${this.sessionId}`);

      this.sessionDataUnsubscribe = onValue(userSessionRef, async (snapshot) => {
        if (!auth.currentUser || !this.sessionId) {
          console.log('User logged out or session ended - skipping conflict check');
          return;
        }

        if (!snapshot.exists()) {
          console.log('No active session found in Firebase');
          return;
        }

        const activeSession = snapshot.val();
        console.log('Monitored activeSession:', activeSession);
        console.log('Current sessionId:', this.sessionId);

        if (activeSession.sessionId && activeSession.sessionId !== this.sessionId) {
          console.warn('🔴 SESSION CONFLICT DETECTED!');
          console.warn('Active session ID:', activeSession.sessionId);
          console.warn('Current session ID:', this.sessionId);
          // Another session has been created
          await this.handleSessionConflict();
        }
      });
    } catch (error) {
      console.error('Error monitoring session conflicts:', error);
    }
  }

  /**
   * Get conflicting session info
   */
  async getConflictingSessionInfo() {
    try {
      if (!this.isEnabled) {
        return null;
      }

      if (!this.userId) {
        console.log('No userId set - cannot check for conflicts');
        return null;
      }

      const userSessionRef = ref(
        db,
        `${this.userType === 'teacher' ? 'teachers' : 'users'}/${this.userId}/activeSession`
      );
      const snapshot = await get(userSessionRef);

      console.log('Checking for conflicts - activeSession exists:', snapshot.exists());

      if (snapshot.exists()) {
        const activeSession = snapshot.val();
        console.log('Active session in DB:', {
          dbSessionId: activeSession.sessionId,
          currentSessionId: this.sessionId,
          isDifferent: activeSession.sessionId !== this.sessionId
        });

        if (activeSession.sessionId && activeSession.sessionId !== this.sessionId) {
          console.warn('🔴 CONFLICT FOUND - Different session active:', activeSession.sessionId);
          // Get full session details
          const sessionRef = ref(db, `sessions/${activeSession.sessionId}`);
          const sessionSnapshot = await get(sessionRef);

          if (sessionSnapshot.exists()) {
            console.log('Returning conflicting session info:', sessionSnapshot.val());
            return sessionSnapshot.val();
          }
        }
      }

      console.log('No conflict detected');
      return null;
    } catch (error) {
      console.error('Error getting conflicting session info:', error);
      return null;
    }
  }

  /**
   * Close another active session for this user
   */
  async closeOtherSession() {
    try {
      if (!this.userId) {
        return { success: false, message: 'User ID not set' };
      }

      const conflictingSession = await this.getConflictingSessionInfo();
      if (!conflictingSession) {
        return { success: false, message: 'No conflicting session found' };
      }

      // End the conflicting session
      const sessionRef = ref(db, `sessions/${conflictingSession.sessionId}`);
      await update(sessionRef, {
        status: 'ended',
        endTime: Date.now(),
        endReason: 'CLOSED_BY_OTHER_SESSION',
        updatedAt: new Date().toISOString()
      });

      // Remove from user's active session (this will trigger the other client to disconnect)
      // Note: We don't remove it here since we're already logged in, we just mark the session as ended

      return { success: true, message: 'Other session closed successfully' };
    } catch (error) {
      console.error('Error closing other session:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Close current session and keep other active
   */
  async closeCurrentSessionKeepOther() {
    try {
      // End current session
      await this.endSession('CLOSED_BY_USER_KEEP_OTHER');

      return { success: true, message: 'Current session closed' };
    } catch (error) {
      console.error('Error closing current session:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Close all sessions for this user
   */
  async closeAllSessions() {
    try {
      if (!this.userId) {
        return { success: false, message: 'User ID not set' };
      }

      const sessionsRef = ref(db, 'sessions');
      const snapshot = await get(sessionsRef);

      if (snapshot.exists()) {
        const allSessions = snapshot.val();
        const userSessions = Object.entries(allSessions).filter(
          ([, session]) => session.userId === this.userId && session.userType === this.userType
        );

        // End all sessions
        for (const [sessionId] of userSessions) {
          const sessionRef = ref(db, `sessions/${sessionId}`);
          await update(sessionRef, {
            status: 'ended',
            endTime: Date.now(),
            endReason: 'CLOSED_ALL_SESSIONS',
            updatedAt: new Date().toISOString()
          });
        }
      }

      // Remove active session marker
      const userSessionRef = ref(
        db,
        `${this.userType === 'teacher' ? 'teachers' : 'users'}/${this.userId}/activeSession`
      );
      await remove(userSessionRef);

      // Clear local session data
      this.clearTimers();

      return { success: true, message: 'All sessions closed successfully' };
    } catch (error) {
      console.error('Error closing all sessions:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Handle session conflict (simultaneous session detected) - now shows modal instead of auto-logout
   */
  async handleSessionConflict() {
    if (!this.isEnabled) return;

    console.warn('Session conflict detected - another session is active');

    if (this.conflictCallback) {
      const conflictInfo = await this.getConflictingSessionInfo();
      this.conflictCallback(conflictInfo);
    }
  }

  /**
   * Setup inactivity warning (called from UI to listen for warnings)
   */
  setInactivityWarningCallback(callback) {
    this.inactivityWarningCallback = callback;

    // Setup warning trigger
    if (this.sessionCheckTimer) clearInterval(this.sessionCheckTimer);

    const warningCheckInterval = setInterval(() => {
      if (!this.sessionId) {
        clearInterval(warningCheckInterval);
        return;
      }

      const timeUntilTimeout = this.getTimeUntilTimeout();

      // Show warning if less than WARNING_THRESHOLD time remaining
      if (timeUntilTimeout > 0 && timeUntilTimeout <= WARNING_THRESHOLD) {
        const secondsRemaining = Math.ceil(timeUntilTimeout / 1000);
        if (this.inactivityWarningCallback) {
          this.inactivityWarningCallback(true, secondsRemaining);
        }
      } else if (timeUntilTimeout > WARNING_THRESHOLD) {
        // Hide warning if user became active again
        if (this.inactivityWarningCallback) {
          this.inactivityWarningCallback(false, 0);
        }
      }
    }, 1000); // Check every second for warning

    return () => clearInterval(warningCheckInterval);
  }

  /**
   * Log session activity
   */
  async logSessionActivity(activityType, metadata = {}) {
    try {
      if (!this.sessionId || !auth.currentUser) return;

      const activityRef = ref(
        db,
        `sessionActivities/${this.userId}/${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      );

      await set(activityRef, {
        sessionId: this.sessionId,
        userId: this.userId,
        userEmail: this.userEmail,
        userType: this.userType,
        activityType,
        timestamp: new Date().toISOString(),
        metadata: {
          ...metadata,
          url: window.location.href,
          referrer: document.referrer
        }
      });
    } catch (error) {
      console.error('Error logging session activity:', error);
    }
  }

  /**
   * Get session history
   */
  async getSessionHistory(userId, userType, limit = 10) {
    try {
      const sessionsRef = ref(db, `sessions`);
      const snapshot = await get(sessionsRef);

      if (!snapshot.exists()) {
        return { success: true, sessions: [] };
      }

      const allSessions = snapshot.val();
      const userSessions = Object.values(allSessions)
        .filter(session => session.userId === userId && session.userType === userType)
        .sort((a, b) => (b.startTime || 0) - (a.startTime || 0))
        .slice(0, limit)
        .map(session => ({
          sessionId: session.sessionId,
          startTime: new Date(session.startTime).toISOString(),
          endTime: session.endTime ? new Date(session.endTime).toISOString() : null,
          duration: session.duration ? Math.floor(session.duration / 1000) : null,
          status: session.status,
          endReason: session.endReason,
          deviceId: session.deviceId
        }));

      return { success: true, sessions: userSessions };
    } catch (error) {
      console.error('Error getting session history:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Get session movements and suppressions
   */
  async getSessionMovements(sessionId) {
    try {
      const activitiesRef = ref(db, `sessionActivities`);
      const snapshot = await get(activitiesRef);

      if (!snapshot.exists()) {
        return { success: true, movements: [] };
      }

      const allActivities = snapshot.val();
      const movements = [];

      Object.values(allActivities).forEach(userActivities => {
        Object.values(userActivities).forEach(activity => {
          if (activity.sessionId === sessionId) {
            movements.push({
              timestamp: activity.timestamp,
              activityType: activity.activityType,
              url: activity.metadata?.url,
              metadata: activity.metadata
            });
          }
        });
      });

      return {
        success: true,
        movements: movements.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      };
    } catch (error) {
      console.error('Error getting session movements:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Clear all timers
   */
  clearTimers() {
    if (this.inactivityTimer) clearTimeout(this.inactivityTimer);
    if (this.sessionCheckTimer) clearInterval(this.sessionCheckTimer);
    this.removeActivityListeners();
  }

  /**
   * Set conflict callback
   */
  setConflictCallback(callback) {
    this.conflictCallback = callback;
  }

  /**
   * Set inactivity timeout callback
   */
  setInactivityTimeoutCallback(callback) {
    this.inactivityTimeoutCallback = callback;
  }
}

// Export singleton instance
export const sessionManager = new SessionManager();

export default sessionManager;
