// Attendance Summary Email Service
// Handles sending daily attendance summary emails to subscribed students

import { sendOTP } from './emailService';

// Brevo API configuration (same as emailService)
// Get API key from environment variables with fallback
const BREVO_API_KEY = import.meta.env.VITE_BREVO_API_KEY;
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

// Configuration for email delivery
const EMAIL_CONFIG = {
  MAX_RETRIES: 3,
  RETRY_DELAY: 1000,
  TIMEOUT: 10000,
  RATE_LIMIT_DELAY: 5000
};

// Rate limiting
let lastEmailSent = 0;

// In-memory tracking for sent emails (cleared on browser refresh)
const sentEmailsToday = new Map();

/**
 * Send daily attendance summary email to a student
 * @param {string} email - Student's email address
 * @param {string} studentName - Student's full name
 * @param {Array} attendanceRecords - Array of attendance records for the day
 * @param {Object} summary - Summary statistics (present, absent, percentage)
 * @param {string} date - Date string for the summary
 * @param {number} retryCount - Retry attempt count
 * @returns {Promise<Object>} Result object
 */
export const sendAttendanceSummaryEmail = async (email, studentName, attendanceRecords, summary, date, retryCount = 0) => {
  try {
    // Rate limiting check
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      console.log(`Rate limiting: waiting ${waitTime}ms before sending email`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    // Format attendance records for email
    const formatAttendanceRecords = (records) => {
      if (!records || records.length === 0) {
        return '<p>No attendance records found for today.</p>';
      }

      let html = '<table style="width: 100%; border-collapse: collapse; margin: 20px 0;">';
      html += '<thead>';
      html += '<tr style="background-color: #f8f9fa;">';
      html += '<th style="border: 1px solid #dee2e6; padding: 12px; text-align: left; font-weight: 600; color: #495057;">Subject</th>';
      html += '<th style="border: 1px solid #dee2e6; padding: 12px; text-align: left; font-weight: 600; color: #495057;">Time</th>';
      html += '<th style="border: 1px solid #dee2e6; padding: 12px; text-align: left; font-weight: 600; color: #495057;">Location</th>';
      html += '<th style="border: 1px solid #dee2e6; padding: 12px; text-align: center; font-weight: 600; color: #495057;">Status</th>';
      html += '</tr>';
      html += '</thead>';
      html += '<tbody>';

      records.forEach(record => {
        const statusColor = record.status === 'present' ? '#28a745' : '#dc3545';
        const statusBg = record.status === 'present' ? '#d4edda' : '#f8d7da';

        html += '<tr>';
        html += `<td style="border: 1px solid #dee2e6; padding: 12px; color: #495057;">${record.subject || 'N/A'}</td>`;
        html += `<td style="border: 1px solid #dee2e6; padding: 12px; color: #495057;">${record.period || record.time || 'N/A'}</td>`;
        html += `<td style="border: 1px solid #dee2e6; padding: 12px; color: #495057;">${record.location || 'N/A'}</td>`;
        html += `<td style="border: 1px solid #dee2e6; padding: 12px; text-align: center; color: ${statusColor}; background-color: ${statusBg}; font-weight: 600; border-radius: 4px;">${record.status?.toUpperCase() || 'N/A'}</td>`;
        html += '</tr>';
      });

      html += '</tbody>';
      html += '</table>';
      return html;
    };

    const emailData = {
      sender: {
        name: "Advanced Student Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      replyTo: {
        email: "asasadvancestudentattendancesy@gmail.com",
        name: "Advanced Student Attendance System"
      },
      to: [{
        email: email,
        name: studentName || String(email || '').split('@')[0]
      }],
      subject: `Daily Attendance Summary - ${date}`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Daily Attendance Summary</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              margin: 0;
              padding: 0;
              background-color: #f8f9fa;
              font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            }
            .wrapper {
              width: 100%;
              display: flex;
              justify-content: center;
              padding: 40px 0;
            }
            .email-container {
              background-color: #FFFFFF;
              max-width: 600px;
              width: 90%;
              border-radius: 12px;
              padding: 35px;
              box-shadow: 0 4px 20px rgba(0,0,0,0.08);
            }
            .logo {
              text-align: center;
              margin-bottom: 25px;
              font-size: 24px;
              font-weight: 700;
              color: #2D4FD3;
              letter-spacing: 0.5px;
            }
            .summary-card {
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              border-radius: 12px;
              padding: 25px;
              margin: 25px 0;
              color: white;
              text-align: center;
            }
            .summary-stats {
              display: flex;
              justify-content: space-around;
              margin-top: 20px;
            }
            .stat-item {
              text-align: center;
            }
            .stat-number {
              font-size: 28px;
              font-weight: 700;
              margin-bottom: 5px;
            }
            .stat-label {
              font-size: 14px;
              opacity: 0.9;
            }
            .records-section {
              margin: 30px 0;
            }
            .section-title {
              font-size: 18px;
              font-weight: 600;
              color: #495057;
              margin-bottom: 15px;
              border-bottom: 2px solid #e9ecef;
              padding-bottom: 10px;
            }
            .footer {
              text-align: center;
              margin-top: 35px;
              color: #6c757d;
              font-size: 12px;
              line-height: 1.5;
            }
            .unsubscribe-note {
              background-color: #fff3cd;
              border: 1px solid #ffeaa7;
              border-radius: 8px;
              padding: 15px;
              margin: 20px 0;
              text-align: center;
              color: #856404;
            }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="email-container">
              <div class="logo">ADVANCED STUDENT ATTENDANCE SYSTEM</div>

              <h2 style="color: #1F1F1F; font-size: 22px; margin: 10px 0 20px; text-align: center;">
                Daily Attendance Summary
              </h2>

              <p style="color: #424242; font-size: 15px; line-height: 1.55; margin-bottom: 20px;">
                Hi <strong>${studentName || 'Student'}</strong>,
              </p>

              <p style="color: #424242; font-size: 15px; line-height: 1.55; margin-bottom: 25px;">
                Here's your attendance summary for <strong>${date}</strong>:
              </p>

              <div class="summary-card">
                <h3 style="margin: 0 0 20px; font-size: 18px;">Today's Overview</h3>
                <div class="summary-stats">
                  <div class="stat-item">
                    <div class="stat-number" style="color: #28a745;">${summary.present || 0}</div>
                    <div class="stat-label">Present</div>
                  </div>
                  <div class="stat-item">
                    <div class="stat-number" style="color: #dc3545;">${summary.absent || 0}</div>
                    <div class="stat-label">Absent</div>
                  </div>
                  <div class="stat-item">
                    <div class="stat-number" style="color: #ffc107;">${summary.percentage || 0}%</div>
                    <div class="stat-label">Attendance Rate</div>
                  </div>
                </div>
              </div>

              <div class="records-section">
                <h3 class="section-title">Detailed Records</h3>
                ${formatAttendanceRecords(attendanceRecords)}
              </div>

              <div class="unsubscribe-note">
                <strong>Note:</strong> You are receiving this email because you subscribed to daily attendance summaries.
                You can unsubscribe anytime from your student dashboard.
              </div>

              <p style="color: #424242; font-size: 15px; line-height: 1.55;">
                Keep up the good work maintaining your attendance! If you have any questions about your records,
                please contact your teacher or administrator.
              </p>

              <div class="footer">
                © Advanced Student Attendance System. All rights reserved.<br>
                This is an automated attendance summary notification.
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["attendance-summary", "daily-report", "student-notification"]
    };

    console.log(`Sending attendance summary email to: ${email} for date: ${date} (attempt ${retryCount + 1})`);

    // Create AbortController for timeout handling
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), EMAIL_CONFIG.TIMEOUT);

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      console.log('✅ Attendance summary email sent successfully to:', email);
      console.log('Brevo response:', result);
      return { success: true, message: 'Attendance summary email sent successfully.' };
    } else {
      console.error('❌ Brevo API error - Status:', response.status);
      console.error('❌ Brevo API error - Response:', result);
      console.error('❌ Email was NOT sent to:', email);

      // Retry logic for certain errors
      if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (
        response.status === 429 || // Rate limit
        response.status >= 500 || // Server errors
        result.code === 'temporary_failure'
      )) {
        console.log(`Retrying in ${EMAIL_CONFIG.RETRY_DELAY}ms...`);
        await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
        return sendAttendanceSummaryEmail(email, studentName, attendanceRecords, summary, date, retryCount + 1);
      }

      let errorMessage = 'Failed to send attendance summary email. Please try again.';

      if (result.code === 'unauthorized') {
        errorMessage = 'Email service authentication failed. Please check API key configuration.';
      } else if (result.code === 'invalid_parameter') {
        errorMessage = 'Invalid email parameters. Please check recipient email format.';
      } else if (result.message) {
        errorMessage = `Email service error: ${result.message}`;
      }

      return { success: false, message: errorMessage };
    }
  } catch (error) {
    console.error('Error sending attendance summary email:', error);

    // Retry on network errors
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (
      error.name === 'AbortError' || // Timeout
      error.name === 'TypeError' // Network error
    )) {
      console.log(`Network error, retrying in ${EMAIL_CONFIG.RETRY_DELAY}ms...`);
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendAttendanceSummaryEmail(email, studentName, attendanceRecords, summary, date, retryCount + 1);
    }

    return { success: false, message: 'Failed to send attendance summary email. Please check your internet connection and try again.' };
  }
};

