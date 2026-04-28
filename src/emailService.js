// Brevo SMTP configuration for React web applications
import QRCode from 'qrcode';
import CryptoJS from 'crypto-js';
import html2pdf from 'html2pdf.js';

const BREVO_API_KEY = import.meta.env.VITE_BREVO_API_KEY;
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
const APP_URL = "https://asas-36aff.web.app";

// Configuration for robust email delivery
const EMAIL_CONFIG = {
  MAX_RETRIES: 3,
  RETRY_DELAY: 1000, // 1 second
  TIMEOUT: 10000, // 10 seconds
  RATE_LIMIT_DELAY: 5000 // 5 seconds between requests
};

// Rate limiting
let lastEmailSent = 0;

const QR_SECRET_KEY = 'ASAS_QR_SECURE_KEY_2026';

// Helper to generate encrypted QR code
const generateEncryptedQRCode = async (data) => {
  try {
    const jsonString = JSON.stringify(data);
    const encrypted = CryptoJS.AES.encrypt(jsonString, QR_SECRET_KEY).toString();
    const qrCodeDataUrl = await QRCode.toDataURL(encrypted, {
      errorCorrectionLevel: 'H',
      margin: 1,
      color: {
        dark: '#2D4FD3',
        light: '#FFFFFF'
      }
    });
    return qrCodeDataUrl;
  } catch (error) {
    console.error('Error generating QR code:', error);
    return null;
  }
};

// Robust OTP sending with retry logic and rate limiting for React web applications
export const sendOTP = async (email, otp, retryCount = 0) => {
  try {
    // Rate limiting check
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      console.log(`Rate limiting: waiting ${waitTime}ms before sending email`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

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
        name: String(email || '').split('@')[0] // Use part before @ as name
      }],
      subject: `Your OTP Code: ${otp} - Attendance App Registration`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Your OTP for Attendance App Registration</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              margin: 0;
              padding: 0;
              background-color: #F6F8FC;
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
              max-width: 520px;
              width: 90%;
              border-radius: 12px;
              padding: 35px;
              box-shadow: 0 4px 20px rgba(0,0,0,0.08);
            }
            .logo {
              text-align: center;
              margin-bottom: 25px;
              font-size: 26px;
              font-weight: 700;
              color: #2D4FD3;
              letter-spacing: 0.5px;
            }
            .important {
              background-color: #FFF3CD;
              border: 1px solid #FFEAA7;
              border-radius: 8px;
              padding: 15px;
              margin: 20px 0;
              text-align: center;
            }
            .important strong {
              color: #856404;
            }
            h2 {
              color: #1F1F1F;
              font-size: 22px;
              margin: 10px 0 20px;
              text-align: center;
            }
            p {
              color: #424242;
              font-size: 15px;
              line-height: 1.55;
            }
            .otp-box {
              margin: 28px auto;
              text-align: center;
              font-size: 36px;
              font-weight: 600;
              letter-spacing: 8px;
              background: #EEF2FF;
              border-radius: 10px;
              padding: 15px 0;
              color: #2D4FD3;
            }
            .footer {
              text-align: center;
              margin-top: 35px;
              color: #757575;
              font-size: 12px;
              line-height: 1.5;
            }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="email-container">
              <div class="logo">ADVANCED STUDENT ATTENDANCE SYSTEM</div>
              <h2>Your OTP for Attendance App Registration</h2>
              <p>Hello <strong>${email}</strong>,</p>
              <p>Use the One Time Password (OTP) below to complete your authentication:</p>
              <div class="otp-box">${otp}</div>
              <div class="important">
                <strong>Important:</strong> If you don't see this email in your inbox, please check your spam/junk folder.
              </div>
              <p>This OTP is valid for <strong>15 minutes</strong>. Please enter it before ${new Date(Date.now() + 15 * 60 * 1000).toLocaleTimeString()}.</p>
              <p><strong>Do not share this code with anyone.</strong> If you didn't request this, you can safely ignore this email.</p>
              <p>Advanced Student Attendance System will never ask for passwords, codes, or links. Beware of phishing attempts.</p>
              <div class="footer">
                © Advanced Student Attendance System. All rights reserved.<br>
                Automated security notification — no reply required.
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      // Add tags for better deliverability
      tags: ["otp", "authentication", "attendance-system"]
    };

    console.log(`Sending OTP to: ${email} (attempt ${retryCount + 1})`);
    console.log('Using Brevo API');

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
      console.log('OTP sent successfully:', result);
      console.log('Message ID:', result.messageId);
      console.log('Please check your inbox and spam/junk folder for the OTP email.');
      return { success: true, message: 'OTP sent successfully. Please check your inbox and spam/junk folder.' };
    } else {
      console.error('Brevo API error:', result);

      // Retry logic for certain errors
      if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (
        response.status === 429 || // Rate limit
        response.status >= 500 || // Server errors
        result.code === 'temporary_failure'
      )) {
        console.log(`Retrying in ${EMAIL_CONFIG.RETRY_DELAY}ms...`);
        await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
        return sendOTP(email, otp, retryCount + 1);
      }

      let errorMessage = 'Failed to send OTP. Please try again.';

      if (result.code === 'unauthorized') {
        errorMessage = 'Email service authentication failed. Please check API key configuration.';
      } else if (result.code === 'invalid_parameter') {
        errorMessage = 'Invalid email parameters. Please check recipient email format.';
      } else if (result.code === 'duplicate_parameter') {
        errorMessage = 'Duplicate email detected. Please wait before requesting another OTP.';
      } else if (result.message) {
        errorMessage = `Email service error: ${result.message}`;
      }

      return { success: false, message: errorMessage };
    }
  } catch (error) {
    console.error('Error sending OTP:', error);

    // Retry on network errors
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (
      error.name === 'AbortError' || // Timeout
      error.name === 'TypeError' // Network error
    )) {
      console.log(`Network error, retrying in ${EMAIL_CONFIG.RETRY_DELAY}ms...`);
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendOTP(email, otp, retryCount + 1);
    }

    return { success: false, message: 'Failed to send OTP. Please check your internet connection and try again.' };
  }
};

// Enhanced OTP generation with better randomness
export const generateOTP = () => {
  // Use crypto.getRandomValues for better randomness in browsers
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    return (array[0] % 9000 + 1000).toString();
  } else {
    // Fallback for environments without crypto API
    return Math.floor(1000 + Math.random() * 9000).toString();
  }
};

// Resend OTP function - generates a new OTP and sends it
export const resendOTP = async (email) => {
  try {
    const newOtp = generateOTP();
    console.log(`Resending OTP to: ${email}`);
    const result = await sendOTP(email, newOtp);
    return result;
  } catch (error) {
    console.error('Error resending OTP:', error);
    return { success: false, message: 'Failed to resend OTP. Please try again.' };
  }
};

export const sendRemoteVerificationEmail = async ({ email, link, code, expiresAt, teacherName }, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const expirationTime = expiresAt ? new Date(expiresAt).toLocaleTimeString() : '';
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
        email,
        name: teacherName || String(email || '').split('@')[0]
      }],
      subject: "Secure Schedule Playground Verification",
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Schedule Playground Verification</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #0F172A; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .card { background-color: #0B1120; border-radius: 16px; max-width: 520px; width: 90%; padding: 32px; box-shadow: 0 10px 40px rgba(15,23,42,0.5); color: #E2E8F0; }
            .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: rgba(99,102,241,0.15); color: #A5B4FC; font-size: 12px; letter-spacing: 0.5px; margin-bottom: 16px; }
            .cta { margin-top: 28px; display: block; text-align: center; background: linear-gradient(135deg, #6366F1, #8B5CF6); padding: 14px 20px; border-radius: 12px; color: white; text-decoration: none; font-weight: 600; box-shadow: 0 15px 35px rgba(99,102,241,0.35); }
            .code-box { margin-top: 24px; background: rgba(15,23,42,0.7); border: 1px solid rgba(148,163,184,0.2); border-radius: 12px; padding: 16px; font-family: 'SFMono-Regular', Consolas, monospace; letter-spacing: 6px; font-size: 20px; text-align: center; color: #F472B6; }
            .meta { margin-top: 16px; font-size: 13px; color: #94A3B8; }
            .footer { margin-top: 32px; font-size: 12px; color: #64748B; line-height: 1.5; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="card">
              <div class="badge">Schedule Playground Access</div>
              <h2 style="margin: 0 0 8px; font-size: 24px; color: #F8FAFC;">Hi ${teacherName || 'Teacher'},</h2>
              <p style="margin: 0; color: #CBD5F5; font-size: 15px; line-height: 1.6;">
                Your desktop requested biometric access but the device does not have a fingerprint sensor.
                Use the button below on your phone to verify instantly.
              </p>
              <a class="cta" href="${link}" target="_blank" rel="noopener">Continue Verification</a>
              <div class="code-box">${code}</div>
              <div class="meta">
                Use the same handshake code shown on your desktop to confirm you're on the right session.<br/>
                ${expirationTime ? `Link expires at <strong style="color:#FBBF24;">${expirationTime}</strong>.` : ''}
              </div>
              <p class="meta">This request is tied to your registered device ID. If you didn't initiate this, ignore this email.</p>
              <div class="footer">
                © Advanced Student Attendance System. This automated email helps keep the Schedule Playground secure.
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["schedule-playground", "remote-verification"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true, message: 'Remote verification email sent successfully.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendRemoteVerificationEmail({ email, link, code, expiresAt, teacherName }, retryCount + 1);
    }

    const errorMessage = result.message || 'Failed to send remote verification email.';
    return { success: false, message: errorMessage };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendRemoteVerificationEmail({ email, link, code, expiresAt, teacherName }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send remote verification email.' };
  }
};

// Mentor Allocation Email
export const sendMentorAllocationEmail = async ({ studentEmail, studentName, mentorName, mentorEmail, mentorPhone, mentorDepartment }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Mentorship Program", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [
        { email: studentEmail, name: studentName },
        { email: mentorEmail, name: mentorName }
      ],
      subject: "Mentor Allocation Successful - ASAS Mentorship",
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #4f46e5;">Mentor Allocation Successful</h2>
          <p>Hello,</p>
          <p>We are pleased to inform you that a new mentor-mentee relationship has been established.</p>
          <div style="background: #f8fafc; padding: 20px; border-radius: 12px; margin: 20px 0;">
            <p><strong>Student:</strong> ${studentName} (${studentEmail})</p>
            <p><strong>Mentor:</strong> ${mentorName} (${mentorEmail})</p>
            <p><strong>Department:</strong> ${mentorDepartment}</p>
            ${mentorPhone ? `<p><strong>Mentor Contact:</strong> ${mentorPhone}</p>` : ''}
          </div>
          <p>Please coordinate for future mentorship sessions and project discussions.</p>
          <p style="font-size: 12px; color: #64748b; margin-top: 30px;">© Advanced Student Attendance System</p>
        </div>
      `
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
    return await response.json();
  } catch (error) {
    console.error('Error sending allocation email:', error);
    return { success: false };
  }
};

// Mentorship Session Scheduled Email
export const sendMentorshipSessionEmail = async ({ studentEmail, studentName, sessionTitle, date, startTime, endTime, mentorName }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Mentorship", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: studentEmail, name: studentName }],
      subject: `New Mentorship Session: ${sessionTitle}`,
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #4f46e5;">Mentorship Session Scheduled</h2>
          <p>Hi ${studentName},</p>
          <p>Your mentor <strong>${mentorName}</strong> has scheduled a new session for you.</p>
          <div style="background: #f8fafc; padding: 20px; border-radius: 12px; margin: 20px 0;">
            <p><strong>Title:</strong> ${sessionTitle}</p>
            <p><strong>Date:</strong> ${date}</p>
            <p><strong>Time:</strong> ${startTime} - ${endTime}</p>
          </div>
          <p>Please ensure you are available at the scheduled time.</p>
        </div>
      `
    };
    await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
  } catch (error) {
    console.error('Error sending session email:', error);
  }
};

// Project Update Email
export const sendProjectUpdateEmail = async ({ mentorEmail, mentorName, studentName, projectTitle, status, updateType, isPending = false }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Projects", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: mentorEmail, name: mentorName }],
      subject: `${isPending ? 'Action Required: Pending Update' : 'Project Update'}: ${projectTitle} by ${studentName}`,
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #4f46e5;">${isPending ? 'Pending Project Update' : 'Project Update Received'}</h2>
          <p>Hi ${mentorName},</p>
          <p>Your mentee <strong>${studentName}</strong> has ${updateType} a project.</p>
          <div style="background: #f8fafc; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid ${isPending ? '#fbbf24' : '#e2e8f0'};">
            <p><strong>Project:</strong> ${projectTitle}</p>
            <p><strong>Current Status:</strong> ${status}</p>
            ${isPending ? '<p style="color: #d97706; font-weight: bold;">⚠️ This update requires your approval to be verified in the student\'s performance analysis.</p>' : ''}
          </div>
          <p>Please log in to your dashboard to review and ${isPending ? 'approve' : 'view'} the updates.</p>
          <div style="margin-top: 20px; font-size: 12px; color: #64748b;">
            © 2026 Advanced Student Attendance System - Mentorship Program
          </div>
        </div>
      `
    };
    await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
  } catch (error) {
    console.error('Error sending project update email:', error);
  }
};

// Attendance Activation Email
export const sendMentorshipAttendanceActivationEmail = async ({ studentEmail, studentName, sessionTitle, mentorName }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Mentorship", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: studentEmail, name: studentName }],
      subject: `Attendance Marking Activated: ${sessionTitle}`,
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #4f46e5;">Attendance Activated</h2>
          <p>Hi ${studentName},</p>
          <p>Attendance marking for the session <strong>${sessionTitle}</strong> has been activated by <strong>${mentorName}</strong>.</p>
          <p>You can now mark your presence from your student dashboard.</p>
        </div>
      `
    };
    await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
  } catch (error) {
    console.error('Error sending activation email:', error);
  }
};

