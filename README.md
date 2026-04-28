# ASAS - Advanced Student Attendance System

A comprehensive, enterprise-grade attendance management system with advanced biometric authentication, real-time monitoring, and multi-platform support. This project consists of three interconnected applications designed to revolutionize attendance tracking in educational institutions.

## 🆕 What's New (February 2026)

### Major Updates
- **AI Search Component** - New intelligent search with natural language processing and smart recommendations
- **Mentor Assignment System** - Complete student-mentor relationship management with Excel import/export, session scheduling, and performance tracking
- **Enhanced Email Templates** - Improved Brevo API integration with 8+ new email templates for mentorship and grievance workflows
- **Advanced Evidence Collection** - Enhanced evidence recording service with additional data points for dispute resolution
- **Groq API Upgrades** - Improved AI analysis with forensic dispute analysis, feedback analysis, and smart navigation

### Key Features Added
- ✨ **AI Search** - Natural language search with contextual recommendations
- 🤝 **Mentor Assignment** - Excel-based mentor-student matching, session scheduling, and performance tracking
- 📧 **Enhanced Emails** - Automated mentorship and grievance email notifications
- 🔍 **Forensic Analysis** - Advanced AI-driven dispute resolution
- 📊 **Performance Tracking** - Student performance analytics for mentors
- 🎯 **Smart Navigation** - AI-powered tab recommendations

### Improvements
- **Faster Session Updates** - Reduced update interval from 10 seconds to 60 seconds for better performance
- **Enhanced Security** - Improved device fingerprinting and evidence collection
- **Better UI/UX** - New custom scrollbar, enhanced modal designs, and improved mobile responsiveness
- **Performance Optimization** - Reduced API calls and improved data caching

## 🌟 Project Overview

ASAS is a complete ecosystem for managing student attendance with cutting-edge security features and seamless user experience. The system includes:

1. **Main Application (my-app)** - Student attendance management with biometric authentication
2. **Teacher Authentication App (teacher-auth-app)** - Standalone teacher authentication portal
3. **Mobile Plugin** - React Native mobile companion app for presence monitoring

---

## 📁 Project Structure

```
├── src/                          # Main application source code
│   ├── components/              # 60+ React components (Dashboard, MessageCentre, etc.)
│   ├── AttendanceApp.jsx        # Main app container
│   ├── TeacherDashboard.jsx     # Teacher administration portal
│   ├── SchedulePlayground.jsx   # Interactive schedule management
│   ├── groqService.js           # AI analysis and chat services (Groq API)
│   ├── webrtcService.js         # Peer-to-peer data transfer service
│   ├── disputeService.js        # Attendance grievance management
│   ├── palmRecognitionService.js # Biometric palm recognition
│   ├── bluetoothBeacon.js       # Proximity verification service
│   └── [authentication services, utilities, and more]
├── teacher-auth-app/            # Standalone teacher authentication system
│   ├── index.html              # Single-page application (10,011 lines)
│   ├── palmRecognition.js      # Palm biometric authentication
│   └── server.js               # Express server for API endpoints
├── mobile-plugin/              # React Native mobile app
│   ├── android/                # Android native code
│   ├── ios/                    # iOS native code
│   └── app.json                # Expo configuration
├── public/                     # Static assets
├── dist/                       # Production build output
└── .firebase/                  # Firebase deployment cache
```

---

## 🚀 Features

### Core Attendance Management

- ✅ Real-time attendance tracking with live updates
- 📊 Comprehensive analytics and reporting
- 📅 Schedule management with **Clash Detection & Resolution**
- 🎯 Attendance session management with conflict detection
- 📈 Student performance metrics and **Semester Progression Tracking**
- 🔔 Automated notifications and alerts
- 📱 Multi-device support (Web, iOS, Android)

### 🤖 AI-Powered Features (Groq API)

- 🔍 **Forensic Dispute Analysis** - AI-driven forensic analysis of attendance grievances
- 💬 **AI Support Assistant** - 24/7 intelligent chat support for students and teachers
- 🧭 **Smart Navigation** - Natural language search to find any feature or page
- 📝 **AI Feedback Analysis** - Automated thematic and sentiment analysis of student feedback
- ✍️ **Intelligent Content Generation** - AI-suggested messages and form descriptions
- 🔎 **AI Search** - Advanced search with natural language processing and smart recommendations (new)