/**
 * Get today's attendance records for a student
 * @param {string} studentUid - Student UID
 * @param {Array} allAttendanceRecords - All attendance records for the student
 * @returns {Array} Today's attendance records
 */
export const getTodayAttendanceRecords = (studentUid, allAttendanceRecords) => {
  const today = new Date().toDateString();
  const todayRecords = allAttendanceRecords.filter(record => {
    const recordDate = new Date(record.timestamp).toDateString();
    return recordDate === today;
  });

  return todayRecords;
};

/**
 * Calculate attendance summary statistics
 * @param {Array} attendanceRecords - Attendance records
 * @param {number} totalScheduledPeriods - Total number of scheduled periods for the day
 * @returns {Object} Summary statistics
 */
export const calculateAttendanceSummary = (attendanceRecords, totalScheduledPeriods = 0) => {
  if (!attendanceRecords || attendanceRecords.length === 0) {
    return { present: 0, absent: 0, percentage: 0 };
  }

  const present = attendanceRecords.filter(record => record.status === 'present').length;
  const absent = attendanceRecords.filter(record => record.status === 'absent').length;
  const totalRecords = attendanceRecords.length;
  
  // Calculate percentage based on total scheduled periods, not just marked records
  const totalPeriods = totalScheduledPeriods > 0 ? totalScheduledPeriods : totalRecords;
  const percentage = totalPeriods > 0 ? Math.round((present / totalPeriods) * 100) : 0;

  return { present, absent, percentage };
};

