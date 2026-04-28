import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';            // ⬅️ VERY IMPORTANT – loads Tailwind
import './i18n.js';              // ⬅️ Initialize i18n
import AttendanceApp from './AttendanceApp.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AttendanceApp />
  </React.StrictMode>
);