### 📡 Real-time & P2P Features

- 🌐 **WebRTC P2P Data Channels** - Secure, peer-to-peer file and data transfer
- ⚡ **Real-time Sync** - Firebase-powered instant data updates across all devices
- 📨 **Message Centre** - Centralized messaging hub with swipe-to-delete functionality
- 🔵 **Bluetooth Connectivity** - Advanced P2P connection services for proximity verification

### Advanced Biometric Authentication

#### Student Authentication
- 👤 **Face Recognition** - AI-powered facial recognition with liveness detection
- 🖐️ **Palm Recognition** - **NEW** MediaPipe-powered palm biometrics now in main app
- 🖐️ **Fingerprint Scanning** - WebAuthn-based fingerprint authentication
- 🎤 **Voice Authentication** - Voice biometric verification
- 📍 **Location Verification** - GPS-based location tracking
- 📲 **NFC Card Authentication** - Contactless card-based login
- 🔵 **Bluetooth Beacon** - Proximity-based room verification
- 🔐 **Device Fingerprinting** - Unique device identification

#### Teacher Authentication
- 🖐️ **Palm Recognition** - MediaPipe-powered palm biometric authentication
- 👤 **Face Recognition** - Advanced facial verification
- 🖐️ **Fingerprint Authentication** - Multi-device fingerprint support
- 📲 **Mobile Fingerprint Verification** - Remote authentication via mobile device
- 🔐 **Two-Factor Authentication (2FA)** - TOTP-based 2FA with backup codes
- 📧 **OTP Verification** - Email-based one-time password
- 📲 **NFC Card Login** - Quick NFC-based authentication
- 🔒 **Session Management** - Secure session handling with conflict detection

### Security Features
- 🛡️ **Rate Limiting** - Protection against brute force attacks
- 🔒 **Session Timeout** - Automatic logout after inactivity
- 🚨 **Suspicious Activity Detection** - Real-time security monitoring
- 📧 **Email Notifications** - Login alerts and security notifications
- 🔐 **Password Strength Validation** - Enforced strong password policies
- 🤖 **reCAPTCHA Integration** - Bot protection
- 🔑 **Backup Codes** - Emergency access codes for 2FA
- 📱 **Device Registration** - Trusted device management


### Teacher Dashboard Features
- 👥 **Student Management** - Add, edit, archive, and manage student profiles
- 📊 **Real-time Analytics** - Live attendance statistics and trends
- ⚖️ **AI Dispute Resolver** - Forensic analysis of attendance grievances
- 📡 **WebRTC File Sharing** - Direct P2P file sharing with students
- 🎯 **Attendance Sessions** - Start/stop attendance tracking for classes
- 📅 **Class Schedule Management** - View and manage daily classes
- 🔍 **Advanced Search & Filters** - Find students by multiple criteria
- 👥 **Group Management** - Organize students into groups
- 📧 **Bulk Email Notifications** - Send messages to students
- 🎫 **Student Pass Management** - Approve/deny leave requests
- 📝 **Grievance Redressal** - Handle student complaints and issues with AI help
- 🎓 **Elective Assignment** - Manage elective course assignments
- 📱 **QR Code Scanner** - Event attendance via QR codes
- 🔐 **Security Controls** - Manage student authentication settings
- 📊 **Attendance Reports** - Generate and export attendance data
- 🎯 **Forgotten Attendance** - Retroactive attendance marking
- 🚨 **Unfortunate Event Reporting** - Emergency incident reporting
- 💬 **Support Dashboard** - Real-time teacher support system
- 🤝 **Mentor Assignment** - Manage student-mentor relationships with Excel import/export, session scheduling, and performance tracking (new)

### Student Dashboard Features
- 📊 **Personal Analytics** - View attendance statistics and trends
- ⚖️ **Attendance Disputes** - Submit and track grievances with real-time chat
- 🤖 **AI Chat Support** - Intelligent assistant for instant help
- 📅 **Class Schedule** - View daily and weekly timetables
- 🎫 **Pass Requests** - Request leaves and permissions
- 📝 **Grievance Submission** - Submit complaints and feedback
- 📚 **Elective Management** - View and manage elective courses
- 🔔 **Notifications** - Receive important announcements
- 📄 **Document Management** - Upload and manage documents via P2P
- 🔐 **Personal Safe** - Secure document storage
- 💬 **Customer Support** - Chat with support team
- 🌐 **Multi-language Support** - Interface in multiple languages