/**
 * Check if all scheduled periods for today have finished
 * @param {Array} studentSchedule - Student's schedule for today
 * @returns {boolean} True if all periods have finished
 */
export const checkAllPeriodsFinished = (studentSchedule) => {
  console.log('=== CHECKING ALL PERIODS FINISHED ===');
  console.log('Student schedule:', studentSchedule);

  if (!studentSchedule || studentSchedule.length === 0) {
    console.log('❌ No student schedule or empty schedule');
    return false;
  }

  const now = new Date();
  console.log('Current time:', now.toISOString());

  // Check if all periods have ended
  const results = studentSchedule.map(session => {
    try {
      const endTime = new Date(session.endTime);
      console.log(`Session ${session.subject || 'Unknown'}: endTime=${endTime.toISOString()}, now > endTime = ${now > endTime}`);
      return now > endTime;
    } catch (e) {
      console.error('❌ Error checking period end time:', e, 'for session:', session);
      return false;
    }
  });

  const allFinished = results.every(result => result);
  console.log('All periods finished result:', allFinished);
  return allFinished;
};

/**
 * Send attendance summary email if conditions are met
 * This function is called after a student marks attendance for their last period of the day
 * @param {string} studentUid - Student UID
 * @param {string} studentEmail - Student email
 * @param {string} studentName - Student name
 * @param {Array} studentSchedule - Student's schedule
 * @param {Array} allAttendanceRecords - All attendance records
 * @param {boolean} isSubscribed - Whether student is subscribed to emails
 * @param {boolean} isLastPeriodMarked - Whether this is the last period being marked
 * @returns {Promise<Object>} Result of email sending
 */