// New Mentor Message Email (Student -> Teacher)
export const sendNewMentorMessageEmail = async ({ mentorEmail, mentorName, studentName, messageTitle, messageContent }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Mentorship", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: mentorEmail, name: mentorName }],
      subject: `New Mentee Message: ${messageTitle}`,
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #4f46e5;">New Message from Mentee</h2>
          <p>Hi ${mentorName},</p>
          <p>Your mentee <strong>${studentName}</strong> has sent you a new message:</p>
          <div style="background: #f8fafc; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; margin: 20px 0;">
            <p><strong>Subject:</strong> ${messageTitle}</p>
            <p>${messageContent}</p>
          </div>
          <p>Please log in to the dashboard to reply.</p>
        </div>
      `
    };
    await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
  } catch (error) {
    console.error('Error sending mentor message email:', error);
  }
};

// New Grievance Submission Email (Student -> Teacher)
export const sendNewGrievanceEmail = async ({ teacherEmail, teacherName, studentName, subject, reason }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Grievance System", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: teacherEmail, name: teacherName }],
      subject: `New Attendance Grievance: ${subject}`,
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #ef4444;">New Attendance Grievance</h2>
          <p>Hi ${teacherName},</p>
          <p>A student <strong>${studentName}</strong> has submitted a grievance regarding attendance for <strong>${subject}</strong>.</p>
          <div style="background: #fef2f2; padding: 20px; border-radius: 12px; border: 1px solid #fee2e2; margin: 20px 0;">
            <p><strong>Reason:</strong> ${reason}</p>
          </div>
          <p>Please review the grievance and evidence in your dashboard.</p>
        </div>
      `
    };
    await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
  } catch (error) {
    console.error('Error sending grievance email:', error);
  }
};

// New Teacher Message Email (Teacher -> Student)
export const sendTeacherMessageEmail = async ({ studentEmail, studentName, teacherName, title, content }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Notification", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: studentEmail, name: studentName }],
      subject: `New Message from Teacher: ${title}`,
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #4f46e5;">New Official Message</h2>
          <p>Hi ${studentName},</p>
          <p>You have received a new message from <strong>${teacherName}</strong>:</p>
          <div style="background: #f0f9ff; padding: 20px; border-radius: 12px; border: 1px solid #e0f2fe; margin: 20px 0;">
            <p><strong>Title:</strong> ${title}</p>
            <p>${content}</p>
          </div>
          <p>You can view this message in your Student Message Centre.</p>
        </div>
      `
    };
    await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
  } catch (error) {
    console.error('Error sending teacher message email:', error);
  }
};

// Grievance Resolution Email (Teacher -> Student)
export const sendGrievanceResolutionEmail = async ({ studentEmail, studentName, subject, status, response }) => {
  try {
    const emailData = {
      sender: { name: "ASAS Grievance System", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: studentEmail, name: studentName }],
      subject: `Grievance Updated: ${subject}`,
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #10b981;">Grievance Status Update</h2>
          <p>Hi ${studentName},</p>
          <p>Your grievance for <strong>${subject}</strong> has been updated.</p>
          <div style="background: #f0fdf4; padding: 20px; border-radius: 12px; border: 1px solid #dcfce7; margin: 20px 0;">
            <p><strong>New Status:</strong> <span style="text-transform: uppercase; font-weight: bold;">${status}</span></p>
            ${response ? `<p><strong>Teacher's Remark:</strong> ${response}</p>` : ''}
          </div>
          <p>Please check your dashboard for more details.</p>
        </div>
      `
    };
    await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });
  } catch (error) {
    console.error('Error sending resolution email:', error);
  }
};

// Send feedback form notification
export const sendFeedbackNotification = async ({ email, studentName, formTitle, formDescription, formId, studentUid }) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const generateRatingLink = (rating) => `${APP_URL}/?action=feedback&formId=${formId}&studentUid=${studentUid}&rating=${rating}`;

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
        email,
        name: studentName || String(email || '').split('@')[0]
      }],
      subject: `Quick Feedback: ${formTitle}`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            .container { font-family: 'Segoe UI', sans-serif; max-width: 500px; margin: 0 auto; padding: 30px; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; }
            .header { font-size: 20px; font-weight: 800; color: #1e293b; margin-bottom: 12px; }
            .desc { color: #64748b; font-size: 14px; margin-bottom: 24px; line-height: 1.5; }
            .rating-container { display: flex; justify-content: space-between; margin-bottom: 30px; }
            .rating-btn { 
              display: inline-block; 
              width: 50px; 
              height: 50px; 
              line-height: 50px; 
              text-align: center; 
              background: #f1f5f9; 
              color: #4f46e5; 
              border-radius: 12px; 
              text-decoration: none; 
              font-weight: 800; 
              font-size: 18px;
              border: 1px solid #e2e8f0;
            }
            .rating-btn:hover { background: #4f46e5; color: white; }
            .footer { font-size: 11px; color: #94a3b8; text-align: center; margin-top: 30px; border-top: 1px solid #f1f5f9; padding-top: 20px; }
            .labels { display: flex; justify-content: space-between; color: #94a3b8; font-size: 10px; font-weight: bold; text-transform: uppercase; margin-top: 8px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">How was today's session?</div>
            <p class="desc">Hi <strong>${studentName}</strong>, your teacher requested feedback for: <strong>${formTitle}</strong>. Rate it instantly below:</p>
            
            <div style="text-align: center;">
              <table width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center"><a href="${generateRatingLink(1)}" class="rating-btn">1</a></td>
                  <td align="center"><a href="${generateRatingLink(2)}" class="rating-btn">2</a></td>
                  <td align="center"><a href="${generateRatingLink(3)}" class="rating-btn">3</a></td>
                  <td align="center"><a href="${generateRatingLink(4)}" class="rating-btn">4</a></td>
                  <td align="center"><a href="${generateRatingLink(5)}" class="rating-btn">5</a></td>
                </tr>
                <tr>
                  <td align="center" style="font-size: 10px; color: #94a3b8; padding-top: 5px;">POOR</td>
                  <td></td>
                  <td></td>
                  <td></td>
                  <td align="center" style="font-size: 10px; color: #94a3b8; padding-top: 5px;">EXCELLENT</td>
                </tr>
              </table>
            </div>

            <p style="margin-top: 24px; font-size: 12px; color: #64748b; text-align: center;">
              Clicking a number submits your rating instantly. <br/>
              <a href="${APP_URL}" style="color: #4f46e5; font-weight: bold;">Go to Dashboard</a> for full comments.
            </p>

            <div class="footer">
              © Advanced Student Attendance System. Help us improve!
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["feedback", "one-click"]
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true };
    }
    return { success: false };
  } catch (error) {
    console.error('Error sending feedback notification:', error);
    return { success: false };
  }
};

// Send thank you email after feedback submission
export const sendFeedbackThankYouEmail = async ({ email, studentName, formTitle }) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const emailData = {
      sender: {
        name: "Advanced Student Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{ email, name: studentName }],
      subject: `Thank You for Your Feedback: ${formTitle}`,
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            .container { font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; }
            .header { color: #4f46e5; font-size: 24px; font-weight: 800; margin-bottom: 20px; }
            .content { color: #475569; line-height: 1.6; font-size: 16px; }
            .footer { margin-top: 40px; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 20px; text-align: center; }
            .badge { display: inline-block; background: #ecfdf5; color: #059669; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; margin-bottom: 16px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="badge">Feedback Confirmed</div>
            <div class="header">We appreciate you!</div>
            <div class="content">
              <p>Hi ${studentName},</p>
              <p>Thank you for submitting your feedback for <strong>${formTitle}</strong>. Your insights help us improve the learning experience for everyone.</p>
              <p>We've received your responses and our team (and AI) are already analyzing them to make our next sessions even better.</p>
              <p>Keep being awesome!</p>
            </div>
            <div class="footer">
              © Advanced Student Attendance System. This is an automated confirmation.
            </div>
          </div>
        </body>
        </html>
      `
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    return response.ok ? { success: true } : { success: false };
  } catch (error) {
    console.error('Error sending thank you email:', error);
    return { success: false };
  }
};