### Communication & Notifications
- 📧 **Email Integration** - Brevo API for transactional emails
- 📨 **OTP Delivery** - Secure one-time password delivery
- 🔔 **Push Notifications** - Real-time alerts and updates
- 💬 **In-app Messaging** - Teacher-student communication
- 📢 **Public Announcements** - System-wide notifications
- 🎯 **Targeted Messages** - Device-specific notifications
- 🤝 **Mentorship Emails** - Automated notifications for mentor allocation, session scheduling, project updates, and messages (new)
- ⚖️ **Grievance Emails** - Enhanced email notifications for grievance submission, updates, and resolution (new)


### Advanced Features
- 🎮 **Attendance Arcade Dashboard** - Gamified attendance visualization
- 🗺️ **3D Map Visualization** - Three.js-powered 3D campus maps
- 📊 **Recharts Analytics** - Beautiful data visualizations
- 🔄 **Real-time Sync** - Firebase real-time database integration
- 📱 **Tap to Attend** - Quick attendance marking
- 🎯 **Schedule Playground** - Interactive schedule builder
- 📸 **Face Attendance Scanner** - Bulk face recognition scanning
- 🔍 **Discrepancy Resolver** - Automatic attendance conflict resolution
- 📈 **Semester Progression** - Track academic progress
- 🎨 **Framer Motion Animations** - Smooth, modern UI animations
- 🌍 **Internationalization** - Multi-language support (i18next)
- 📱 **Responsive Design** - Works on all screen sizes
- 🎨 **Tailwind CSS** - Modern, utility-first styling
- 🔐 **WebAuthn Support** - Modern biometric authentication

---

## 🛠️ Technology Stack

### Frontend
- **React** 19.2.0 - Modern UI framework
- **React Router DOM** 7.9.6 - Client-side routing
- **Vite** 7.2.4 - Lightning-fast build tool
- **Tailwind CSS** 3.4.18 - Utility-first CSS framework
- **Framer Motion** 12.23.25 - Animation library
- **Lucide React** 0.555.0 - Beautiful icon library

### Backend & Services
- **Firebase** 12.6.0
  - Authentication - User management
  - Realtime Database - Live data sync
  - Storage - File uploads
  - Hosting - Static site hosting
- **Groq API** - Llama 3.3 70B for AI forensic analysis, chat, feedback analysis, and smart navigation
- **WebRTC** - P2P data channels for secure file transfer
- **Express.js** 4.18.2 - Teacher auth app server
- **Brevo API** - Transactional email service with enhanced templates for mentorship and grievances

### Biometric & Security
- **face-api.js** 0.22.2 - Face recognition
- **MediaPipe** 0.10.9 - Palm recognition (Main App & Teacher App)
- **WebAuthn** - Fingerprint authentication
- **OTPAuth** 9.4.1 - TOTP 2FA implementation
- **crypto-js** 4.2.0 - Cryptographic utilities
- **React Google reCAPTCHA** 3.1.0 - Bot protection

### Data Visualization & Maps
- **Recharts** 3.5.1 - Chart library
- **Leaflet** 1.9.4 - Interactive maps
- **React Leaflet** 5.0.0 - React wrapper for Leaflet
- **Three.js** 0.182.0 - 3D graphics
- **three-pathfinding** 1.3.0 - 3D navigation


### Utilities & Tools
- **XLSX** 0.18.5 - Excel file handling
- **html2pdf.js** 0.10.1 - PDF generation
- **html5-qrcode** 2.3.8 - QR code scanning
- **qrcode** 1.5.4 - QR code generation
- **i18next** 25.6.3 - Internationalization
- **emailjs-com** 3.2.0 - Email service

### Mobile (React Native)
- **Expo** - React Native framework
- **React Native** - Mobile app development
- **Android SDK** - Android native features
- **iOS SDK** - iOS native features

### Development Tools
- **ESLint** 9.39.1 - Code linting
- **PostCSS** 8.5.6 - CSS processing
- **Autoprefixer** 10.4.22 - CSS vendor prefixing