export const sendDailyAttendanceSummaryIfApplicable = async (
  studentUid,
  studentEmail,
  studentName,
  studentSchedule,
  allAttendanceRecords,
  isSubscribed,
  isLastPeriodMarked = false
) => {
  try {
    // Check in-memory tracking to prevent spam emails (cleared on browser refresh)
    const todayKey = `${studentUid}_${new Date().toDateString()}`;
    const emailAlreadySent = sentEmailsToday.get(todayKey);

    if (emailAlreadySent) {
      console.log('📧 Email already sent today for student:', studentEmail);
      return { success: true, message: 'Email already sent today' };
    }
    console.log('=== ATTENDANCE EMAIL DEBUG ===');
    console.log('Student UID:', studentUid);
    console.log('Student Email:', studentEmail);
    console.log('Student Name:', studentName);
    console.log('Is Subscribed:', isSubscribed);
    console.log('Student Schedule:', studentSchedule);
    console.log('All Attendance Records:', allAttendanceRecords);

    // Check if student is subscribed
    if (!isSubscribed) {
      console.log('❌ Student not subscribed to attendance summary emails');
      return { success: true, message: 'Student not subscribed to emails' };
    }
    console.log('✅ Student is subscribed');

    // Check if we should send email based on conditions
    let shouldSendEmail = false;
    
    if (isLastPeriodMarked) {
      // Send email immediately when last period is marked
      console.log('✅ Last period marked - sending email immediately');
      shouldSendEmail = true;
    } else {
      // Send email only when all periods have finished
      const allFinished = checkAllPeriodsFinished(studentSchedule);
      console.log('All periods finished check result:', allFinished);
      if (!allFinished) {
        console.log('❌ Not all periods have finished yet');
        return { success: true, message: 'Not all periods finished' };
      }
      console.log('✅ All periods have finished');
      shouldSendEmail = true;
    }

    if (!shouldSendEmail) {
      return { success: true, message: 'Email conditions not met' };
    }

    // Get today's records
    const todayRecords = getTodayAttendanceRecords(studentUid, allAttendanceRecords);
    console.log('Today\'s attendance records:', todayRecords);

    // Calculate summary
    const summary = calculateAttendanceSummary(todayRecords, studentSchedule.length);
    console.log('Attendance summary:', summary);

    // Format date
    const today = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    console.log('Formatted date:', today);

    // Send email
    console.log(`📧 Sending daily attendance summary for ${studentName} (${studentEmail})`);
    const result = await sendAttendanceSummaryEmail(
      studentEmail,
      studentName,
      todayRecords,
      summary,
      today
    );

    console.log('Email send result:', result);

    // If email was sent successfully, mark it in memory to prevent spam (cleared on browser refresh)
    if (result.success) {
      const todayKey = `${studentUid}_${new Date().toDateString()}`;
      sentEmailsToday.set(todayKey, true);
      console.log('✅ Email sent successfully, marked in memory to prevent spam');
    }

    return result;
  } catch (error) {
    console.error('❌ Error in sendDailyAttendanceSummaryIfApplicable:', error);
    return { success: false, message: 'Failed to process attendance summary email' };
  }
};