import { ref, push, set, get, update, remove, serverTimestamp } from "firebase/database";
import { db } from "./firebaseConfig";
import { analyzeFeedbackResponses } from "./groqService";

/**
 * Service to handle feedback forms, responses, and analytics
 */
export const feedbackService = {
  // --- Form Management ---
  
  /**
   * Create a new feedback form template
   */
  async createForm(formData) {
    try {
      const formsRef = ref(db, 'feedback/forms');
      const newFormRef = push(formsRef);
      const formId = newFormRef.key;
      
      const newForm = {
        id: formId,
        ...formData,
        createdAt: serverTimestamp(),
        active: true
      };
      
      await set(newFormRef, newForm);
      return { success: true, formId };
    } catch (error) {
      console.error("Error creating feedback form:", error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Update an existing feedback form
   */
  async updateForm(formId, formData) {
    try {
      const formRef = ref(db, `feedback/forms/${formId}`);
      await update(formRef, {
        ...formData,
        updatedAt: serverTimestamp()
      });
      return { success: true };
    } catch (error) {
      console.error("Error updating feedback form:", error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Delete a feedback form
   */
  async deleteForm(formId) {
    try {
      const formRef = ref(db, `feedback/forms/${formId}`);
      await remove(formRef);
      return { success: true };
    } catch (error) {
      console.error("Error deleting feedback form:", error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Get all feedback forms
   */
  async getAllForms() {
    try {
      const formsRef = ref(db, 'feedback/forms');
      const snapshot = await get(formsRef);
      if (snapshot.exists()) {
        return Object.values(snapshot.val());
      }
      return [];
    } catch (error) {
      console.error("Error fetching feedback forms:", error);
      return [];
    }
  },

  // --- Response Management ---

  /**
   * Submit feedback response from a student
   */
  async submitResponse(responseData) {
    try {
      const responsesRef = ref(db, 'feedback/responses');
      const newResponseRef = push(responsesRef);
      
      // Sanitization: Remove undefined values before Firebase submission
      // to prevent "set failed: value argument contains undefined" error
      const sanitizedData = JSON.parse(JSON.stringify(responseData));
      
      const response = {
        ...sanitizedData,
        submittedAt: serverTimestamp()
      };
      
      await set(newResponseRef, response);
      
      // Update student's last feedback timestamp
      // Wrap in a nested try-catch because this might fail if the user is not authenticated
      // (e.g. email feedback link clicks), but we still want the response to be saved.
      if (responseData.studentUid) {
        try {
          const studentRef = ref(db, `students/${responseData.studentUid}`);
          await update(studentRef, {
            lastFeedbackDate: new Date().toISOString()
          });
        } catch (profileError) {
          console.warn("Could not update student lastFeedbackDate (likely permission issue):", profileError);
          // Non-blocking error, we still return success: true
        }
      }
      
      return { success: true };
    } catch (error) {
      console.error("Error submitting feedback:", error);
      // Capture more specific firebase error details if available
      const errorDetail = error.code || error.message;
      return { success: false, error: errorDetail };
    }
  },

  /**
   * Get all responses for a specific form
   */
  async getResponsesForForm(formId) {
    try {
      const responsesRef = ref(db, 'feedback/responses');
      const snapshot = await get(responsesRef);
      if (snapshot.exists()) {
        const allResponses = Object.values(snapshot.val());
        return allResponses.filter(r => r.formId === formId);
      }
      return [];
    } catch (error) {
      console.error("Error fetching responses:", error);
      return [];
    }
  },

  // --- Analytics & AI ---

  /**
   * Generate AI-powered analytics for a form
   */
  async analyzeFeedback(formId) {
    try {
      // 1. Get form details
      const formRef = ref(db, `feedback/forms/${formId}`);
      const formSnapshot = await get(formRef);
      if (!formSnapshot.exists()) return null;
      const form = formSnapshot.val();

      // 2. Get responses
      const responses = await this.getResponsesForForm(formId);
      if (responses.length === 0) return null;

      // 3. Use AI to analyze
      const analysis = await analyzeFeedbackResponses(form.title, responses);
      
      return {
        ...analysis,
        totalResponses: responses.length
      };
    } catch (error) {
      console.error("Error analyzing feedback with AI:", error);
      return null;
    }
  }
};