---

## 📋 Prerequisites

### For Main Application (my-app)
- Node.js 18+ or 20+ (LTS recommended)
- npm or yarn package manager
- Modern web browser (Chrome 90+, Firefox 88+, Safari 15+, Edge 90+)
- Firebase account with project setup
- Brevo account for email services (optional)
- Google reCAPTCHA keys (optional)

### For Teacher Auth App
- Node.js 14+ or higher
- npm or yarn
- Firebase account
- Brevo API key for email notifications
- Modern web browser with MediaPipe support

### For Mobile Plugin
- Node.js 18+
- Expo CLI
- Android Studio (for Android development)
- Xcode (for iOS development, macOS only)
- EAS CLI (for building)

---

## 🔧 Installation & Setup

### 1. Main Application (my-app)

#### Clone the Repository
```bash
git clone <repository-url>
cd <project-directory>
```

#### Install Dependencies
```bash
npm install
```


#### Configure Environment Variables
Create a `.env` file in the root directory:

```env
# Firebase Configuration
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id

# Brevo Email Service (Optional)
VITE_BREVO_API_KEY=your_brevo_api_key

# Google reCAPTCHA (Optional)
VITE_RECAPTCHA_SITE_KEY=your_recaptcha_site_key

# EmailJS (Optional)
VITE_EMAILJS_SERVICE_ID=your_service_id
VITE_EMAILJS_TEMPLATE_ID=your_template_id
VITE_EMAILJS_PUBLIC_KEY=your_public_key
```

#### Update Firebase Configuration
Edit `src/firebaseConfig.js` with your Firebase credentials:

```javascript
const firebaseConfig = {
  apiKey: "your-api-key",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "your-sender-id",
  appId: "your-app-id",
  measurementId: "your-measurement-id"
};
```

#### Run Development Server
```bash
npm run dev
```
The app will be available at `http://localhost:5173`

#### Build for Production
```bash
npm run build
```

#### Preview Production Build
```bash
npm run preview
```

#### Deploy to Firebase
```bash
# Install Firebase CLI (if not already installed)
npm install -g firebase-tools

# Login to Firebase
firebase login

# Initialize Firebase (first time only)
firebase init

# Deploy
firebase deploy
```

---

### 2. Teacher Authentication App (teacher-auth-app)

#### Navigate to Directory
```bash
cd teacher-auth-app
```

#### Install Dependencies
```bash
npm install
```


#### Configure Environment Variables
Create a `.env` file in the `teacher-auth-app` directory:

```env
BREVO_API_KEY=your_brevo_api_key
PORT=3000
```

#### Update Firebase Configuration
Edit the `firebaseConfig` object in `index.html` (around line 150):

```javascript
const firebaseConfig = {
  apiKey: "your-api-key",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "your-sender-id",
  appId: "your-app-id",
  measurementId: "your-measurement-id"
};
```

#### Run Development Server
```bash
npm run dev
# or
npm start
```
The app will be available at `http://localhost:3000`

#### Deploy to Firebase
```bash
firebase deploy
```

#### Demo Account
The teacher auth app includes a demo account:
- **Email**: teacher@demo.com
- **Password**: demo123

To create the demo account, click the "🏗️ Create Demo Account" button on the login page.

---

### 3. Mobile Plugin (React Native)

#### Navigate to Directory
```bash
cd mobile-plugin
```

#### Install Dependencies
```bash
npm install
```

#### Configure Firebase
1. Download `google-services.json` from Firebase Console (Android)
2. Place it in `mobile-plugin/android/app/`
3. Download `GoogleService-Info.plist` from Firebase Console (iOS)
4. Place it in `mobile-plugin/ios/`

#### Run on Android
```bash
npx expo run:android
```

#### Run on iOS (macOS only)
```bash
npx expo run:ios
```

#### Build for Production
```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo
eas login

# Build for Android
eas build --platform android

# Build for iOS
eas build --platform ios
```

---

## 🔥 Firebase Setup

### 1. Create Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project"
3. Follow the setup wizard

### 2. Enable Authentication
1. Go to Authentication → Sign-in method
2. Enable **Email/Password**
3. Enable **Google** (optional)

