const BREVO_API_KEY = import.meta.env.VITE_BREVO_API_KEY;
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

const EMAIL_CONFIG = {
  MAX_RETRIES: 3,
  RETRY_DELAY: 1000,
  TIMEOUT: 10000,
  RATE_LIMIT_DELAY: 500
};

let lastEmailSent = 0;

const formatEmailTemplate = (type, student, teacherData) => {
  const isCritical = student.analytics.attendancePercentage < 65;

  if (type === 'low-attendance') {
    return {
      subject: `Attendance Alert: Your attendance is ${student.analytics.attendancePercentage}%`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Attendance Alert</title>
          <style>
            body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8f9fa; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .email-container { background-color: #FFFFFF; max-width: 600px; width: 90%; border-radius: 12px; padding: 35px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
            .logo { text-align: center; margin-bottom: 25px; font-size: 24px; font-weight: 700; color: #2D4FD3; }
            .alert-banner { background-color: ${isCritical ? '#fee2e2' : '#fef3c7'}; border-left: 4px solid ${isCritical ? '#dc2626' : '#d97706'}; padding: 20px; border-radius: 4px; margin: 25px 0; }
            .alert-banner h2 { color: ${isCritical ? '#991b1b' : '#92400e'}; margin: 0 0 10px 0; font-size: 18px; }
            .alert-banner p { color: ${isCritical ? '#7f1d1d' : '#78350f'}; margin: 5px 0; }
            .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 25px 0; }
            .stat-box { background-color: #f3f4f6; padding: 20px; border-radius: 8px; text-align: center; }
            .stat-number { font-size: 28px; font-weight: 700; margin-bottom: 5px; color: #1f2937; }
            .stat-label { font-size: 13px; color: #6b7280; }
            .recommendation { background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 20px; margin: 25px 0; }
            .recommendation h3 { color: #065f46; margin: 0 0 10px 0; }
            .recommendation p { color: #047857; margin: 8px 0; }
            .footer { text-align: center; margin-top: 35px; color: #6c757d; font-size: 12px; }
            ul { padding-left: 20px; }
            li { margin: 8px 0; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="email-container">
              <div class="logo">ADVANCED STUDENT ATTENDANCE SYSTEM</div>
              <h1 style="color: #1F1F1F; text-align: center; margin: 20px 0;">Attendance Status Alert</h1>
              
              <div class="alert-banner">
                <h2>${isCritical ? '⚠️ Critical Attendance Alert' : '⚡ Attendance Warning'}</h2>
                <p><strong>Your current attendance is: ${student.analytics.attendancePercentage}%</strong></p>
                <p>${isCritical 
                  ? 'Your attendance has fallen below 65%. Immediate action is required.'
                  : 'Your attendance is below 75%. Please improve your attendance immediately.'
                }</p>
              </div>

              <p style="color: #424242; font-size: 15px; line-height: 1.55;">Dear ${student.fullName},</p>

              <p style="color: #424242; font-size: 15px; line-height: 1.55;">
                This is an automated notification regarding your attendance status. Below is your detailed attendance analysis:
              </p>

              <div class="stats-grid">
                <div class="stat-box">
                  <div class="stat-number">${student.analytics.attendancePercentage}%</div>
                  <div class="stat-label">Current Attendance</div>
                </div>
                <div class="stat-box">
                  <div class="stat-number">${student.analytics.attendedClasses}/${student.analytics.totalClasses}</div>
                  <div class="stat-label">Classes Attended</div>
                </div>
                <div class="stat-box">
                  <div class="stat-number" style="color: ${student.analytics.trend === 'improving' ? '#10b981' : student.analytics.trend === 'declining' ? '#ef4444' : '#6b7280'};">
                    ${student.analytics.trend.toUpperCase()}
                  </div>
                  <div class="stat-label">Attendance Trend</div>
                </div>
                <div class="stat-box">
                  <div class="stat-number" style="color: #6366f1;">${student.analytics.lastWeekPercentage}%</div>
                  <div class="stat-label">Last Week Rate</div>
                </div>
              </div>

              <div class="recommendation">
                <h3>What You Need To Do</h3>
                <ul>
                  <li><strong>Take immediate action:</strong> Make every class count from now on.</li>
                  <li><strong>Communicate with your instructor:</strong> Explain any circumstances affecting your attendance.</li>
                  <li><strong>Set a schedule:</strong> Create a routine to ensure you don't miss classes.</li>
                  <li><strong>Monitor your progress:</strong> Check the portal regularly to track your improvement.</li>
                  ${isCritical ? '<li><strong>Seek support:</strong> Contact your department head or academic advisor for guidance.</li>' : ''}
                </ul>
              </div>

              <div style="background-color: #f0f4ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 20px; margin: 25px 0;">
                <p style="color: #1e40af; font-size: 14px; margin: 0;"><strong>Teacher/Administrator:</strong> ${teacherData?.profile?.fullName || 'Your Instructor'}</p>
                <p style="color: #1e40af; font-size: 14px; margin: 5px 0;">Email: ${teacherData?.email || 'Not specified'}</p>
              </div>

              <p style="color: #424242; font-size: 15px; line-height: 1.55;">
                Remember, consistent attendance is crucial for your academic success. If you have any questions or concerns, please reach out to your teacher or administrator.
              </p>

              <div class="footer">
                © Advanced Student Attendance System. All rights reserved.<br>
                This is an automated attendance alert notification.
              </div>
            </div>
          </div>
        </body>
        </html>
      `
    };
  } else if (type === 'exam-ineligible') {
    return {
      subject: `Exam Eligibility Notice - Action Required`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Exam Eligibility Notice</title>
          <style>
            body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8f9fa; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .email-container { background-color: #FFFFFF; max-width: 600px; width: 90%; border-radius: 12px; padding: 35px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
            .logo { text-align: center; margin-bottom: 25px; font-size: 24px; font-weight: 700; color: #2D4FD3; }
            .danger-banner { background-color: #fee2e2; border-left: 4px solid #dc2626; padding: 20px; border-radius: 4px; margin: 25px 0; }
            .danger-banner h2 { color: #7f1d1d; margin: 0 0 10px 0; font-size: 20px; }
            .analysis-section { background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin: 25px 0; }
            .analysis-row { display: grid; grid-template-columns: 150px 1fr; gap: 15px; margin: 12px 0; padding-bottom: 12px; border-bottom: 1px solid #e5e7eb; }
            .analysis-row:last-child { border-bottom: none; margin-bottom: 0; }
            .label { font-weight: 600; color: #374151; }
            .value { color: #1f2937; }
            .action-required { background-color: #fef2f2; border: 2px solid #fca5a5; border-radius: 8px; padding: 20px; margin: 25px 0; }
            .action-required h3 { color: #991b1b; margin: 0 0 15px 0; font-size: 16px; }
            .action-steps { background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 6px; padding: 15px; margin-top: 15px; }
            .footer { text-align: center; margin-top: 35px; color: #6c757d; font-size: 12px; }
            .contact-info { background-color: #f0fdf4; border: 1px solid #86efac; border-radius: 8px; padding: 15px; margin: 25px 0; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="email-container">
              <div class="logo">ADVANCED STUDENT ATTENDANCE SYSTEM</div>
              <h1 style="color: #991b1b; text-align: center; margin: 20px 0;">⛔ Exam Eligibility Notice</h1>
              
              <div class="danger-banner">
                <h2>You are Currently Ineligible for Examination</h2>
                <p style="color: #7f1d1d; margin: 0;">Based on your attendance record, you do not meet the minimum attendance requirement for exam participation.</p>
              </div>

              <p style="color: #424242; font-size: 15px; line-height: 1.55;">Dear ${student.fullName},</p>

              <p style="color: #424242; font-size: 15px; line-height: 1.55;">
                Our system has identified that your attendance percentage does not meet the university's minimum attendance requirement for exam eligibility. Below is a detailed analysis:
              </p>

              <div class="analysis-section">
                <div class="analysis-row">
                  <div class="label">Current Attendance:</div>
                  <div class="value"><strong style="font-size: 18px; color: #dc2626;">${student.analytics.attendancePercentage}%</strong></div>
                </div>
                <div class="analysis-row">
                  <div class="label">Required Attendance:</div>
                  <div class="value"><strong style="font-size: 18px; color: #16a34a;">75%</strong></div>
                </div>
                <div class="analysis-row">
                  <div class="label">Classes Attended:</div>
                  <div class="value">${student.analytics.attendedClasses} out of ${student.analytics.totalClasses}</div>
                </div>
                <div class="analysis-row">
                  <div class="label">Classes Needed:</div>
                  <div class="value"><strong>${Math.ceil((student.analytics.totalClasses * 0.75) - student.analytics.attendedClasses)}</strong> more classes</div>
                </div>
                <div class="analysis-row">
                  <div class="label">Attendance Trend:</div>
                  <div class="value" style="color: ${student.analytics.trend === 'improving' ? '#16a34a' : student.analytics.trend === 'declining' ? '#dc2626' : '#9333ea'};">
                    ${(student.analytics.trend || 'stable').charAt(0).toUpperCase() + (student.analytics.trend || 'stable').slice(1)}
                  </div>
                </div>
                <div class="analysis-row">
                  <div class="label">Attendance Pattern:</div>
                  <div class="value">${(student.analytics.regularity || 'average').charAt(0).toUpperCase() + (student.analytics.regularity || 'average').slice(1)}</div>
                </div>
              </div>

              <div class="action-required">
                <h3>🚨 Reason for Ineligibility</h3>
                <p style="margin: 0; color: #991b1b;">${student.analytics.ineligibilityReason}</p>
              </div>

              <div style="background-color: #fef3c7; border-left: 4px solid #d97706; padding: 20px; margin: 25px 0; border-radius: 4px;">
                <h3 style="color: #92400e; margin: 0 0 10px 0;">What Happens Next?</h3>
                <p style="color: #78350f; margin: 8px 0;">To regain exam eligibility, you must:</p>
                <ol style="color: #78350f; margin: 10px 0;">
                  <li>Attend ${Math.ceil((student.analytics.totalClasses * 0.75) - student.analytics.attendedClasses)} more classes to reach 75% attendance</li>
                  <li>Maintain regular attendance in all remaining classes</li>
                  <li>Contact your academic advisor if you have legitimate reasons for absence</li>
                </ol>
              </div>

              <div class="contact-info">
                <p style="color: #15803d; margin: 0;"><strong>📞 Need Help?</strong></p>
                <p style="color: #15803d; margin: 8px 0;">Contact your teacher or administrator:</p>
                <p style="color: #15803d; margin: 8px 0;">
                  <strong>${teacherData?.profile?.fullName || 'Your Instructor'}</strong><br>
                  Email: ${teacherData?.email || 'Not specified'}
                </p>
              </div>

              <p style="color: #424242; font-size: 15px; line-height: 1.55; background-color: #f9fafb; padding: 15px; border-radius: 6px;">
                <strong>Important Notice:</strong> This is an automated notification. If you believe there's an error in your attendance record or if you have extenuating circumstances, please contact your institution immediately to discuss a possible exception or appeal process.
              </p>

              <div class="footer">
                © Advanced Student Attendance System. All rights reserved.<br>
                This is an automated exam eligibility notification.
              </div>
            </div>
          </div>
        </body>
        </html>
      `
    };
  }
};

export const sendLowAttendanceNotification = async (email, student, teacherData, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const template = formatEmailTemplate('low-attendance', student, teacherData);

    const emailData = {
      sender: {
        name: "Advanced Student Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      replyTo: {
        email: teacherData?.email || "asasadvancestudentattendancesy@gmail.com",
        name: teacherData?.profile?.fullName || "Advanced Student Attendance System"
      },
      to: [{
        email: email,
        name: student.fullName || String(email || '').split('@')[0]
      }],
      subject: template.subject,
      htmlContent: template.htmlContent,
      tags: ["low-attendance", "warning", "student-notification"]
    };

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
    lastEmailSent = Date.now();

    if (response.ok) {
      console.log(`✅ Low attendance email sent to ${email}`);
      return { success: true, email, message: 'Email sent successfully' };
    } else {
      const result = await response.json();
      if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500)) {
        await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
        return sendLowAttendanceNotification(email, student, teacherData, retryCount + 1);
      }
      throw new Error(result.message || 'Failed to send email');
    }
  } catch (error) {
    console.error(`Error sending low attendance email to ${email}:`, error);
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendLowAttendanceNotification(email, student, teacherData, retryCount + 1);
    }
    return { success: false, email, error: error.message };
  }
};

export const sendExamIneligibilityEmail = async (email, student, teacherData, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const template = formatEmailTemplate('exam-ineligible', student, teacherData);

    const emailData = {
      sender: {
        name: "Advanced Student Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      replyTo: {
        email: teacherData?.email || "asasadvancestudentattendancesy@gmail.com",
        name: teacherData?.profile?.fullName || "Advanced Student Attendance System"
      },
      to: [{
        email: email,
        name: student.fullName || String(email || '').split('@')[0]
      }],
      subject: template.subject,
      htmlContent: template.htmlContent,
      tags: ["exam-ineligible", "critical", "student-notification"]
    };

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
    lastEmailSent = Date.now();

    if (response.ok) {
      console.log(`✅ Exam ineligibility email sent to ${email}`);
      return { success: true, email, message: 'Email sent successfully' };
    } else {
      const result = await response.json();
      if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500)) {
        await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
        return sendExamIneligibilityEmail(email, student, teacherData, retryCount + 1);
      }
      throw new Error(result.message || 'Failed to send email');
    }
  } catch (error) {
    console.error(`Error sending exam ineligibility email to ${email}:`, error);
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendExamIneligibilityEmail(email, student, teacherData, retryCount + 1);
    }
    return { success: false, email, error: error.message };
  }
};

export const sendCategorizedBulkEmails = async (students, category, teacherData, onProgress) => {
  const results = [];
  let completed = 0;

  for (const student of students) {
    try {
      let result;

      if (category === 'low-attendance') {
        result = await sendLowAttendanceNotification(student.email, student, teacherData);
      } else if (category === 'exam-ineligible') {
        result = await sendExamIneligibilityEmail(student.email, student, teacherData);
      } else if (category === 'both') {
        if (!student.analytics.examEligible) {
          result = await sendExamIneligibilityEmail(student.email, student, teacherData);
        } else {
          result = await sendLowAttendanceNotification(student.email, student, teacherData);
        }
      }

      results.push(result);
    } catch (error) {
      results.push({
        success: false,
        email: student.email,
        error: error.message
      });
    } finally {
      completed++;
      if (onProgress) onProgress(completed, students.length);
    }
  }

  return results;
};

export default {
  sendLowAttendanceNotification,
  sendExamIneligibilityEmail,
  sendCategorizedBulkEmails
};