// Send device registration email with secure link
export const sendDeviceRegistrationEmail = async ({ email, link, token, expiresAt, teacherName }, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const expirationTime = expiresAt ? new Date(expiresAt).toLocaleTimeString() : '';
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
        email,
        name: teacherName || String(email || '').split('@')[0]
      }],
      subject: "Register Second Device - Secure Link",
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Register Second Device</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #F8FAFC; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .card { background-color: #FFFFFF; border-radius: 16px; max-width: 520px; width: 90%; padding: 32px; box-shadow: 0 10px 40px rgba(0,0,0,0.1); color: #1E293B; }
            .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: rgba(34,197,94,0.15); color: #16A34A; font-size: 12px; letter-spacing: 0.5px; margin-bottom: 16px; }
            .cta { margin-top: 28px; display: block; text-align: center; background: linear-gradient(135deg, #10B981, #059669); padding: 14px 20px; border-radius: 12px; color: white; text-decoration: none; font-weight: 600; box-shadow: 0 15px 35px rgba(16,185,129,0.35); }
            .security-note { margin-top: 24px; background: rgba(245,158,11,0.1); border: 1px solid rgba(245,158,11,0.2); border-radius: 12px; padding: 16px; font-size: 14px; color: #92400E; }
            .meta { margin-top: 16px; font-size: 13px; color: #64748B; }
            .footer { margin-top: 32px; font-size: 12px; color: #64748B; line-height: 1.5; }
            .warning { background: rgba(239,68,68,0.1); border: 1px solid rgba(239,68,68,0.2); border-radius: 8px; padding: 12px; margin: 16px 0; color: #DC2626; font-size: 13px; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="card">
              <div class="badge">Device Registration</div>
              <h2 style="margin: 0 0 8px; font-size: 24px; color: #0F172A;">Hi ${teacherName || 'Teacher'},</h2>
              <p style="margin: 0; color: #475569; font-size: 15px; line-height: 1.6;">
                You requested to register a second device for your teacher account. Click the button below to complete the registration process.
              </p>
              <a class="cta" href="${link}" target="_blank" rel="noopener">Register Second Device</a>
              <div class="security-note">
                <strong>Security Notice:</strong> This link will generate a unique device fingerprint and register it as your second authorized device. The link expires in 10 minutes for security.
              </div>
              <div class="warning">
                <strong>Important:</strong> Open this link on the device you want to register. Do not share this link with anyone.
              </div>
              <div class="meta">
                Link expires at <strong style="color:#DC2626;">${expirationTime}</strong>.<br/>
                If you didn't request this registration, please ignore this email.
              </div>
              <div class="footer">
                © Advanced Student Attendance System. This automated email helps keep your account secure.
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["device-registration", "second-device"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true, message: 'Device registration email sent successfully.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendDeviceRegistrationEmail({ email, link, token, expiresAt, teacherName }, retryCount + 1);
    }

    const errorMessage = result.message || 'Failed to send device registration email.';
    return { success: false, message: errorMessage };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendDeviceRegistrationEmail({ email, link, token, expiresAt, teacherName }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send device registration email.' };
  }
};

/**
 * Sends a notification when a support ticket is created or updated
 */
export const sendSupportNotification = async ({ email, name, ticketId, subject, status, message, isAgentResponse = false }) => {
  try {
    const emailData = {
      sender: {
        name: "Support - Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{ email, name }],
      subject: isAgentResponse ? `Response to your Ticket #${ticketId}: ${subject}` : `Ticket Created #${ticketId}: ${subject}`,
      htmlContent: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: ${isAgentResponse ? '#4f46e5' : '#1e293b'}; color: white; padding: 24px; text-align: center;">
            <h2 style="margin: 0;">Support Notification</h2>
            <p style="margin: 8px 0 0; opacity: 0.8;">Ticket #${ticketId}</p>
          </div>
          <div style="padding: 24px;">
            <p>Hello <strong>${name}</strong>,</p>
            <p>${isAgentResponse ? 'An agent has responded to your support ticket:' : 'Your support ticket has been successfully created. Our team will review it shortly.'}</p>
            
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 24px 0;">
              <p style="margin: 0 0 8px;"><strong>Subject:</strong> ${subject}</p>
              <p style="margin: 0 0 8px;"><strong>Status:</strong> <span style="text-transform: uppercase; font-weight: bold; color: ${status === 'resolved' ? '#10b981' : '#f59e0b'};">${status}</span></p>
              <p style="margin: 16px 0 0; white-space: pre-wrap;">${message}</p>
            </div>
            
            <p style="color: #64748b; font-size: 14px;">You can view the full history and reply in the support section of the app.</p>
          </div>
          <div style="background: #f1f5f9; padding: 16px; text-align: center; color: #94a3b8; font-size: 12px;">
            © Advanced Student Attendance System. Automated support notification.
          </div>
        </div>
      `
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    return response.ok;
  } catch (error) {
    console.error('Error sending support notification:', error);
    return false;
  }
};

export const sendChatTranscriptEmail = async ({ email, name, chatId, messages }) => {
  try {
    const transcriptHtml = messages.map(msg => `
      <div style="margin-bottom: 12px; padding: 12px; border-radius: 8px; background: ${msg.type === 'agent' ? '#eef2ff' : msg.type === 'system' ? '#f1f5f9' : '#ffffff'}; border: 1px solid #e2e8f0;">
        <p style="margin: 0; font-size: 12px; color: #64748b; font-weight: bold; text-transform: uppercase;">${msg.senderName || (msg.type === 'agent' ? 'Teacher' : msg.type === 'system' ? 'System' : 'Student')} • ${new Date(msg.timestamp).toLocaleString()}</p>
        <p style="margin: 4px 0 0; font-size: 14px; color: #1e293b;">${msg.text}</p>
      </div>
    `).join('');

    const emailData = {
      sender: {
        name: "Support - Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{ email, name }],
      subject: `Chat Transcript - Session #${chatId.substring(0, 8)}`,
      htmlContent: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: #1e293b; color: white; padding: 24px; text-align: center;">
            <h2 style="margin: 0;">Chat Transcript</h2>
            <p style="margin: 8px 0 0; opacity: 0.8;">Session #${chatId.substring(0, 8)}</p>
          </div>
          <div style="padding: 24px; background: #f8fafc;">
            <p>Hello <strong>${name}</strong>,</p>
            <p>Here is the complete record of your recent support chat session.</p>
            
            <div style="margin: 24px 0;">
              ${transcriptHtml}
            </div>
            
            <p style="color: #64748b; font-size: 14px;">If you have any further questions, please feel free to start a new chat or open a ticket.</p>
          </div>
          <div style="background: #f1f5f9; padding: 16px; text-align: center; color: #94a3b8; font-size: 12px;">
            © Advanced Student Attendance System. This is an automated transcript.
          </div>
        </div>
      `
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    return response.ok;
  } catch (error) {
    console.error('Error sending chat transcript:', error);
    return false;
  }
};

// Send fingerprint registration email to student
export const sendFingerprintRegistrationEmail = async ({ email, link, studentName, expiresAt }, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const expirationTime = expiresAt ? new Date(expiresAt).toLocaleTimeString() : '';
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
        email,
        name: studentName || String(email || '').split('@')[0]
      }],
      subject: "Biometric Registration: Fingerprint Access Required",
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Fingerprint Registration</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #F0F4F8; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .card { background-color: #FFFFFF; border-radius: 20px; max-width: 520px; width: 90%; padding: 40px; box-shadow: 0 15px 35px rgba(0,0,0,0.05); color: #2D3748; }
            .logo { text-align: center; margin-bottom: 30px; font-size: 24px; font-weight: 800; color: #4A5568; letter-spacing: -0.5px; }
            .badge { display: inline-block; padding: 6px 16px; border-radius: 999px; background: rgba(79,70,229,0.1); color: #4F46E5; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 24px; }
            .cta { margin-top: 32px; display: block; text-align: center; background: linear-gradient(135deg, #4F46E5, #7C3AED); padding: 16px 24px; border-radius: 14px; color: white; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 10px 25px rgba(79,70,229,0.3); transition: all 0.3s ease; }
            .info-box { margin-top: 32px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 16px; padding: 20px; font-size: 14px; color: #4A5568; line-height: 1.6; }
            .info-item { display: flex; align-items: flex-start; margin-bottom: 12px; }
            .info-icon { margin-right: 12px; color: #4F46E5; font-weight: bold; }
            .meta { margin-top: 24px; font-size: 13px; color: #718096; text-align: center; }
            .footer { margin-top: 40px; font-size: 12px; color: #A0AEC0; line-height: 1.6; text-align: center; border-top: 1px solid #EDF2F7; padding-top: 24px; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="card">
              <div class="logo">ASAS SECURITY</div>
              <div style="text-align: center;">
                <div class="badge">Biometric Setup</div>
              </div>
              <h2 style="margin: 0 0 12px; font-size: 26px; color: #1A202C; text-align: center;">Fingerprint Registration</h2>
              <p style="margin: 0; color: #4A5568; font-size: 16px; line-height: 1.6; text-align: center;">
                Hello <strong>${studentName}</strong>, your instructor has requested you to register your fingerprint for secure attendance logging.
              </p>
              
              <a class="cta" href="${link}" target="_blank" rel="noopener">Start Registration Now</a>
              
              <div class="info-box">
                <div class="info-item">
                  <span class="info-icon">✓</span>
                  <span><strong>Secure:</strong> Your biometric data never leaves your device and is handled by secure system hardware.</span>
                </div>
                <div class="info-item">
                  <span class="info-icon">✓</span>
                  <span><strong>Convenient:</strong> Log in instantly with just a touch, no more passwords or OTPs.</span>
                </div>
                <div class="info-item" style="margin-bottom: 0;">
                  <span class="info-icon">✓</span>
                  <span><strong>Required:</strong> This setup is necessary for future biometric-enabled attendance sessions.</span>
                </div>
              </div>
              
              <div class="meta">
                This secure link will expire at <strong>${expirationTime}</strong>.<br/>
                For your security, please open this link on your primary mobile device.
              </div>
              
              <div class="footer">
                © 2026 Advanced Student Attendance System<br/>
                This is an automated security notification. Please do not reply.
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["fingerprint-registration", "biometric-setup"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true, message: 'Fingerprint registration email sent successfully.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendFingerprintRegistrationEmail({ email, link, studentName, expiresAt }, retryCount + 1);
    }

    return { success: false, message: result.message || 'Failed to send registration email.' };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendFingerprintRegistrationEmail({ email, link, studentName, expiresAt }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send registration email.' };
  }
};

// Send face photo registration email to student
export const sendFacePhotoRegistrationEmail = async ({ email, link, studentName, expiresAt }, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const expirationTime = expiresAt ? new Date(expiresAt).toLocaleTimeString() : '';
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
        email,
        name: studentName || String(email || '').split('@')[0]
      }],
      subject: "Biometric Registration: Face Photo Required",
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Face Photo Registration</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #FDF4F5; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .card { background-color: #FFFFFF; border-radius: 20px; max-width: 520px; width: 90%; padding: 40px; box-shadow: 0 15px 35px rgba(0,0,0,0.05); color: #2D3748; }
            .logo { text-align: center; margin-bottom: 30px; font-size: 24px; font-weight: 800; color: #E53E3E; letter-spacing: -0.5px; }
            .badge { display: inline-block; padding: 6px 16px; border-radius: 999px; background: rgba(229,62,62,0.1); color: #E53E3E; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 24px; }
            .cta { margin-top: 32px; display: block; text-align: center; background: linear-gradient(135deg, #E53E3E, #F56565); padding: 16px 24px; border-radius: 14px; color: white; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 10px 25px rgba(229,62,62,0.3); transition: all 0.3s ease; }
            .info-box { margin-top: 32px; background: #FFF5F5; border: 1px solid #FED7D7; border-radius: 16px; padding: 20px; font-size: 14px; color: #4A5568; line-height: 1.6; }
            .info-item { display: flex; align-items: flex-start; margin-bottom: 12px; }
            .info-icon { margin-right: 12px; color: #E53E3E; font-weight: bold; }
            .meta { margin-top: 24px; font-size: 13px; color: #718096; text-align: center; }
            .footer { margin-top: 40px; font-size: 12px; color: #A0AEC0; line-height: 1.6; text-align: center; border-top: 1px solid #EDF2F7; padding-top: 24px; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="card">
              <div class="logo">ASAS SECURITY</div>
              <div style="text-align: center;">
                <div class="badge">Face ID Setup</div>
              </div>
              <h2 style="margin: 0 0 12px; font-size: 26px; color: #1A202C; text-align: center;">Face Photo Registration</h2>
              <p style="margin: 0; color: #4A5568; font-size: 16px; line-height: 1.6; text-align: center;">
                Hello <strong>${studentName}</strong>, your instructor has requested you to upload a clear face photo for biometric attendance verification.
              </p>
              
              <a class="cta" href="${link}" target="_blank" rel="noopener">Upload Face Photo</a>
              
              <div class="info-box">
                <div class="info-item">
                  <span class="info-icon">✓</span>
                  <span><strong>Clear Image:</strong> Please ensure your face is clearly visible, well-lit, and facing the camera directly.</span>
                </div>
                <div class="info-item">
                  <span class="info-icon">✓</span>
                  <span><strong>Verification:</strong> This photo will be used to generate your face ID for biometric-enabled attendance.</span>
                </div>
                <div class="info-item" style="margin-bottom: 0;">
                  <span class="info-icon">✓</span>
                  <span><strong>Required:</strong> This setup is necessary for future face recognition-enabled attendance sessions.</span>
                </div>
              </div>
              
              <div class="meta">
                This secure link will expire at <strong>${expirationTime}</strong>.<br/>
                For best results, please use a device with a high-quality camera.
              </div>
              
              <div class="footer">
                © 2026 Advanced Student Attendance System<br/>
                This is an automated security notification. Please do not reply.
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["face-photo-registration", "biometric-setup"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true, message: 'Face photo registration email sent successfully.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendFacePhotoRegistrationEmail({ email, link, studentName, expiresAt }, retryCount + 1);
    }

    return { success: false, message: result.message || 'Failed to send registration email.' };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendFacePhotoRegistrationEmail({ email, link, studentName, expiresAt }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send registration email.' };
  }
};

// Test email functionality
export const sendEventInvitationEmail = async ({ email, studentName, eventTitle, eventDate, eventTime, venue, organizer, message, eventId, studentUid, notificationId }) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const acceptLink = `${APP_URL}/?action=accept-event&eventId=${eventId}&studentUid=${studentUid}&notificationId=${notificationId}&email=${encodeURIComponent(email)}`;

    const emailData = {
      sender: {
        name: "ASAS Events",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{ email, name: studentName }],
      subject: `Invitation: ${eventTitle} - ${eventDate}`,
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            .email-container { font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; }
            .header { background: #4f46e5; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
            .content { padding: 20px; color: #1e293b; line-height: 1.6; text-align: center; }
            .details { background: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #4f46e5; text-align: left; }
            .footer { text-align: center; font-size: 12px; color: #64748b; margin-top: 20px; }
            .btn { display: inline-block; padding: 12px 24px; background: #10b981; color: white; text-decoration: none; border-radius: 8px; font-weight: bold; margin-top: 20px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06); }
          </style>
        </head>
        <body>
          <div class="email-container">
            <div class="header">
              <h2>Event Invitation</h2>
            </div>
            <div class="content">
              <p>Hi <strong>${studentName}</strong>,</p>
              <p>You have been invited to a special event: <strong>${eventTitle}</strong>.</p>
              <div class="details">
                <p><strong>Date:</strong> ${eventDate}</p>
                <p><strong>Time:</strong> ${eventTime}</p>
                <p><strong>Venue:</strong> ${venue}</p>
                <p><strong>Organizer:</strong> ${organizer}</p>
              </div>
              <p>${message || 'We look forward to your presence at this event.'}</p>
              
              <a href="${acceptLink}" class="btn">Directly Accept Invitation</a>
              
              <p style="margin-top: 25px; font-size: 14px; color: #64748b;">
                Alternatively, you can log in to your dashboard to accept or decline this invitation.
              </p>
            </div>
            <div class="footer">
              © Advanced Student Attendance System. Automated event notification.
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["event-invitation"]
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true };
    }
    return { success: false };
  } catch (error) {
    console.error('Error sending invitation:', error);
    return { success: false };
  }
};

// Helper to generate PDF pass using html2pdf.js
const generateEventPassPDF = async ({ studentName, eventTitle, eventDate, eventTime, venue, qrCodeDataUrl }) => {
  try {
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-2000px';
    container.style.top = '0';
    container.style.width = '800px';
    container.style.zIndex = '-9999';
    
    // We use a canvas for the QR code instead of an img tag
    // html2canvas handles canvases much more reliably than data URLs
    container.innerHTML = `
      <div id="pdf-content" style="padding: 30px; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; text-align: center; border: 12px solid #10b981; border-radius: 40px; background: white; color: #1e293b; width: 580px; margin: 20px auto; box-sizing: border-box;">
        <div style="background: #10b981; color: white; padding: 30px; border-radius: 25px 25px 0 0; margin: -30px -30px 40px -30px;">
          <h1 style="margin: 0; letter-spacing: 4px; font-size: 38px; font-weight: 900; text-transform: uppercase;">Official Entry Pass</h1>
        </div>
        
        <div style="margin-bottom: 30px;">
          <h2 style="color: #059669; margin: 0 0 15px 0; font-size: 32px; font-weight: 800; line-height: 1.2;">${eventTitle}</h2>
          <div style="font-size: 24px; color: #111827; margin-top: 10px;">
            <span style="color: #6b7280; font-weight: 500;">Student:</span> 
            <strong style="color: #111827;">${studentName}</strong>
          </div>
        </div>
        
        <div style="background: #f0fdf4; border: 3px solid #bbf7d0; border-radius: 24px; padding: 35px; margin: 35px 0; text-align: left;">
          <div style="margin: 15px 0; font-size: 22px; color: #065f46; display: flex; align-items: center;">
            <span style="font-size: 28px; margin-right: 15px;">📅</span> 
            <span><strong>Date:</strong> ${eventDate}</span>
          </div>
          <div style="margin: 15px 0; font-size: 22px; color: #065f46; display: flex; align-items: center;">
            <span style="font-size: 28px; margin-right: 15px;">⏰</span> 
            <span><strong>Time:</strong> ${eventTime}</span>
          </div>
          <div style="margin: 15px 0; font-size: 22px; color: #065f46; display: flex; align-items: center;">
            <span style="font-size: 28px; margin-right: 15px;">📍</span> 
            <span><strong>Venue:</strong> ${venue}</span>
          </div>
        </div>

        <div style="margin: 30px 0; padding: 25px; background: white; border: 5px dashed #10b981; display: inline-block; border-radius: 30px; position: relative;">
          <canvas id="qr-canvas-pdf" style="width: 320px; height: 320px; display: block;"></canvas>
          <div style="margin-top: 25px; font-size: 18px; color: #10b981; font-weight: 800; text-transform: uppercase; letter-spacing: 3px;">
            Secure Entry Code
          </div>
        </div>

        <div style="margin-top: 40px; border-top: 3px solid #f1f5f9; padding-top: 30px;">
          <div style="font-size: 14px; color: #64748b; line-height: 1.8; font-weight: 600;">
            This pass is valid only for the registered student. Valid ID required.<br/>
            <span style="color: #10b981; font-size: 16px; font-weight: 800;">Verified by ASAS Digital Security</span><br/>
            © 2026 Advanced Student Attendance System
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(container);

    // Render the QR code DataURL onto the canvas
    const canvas = container.querySelector('#qr-canvas-pdf');
    const ctx = canvas.getContext('2d');
    const qrImg = new Image();
    
    await new Promise((resolve, reject) => {
      qrImg.onload = () => {
        // Set canvas resolution higher than display size for sharpness
        canvas.width = 1000;
        canvas.height = 1000;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(qrImg, 0, 0, 1000, 1000);
        // Small delay to ensure canvas is painted
        setTimeout(resolve, 500);
      };
      qrImg.onerror = reject;
      qrImg.src = qrCodeDataUrl;
    });

    const opt = {
      margin: [10, 10, 10, 10],
      filename: `EntryPass_${studentName.replace(/\s+/g, '_')}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { 
        scale: 2,
        useCORS: true, 
        allowTaint: true,
        letterRendering: true,
        logging: false
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
    };

    // Use html2pdf to generate the PDF
    const pdfBlob = await html2pdf().from(container.querySelector('#pdf-content')).set(opt).outputPdf('blob');
    
    document.body.removeChild(container);
    
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(pdfBlob);
    });
  } catch (error) {
    console.error('Error generating PDF:', error);
    return null;
  }
};

export const sendEventAcceptanceEmail = async ({ email, studentName, eventTitle, eventDate, eventTime, venue, eventId, studentUid }) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const qrData = {
      type: 'EVENT_ENTRY',
      eventId,
      studentUid,
      eventTitle,
      timestamp: new Date().toISOString()
    };

    const qrCodeDataUrl = await generateEncryptedQRCode(qrData);
    if (!qrCodeDataUrl) throw new Error('Failed to generate QR code');

    // Generate PDF Pass
    const pdfBase64 = await generateEventPassPDF({
      studentName,
      eventTitle,
      eventDate,
      eventTime,
      venue,
      qrCodeDataUrl
    });

    // Strip the data:image/png;base64, prefix for the inline attachment
    const qrBase64 = qrCodeDataUrl.split(',')[1];

    // Consolidate attachments for Brevo API (use 'attachment' field for both)
    const attachments = [];
    
    // Add PDF attachment
    if (pdfBase64) {
      attachments.push({
        content: pdfBase64,
        name: `EntryPass_${eventTitle.replace(/\s+/g, '_')}.pdf`
      });
    }

    // Add QR Code as an attachment that can be referenced by CID
    attachments.push({
      content: qrBase64,
      name: "entry_qr.png"
    });

    const emailData = {
      sender: {
        name: "ASAS Events",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{ email, name: studentName }],
      subject: `Confirmation: You're joined for ${eventTitle}`,
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            .email-container { font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; }
            .header { background: #10b981; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
            .content { padding: 20px; color: #1e293b; line-height: 1.6; text-align: center; }
            .details { background: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #10b981; text-align: left; }
            .qr-container { margin: 30px 0; padding: 20px; background: white; border: 2px dashed #e2e8f0; display: inline-block; border-radius: 12px; }
            .qr-image { width: 200px; height: 200px; display: block; margin: 0 auto; }
            .footer { text-align: center; font-size: 12px; color: #64748b; margin-top: 20px; }
            .security-note { font-size: 11px; color: #94a3b8; margin-top: 10px; font-style: italic; }
            .download-note { background: #eff6ff; border: 1px solid #dbeafe; padding: 10px; border-radius: 8px; margin-top: 20px; font-size: 14px; color: #1d4ed8; text-align: left; }
          </style>
        </head>
        <body>
          <div class="email-container">
            <div class="header">
              <h2 style="margin:0;">Booking Confirmed!</h2>
            </div>
            <div class="content">
              <p>Hi <strong>${studentName}</strong>,</p>
              <p>Your attendance is confirmed for <strong>${eventTitle}</strong>.</p>
              <div class="details">
                <p style="margin:5px 0;"><strong>Date:</strong> ${eventDate}</p>
                <p style="margin:5px 0;"><strong>Time:</strong> ${eventTime}</p>
                <p style="margin:5px 0;"><strong>Venue:</strong> ${venue}</p>
              </div>
              
              <div class="download-note">
                <strong>📎 PDF Pass Attached:</strong> We have attached a downloadable PDF version of your entry pass to this email. Please download it for offline access and printing.
              </div>

              <p style="margin-top: 25px;"><strong>Your Entry Pass:</strong></p>
              <div class="qr-container">
                <img src="cid:entry_qr.png" alt="Event Entry QR Code" class="qr-image" />
                <p class="security-note">Encrypted Secure Entry Code</p>
              </div>
              <p>Please present the attached PDF or the QR code above at the venue for scanning.</p>
            </div>
            <div class="footer">
              © Advanced Student Attendance System. Keep this QR code private.
            </div>
          </div>
        </body>
        </html>
      `,
      attachment: attachments,
      tags: ["event-confirmation"]
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(emailData)
    });

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true };
    }
    return { success: false };
  } catch (error) {
    console.error('Error sending confirmation:', error);
    return { success: false };
  }
};

export const testEmailService = async (testEmail) => {
  try {
    const testOtp = '1234'; // Fixed test OTP
    console.log('Testing email service with:', testEmail);
    const result = await sendOTP(testEmail, testOtp);
    return result;
  } catch (error) {
    console.error('Email service test failed:', error);
    return { success: false, message: 'Email service test failed' };
  }
};

// Helper to generate a professional routine PDF
export const generateRoutinePDF = async (routineData) => {
  const { config, schedule, periods } = routineData;
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-2000px';
  container.style.top = '0';
  container.style.width = '1100px'; 
  container.style.zIndex = '-9999';
  
  let routineRows = '';
  days.forEach(day => {
    let dayPeriods = '';
    periods.forEach((period, idx) => {
      const periodData = (schedule[day] && schedule[day][idx]) || {};
      dayPeriods += `
        <td style="border: 1px solid #e2e8f0; padding: 12px 8px; text-align: center; vertical-align: top; width: 140px; background: white;">
          ${periodData.subject ? `<div style="font-weight: 800; color: #1e3a8a; margin-bottom: 6px; font-size: 13px; line-height: 1.2;">${periodData.subject}</div>` : '<div style="color: #cbd5e1; font-size: 11px;">—</div>'}
          ${periodData.teacher ? `<div style="font-size: 11px; color: #475569; font-weight: 600; background: #f1f5f9; padding: 2px 4px; border-radius: 4px; display: inline-block; margin-bottom: 4px;">${periodData.teacher}</div>` : ''}
          ${periodData.roomNumber ? `<div style="font-size: 10px; color: #64748b; margin-top: 2px;">Rm: ${periodData.roomNumber}</div>` : ''}
          ${periodData.isLab ? `<div style="font-size: 10px; color: #059669; font-weight: 900; margin-top: 4px; letter-spacing: 1px;">LAB SESSION</div>` : ''}
        </td>
      `;
    });
    routineRows += `
      <tr>
        <td style="border: 1px solid #e2e8f0; padding: 15px; background: #f8fafc; font-weight: 800; color: #1e3a8a; text-align: left; width: 100px; font-size: 14px; text-transform: uppercase;">${day}</td>
        ${dayPeriods}
      </tr>
    `;
  });

  let headerRow = '<th style="border: 1px solid #e2e8f0; padding: 15px; background: #1e3a8a; color: white; text-align: left; font-size: 14px; text-transform: uppercase;">Day / Time</th>';
  periods.forEach(period => {
    headerRow += `
      <th style="border: 1px solid #e2e8f0; padding: 15px; background: #1e3a8a; color: white; text-align: center;">
        <div style="font-size: 13px; font-weight: 800;">${period.start} - ${period.end}</div>
      </th>
    `;
  });

  container.innerHTML = `
    <div id="routine-pdf-content" style="padding: 50px; font-family: 'Segoe UI', system-ui, sans-serif; background: white; color: #1e293b; width: 1000px; margin: 0 auto; border: 1px solid #e2e8f0;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 40px; border-bottom: 6px solid #1e3a8a; padding-bottom: 25px;">
        <div>
          <h1 style="margin: 0; color: #1e3a8a; font-size: 32px; font-weight: 900; text-transform: uppercase; letter-spacing: -0.5px;">Academic Class Routine</h1>
          <div style="margin-top: 8px; color: #3b82f6; font-size: 18px; font-weight: 700;">
            ${config.stream || config.department || 'Department'} Department | Year ${config.year}
          </div>
        </div>
        <div style="text-align: right;">
          <div style="background: #f1f5f9; padding: 10px 15px; border-radius: 8px; border: 1px solid #e2e8f0;">
            <div style="font-size: 13px; color: #64748b; font-weight: 600;">Semester: <span style="color: #1e3a8a; font-weight: 800;">${config.semester}</span> | Section: <span style="color: #1e3a8a; font-weight: 800;">${config.section}</span></div>
            <div style="font-size: 11px; color: #94a3b8; margin-top: 4px;">Issued: ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</div>
          </div>
        </div>
      </div>
      
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px; border: 1px solid #e2e8f0;">
        <thead>
          <tr>${headerRow}</tr>
        </thead>
        <tbody>
          ${routineRows}
        </tbody>
      </table>
      
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 40px;">
        <div style="padding: 20px; background: #f0f9ff; border-radius: 12px; border-left: 5px solid #0ea5e9;">
          <h3 style="margin-top: 0; color: #0369a1; font-size: 15px; font-weight: 800; text-transform: uppercase;">Class Guidelines</h3>
          <ul style="margin: 10px 0 0 0; padding-left: 20px; color: #0c4a6e; font-size: 12px; line-height: 1.8;">
            <li>Standard Period Duration: <strong>${config.periodDuration} Minutes</strong></li>
            <li>Mandatory Break: <strong>${config.breakDuration} Minutes</strong> (After Period ${config.breakAfterPeriod})</li>
            <li>Attendance must be marked within the first 10 minutes of each class.</li>
            <li>Labs sessions are highlighted and require relevant safety equipment.</li>
          </ul>
        </div>
        <div style="text-align: right; display: flex; flex-direction: column; justify-content: center;">
          <div style="font-size: 14px; color: #1e3a8a; font-weight: 900; text-transform: uppercase;">Authorized Digital Document</div>
          <div style="font-size: 11px; color: #64748b; margin-top: 5px;">Advanced Student Attendance System (ASAS)</div>
          <div style="font-size: 10px; color: #94a3b8; margin-top: 2px;">Verification Hash: ${Math.random().toString(36).substring(2, 15).toUpperCase()}</div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(container);

  const opt = {
    margin: [0, 0, 0, 0],
    filename: `Routine_${config.stream || config.department || 'Department'}_Y${config.year}_S${config.semester}_${config.section}.pdf`,
    image: { type: 'jpeg', quality: 1.0 },
    html2canvas: { scale: 3, useCORS: true, letterRendering: true },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
  };

  try {
    const pdfBlob = await html2pdf().from(container.querySelector('#routine-pdf-content')).set(opt).outputPdf('blob');
    document.body.removeChild(container);
    
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64data = reader.result.split(',')[1];
        resolve(base64data);
      };
      reader.readAsDataURL(pdfBlob);
    });
  } catch (err) {
    console.error('PDF Generation Error:', err);
    if (container.parentNode) document.body.removeChild(container);
    return null;
  }
};

// Send routine update email to all teachers with their specific classes highlighted
export const sendRoutineUpdateEmailToTeachers = async (routineData, allTeachers) => {
  const { config, schedule, periods } = routineData;
  
  console.log('Generating routine PDF for email attachment...');
  const pdfBase64 = await generateRoutinePDF(routineData);
  
  if (!pdfBase64) {
    console.error('Failed to generate PDF. Aborting email blast.');
    return { success: false, message: 'PDF generation failed' };
  }
  
  const results = [];
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  
  console.log(`Starting routine email broadcast to ${allTeachers.length} teachers...`);

  for (const teacher of allTeachers) {
    const teacherEmail = teacher.email || teacher.profile?.email;
    const teacherName = teacher.name || teacher.profile?.name || "Teacher";
    const shortCode = teacher.shortCode;
    
    if (!teacherEmail) {
      console.warn(`Skipping teacher ${teacherName} - no email found`);
      continue;
    }
    
    // Extract teacher's specific periods for the email body
    let teacherPeriodsHtml = '';
    
    days.forEach(day => {
      const dayPeriods = [];
      periods.forEach((period, idx) => {
        const periodData = (schedule[day] && schedule[day][idx]) || {};
        
        // Check if this teacher is the main teacher or a group teacher
        const isMainTeacher = (periodData.teacher || "").trim().toLowerCase() === shortCode.trim().toLowerCase();
        const isGroupTeacher = periodData.groupTeachers && Object.values(periodData.groupTeachers).some(tc => (tc || "").trim().toLowerCase() === shortCode.trim().toLowerCase());
        
        if (isMainTeacher || isGroupTeacher) {
          dayPeriods.push({
            time: `${period.start} - ${period.end}`,
            subject: periodData.subject || "Lab/Practical Session",
            room: periodData.roomNumber || "N/A",
            isLab: periodData.isLab
          });
        }
      });
      
      if (dayPeriods.length > 0) {
        teacherPeriodsHtml += `
          <div style="margin-bottom: 20px; background: #ffffff; border-radius: 10px; border: 1px solid #e2e8f0; overflow: hidden;">
            <div style="background: #f8fafc; padding: 10px 15px; border-bottom: 1px solid #e2e8f0; font-weight: 800; color: #1e3a8a; display: flex; justify-content: space-between;">
              <span>${day}</span>
              <span style="font-size: 11px; background: #dbeafe; color: #1e40af; padding: 2px 8px; border-radius: 12px;">${dayPeriods.length} Classes</span>
            </div>
            <div style="padding: 10px 15px;">
              <table style="width: 100%; border-collapse: collapse;">
                ${dayPeriods.map(p => `
                  <tr>
                    <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9;">
                      <div style="font-weight: 700; color: #1e293b; font-size: 14px;">${p.subject} ${p.isLab ? '<span style="color:#059669; font-size:10px;">[LAB]</span>' : ''}</div>
                      <div style="font-size: 12px; color: #64748b; margin-top: 2px;">${p.time} • Room ${p.room}</div>
                    </td>
                  </tr>
                `).join('')}
              </table>
            </div>
          </div>
        `;
      }
    });

    if (teacherPeriodsHtml === '') {
      teacherPeriodsHtml = `
        <div style="text-align: center; padding: 30px; background: #f8fafc; border-radius: 12px; border: 2px dashed #e2e8f0;">
          <p style="color: #64748b; margin: 0; font-weight: 500;">You have no specific classes assigned in this version of the routine.</p>
        </div>
      `;
    }

    const emailData = {
      sender: { name: "ASAS Academic Office", email: "asasadvancestudentattendancesy@gmail.com" },
      to: [{ email: teacherEmail, name: teacherName }],
      subject: `📢 Routine Update: ${config.stream || config.department || 'Department'} (Y${config.year} S${config.semester})`,
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: 'Segoe UI', Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 0; }
            .wrapper { width: 100%; padding: 40px 0; background-color: #f1f5f9; }
            .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
            .header { background: #1e3a8a; padding: 40px 30px; text-align: center; color: white; }
            .content { padding: 40px 30px; color: #334155; line-height: 1.6; }
            .footer { background: #f8fafc; padding: 25px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9; }
            .btn { display: inline-block; padding: 12px 24px; background: #3b82f6; color: white; text-decoration: none; border-radius: 8px; font-weight: 700; margin-top: 20px; }
            .divider { height: 1px; background: #e2e8f0; margin: 25px 0; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="container">
              <div class="header">
                <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 10px; opacity: 0.8;">Department of ${config.stream || config.department || 'Department'}</div>
                <h1 style="margin: 0; font-size: 28px; font-weight: 900;">New Class Routine</h1>
                <p style="margin: 10px 0 0; font-size: 16px; opacity: 0.9;">Academic Year ${config.year} • Semester ${config.semester}</p>
              </div>
              <div class="content">
                <p style="font-size: 16px; margin-top: 0;">Dear <strong>Prof. ${teacherName}</strong>,</p>
                <p>The updated class routine for <strong>Section ${config.section}</strong> has been finalized. We have attached the complete weekly routine as a high-resolution PDF for your records.</p>
                
                <div style="margin: 30px 0;">
                  <h3 style="color: #1e3a8a; font-size: 18px; margin-bottom: 15px; display: flex; align-items: center;">
                    🗓️ Your Teaching Schedule
                  </h3>
                  ${teacherPeriodsHtml}
                </div>
                
                <div style="background: #fffbeb; border: 1px solid #fde68a; padding: 15px; border-radius: 10px; margin-top: 30px;">
                  <strong style="color: #92400e; font-size: 14px;">📎 Attachment Notice:</strong>
                  <p style="margin: 5px 0 0; font-size: 13px; color: #b45309;">A complete, printable PDF routine is attached to this email. Please refer to it for the full departmental schedule.</p>
                </div>

                <div class="divider"></div>
                
                <p style="font-size: 13px; color: #64748b; text-align: center; font-style: italic;">
                  This is an automated notification from the ASAS Management System.<br/>
                  Please do not reply to this email directly.
                </p>
              </div>
              <div class="footer">
                <strong>Advanced Student Attendance System</strong><br/>
                Digital Academic Administration • 2026<br/>
                Confidential Document for Faculty Use Only
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      attachment: [{
        content: pdfBase64,
        name: `Official_Routine_${config.stream || config.department || 'Department'}_Y${config.year}_S${config.semester}_Sec${config.section}.pdf`
      }],
      tags: ["routine-update", "faculty-notification"]
    };

    try {
      const response = await fetch(BREVO_API_URL, {
        method: 'POST',
        headers: { 'accept': 'application/json', 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify(emailData)
      });
      
      const success = response.ok;
      results.push({ email: teacherEmail, success });
      
      if (success) {
        lastEmailSent = Date.now();
        console.log(`✅ Routine email sent to ${teacherEmail}`);
      } else {
        const err = await response.json();
        console.error(`❌ Failed to send email to ${teacherEmail}:`, err);
      }
      
      // Respect Brevo rate limits / prevent spam detection
      await new Promise(resolve => setTimeout(resolve, 800));
    } catch (error) {
      console.error(`💥 Error dispatching routine email to ${teacherEmail}:`, error);
      results.push({ email: teacherEmail, success: false });
    }
  }
  
  console.log('Routine email broadcast completed.');
  return { 
    success: results.some(r => r.success), 
    total: results.length, 
    sent: results.filter(r => r.success).length,
    results 
  };
};

// Send professional Google-style email to students when elective subject is assigned
export const sendElectiveAssignmentEmailToStudent = async ({ 
  studentName, 
  studentEmail, 
  electiveSubject, 
  department, 
  regNo,
  yearOfStudy,
  semester,
  teacherName 
}, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const safeStudentName = studentName || 'Student';
    const safeRegNo = regNo || 'N/A';
    const safeDepartment = department || 'General Academic';
    const safeElectiveSubject = electiveSubject || 'Assigned Elective';
    const safeYear = yearOfStudy || 'N/A';
    const safeSemester = semester || 'N/A';
    const safeTeacher = teacherName || 'ASAS Academic Office';

    const emailData = {
      sender: {
        name: "ASAS Academic Office",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      replyTo: {
        email: "asasadvancestudentattendancesy@gmail.com",
        name: "ASAS Academic Office"
      },
      to: [{
        email: studentEmail,
        name: safeStudentName
      }],
      subject: `✨ Elective Subject Assigned: ${safeElectiveSubject}`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Elective Subject Assignment</title>
          <style>
            body {
              margin: 0;
              padding: 0;
              background-color: #f8f9fa;
              font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
              -webkit-font-smoothing: antialiased;
            }
            .wrapper {
              width: 100%;
              display: block;
              padding: 20px 0;
            }
            .email-container {
              background-color: #ffffff;
              max-width: 600px;
              margin: 0 auto;
              width: 95%;
              border-radius: 12px;
              overflow: hidden;
              box-shadow: 0 4px 12px rgba(0,0,0,0.08);
            }
            .header {
              background: linear-gradient(135deg, #4285f4 0%, #34a853 100%);
              padding: 40px 20px;
              text-align: center;
            }
            .logo {
              font-size: 22px;
              font-weight: 700;
              color: #ffffff;
              margin-bottom: 12px;
              letter-spacing: 0.5px;
            }
            .header h1 {
              color: #ffffff;
              font-size: 24px;
              font-weight: 500;
              margin: 0;
              line-height: 1.2;
            }
            .content {
              padding: 30px 20px;
              color: #202124;
              line-height: 1.6;
            }
            .greeting {
              font-size: 18px;
              margin-bottom: 20px;
              color: #202124;
            }
            .assignment-card {
              background: #f8f9fa;
              border-left: 4px solid #4285f4;
              padding: 20px;
              margin: 20px 0;
              border-radius: 8px;
            }
            .assignment-card h3 {
              color: #4285f4;
              font-size: 18px;
              margin: 0 0 15px 0;
              font-weight: 600;
              display: flex;
              align-items: center;
              gap: 8px;
            }
            .assignment-details {
              width: 100%;
            }
            .detail-row {
              padding: 12px 0;
              border-bottom: 1px solid #eef0f2;
              display: block;
            }
            .detail-row:last-child {
              border-bottom: none;
            }
            .detail-label {
              color: #5f6368;
              font-size: 11px;
              text-transform: uppercase;
              letter-spacing: 0.8px;
              font-weight: 700;
              margin-bottom: 4px;
              display: block;
            }
            .detail-value {
              color: #1a1a1a;
              font-size: 15px;
              font-weight: 600;
              display: block;
              word-break: break-word;
            }
            .info-box {
              background: #e8f0fe;
              border: 1px solid #d2e3fc;
              border-radius: 10px;
              padding: 20px;
              margin: 25px 0;
            }
            .info-box h4 {
              color: #1967d2;
              font-size: 16px;
              margin: 0 0 10px 0;
              font-weight: 600;
            }
            .info-box p {
              color: #3c4043;
              font-size: 14px;
              margin: 0;
              line-height: 1.5;
            }
            .footer {
              background: #f8f9fa;
              padding: 25px 20px;
              text-align: center;
              border-top: 1px solid #e8eaed;
            }
            .footer p {
              color: #5f6368;
              font-size: 12px;
              margin: 5px 0;
            }
            .divider {
              height: 1px;
              background: #e8eaed;
              margin: 25px 0;
            }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="email-container">
              <div class="header">
                <div class="logo">ASAS Academic Office</div>
                <h1>Elective Subject Assignment</h1>
              </div>
              
              <div class="content">
                <p class="greeting">Dear <strong>${safeStudentName}</strong>,</p>
                
                <p>Your elective subject has been successfully assigned for the current academic semester. This assignment is based on your preferences and academic routine.</p>
                
                <div class="assignment-card">
                  <h3>📚 Assignment Details</h3>
                  <div class="assignment-details">
                    <div class="detail-row">
                      <span class="detail-label">Student Name</span>
                      <span class="detail-value">${safeStudentName}</span>
                    </div>
                    <div class="detail-row">
                      <span class="detail-label">Enrollment ID</span>
                      <span class="detail-value">${safeRegNo}</span>
                    </div>
                    <div class="detail-row">
                      <span class="detail-label">Assigned Subject</span>
                      <span class="detail-value" style="color: #1967d2;">${safeElectiveSubject}</span>
                    </div>
                    <div class="detail-row">
                      <span class="detail-label">Department</span>
                      <span class="detail-value">${safeDepartment}</span>
                    </div>
                    <div class="detail-row">
                      <span class="detail-label">Year & Semester</span>
                      <span class="detail-value">Year ${safeYear} / Sem ${safeSemester}</span>
                    </div>
                    <div class="detail-row">
                      <span class="detail-label">Assigned By</span>
                      <span class="detail-value">${safeTeacher}</span>
                    </div>
                    <div class="detail-row">
                      <span class="detail-label">Assignment Date</span>
                      <span class="detail-value">${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                    </div>
                  </div>
                </div>
                
                <div class="info-box">
                  <h4>📋 What's Next?</h4>
                  <p>Your elective class schedule is now active in your student dashboard. Please log in to view the complete routine, including class timings, room numbers, and instructor details.</p>
                </div>
                
                <p>Attendance for elective classes is mandatory and will be tracked as part of your overall academic requirement.</p>
                
                <div class="divider"></div>
                
                <p style="font-size: 13px; color: #5f6368; margin-bottom: 20px;">
                  If you have any questions or notice any discrepancy in this assignment, please contact the academic office immediately.
                </p>
                
                <p style="font-size: 14px; color: #5f6368;">
                  Best regards,<br>
                  <strong>${safeTeacher}</strong><br>
                  ASAS Academic Office
                </p>
              </div>
              
              <div class="footer">
                <p>© 2026 Advanced Student Attendance System. All rights reserved.</p>
                <p>This is an automated notification from the ASAS Academic Office.</p>
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["elective-assignment", "student-notification"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      console.log(`✅ Elective assignment email sent to ${studentEmail}`);
      return { success: true, message: 'Elective assignment email sent successfully.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendElectiveAssignmentEmailToStudent({ 
        studentName, studentEmail, electiveSubject, department, regNo, yearOfStudy, semester, teacherName 
      }, retryCount + 1);
    }

    const errorMessage = result.message || 'Failed to send elective assignment email.';
    return { success: false, message: errorMessage };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendElectiveAssignmentEmailToStudent({ 
        studentName, studentEmail, electiveSubject, department, regNo, yearOfStudy, semester, teacherName 
      }, retryCount + 1);
    }
    console.error('Error sending elective assignment email:', error);
    return { success: false, message: 'Unable to send elective assignment email.' };
  }
};

// Send beautiful welcome email to newly registered students
export const sendStudentWelcomeEmail = async ({ 
  studentName, 
  studentEmail, 
  enrollmentNo, 
  department, 
  course, 
  yearOfStudy,
  section,
  retryCount = 0 
}) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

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
        email: studentEmail,
        name: studentName
      }],
      subject: "🎉 Welcome to ASAS - Your Account is Ready!",
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Welcome to ASAS</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
            
            body {
              margin: 0;
              padding: 0;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              -webkit-font-smoothing: antialiased;
            }
            
            .wrapper {
              width: 100%;
              display: flex;
              justify-content: center;
              padding: 40px 20px;
            }
            
            .email-container {
              background: #ffffff;
              max-width: 600px;
              width: 100%;
              border-radius: 24px;
              overflow: hidden;
              box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
            }
            
            .header {
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              padding: 50px 40px;
              text-align: center;
              position: relative;
              overflow: hidden;
            }
            
            .header::before {
              content: '';
              position: absolute;
              top: -50%;
              left: -50%;
              width: 200%;
              height: 200%;
              background: radial-gradient(circle, rgba(255,255,255,0.1) 0%, transparent 70%);
              animation: pulse 4s ease-in-out infinite;
            }
            
            @keyframes pulse {
              0%, 100% { transform: scale(1); opacity: 0.5; }
              50% { transform: scale(1.1); opacity: 0.8; }
            }
            
            .logo {
              font-size: 32px;
              font-weight: 800;
              color: #ffffff;
              letter-spacing: -0.5px;
              margin-bottom: 10px;
              position: relative;
              z-index: 1;
            }
            
            .tagline {
              color: rgba(255, 255, 255, 0.9);
              font-size: 16px;
              font-weight: 400;
              position: relative;
              z-index: 1;
            }
            
            .content {
              padding: 50px 40px;
            }
            
            .welcome-badge {
              display: inline-block;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              color: white;
              padding: 8px 20px;
              border-radius: 50px;
              font-size: 13px;
              font-weight: 600;
              letter-spacing: 0.5px;
              margin-bottom: 25px;
              text-transform: uppercase;
            }
            
            h1 {
              color: #1a1a2e;
              font-size: 32px;
              font-weight: 800;
              margin: 0 0 15px;
              letter-spacing: -0.5px;
              line-height: 1.2;
            }
            
            .greeting {
              color: #667eea;
              font-size: 20px;
              font-weight: 600;
              margin-bottom: 20px;
            }
            
            p {
              color: #4a5568;
              font-size: 16px;
              line-height: 1.7;
              margin: 0 0 20px;
            }
            
            .info-card {
              background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
              border-radius: 16px;
              padding: 25px;
              margin: 30px 0;
              border: 1px solid #e2e8f0;
            }
            
            .info-card h3 {
              color: #1a1a2e;
              font-size: 18px;
              font-weight: 700;
              margin: 0 0 15px;
              display: flex;
              align-items: center;
              gap: 10px;
            }
            
            .info-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 15px;
            }
            
            .info-item {
              background: white;
              padding: 15px;
              border-radius: 12px;
              border: 1px solid #e2e8f0;
            }
            
            .info-label {
              font-size: 12px;
              color: #718096;
              font-weight: 600;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              margin-bottom: 5px;
            }
            
            .info-value {
              font-size: 15px;
              color: #1a1a2e;
              font-weight: 600;
            }
            
            .features {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 15px;
              margin: 30px 0;
            }
            
            .feature {
              background: linear-gradient(135deg, #f0f4ff 0%, #e8f0fe 100%);
              padding: 20px;
              border-radius: 16px;
              text-align: center;
              border: 1px solid #dbeafe;
            }
            
            .feature-icon {
              font-size: 32px;
              margin-bottom: 10px;
            }
            
            .feature-title {
              font-size: 14px;
              font-weight: 700;
              color: #1a1a2e;
              margin-bottom: 5px;
            }
            
            .feature-desc {
              font-size: 12px;
              color: #64748b;
              line-height: 1.4;
            }
            
            .cta-button {
              display: block;
              width: 100%;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              color: white;
              text-decoration: none;
              padding: 18px 30px;
              border-radius: 12px;
              font-size: 16px;
              font-weight: 700;
              text-align: center;
              margin: 30px 0;
              box-shadow: 0 10px 30px rgba(102, 126, 234, 0.4);
              transition: transform 0.2s;
            }
            
            .cta-button:hover {
              transform: translateY(-2px);
            }
            
            .security-note {
              background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
              border-left: 4px solid #f59e0b;
              border-radius: 12px;
              padding: 20px;
              margin: 25px 0;
            }
            
            .security-note h4 {
              color: #92400e;
              font-size: 15px;
              font-weight: 700;
              margin: 0 0 10px;
              display: flex;
              align-items: center;
              gap: 8px;
            }
            
            .security-note p {
              color: #78350f;
              font-size: 14px;
              margin: 0;
            }
            
            .footer {
              background: #f8fafc;
              padding: 30px 40px;
              text-align: center;
              border-top: 1px solid #e2e8f0;
            }
            
            .footer p {
              color: #718096;
              font-size: 13px;
              margin: 0 0 10px;
            }
            
            .footer-links {
              color: #667eea;
              font-size: 13px;
              font-weight: 600;
            }
            
            .social-links {
              margin-top: 20px;
            }
            
            .social-links a {
              display: inline-block;
              width: 40px;
              height: 40px;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              border-radius: 50%;
              color: white;
              text-align: center;
              line-height: 40px;
              margin: 0 5px;
              text-decoration: none;
              font-weight: 700;
            }
            
            @media (max-width: 600px) {
              .info-grid, .features {
                grid-template-columns: 1fr;
              }
              
              .header {
                padding: 40px 25px;
              }
              
              .content {
                padding: 35px 25px;
              }
              
              h1 {
                font-size: 26px;
              }
            }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="email-container">
              <div class="header">
                <div class="logo">✨ ASAS</div>
                <div class="tagline">Advanced Student Attendance System</div>
              </div>
              
              <div class="content">
                <div class="welcome-badge">🎓 Registration Complete</div>
                
                <h1>Welcome Aboard, ${studentName}!</h1>
                
                <p class="greeting">We're thrilled to have you join our academic community!</p>
                
                <p>
                  Congratulations on successfully registering with the <strong>Advanced Student Attendance System (ASAS)</strong>. 
                  Your account has been created and is ready to use. We're committed to making your academic journey 
                  seamless, secure, and efficient.
                </p>
                
                <div class="info-card">
                  <h3>📋 Your Registration Details</h3>
                  <div class="info-grid">
                    <div class="info-item">
                      <div class="info-label">Enrollment No.</div>
                      <div class="info-value">${enrollmentNo}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">Department</div>
                      <div class="info-value">${department}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">Course</div>
                      <div class="info-value">${course}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">Year & Section</div>
                      <div class="info-value">${yearOfStudy} - ${section}</div>
                    </div>
                  </div>
                </div>
                
                <div class="features">
                  <div class="feature">
                    <div class="feature-icon">🔐</div>
                    <div class="feature-title">Biometric Security</div>
                    <div class="feature-desc">Face & fingerprint authentication for secure access</div>
                  </div>
                  <div class="feature">
                    <div class="feature-icon">📍</div>
                    <div class="feature-title">Smart Attendance</div>
                    <div class="feature-desc">Real-time attendance tracking with GPS verification</div>
                  </div>
                  <div class="feature">
                    <div class="feature-icon">📊</div>
                    <div class="feature-title">Analytics Dashboard</div>
                    <div class="feature-desc">Track your attendance patterns and insights</div>
                  </div>
                  <div class="feature">
                    <div class="feature-icon">🔔</div>
                    <div class="feature-title">Instant Notifications</div>
                    <div class="feature-desc">Stay updated with alerts and reminders</div>
                  </div>
                </div>
                
                <p>
                  Your account is equipped with advanced biometric security features including face recognition 
                  and fingerprint authentication. These ensure that only you can access your account and mark 
                  your attendance.
                </p>
                
                <a href="${APP_URL}" class="cta-button">
                  🚀 Access Your Dashboard Now
                </a>
                
                <div class="security-note">
                  <h4>🔒 Security Notice</h4>
                  <p>
                    Your account is protected with multi-factor authentication. Never share your password or 
                    biometric credentials with anyone. Our system will never ask for sensitive information via email.
                  </p>
                </div>
                
                <p>
                  If you have any questions or need assistance, don't hesitate to reach out to our support team. 
                  We're here to help you succeed!
                </p>
                
                <p>
                  <strong>Best regards,</strong><br>
                  The ASAS Team<br>
                  <em>Empowering Education Through Technology</em>
                </p>
              </div>
              
              <div class="footer">
                <p>© 2026 Advanced Student Attendance System. All rights reserved.</p>
                <p class="footer-links">Need help? Contact our support team</p>
                <div class="social-links">
                  <a href="#">📧</a>
                  <a href="#">🌐</a>
                  <a href="#">📱</a>
                </div>
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["welcome", "registration", "student-onboarding"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      console.log(`✅ Welcome email sent to ${studentEmail}`);
      return { success: true, message: 'Welcome email sent successfully.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendStudentWelcomeEmail({ studentName, studentEmail, enrollmentNo, department, course, yearOfStudy, section }, retryCount + 1);
    }

    const errorMessage = result.message || 'Failed to send welcome email.';
    return { success: false, message: errorMessage };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendStudentWelcomeEmail({ studentName, studentEmail, enrollmentNo, department, course, yearOfStudy, section }, retryCount + 1);
    }
    console.error('Error sending welcome email:', error);
    return { success: false, message: 'Unable to send welcome email.' };
  }
};

// Send security settings update notification
export const sendSecurityUpdateEmail = async ({ email, studentName, settings, updatedBy }, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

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
        email,
        name: studentName || String(email || '').split('@')[0]
      }],
      subject: "Security Settings Updated - Attendance System",
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Security Settings Updated</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #F8FAFC; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .card { background-color: #FFFFFF; border-radius: 16px; max-width: 520px; width: 90%; padding: 32px; box-shadow: 0 10px 25px rgba(0,0,0,0.05); color: #1E293B; border: 1px solid #E2E8F0; }
            .header { text-align: center; margin-bottom: 24px; }
            .shield-icon { font-size: 48px; color: #4F46E5; margin-bottom: 16px; }
            .status-badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: #F0F9FF; color: #0369A1; font-size: 12px; font-weight: 600; margin-bottom: 16px; }
            .settings-list { background: #F1F5F9; border-radius: 12px; padding: 20px; margin: 24px 0; }
            .setting-item { display: flex; justify-content: space-between; margin-bottom: 12px; border-bottom: 1px solid #E2E8F0; padding-bottom: 8px; }
            .setting-item:last-child { margin-bottom: 0; border-bottom: none; padding-bottom: 0; }
            .setting-label { font-weight: 500; color: #475569; }
            .setting-value { font-weight: 600; }
            .value-allowed { color: #059669; }
            .value-restricted { color: #DC2626; }
            .footer { margin-top: 32px; font-size: 12px; color: #64748B; text-align: center; line-height: 1.5; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="card">
              <div class="header">
                <div class="shield-icon">🛡️</div>
                <div class="status-badge">Security Update</div>
                <h2 style="margin: 0; font-size: 24px; color: #0F172A;">Security Settings Changed</h2>
              </div>
              <p>Hi <strong>${studentName || 'Student'}</strong>,</p>
              <p>Your login security bypass permissions have been updated by an administrator/teacher (${updatedBy}).</p>
              
              <div class="settings-list">
                <div class="setting-item">
                  <span class="setting-label">Password Bypass</span>
                  <span class="setting-value ${settings.password ? 'value-allowed' : 'value-restricted'}">${settings.password ? 'ALLOWED' : 'RESTRICTED'}</span>
                </div>
                <div class="setting-item">
                  <span class="setting-label">Device Bypass</span>
                  <span class="setting-value ${settings.device ? 'value-allowed' : 'value-restricted'}">${settings.device ? 'ALLOWED' : 'RESTRICTED'}</span>
                </div>
                <div class="setting-item">
                  <span class="setting-label">Location Bypass</span>
                  <span class="setting-value ${settings.location ? 'value-allowed' : 'value-restricted'}">${settings.location ? 'ALLOWED' : 'RESTRICTED'}</span>
                </div>
                <div class="setting-item">
                  <span class="setting-label">Biometric Bypass</span>
                  <span class="setting-value ${settings.biometric ? 'value-allowed' : 'value-restricted'}">${settings.biometric ? 'ALLOWED' : 'RESTRICTED'}</span>
                </div>
                <div class="setting-item">
                  <span class="setting-label">Bluetooth Bypass</span>
                  <span class="setting-value ${settings.bluetooth ? 'value-allowed' : 'value-restricted'}">${settings.bluetooth ? 'ALLOWED' : 'RESTRICTED'}</span>
                </div>
              </div>

              <p style="font-size: 14px; color: #64748B;">
                If these changes were not expected, please contact your department administrator immediately.
              </p>
              
              <div class="footer">
                © Advanced Student Attendance System. This is an automated security notification.<br/>
                Time: ${new Date().toLocaleString()}
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["security", "settings-update"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true, message: 'Security update notification sent.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendSecurityUpdateEmail({ email, studentName, settings, updatedBy }, retryCount + 1);
    }

    return { success: false, message: result.message || 'Failed to send notification.' };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendSecurityUpdateEmail({ email, studentName, settings, updatedBy }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send security update notification.' };
  }
};

// Send teacher security setting update notification
export const sendTeacherSecurityNotificationEmail = async ({ 
  email, 
  teacherName, 
  settingName, 
  newValue, 
  actionDetails, 
  deviceId, 
  location 
}, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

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
        email,
        name: teacherName || String(email || '').split('@')[0]
      }],
      subject: `Security Alert: ${settingName} Updated`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Security Setting Updated</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #F8FAFC; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .card { background-color: #FFFFFF; border-radius: 16px; max-width: 520px; width: 90%; padding: 32px; box-shadow: 0 10px 25px rgba(0,0,0,0.05); color: #1E293B; border: 1px solid #E2E8F0; }
            .header { text-align: center; margin-bottom: 24px; }
            .alert-icon { font-size: 48px; color: #EAB308; margin-bottom: 16px; }
            .status-badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: #FEF9C3; color: #854D0E; font-size: 12px; font-weight: 600; margin-bottom: 16px; }
            .content-box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; margin: 24px 0; }
            .detail-row { display: flex; justify-content: space-between; margin-bottom: 12px; border-bottom: 1px solid #F1F5F9; padding-bottom: 8px; }
            .detail-row:last-child { margin-bottom: 0; border-bottom: none; padding-bottom: 0; }
            .label { font-weight: 500; color: #64748B; }
            .value { font-weight: 600; color: #1E293B; }
            .value-change { color: #4F46E5; }
            .footer { margin-top: 32px; font-size: 12px; color: #94A3B8; text-align: center; line-height: 1.5; }
            .warning-footer { color: #DC2626; font-weight: 500; margin-top: 16px; font-size: 13px; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="card">
              <div class="header">
                <div class="alert-icon">🔐</div>
                <div class="status-badge">Security Configuration Change</div>
                <h2 style="margin: 0; font-size: 24px; color: #0F172A;">Security Setting Updated</h2>
              </div>
              <p>Hi <strong>${teacherName || 'Teacher'}</strong>,</p>
              <p>This is an automated notification that a security setting has been modified on your account through the Teacher Dashboard.</p>
              
              <div class="content-box">
                <div class="detail-row">
                  <span class="label">Setting Modified:</span>
                  <span class="value">${settingName}</span>
                </div>
                <div class="detail-row">
                  <span class="label">New Status/Value:</span>
                  <span class="value value-change">${newValue}</span>
                </div>
                ${actionDetails ? `
                <div class="detail-row">
                  <span class="label">Action Details:</span>
                  <span class="value">${actionDetails}</span>
                </div>` : ''}
                ${deviceId ? `
                <div class="detail-row">
                  <span class="label">Device ID:</span>
                  <span class="value" style="font-size: 11px;">${deviceId}</span>
                </div>` : ''}
                <div class="detail-row">
                  <span class="label">Timestamp:</span>
                  <span class="value">${new Date().toLocaleString()}</span>
                </div>
              </div>

              <div class="warning-footer">
                If you did not make this change, your account may be compromised. Please change your password and contact the system administrator immediately.
              </div>
              
              <div class="footer">
                © Advanced Student Attendance System. This is an automated security alert.<br/>
                IP Address Recorded: ${location || 'Internal Session'}
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["security-alert", "teacher-settings"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true, message: 'Security notification sent.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendTeacherSecurityNotificationEmail({ email, teacherName, settingName, newValue, actionDetails, deviceId, location }, retryCount + 1);
    }

    return { success: false, message: result.message || 'Failed to send notification.' };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendTeacherSecurityNotificationEmail({ email, teacherName, settingName, newValue, actionDetails, deviceId, location }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send security notification email.' };
  }
};

// Send group assignment notification to students
export const sendGroupAssignmentEmail = async ({ studentName, studentEmail, groupName, teacherName }, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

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
        email: studentEmail,
        name: studentName || studentEmail.split('@')[0]
      }],
      subject: `New Group Assignment: ${groupName}`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>Group Assignment Notification</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #F8FAFC; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .container { background-color: #FFFFFF; max-width: 600px; width: 90%; border-radius: 20px; padding: 40px; box-shadow: 0 10px 25px rgba(0,0,0,0.05); border: 1px solid #E2E8F0; }
            .header { text-align: center; margin-bottom: 30px; }
            .logo { font-size: 24px; font-weight: 800; color: #4F46E5; letter-spacing: -0.025em; margin-bottom: 10px; }
            .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: #EEF2FF; color: #4F46E5; font-size: 12px; font-weight: 600; margin-bottom: 20px; }
            h1 { color: #1E293B; font-size: 24px; font-weight: 700; margin: 0 0 16px; line-height: 1.2; }
            p { color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 20px; }
            .info-card { background-color: #F1F5F9; border-radius: 12px; padding: 24px; margin-bottom: 30px; border: 1px solid #E2E8F0; }
            .info-row { display: flex; justify-content: space-between; margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid #E2E8F0; }
            .info-row:last-child { margin-bottom: 0; padding-bottom: 0; border-bottom: none; }
            .label { color: #64748B; font-size: 14px; font-weight: 500; }
            .value { color: #1E293B; font-size: 14px; font-weight: 700; }
            .group-highlight { font-size: 20px; color: #4F46E5; }
            .footer { text-align: center; margin-top: 40px; color: #94A3B8; font-size: 12px; line-height: 1.5; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="container">
              <div class="header">
                <div class="logo">ASAS</div>
                <div class="badge">GROUP ASSIGNMENT</div>
                <h1>New Group Assignment</h1>
              </div>
              <p>Hi <strong>${studentName}</strong>,</p>
              <p>You have been assigned to a new group for your laboratory and practical sessions. Please find your assignment details below:</p>
              
              <div class="info-card">
                <div class="info-row">
                  <span class="label">Assigned Group</span>
                  <span class="value group-highlight">${groupName}</span>
                </div>
                <div class="info-row">
                  <span class="label">Assigned By</span>
                  <span class="value">${teacherName || 'Academic Staff'}</span>
                </div>
                <div class="info-row">
                  <span class="label">Date</span>
                  <span class="value">${new Date().toLocaleDateString()}</span>
                </div>
              </div>

              <p>You can now view your group-specific schedule and attendance records in your student dashboard. Please ensure you attend the correct sessions for your assigned group.</p>
              
              <div class="footer">
                © Advanced Student Attendance System. All rights reserved.<br>
                This is an automated academic notification.
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["group-assignment", "student-notification"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true, message: 'Group assignment email sent.' };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendGroupAssignmentEmail({ studentName, studentEmail, groupName, teacherName }, retryCount + 1);
    }

    return { success: false, message: result.message || 'Failed to send group assignment email.' };
  } catch (error) {
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendGroupAssignmentEmail({ studentName, studentEmail, groupName, teacherName }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send group assignment email.' };
  }
};

// Send notification to teachers about pending chat requests
const sentTeacherNotificationsCache = new Map();

/**
 * Sends notification to all teachers about a pending support chat request
 */
export const sendPendingChatNotificationToTeachers = async ({ chatId, userName, userEmail, subject, message, priority = 'normal' }, retryCount = 0) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    // Get all teachers from database
    const { get, ref } = await import('firebase/database');
    const { db } = await import('./firebaseConfig');
    
    const teachersSnapshot = await get(ref(db, 'teachers'));
    if (!teachersSnapshot.exists()) {
      return { success: false, message: 'No teachers found to notify.' };
    }

    const teachers = teachersSnapshot.val();
    const teacherEmails = Object.values(teachers)
      .filter(t => t.email && t.email !== 'asasadvancestudentattendancesy@gmail.com')
      .map(t => ({ email: t.email, name: t.fullName || t.name || t.email.split('@')[0] }));

    // Remove duplicates
    const uniqueTeachers = [...new Map(teacherEmails.map(t => [t.email, t])).values()];

    const priorityBadge = priority === 'urgent' 
      ? '<span style="display:inline-block;padding:4px 12px;background:#DC2626;color:white;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;margin-bottom:12px;">URGENT</span>'
      : priority === 'high'
      ? '<span style="display:inline-block;padding:4px 12px;background:#F59E0B;color:white;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;margin-bottom:12px;">HIGH PRIORITY</span>'
      : '<span style="display:inline-block;padding:4px 12px;background:#10B981;color:white;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;margin-bottom:12px;">NEW REQUEST</span>';

    const priorityColor = priority === 'urgent' ? '#DC2626' : priority === 'high' ? '#F59E0B' : '#10B981';

    const emailData = {
      sender: {
        name: "ASAS Support System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: uniqueTeachers.map(t => ({ email: t.email, name: t.name })),
      subject: `🚨 New Support Request #${chatId?.substring(0, 8) || 'UNKNOWN'}: ${subject || 'General Inquiry'}`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <title>New Support Request</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { margin: 0; padding: 0; background-color: #F8FAFC; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
            .wrapper { width: 100%; display: flex; justify-content: center; padding: 40px 0; }
            .container { background-color: #FFFFFF; max-width: 650px; width: 90%; border-radius: 20px; padding: 40px; box-shadow: 0 10px 40px rgba(0,0,0,0.08); border: 1px solid #E2E8F0; }
            .header { text-align: center; margin-bottom: 30px; padding-bottom: 30px; border-bottom: 1px solid #E2E8F0; }
            .logo { font-size: 28px; font-weight: 800; color: #4F46E5; letter-spacing: -0.025em; margin-bottom: 16px; }
            h1 { color: #1E293B; font-size: 22px; font-weight: 700; margin: 0 0 12px; line-height: 1.3; }
            .badge-container { text-align: center; margin-bottom: 20px; }
            .badge { display: inline-block; padding: 6px 16px; border-radius: 999px; font-size: 12px; font-weight: 700; margin-bottom: 16px; }
            .urgent { background: #FEE2E2; color: #DC2626; }
            .high { background: #FEF3C7; color: #D97706; }
            .normal { background: #D1FAE5; color: #059669; }
            p { color: #475569; font-size: 15px; line-height: 1.7; margin: 0 0 20px; }
            .request-card { background: linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%); border: 1px solid #E2E8F0; border-radius: 16px; padding: 28px; margin-bottom: 30px; }
            .request-header { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; }
            .user-avatar { width: 56px; height: 56px; background: linear-gradient(135deg, #4F46E5, #7C3AED); border-radius: 16px; display: flex; align-items: center; justify-content: center; color: white; font-size: 22px; font-weight: 700; }
            .user-info h3 { margin: 0 0 4px; color: #1E293B; font-size: 18px; font-weight: 700; }
            .user-info p { margin: 0; color: #64748B; font-size: 13px; }
            .subject-row { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 16px; }
            .label { color: #64748B; font-size: 13px; font-weight: 600; min-width: 80px; }
            .value { color: #1E293B; font-size: 14px; font-weight: 600; }
            .message-box { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; margin-top: 16px; }
            .message-label { color: #64748B; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 10px; }
            .message-content { color: #1E293B; font-size: 15px; line-height: 1.7; white-space: pre-wrap; }
            .cta-container { text-align: center; margin: 35px 0; }
            .cta-button { display: inline-block; background: linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%); color: white; padding: 16px 40px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 15px; box-shadow: 0 10px 30px rgba(79,70,229,0.35); transition: transform 0.2s, box-shadow 0.2s; }
            .cta-button:hover { transform: translateY(-2px); box-shadow: 0 15px 40px rgba(79,70,229,0.45); }
            .footer { text-align: center; margin-top: 40px; padding-top: 30px; border-top: 1px solid #E2E8F0; color: #94A3B8; font-size: 13px; line-height: 1.6; }
            .meta-info { display: flex; justify-content: center; gap: 30px; margin-top: 20px; flex-wrap: wrap; }
            .meta-item { display: flex; align-items: center; gap: 8px; color: #64748B; font-size: 13px; }
            .meta-icon { color: #4F46E5; }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="container">
              <div class="header">
                <div class="logo">ASAS SUPPORT</div>
                <div class="badge urgent">Action Required</div>
                <h1>New Support Request Pending</h1>
                <p>A student is waiting for assistance. Please respond at your earliest convenience.</p>
              </div>

              <div class="request-card">
                <div class="request-header">
                  <div class="user-avatar">${userName?.charAt(0)?.toUpperCase() || 'U'}</div>
                  <div class="user-info">
                    <h3>${userName || 'Unknown User'}</h3>
                    <p>${userEmail || 'No email provided'}</p>
                  </div>
                </div>

                <div class="subject-row">
                  <span class="label">Subject:</span>
                  <span class="value" style="font-size: 15px;">${subject || 'General Inquiry'}</span>
                </div>

                ${message ? `
                <div class="message-box">
                  <div class="message-label">Initial Message</div>
                  <div class="message-content">${message}</div>
                </div>
                ` : ''}
              </div>

              <div class="cta-container">
                <a href="#" class="cta-button">View & Respond to Request</a>
              </div>

              <div class="meta-info">
                <div class="meta-item">
                  <span class="meta-icon">📋</span>
                  <span>Request ID: <strong>#${chatId?.substring(0, 8) || 'N/A'}</strong></span>
                </div>
                <div class="meta-item">
                  <span class="meta-icon">⏰</span>
                  <span>Received: <strong>${new Date().toLocaleString()}</strong></span>
                </div>
                <div class="meta-item">
                  <span class="meta-icon">⚡</span>
                  <span>Priority: <strong style="color: ${priorityColor}; text-transform: uppercase;">${priority || 'Normal'}</strong></span>
                </div>
              </div>

              <div class="footer">
                <p style="margin-bottom: 12px;"><strong>This is an automated notification from ASAS Support System.</strong></p>
                <p>Please log in to the Teacher Support Dashboard to view and respond to this request. Timely responses help maintain excellent student support.</p>
                <p style="margin-top: 20px; font-size: 12px; color: #94A3B8;">© 2026 Advanced Student Attendance System. All rights reserved.</p>
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      tags: ["support-request", "teacher-notification", priority || "normal"]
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
    const result = await response.json();

    if (response.ok) {
      lastEmailSent = Date.now();
      console.log(`Pending chat notification sent to ${uniqueTeachers.length} teachers`);
      return { success: true, message: `Notification sent to ${uniqueTeachers.length} teachers.` };
    }

    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (response.status === 429 || response.status >= 500 || result.code === 'temporary_failure')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendPendingChatNotificationToTeachers({ chatId, userName, userEmail, subject, message, priority }, retryCount + 1);
    }

    return { success: false, message: result.message || 'Failed to send teacher notifications.' };
  } catch (error) {
    console.error('Error sending pending chat notification to teachers:', error);
    if (retryCount < EMAIL_CONFIG.MAX_RETRIES && (error.name === 'AbortError' || error.name === 'TypeError')) {
      await new Promise(resolve => setTimeout(resolve, EMAIL_CONFIG.RETRY_DELAY));
      return sendPendingChatNotificationToTeachers({ chatId, userName, userEmail, subject, message, priority }, retryCount + 1);
    }
    return { success: false, message: 'Unable to send teacher notifications.' };
  }
};

/**
 * Sends a security notification to the student when a teacher views their attendance record
 */
export const sendAttendanceViewNotification = async ({ studentEmail, studentName, teacherName, viewTime }) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const emailData = {
      sender: {
        name: "Advanced Student Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{
        email: studentEmail,
        name: studentName
      }],
      subject: "Security Alert: Attendance Record Accessed",
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            .container { font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #1e293b; }
            .header { background: #6366f1; color: white; padding: 20px; border-radius: 12px 12px 0 0; text-align: center; }
            .content { border: 1px solid #e2e8f0; border-top: none; padding: 30px; border-radius: 0 0 12px 12px; line-height: 1.6; }
            .details { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 15px; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; color: #64748b; font-size: 12px; }
            .badge { display: inline-block; padding: 4px 12px; background: #e0e7ff; color: #4338ca; border-radius: 999px; font-weight: 600; font-size: 14px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2 style="margin:0">Security Notification</h2>
            </div>
            <div class="content">
              <p>Hello <strong>${studentName}</strong>,</p>
              <p>This is an automated security notification to inform you that your attendance record was recently accessed for review.</p>
              <div class="details">
                <strong>Access Details:</strong><br>
                <span style="color:#64748b">Teacher:</span> ${teacherName}<br>
                <span style="color:#64748b">Time:</span> ${viewTime}<br>
                <span style="color:#64748b">Activity:</span> Individual Record View
              </div>
              <p>We notify you whenever your personal academic records are reviewed to ensure full transparency and data security.</p>
              <p>If you have any questions regarding this access, please contact the academic office.</p>
              <div class="footer">
                © Advanced Student Attendance System<br>
                This is an automated message. Please do not reply.
              </div>
            </div>
          </div>
        </body>
        </html>
      `
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true };
    }
    return { success: false };
  } catch (error) {
    console.error('Error sending view notification:', error);
    return { success: false };
  }
};

/**
 * Sends a notification when an attendance record is modified
 */
export const sendAttendanceUpdateNotification = async ({ studentEmail, studentName, teacherName, date, oldStatus, newStatus, reason }) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const emailData = {
      sender: {
        name: "Advanced Student Attendance System",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{
        email: studentEmail,
        name: studentName
      }],
      subject: "Action Required: Attendance Record Modified",
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            .container { font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #1e293b; }
            .header { background: #f59e0b; color: white; padding: 20px; border-radius: 12px 12px 0 0; text-align: center; }
            .content { border: 1px solid #e2e8f0; border-top: none; padding: 30px; border-radius: 0 0 12px 12px; line-height: 1.6; }
            .details { background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 15px; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; color: #64748b; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2 style="margin:0">Attendance Modification</h2>
            </div>
            <div class="content">
              <p>Hello <strong>${studentName}</strong>,</p>
              <p>Please be advised that one of your attendance records has been modified by a teacher.</p>
              <div class="details">
                <strong>Modification Details:</strong><br>
                <span style="color:#64748b">Date:</span> ${date}<br>
                <span style="color:#64748b">Modified By:</span> ${teacherName}<br>
                <span style="color:#64748b">Change:</span> <span style="color:#ef4444">${oldStatus}</span> → <span style="color:#10b981">${newStatus}</span><br>
                <span style="color:#64748b">Reason:</span> ${reason || 'Not specified'}
              </div>
              <p>If you believe this change is incorrect, please reach out to the concerned teacher or the department head.</p>
              <div class="footer">
                © Advanced Student Attendance System<br>
                This is an automated security notification.
              </div>
            </div>
          </div>
        </body>
        </html>
      `
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true };
    }
    return { success: false };
  } catch (error) {
    console.error('Error sending update notification:', error);
    return { success: false };
  }
};

/**
 * Sends a professional registration closing notification to all students
 */
export const sendRegistrationClosingEmails = async (students, teacherData, durationMinutes, onProgress) => {
  const teacherName = teacherData?.profile?.name || 'Your Instructor';
  const endTime = new Date(Date.now() + durationMinutes * 60 * 1000);
  const timeStr = endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = endTime.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  
  // Calculate remaining time description
  let closingInDesc = '';
  if (durationMinutes >= 1440) {
    const days = Math.floor(durationMinutes / 1440);
    closingInDesc = `${days} day${days > 1 ? 's' : ''}`;
  } else if (durationMinutes >= 60) {
    const hours = Math.floor(durationMinutes / 60);
    closingInDesc = `${hours} hour${hours > 1 ? 's' : ''}`;
  } else {
    closingInDesc = `${durationMinutes} minute${durationMinutes > 1 ? 's' : ''}`;
  }

  const results = {
    total: students.length,
    sent: 0,
    failed: 0,
    errors: []
  };

  // We'll process students in small batches to avoid hitting rate limits too hard
  for (let i = 0; i < students.length; i++) {
    const student = students[i];
    if (!student.email) {
      if (onProgress) onProgress(i + 1, students.length);
      continue;
    }

    try {
      // Rate limiting check
      const now = Date.now();
      if (now - lastEmailSent < 300) { 
        await new Promise(resolve => setTimeout(resolve, 300 - (now - lastEmailSent)));
      }

      const emailData = {
        sender: {
          name: "Advanced Student Attendance System",
          email: "asasadvancestudentattendancesy@gmail.com"
        },
        to: [{
          email: student.email,
          name: student.name || student.fullName || student.email.split('@')[0]
        }],
        subject: `🚨 FINAL CALL: Registration Closing in ${closingInDesc}!`,
        htmlContent: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
              .container { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; color: #1e293b; background-color: #f8fafc; }
              .hero { background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: white; padding: 40px 20px; text-align: center; border-radius: 0 0 24px 24px; box-shadow: 0 10px 25px -5px rgba(79, 70, 229, 0.4); }
              .content { padding: 40px 30px; line-height: 1.7; background: white; margin: -20px 20px 20px 20px; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
              .timer-box { background: #fff1f2; border: 2px dashed #e11d48; border-radius: 12px; padding: 20px; margin: 25px 0; text-align: center; }
              .timer-text { font-size: 24px; font-weight: 800; color: #e11d48; margin: 0; }
              .details { border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 20px 0; margin: 25px 0; }
              .detail-item { margin-bottom: 10px; display: flex; align-items: center; }
              .footer { text-align: center; padding: 30px; color: #64748b; font-size: 13px; }
              .btn { display: inline-block; background: #4f46e5; color: white !important; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 700; margin-top: 20px; box-shadow: 0 4px 6px rgba(79, 70, 229, 0.3); }
              .contest-badge { display: inline-block; background: #fef3c7; color: #92400e; padding: 4px 12px; border-radius: 999px; font-weight: 600; font-size: 12px; margin-bottom: 15px; text-transform: uppercase; letter-spacing: 0.05em; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="hero">
                <div class="contest-badge">Limited Time Opportunity</div>
                <h1 style="margin:0; font-size: 28px; letter-spacing: -0.025em;">Registration Deadline Approaching!</h1>
              </div>
              <div class="content">
                <p>Hello <strong>${student.name || student.fullName || 'Student'}</strong>,</p>
                <p>This is a critical update regarding the <strong>Advanced Student Attendance System</strong> registration. Your instructor, <strong>${teacherName}</strong>, has scheduled the registration window to close shortly.</p>
                
                <div class="timer-box">
                  <p style="margin-bottom: 5px; color: #9f1239; font-weight: 600; font-size: 14px;">WINDOW CLOSING IN</p>
                  <p class="timer-text">${closingInDesc.toUpperCase()}</p>
                </div>

                <p>Registration for the current academic session is reaching its final stage. To ensure your attendance is tracked accurately and you have access to all system features (Biometric Auth, Voice Recognition, and Real-time Analytics), you must complete your profile immediately.</p>
                
                <div class="details">
                  <div class="detail-item"><strong>📌 Deadline:</strong>&nbsp; ${timeStr} on ${dateStr}</div>
                  <div class="detail-item"><strong>👤 Authorized By:</strong>&nbsp; ${teacherName}</div>
                  <div class="detail-item"><strong>🔒 Status:</strong>&nbsp; Closing Soon</div>
                </div>

                <p style="background: #f0f9ff; padding: 15px; border-radius: 8px; border-left: 4px solid #0ea5e9; font-style: italic;">
                  "The registration process is designed to be seamless, but once the window closes, manual enrollment will require administrative intervention. Don't miss this opportunity to secure your digital presence in the classroom."
                </p>

                <div style="text-align: center;">
                  <a href="${APP_URL}" class="btn">Complete Registration Now</a>
                </div>

                <p style="margin-top: 30px; font-size: 14px; color: #475569;">
                  If you have already completed your registration, please ignore this message. For any technical issues, reach out to ${teacherName} or the system administrator immediately.
                </p>
              </div>
              <div class="footer">
                © Advanced Student Attendance System<br>
                Automated Institutional Notification • Secure Academic Service
              </div>
            </div>
          </body>
          </html>
        `
      };

      const response = await fetch(BREVO_API_URL, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'api-key': BREVO_API_KEY,
          'content-type': 'application/json'
        },
        body: JSON.stringify(emailData)
      });

      if (response.ok) {
        lastEmailSent = Date.now();
        results.sent++;
      } else {
        results.failed++;
      }
    } catch {
      results.failed++;
    }

    if (onProgress) onProgress(i + 1, students.length);
  }

  return results;
};

/**
 * Send an elaborate email to the student when a grievance is resolved
 * @param {Object} student - Student object with email and name
 * @param {Object} dispute - The dispute that was resolved
 * @param {string} teacherName - The teacher who resolved it
 * @returns {Promise<Object>} Result of the operation
 */
export const sendGrievanceResolvedEmail = async (student, dispute, teacherName) => {
  try {
    const now = Date.now();
    if (now - lastEmailSent < EMAIL_CONFIG.RATE_LIMIT_DELAY) {
      const waitTime = EMAIL_CONFIG.RATE_LIMIT_DELAY - (now - lastEmailSent);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const emailData = {
      sender: {
        name: "ASAS Grievance Redressal",
        email: "asasadvancestudentattendancesy@gmail.com"
      },
      to: [{
        email: student.email,
        name: student.name || student.fullName || String(student.email || '').split('@')[0]
      }],
      subject: `Grievance Resolved: ${dispute.periodSubject || 'Attendance'} - Attendance System`,
      htmlContent: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background-color: #f4f7f6; }
            .container { max-width: 600px; margin: 20px auto; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.1); border: 1px solid #e5e7eb; }
            .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #fff; padding: 40px 30px; text-align: center; }
            .header h1 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.025em; }
            .content { padding: 40px 35px; }
            .content h2 { color: #065f46; margin-top: 0; font-size: 22px; font-weight: 700; }
            .info-box { background: #f0fdf4; border: 1px solid #bcf0da; border-left: 5px solid #10b981; padding: 25px; margin: 25px 0; border-radius: 8px; }
            .info-item { margin-bottom: 12px; display: flex; align-items: baseline; }
            .info-label { font-weight: 700; color: #065f46; width: 100px; flex-shrink: 0; }
            .footer { background: #f9fafb; padding: 30px; text-align: center; font-size: 13px; color: #6b7280; border-top: 1px solid #e5e7eb; }
            .status-badge { display: inline-block; background: #d1fae5; color: #065f46; padding: 6px 16px; border-radius: 9999px; font-weight: 700; font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; }
            .btn { display: inline-block; background: #10b981; color: white !important; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 700; margin-top: 20px; box-shadow: 0 4px 6px rgba(16, 185, 129, 0.2); }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Grievance Redressal System</h1>
            </div>
            <div class="content">
              <h2>Resolution Confirmation</h2>
              <p>Hi <strong>${student.name || student.fullName || 'Student'}</strong>,</p>
              <p>We are pleased to inform you that your attendance grievance has been successfully reviewed and resolved.</p>
              
              <div class="info-box">
                <div class="info-item">
                  <span class="info-label">Status:</span>
                  <span class="status-badge">RESOLVED</span>
                </div>
                <div class="info-item">
                  <span class="info-label">Subject:</span>
                  <span>${dispute.periodSubject || 'N/A'}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">Date:</span>
                  <span>${dispute.periodDate ? new Date(dispute.periodDate).toLocaleDateString() : 'N/A'}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">Resolved By:</span>
                  <span>${teacherName}</span>
                </div>
              </div>
              
              <p><strong>Action Taken:</strong> Your attendance record for this session has been corrected to <strong>PRESENT</strong>. Your overall attendance percentage has been updated automatically in the system.</p>
              
              <p>You can now verify these changes in your student dashboard. If you have any further questions, please feel free to communicate via the Message Centre.</p>
              
              <div style="text-align: center;">
                <a href="${APP_URL}" class="btn">View Updated Attendance</a>
              </div>
            </div>
            <div class="footer">
              © Advanced Student Attendance System • Secure Academic Portal<br>
              This is an automated notification. Please do not reply directly to this email.
            </div>
          </div>
        </body>
        </html>
      `
    };

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    if (response.ok) {
      lastEmailSent = Date.now();
      return { success: true };
    }
    const errorData = await response.json();
    console.error('Brevo API Error:', errorData);
    return { success: false, message: errorData.message || 'Failed to send email' };
  } catch (error) {
    console.error('Error sending grievance resolution email:', error);
    return { success: false, error: error.message };
  }
};