### 3. Setup Realtime Database
1. Go to Realtime Database
2. Click "Create Database"
3. Start in **test mode** (update rules later)
4. Copy the database URL

### 4. Configure Security Rules


#### Realtime Database Rules
```json
{
  "rules": {
    "users": {
      "$uid": {
        ".read": "$uid === auth.uid || root.child('teachers').child(auth.uid).exists()",
        ".write": "$uid === auth.uid || root.child('teachers').child(auth.uid).exists()"
      }
    },
    "teachers": {
      "$uid": {
        ".read": "$uid === auth.uid",
        ".write": "$uid === auth.uid"
      }
    },
    "attendance": {
      ".read": "auth != null",
      ".write": "root.child('teachers').child(auth.uid).exists()"
    },
    "students": {
      ".read": "auth != null",
      ".write": "root.child('teachers').child(auth.uid).exists()"
    },
    "archivedStudents": {
      ".read": "root.child('teachers').child(auth.uid).exists()",
      ".write": "root.child('teachers').child(auth.uid).exists()"
    },
    "publicNotifications": {
      ".read": true,
      ".write": "root.child('teachers').child(auth.uid).exists()"
    },
    "support": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "settings": {
      ".read": true,
      ".write": "root.child('teachers').child(auth.uid).exists()"
    }
  }
}
```

### 5. Enable Storage
1. Go to Storage
2. Click "Get Started"
3. Configure security rules for file uploads

### 6. Setup Hosting (Optional)
```bash
firebase init hosting
# Select your Firebase project
# Set public directory to: dist
# Configure as single-page app: Yes
# Set up automatic builds: No
```

---

## 📧 Email Service Setup (Brevo)

### 1. Create Brevo Account
1. Go to [Brevo](https://www.brevo.com/)
2. Sign up for a free account
3. Verify your email

### 2. Get API Key
1. Go to Settings → SMTP & API
2. Create a new API key
3. Copy the key

### 3. Configure Sender Email
1. Go to Senders & IP
2. Add and verify your sender email
3. Use this email in the application

### 4. Update Configuration
Add the Brevo API key to your `.env` file and update the sender email in email service files.

---

## 🤖 reCAPTCHA Setup (Optional)

### 1. Get reCAPTCHA Keys
1. Go to [Google reCAPTCHA](https://www.google.com/recaptcha/admin)
2. Register a new site
3. Choose reCAPTCHA v2 (Checkbox)
4. Add your domains
5. Copy Site Key and Secret Key

### 2. Configure Application
Add the site key to your `.env` file:
```env
VITE_RECAPTCHA_SITE_KEY=your_site_key
```

Update `src/captchaService.js` with your site key.

---

## 🎯 Usage Guide

### For Students

#### Registration
1. Navigate to the registration page
2. Fill in personal details (name, email, phone, enrollment number, etc.)
3. Verify email with OTP
4. Complete CAPTCHA verification
5. Set up biometric authentication:
   - Face recognition (capture face photo)
   - Fingerprint (if device supports)
   - Voice authentication (optional)
6. Generate and save device ID
7. Complete registration

#### Login
1. Enter email and password
2. Complete security checks:
   - Device verification
   - Location verification (if enabled)
   - Biometric verification (face/fingerprint/voice)
   - Bluetooth proximity (if enabled)
3. Access student dashboard

#### Dashboard Features
- View attendance statistics
- Check class schedule
- Request passes/leaves
- Submit grievances
- Manage electives
- View notifications
- Upload documents


### For Teachers

#### Registration/Login (Teacher Auth App)
1. Navigate to teacher authentication portal
2. Login with credentials or use demo account
3. Complete multi-factor authentication:
   - Device verification
   - OTP verification (email)
   - Fingerprint/Palm/Face recognition
   - NFC card (if registered)
   - TOTP 2FA (if enabled)
4. Access teacher dashboard

#### Dashboard Operations

**Student Management**
- Add new students manually or via bulk import
- Edit student profiles
- Archive/restore students
- View all students with advanced filters
- Manage student security settings

**Attendance Management**
- Start attendance session for a class
- Mark attendance manually or via:
  - Face recognition scanner
  - QR code scanning
  - Tap to attend
  - Bluetooth proximity
- View real-time attendance statistics
- Handle forgotten attendance
- Resolve attendance discrepancies

**Communication**
- Send bulk emails to students
- Create targeted notifications
- Manage student pass requests
- Handle grievances and feedback

**Analytics & Reports**
- View attendance trends
- Generate reports
- Export data to Excel
- Monitor low attendance students

**Advanced Features**
- Manage class schedules
- Assign electives
- Configure room Bluetooth devices
- Set up location requirements
- Manage unfortunate event reports
- Access support dashboard

---

## 🔐 Security Features Explained

### Multi-Factor Authentication (MFA)
The system implements multiple layers of authentication:

1. **Knowledge Factor** - Password
2. **Possession Factor** - Device ID, NFC card, TOTP authenticator
3. **Inherence Factor** - Biometrics (face, fingerprint, voice, palm)
4. **Location Factor** - GPS coordinates
5. **Proximity Factor** - Bluetooth beacons

### Rate Limiting
Protects against brute force attacks:
- Login attempts: 5 per 15 minutes
- OTP requests: 3 per hour
- OTP verification: 5 per 15 minutes
- API calls: 100 per minute

### Session Management
- Automatic logout after 30 minutes of inactivity
- Session conflict detection (prevents simultaneous logins)
- Secure session tokens
- Activity tracking

### Data Protection
- Encrypted password storage (Firebase Auth)
- Secure biometric data handling
- Device fingerprinting for identification
- HTTPS-only communication

---

## 🎨 UI/UX Features

### Modern Design
- Glassmorphism effects
- Smooth animations with Framer Motion
- Responsive design for all screen sizes
- Dark mode support (planned)
- Accessibility features

### Internationalization
Supports multiple languages:
- English
- Hindi
- Bengali
- Spanish
- French
- German
- And more...

### Animations
- Slide-in transitions
- Pulse effects
- Scanner animations
- Success/error feedback
- Loading states
- Confetti celebrations

---

## 📱 Mobile Plugin Features

### Background Services
- Location tracking
- Bluetooth beacon monitoring
- Push notifications
- Background sync

### Native Features
- Camera access for face recognition
- Fingerprint sensor integration
- NFC reader support
- GPS location services
- Bluetooth connectivity

### Permissions Required
- Camera
- Location (foreground and background)
- Bluetooth
- Storage
- Notifications

---

## 🐛 Troubleshooting

### Common Issues

#### Firebase Connection Error
**Problem**: Cannot connect to Firebase
**Solution**:
- Verify Firebase configuration in `firebaseConfig.js`
- Check if Firebase project is active
- Ensure Realtime Database is enabled
- Check network connectivity

#### Face Recognition Not Working
**Problem**: Face detection fails
**Solution**:
- Ensure camera permissions are granted
- Check if face-api.js models are loaded
- Verify good lighting conditions
- Clear browser cache
- Try a different browser (Chrome recommended)

#### Fingerprint Authentication Fails
**Problem**: Fingerprint not recognized
**Solution**:
- Ensure device supports WebAuthn
- Check if fingerprint is registered on device
- Try re-registering fingerprint in app
- Use HTTPS (required for WebAuthn)

#### MediaPipe/Palm Recognition Issues
**Problem**: Palm recognition not loading
**Solution**:
- Check internet connection (MediaPipe loads from CDN)
- Try Chrome browser (best support)
- Clear browser cache
- Check console for CDN loading errors
- See `teacher-auth-app/MEDIAPIPE_SETUP.md` for details

#### Email Not Sending
**Problem**: OTP or notifications not received
**Solution**:
- Verify Brevo API key is correct
- Check sender email is verified in Brevo
- Check spam/junk folder
- Verify email service quota
- Check browser console for errors

#### Location Verification Fails
**Problem**: Location check fails
**Solution**:
- Grant location permissions
- Enable GPS on device
- Check if location services are enabled in browser
- Verify location coordinates are set correctly

#### Bluetooth Beacon Not Detected
**Problem**: Cannot detect Bluetooth devices
**Solution**:
- Enable Bluetooth on device
- Grant Bluetooth permissions
- Ensure beacon is powered on and in range
- Use HTTPS (required for Web Bluetooth)
- Check browser compatibility

#### Build Errors
**Problem**: npm install or build fails
**Solution**:
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm cache clean --force
npm install

# If still failing, try
npm install --legacy-peer-deps
```

#### Mobile App Won't Build
**Problem**: Expo build fails
**Solution**:
- Update Expo CLI: `npm install -g expo-cli@latest`
- Clear Expo cache: `expo start -c`
- Check `google-services.json` is in correct location
- Verify EAS configuration in `eas.json`

---

## 📊 Database Schema

### Users Collection
```javascript
users/{userId} = {
  profile: {
    fullName: string,
    email: string,
    phone: string,
    enrollmentNo: string,
    rollNo: string,
    department: string,
    section: string,
    course: string,
    yearOfStudy: string,
    yearSemester: string,
    address: string,
    parentName: string,
    parentPhone: string,
    avatar: string
  },
  biometrics: {
    faceDescriptor: array,
    faceImage: string,
    fingerprintCredential: object,
    voiceData: object,
    nfcCardId: string
  },
  deviceId: string,
  securitySettings: {
    allowPasswordBypass: boolean,
    allowDeviceBypass: boolean,
    allowLocationBypass: boolean,
    allowFaceBypass: boolean,
    allowFingerprintBypass: boolean,
    allowVoiceBypass: boolean,
    allowBiometricBypass: boolean,
    allowBluetoothBypass: boolean,
    bleBypassAllRooms: boolean,
    bleBypassRooms: object
  },
  createdAt: timestamp,
  updatedAt: timestamp
}
```


### Teachers Collection
```javascript
teachers/{teacherId} = {
  profile: {
    name: string,
    email: string,
    shortCode: string,
    department: string,
    contactNumber: string,
    avatar: string
  },
  deviceId: string,
  roomBluetoothDevices: {
    [roomName]: {
      name: string,
      id: string,
      updatedAt: timestamp
    }
  },
  settings: {
    tapToAttendEnabled: boolean,
    portraitWarningEnabled: boolean,
    twoFactorEnabled: boolean,
    totpSecret: string,
    backupCodes: array
  },
  nfcCardId: string,
  createdAt: timestamp,
  updatedAt: timestamp
}
```

### Attendance Collection
```javascript
attendance/{userId}/{date}/{sessionId} = {
  status: "present" | "absent",
  timestamp: timestamp,
  location: {
    lat: number,
    lng: number
  },
  method: "manual" | "face" | "fingerprint" | "qr" | "tap" | "bluetooth",
  markedBy: teacherId,
  sessionInfo: {
    subject: string,
    room: string,
    startTime: string,
    endTime: string
  }
}
```

### Active Attendance Sessions
```javascript
activeAttendanceSessions/{teacherId}/{sessionId} = {
  subject: string,
  room: string,
  startTime: timestamp,
  endTime: timestamp,
  isActive: boolean,
  studentsPresent: array,
  totalStudents: number
}
```

---

## 🚀 Deployment

### Deploy Main App to Firebase Hosting

```bash
# Build the app
npm run build

# Deploy to Firebase
firebase deploy --only hosting
```

### Deploy Teacher Auth App

```bash
cd teacher-auth-app

# Deploy to Firebase
firebase deploy --only hosting

# Or deploy to Netlify
# 1. Connect GitHub repo to Netlify
# 2. Set build command: npm run build
# 3. Set publish directory: .
# 4. Deploy
```

### Deploy Mobile App

#### Android (Google Play Store)
```bash
# Build production APK/AAB
eas build --platform android --profile production

# Submit to Play Store
eas submit --platform android
```

#### iOS (App Store)
```bash
# Build production IPA
eas build --platform ios --profile production

# Submit to App Store
eas submit --platform ios
```

---

## 🧪 Testing

### Manual Testing Checklist

#### Student Flow
- [ ] Registration with all biometrics
- [ ] Email OTP verification
- [ ] Login with password
- [ ] Face recognition verification
- [ ] Fingerprint verification
- [ ] Location verification
- [ ] Bluetooth proximity check
- [ ] Dashboard access
- [ ] Attendance marking
- [ ] Pass request submission
- [ ] Grievance submission

#### Teacher Flow
- [ ] Teacher login with MFA
- [ ] Device verification
- [ ] OTP verification
- [ ] Biometric verification
- [ ] Dashboard access
- [ ] Student management
- [ ] Attendance session start/stop
- [ ] Manual attendance marking
- [ ] Face scanner usage
- [ ] QR code scanning
- [ ] Report generation
- [ ] Email notifications

### Automated Testing
```bash
# Run linter
npm run lint

# Run tests (if configured)
npm test
```

---

## 📈 Performance Optimization

### Implemented Optimizations
- Code splitting with React.lazy
- Image optimization
- Lazy loading of components
- Memoization with useMemo and useCallback
- Debounced search inputs
- Efficient Firebase queries
- Real-time data caching
- Service worker for offline support (planned)

### Best Practices
- Use production build for deployment
- Enable Firebase caching
- Optimize images before upload
- Minimize bundle size
- Use CDN for static assets
- Enable compression on server

---

## 🔄 Updates & Maintenance

### Regular Maintenance Tasks
1. Update dependencies regularly
   ```bash
   npm update
   npm audit fix
   ```

2. Monitor Firebase usage and quotas
3. Review and update security rules
4. Check email service quota (Brevo)
5. Backup database regularly
6. Monitor error logs
7. Update biometric models if needed

### Version Control
- Use semantic versioning (MAJOR.MINOR.PATCH)
- Tag releases in Git
- Maintain changelog
- Document breaking changes

---

## 🤝 Contributing

### Development Workflow
1. Fork the repository
2. Create a feature branch
   ```bash
   git checkout -b feature/your-feature-name
   ```
3. Make your changes
4. Test thoroughly
5. Commit with descriptive messages
   ```bash
   git commit -m "feat: add new feature"
   ```
6. Push to your fork
   ```bash
   git push origin feature/your-feature-name
   ```
7. Create a Pull Request

### Code Style Guidelines
- Follow ESLint configuration
- Use meaningful variable names
- Add comments for complex logic
- Keep functions small and focused
- Write reusable components
- Follow React best practices

### Commit Message Convention
- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation changes
- `style:` Code style changes (formatting)
- `refactor:` Code refactoring
- `test:` Adding tests
- `chore:` Maintenance tasks

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

## 🆘 Support

### Documentation
- Main App: See inline code comments
- Teacher Auth: `teacher-auth-app/README.md`
- MediaPipe Setup: `teacher-auth-app/MEDIAPIPE_SETUP.md`
- Critical Features: `teacher-auth-app/CRITICAL_FEATURES_IMPLEMENTATION.md`

### Getting Help
- Check troubleshooting section above
- Review Firebase documentation
- Check browser console for errors
- Review network tab for API issues
- Contact support team

### Reporting Issues
When reporting issues, include:
- Browser/device information
- Steps to reproduce
- Expected vs actual behavior
- Screenshots/error messages
- Console logs

---

## 🎯 Roadmap

### Planned Features
- [ ] Dark mode support
- [ ] Offline mode with sync
- [ ] Advanced analytics dashboard
- [ ] Machine learning attendance predictions
- [ ] Integration with LMS systems
- [ ] Parent portal
- [ ] Mobile app enhancements
- [ ] Voice commands
- [ ] Chatbot support
- [ ] Blockchain-based attendance records
- [ ] AI-powered fraud detection
- [ ] Automated report generation
- [ ] Calendar integration
- [ ] SMS notifications
- [ ] Wearable device support

---

## 📞 Contact

For questions, suggestions, or support:
- Email: asasadvancestudentattendancesy@gmail.com
- Project Repository: [GitHub URL]
- Documentation: See inline docs and README files

---

## 🙏 Acknowledgments

### Technologies & Libraries
- React Team for the amazing framework
- Firebase for backend infrastructure
- face-api.js for face recognition
- MediaPipe for palm recognition
- Tailwind CSS for styling utilities
- Framer Motion for animations
- All open-source contributors

### Special Thanks
- Educational institutions for feedback
- Beta testers for valuable insights
- Community contributors

---

## 📝 Changelog

### Version 1.0.0 (Current)
- Initial release
- Complete attendance management system
- Multi-factor authentication
- Teacher and student dashboards
- Mobile app support
- Real-time synchronization
- Email notifications
- Biometric authentication
- Advanced analytics

---

**Built with ❤️ for modern educational institutions**

*Last Updated: February 2026*
