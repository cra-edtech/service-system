/**
 * ============================================================================
 * CRA EdTech — จุดตั้งค่ากลางและเครื่องมือ UI กลาง (config.js)
 * งานเทคโนโลยีการศึกษา ราชวิทยาลัยจุฬาภรณ์ (ปีงบประมาณ พ.ศ. 2570)
 * ============================================================================
 * วิธีเชื่อมต่อกับระบบจริง (Google Apps Script):
 * นำ Web App URL ที่ได้จากการ Deploy ไฟล์ backend/Code.gs (ลงท้ายด้วย /exec)
 * มาวางในตัวแปร API_URL ด้านล่างนี้
 * หากปล่อย API_URL ว่างไว้ ('') ระบบจะรันในโหมดทดลองใช้งาน (Demo Mode) อัตโนมัติ
 */

(function (window) {
  'use strict';

  // รายชื่อคณะสำหรับนักศึกษา (7 คณะ)
  const STUDENT_DEPARTMENTS = [
    'คณะพยาบาลศาสตร์อัครราชกุมารี',
    'คณะเทคโนโลยีวิทยาศาสตร์สุขภาพ',
    'คณะแพทยศาสตร์ศรีสวางควัฒน',
    'คณะวิทยาศาสตร์',
    'คณะนวัตกรรมอาหารและโภชนาการ',
    'คณะวิศวกรรมศาสตร์',
    'โครงการจัดตั้งคณะเภสัชศาสตร์'
  ];

  // รายชื่อสังกัดสำหรับอาจารย์/บุคลากร (10 สังกัด)
  const STAFF_DEPARTMENTS = [
    'สำนักงานราชวิทยาลัยจุฬาภรณ์',
    'วิทยาลัยวิทยาศาสตร์การแพทย์เจ้าฟ้าจุฬาภรณ์',
    'โรงพยาบาลจุฬาภรณ์',
    'คณะพยาบาลศาสตร์อัครราชกุมารี',
    'คณะเทคโนโลยีวิทยาศาสตร์สุขภาพ',
    'คณะแพทยศาสตร์ศรีสวางควัฒน',
    'คณะวิทยาศาสตร์',
    'คณะนวัตกรรมอาหารและโภชนาการ',
    'คณะวิศวกรรมศาสตร์',
    'โครงการจัดตั้งคณะเภสัชศาสตร์'
  ];

  const CRA_CONFIG = {
    // Web App URL จาก Google Apps Script (เชื่อมต่อฐานข้อมูล Google Sheets และส่งอีเมล OTP จริง)
    API_URL: 'https://script.google.com/macros/s/AKfycbwrNk8LUeKVPD-jUK5o-KrVNX8rwS3o51yEsjb9d0dqMBUOyYBl0-uqhSJLjKx5Lqwp/exec',

    // ระบบยืนยันตัวตน: ใช้ Email OTP 6 หลักส่งเข้าเมลองค์กร CRA (ไม่ต้องตั้งค่า Azure / ไม่ต้องผ่าน IT)
    AUTH_MODE: 'email_otp',
    OTP_COOLDOWN_SECONDS: 45,

    APP_NAME: 'CRA EdTech',
    APP_FULL_TITLE: 'ระบบบริหารจัดการงานบริการเทคโนโลยีการศึกษา',
    ORG_NAME: 'งานเทคโนโลยีการศึกษา ราชวิทยาลัยจุฬาภรณ์',
    FISCAL_YEAR: '2570',

    // โดเมนอีเมลองค์กรที่อนุญาตให้ลงทะเบียน (ไม่อนุญาต Personal Email)
    ALLOWED_DOMAINS: ['@cra.ac.th', '@edu.cra.ac.th', '@pccms.ac.th'],

    // รายชื่อคณะ/สังกัดแยกตามประเภทผู้ใช้
    STUDENT_DEPARTMENTS: STUDENT_DEPARTMENTS,
    STAFF_DEPARTMENTS: STAFF_DEPARTMENTS,
    DEPARTMENTS: STAFF_DEPARTMENTS,

    // ดึงรายการคณะ/สังกัดตามสถานะผู้ใช้งาน
    getDepartmentsByUserType: function (userType) {
      return userType === 'นักศึกษา' ? STUDENT_DEPARTMENTS : STAFF_DEPARTMENTS;
    },

    // บริการหลัก 4 ด้าน (เฉพาะงานสื่อดิจิทัล)
    SERVICES: [
      {
        id: 'photo',
        name: 'บริการถ่ายภาพนิ่ง',
        shortName: 'ถ่ายภาพนิ่ง',
        icon: 'camera',
        color: '#1D4ED8',
        description: 'บันทึกภาพกิจกรรม พิธีการ การเรียนการสอน และภาพบุคคล'
      },
      {
        id: 'video',
        name: 'บริการถ่ายวิดีโอและตัดต่อ',
        shortName: 'วิดีโอ & ตัดต่อ',
        icon: 'video',
        color: '#EA580C',
        description: 'บันทึกวิดีโอฉบับเต็ม คลิปสั้น สื่อการสอน และถ่ายทอดสด (Live)'
      },
      {
        id: 'graphic',
        name: 'บริการผลิตสื่อกราฟิก',
        shortName: 'สื่อกราฟิก',
        icon: 'palette',
        color: '#7C3AED',
        description: 'ออกแบบโปสเตอร์ อินโฟกราฟิก แบนเนอร์ และสื่อออนไลน์ทุกแพลตฟอร์ม'
      },
      {
        id: 'pr',
        name: 'บริการเผยแพร่ข่าวประชาสัมพันธ์',
        shortName: 'ข่าวประชาสัมพันธ์',
        icon: 'megaphone',
        color: '#059669',
        description: 'ลงข่าวและประชาสัมพันธ์ผ่านช่องทาง Facebook, LINE OA, Intranet และเว็บไซต์'
      }
    ],

    // สถานะคำขอรับบริการ
    STATUS_META: {
      Pending_Review: {
        label: 'รอหัวหน้างานคัดกรอง',
        shortLabel: 'รอคัดกรอง',
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800'
      },
      Need_More_Info: {
        label: 'ขอข้อมูลเพิ่มเติม',
        shortLabel: 'รอข้อมูลเพิ่ม',
        badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 border-rose-200 dark:border-rose-800'
      },
      In_Progress: {
        label: 'กำลังดำเนินการ',
        shortLabel: 'กำลังดำเนินการ',
        badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 border-blue-200 dark:border-blue-800'
      },
      Completed: {
        label: 'ส่งมอบผลงานแล้ว',
        shortLabel: 'เสร็จสมบูรณ์',
        badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      },
      Cancelled: {
        label: 'ยกเลิกคำขอ',
        shortLabel: 'ยกเลิก',
        badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
      }
    },

    // สถานะงานย่อย
    SUBTASK_STATUS_META: {
      Pending: {
        label: 'รอดำเนินการ',
        badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
      },
      In_Progress: {
        label: 'กำลังดำเนินการ',
        badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
      },
      Completed: {
        label: 'เสร็จแล้ว',
        badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
      }
    },

    // ระดับความเร่งด่วน
    PRIORITY_META: {
      'ปกติ': {
        label: 'ปกติ',
        badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
      },
      'ด่วน': {
        label: 'ด่วน',
        badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300'
      },
      'ด่วนมาก': {
        label: 'ด่วนมาก',
        badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
      }
    },

    // ตัวแปรที่รองรับในหน้าแก้ไขแพทเทิร์นอีเมล
    TEMPLATE_PLACEHOLDERS: [
      '{{reqId}}', '{{projectName}}', '{{userName}}', '{{userEmail}}',
      '{{userType}}', '{{department}}', '{{phone}}', '{{services}}',
      '{{priority}}', '{{staffNames}}', '{{subtaskSummary}}',
      '{{eventDate}}', '{{eventTime}}', '{{location}}', '{{deadline}}',
      '{{deliverableLink}}', '{{surveyLink}}', '{{note}}', '{{appLink}}', '{{loginLink}}'
    ]
  };

  // ==========================================================================
  // เครื่องมือ UI กลาง (CRA_UI)
  // ==========================================================================
  const CRA_UI = {
    /**
     * เริ่มต้นธีม Light/Dark โดยจดจำค่าจาก localStorage หรือระบบปฏิบัติการ
     */
    initTheme: function () {
      const saved = localStorage.getItem('cra_edtech_theme');
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = saved ? (saved === 'dark') : prefersDark;
      document.documentElement.classList.toggle('dark', shouldDark);
      this.syncThemeIcons();
    },

    /**
     * สลับโหมดสว่าง / โหมดมืด และกระจาย Event ให้กราฟ Chart.js ปรับสีตาม
     */
    toggleTheme: function () {
      const isDark = document.documentElement.classList.toggle('dark');
      localStorage.setItem('cra_edtech_theme', isDark ? 'dark' : 'light');
      this.syncThemeIcons();
      window.dispatchEvent(new CustomEvent('cra-theme-changed', { detail: { isDark: isDark } }));
    },

    isDarkMode: function () {
      return document.documentElement.classList.contains('dark');
    },

    syncThemeIcons: function () {
      const isDark = this.isDarkMode();
      document.querySelectorAll('[data-theme-icon="sun"]').forEach(function (el) {
        el.classList.toggle('hidden', !isDark);
      });
      document.querySelectorAll('[data-theme-icon="moon"]').forEach(function (el) {
        el.classList.toggle('hidden', isDark);
      });
    },

    /**
     * แสดงการแจ้งเตือนแบบ Toast (ไม่ใช้ alert() เด็ดขาด)
     * @param {string} message ข้อความแจ้งเตือน
     * @param {'success'|'error'|'warning'|'info'} type ประเภทการแจ้งเตือน
     */
    showToast: function (message, type) {
      type = type || 'info';
      let container = document.getElementById('cra-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'cra-toast-container';
        document.body.appendChild(container);
      }

      const palette = {
        success: { border: 'border-l-4 border-l-emerald-500', iconColor: 'text-emerald-500', symbol: '✓' },
        error: { border: 'border-l-4 border-l-rose-500', iconColor: 'text-rose-500', symbol: '!' },
        warning: { border: 'border-l-4 border-l-amber-500', iconColor: 'text-amber-500', symbol: '⚠' },
        info: { border: 'border-l-4 border-l-blue-600', iconColor: 'text-blue-600', symbol: 'i' }
      }[type] || { border: 'border-l-4 border-l-blue-600', iconColor: 'text-blue-600', symbol: 'i' };

      const toast = document.createElement('div');
      toast.className = 'cra-toast ' + palette.border;
      toast.innerHTML =
        '<div class="w-6 h-6 rounded-full flex items-center justify-center font-bold text-sm shrink-0 bg-slate-100 dark:bg-slate-800 ' + palette.iconColor + '">' +
          palette.symbol +
        '</div>' +
        '<div class="text-sm leading-snug flex-1 break-words">' + this.escapeHtml(message) + '</div>' +
        '<button type="button" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg leading-none px-1" aria-label="ปิด">&times;</button>';

      const closeBtn = toast.querySelector('button');
      const removeToast = function () {
        toast.classList.add('leaving');
        setTimeout(function () {
          if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 220);
      };

      closeBtn.addEventListener('click', removeToast);
      container.appendChild(toast);
      setTimeout(removeToast, 4600);
    },

    /**
     * กล่องยืนยันการทำงานแบบ Custom Modal (ทดแทน confirm() มาตรฐานของเบราว์เซอร์)
     */
    showConfirm: function (options) {
      options = options || {};
      const self = this;
      return new Promise(function (resolve) {
        const overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in';

        const confirmBtnClass = options.variant === 'danger'
          ? 'bg-rose-600 hover:bg-rose-700 text-white'
          : 'btn-cra-primary text-white';

        overlay.innerHTML =
          '<div class="bento-card max-w-md w-full p-6 space-y-4">' +
            '<h3 class="text-lg font-bold text-slate-900 dark:text-white">' + self.escapeHtml(options.title || 'ยืนยันการดำเนินการ') + '</h3>' +
            '<p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">' + self.escapeHtml(options.message || 'คุณต้องการดำเนินการนี้ใช่หรือไม่?') + '</p>' +
            '<div class="flex items-center justify-end gap-3 pt-2">' +
              '<button type="button" data-action="cancel" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">' +
                self.escapeHtml(options.cancelText || 'ยกเลิก') +
              '</button>' +
              '<button type="button" data-action="confirm" class="px-4 py-2 rounded-xl text-sm font-medium ' + confirmBtnClass + '">' +
                self.escapeHtml(options.confirmText || 'ยืนยัน') +
              '</button>' +
            '</div>' +
          '</div>';

        const cleanup = function (result) {
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
          resolve(result);
        };

        overlay.querySelector('[data-action="cancel"]').addEventListener('click', function () { cleanup(false); });
        overlay.querySelector('[data-action="confirm"]').addEventListener('click', function () { cleanup(true); });
        overlay.addEventListener('click', function (e) {
          if (e.target === overlay) cleanup(false);
        });
        document.body.appendChild(overlay);
      });
    },

    /**
     * ป้องกัน XSS เมื่อนำข้อความมาแสดงผลใน HTML
     */
    escapeHtml: function (str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /**
     * ตรวจสอบโดเมนอีเมลองค์กร
     */
    isAllowedEmail: function (email) {
      const lower = String(email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower)) return false;
      return CRA_CONFIG.ALLOWED_DOMAINS.some(function (domain) {
        return lower.endsWith(domain);
      });
    },

    /**
     * แปลงวันที่เป็นรูปแบบภาษาไทย (พ.ศ.)
     */
    formatThaiDate: function (dateStr, includeTime) {
      if (!dateStr) return '-';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      const day = d.getDate();
      const month = months[d.getMonth()];
      const year = d.getFullYear() + 543;
      if (includeTime) {
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return day + ' ' + month + ' ' + year + ' เวลา ' + hh + ':' + mm + ' น.';
      }
      return day + ' ' + month + ' ' + year;
    },

    /**
     * คำนวณจำนวนวันที่เหลือก่อนถึง Deadline
     */
    getDeadlineStatus: function (deadlineStr, status) {
      if (!deadlineStr || status === 'Completed' || status === 'Cancelled') return null;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const dl = new Date(deadlineStr);
      dl.setHours(0, 0, 0, 0);
      if (isNaN(dl.getTime())) return null;
      const diffDays = Math.round((dl.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        return { level: 'overdue', label: 'เกินกำหนด ' + Math.abs(diffDays) + ' วัน', className: 'text-rose-600 dark:text-rose-400 font-semibold' };
      }
      if (diffDays === 0) {
        return { level: 'today', label: 'ครบกำหนดวันนี้', className: 'text-orange-600 dark:text-orange-400 font-semibold' };
      }
      if (diffDays <= 3) {
        return { level: 'soon', label: 'เหลืออีก ' + diffDays + ' วัน', className: 'text-amber-600 dark:text-amber-400 font-medium' };
      }
      return { level: 'normal', label: 'เหลืออีก ' + diffDays + ' วัน', className: 'text-slate-500 dark:text-slate-400' };
    },

    renderStatusBadge: function (status) {
      const meta = CRA_CONFIG.STATUS_META[status] || {
        label: status || '-',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
      };
      return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ' + meta.badgeClass + '">' +
        this.escapeHtml(meta.label) +
      '</span>';
    },

    renderPriorityBadge: function (priority) {
      const meta = CRA_CONFIG.PRIORITY_META[priority] || CRA_CONFIG.PRIORITY_META['ปกติ'];
      return '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ' + meta.badgeClass + '">' +
        this.escapeHtml(meta.label) +
      '</span>';
    },

    getQueryParam: function (name) {
      const params = new URLSearchParams(window.location.search);
      return params.get(name) || '';
    },

    copyToClipboard: function (text, successMsg) {
      const self = this;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          self.showToast(successMsg || 'คัดลอกข้อความเรียบร้อยแล้ว', 'success');
        }).catch(function () {
          self.showToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกด้วยตนเอง', 'warning');
        });
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          self.showToast(successMsg || 'คัดลอกข้อความเรียบร้อยแล้ว', 'success');
        } catch (e) {
          self.showToast('ไม่สามารถคัดลอกข้อความได้', 'error');
        }
        document.body.removeChild(ta);
      }
    },

    // ========================================================================
    // เครื่องมือเชื่อมต่อ Microsoft Outlook Calendar (.ics & Outlook Web)
    // ========================================================================
    /**
     * เปิดหน้าสร้างนัดหมายบน Microsoft Outlook Web (Microsoft 365) ทันที
     */
    openOutlookWebCalendar: function (req) {
      if (!req) return;
      const dateStr = req.Event_Date || req.Deadline || new Date().toISOString().slice(0, 10);
      const startTime = req.Start_Time || '09:00';
      const endTime = req.End_Time || '12:00';

      const startIso = dateStr + 'T' + startTime + ':00+07:00';
      const endIso = dateStr + 'T' + endTime + ':00+07:00';

      const subject = '[' + req.Req_ID + '] ' + req.Project_Name;
      const bodyLines = [
        'รหัสคำขอ: ' + req.Req_ID,
        'บริการที่ขอ: ' + (req.Services_List || '-'),
        'ผู้ขอรับบริการ: ' + (req.Requester_Name || '-') + ' (' + (req.Requester_Dept || '-') + ')',
        'กำหนดส่งงาน: ' + (req.Deadline || '-'),
        'รายละเอียด: ' + (req.Objective || '-')
      ];

      const url = 'https://outlook.office.com/calendar/0/deeplink/compose' +
        '?path=/calendar/action/compose&rru=addevent' +
        '&subject=' + encodeURIComponent(subject) +
        '&startdt=' + encodeURIComponent(startIso) +
        '&enddt=' + encodeURIComponent(endIso) +
        '&location=' + encodeURIComponent(req.Location || 'ราชวิทยาลัยจุฬาภรณ์') +
        '&body=' + encodeURIComponent(bodyLines.join('\n'));

      window.open(url, '_blank', 'noopener,noreferrer');
    },

    /**
     * สร้างและดาวน์โหลดไฟล์มาตรฐาน .ics สำหรับนำเข้า Microsoft Outlook Desktop / Mobile
     */
    downloadRequestIcs: function (req) {
      if (!req) return;
      const dateStr = String(req.Event_Date || req.Deadline || new Date().toISOString().slice(0, 10)).replace(/[^0-9]/g, '').slice(0, 8);
      const formatTime = function (t, fallback) {
        const parts = String(t || fallback).split(':');
        return String(parseInt(parts[0], 10) || 9).padStart(2, '0') + String(parseInt(parts[1], 10) || 0).padStart(2, '0') + '00';
      };

      const startDt = dateStr + 'T' + formatTime(req.Start_Time, '09:00');
      const endDt = dateStr + 'T' + formatTime(req.End_Time, '12:00');
      const nowUtc = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      const escapeIcs = function (s) {
        return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
      };

      const desc = [
        'รหัสคำขอ: ' + req.Req_ID,
        'บริการ: ' + (req.Services_List || '-'),
        'ผู้ขอรับบริการ: ' + (req.Requester_Name || '-') + ' (' + (req.Requester_Dept || '-') + ')',
        'กำหนดส่งมอบ: ' + (req.Deadline || '-'),
        'หมายเหตุหัวหน้างาน: ' + (req.Supervisor_Note || '-')
      ].join('\n');

      const icsLines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//CRA EdTech//Chulabhorn Royal Academy FY2570//TH',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        'UID:' + req.Req_ID + '@edtech.cra.ac.th',
        'DTSTAMP:' + nowUtc,
        'DTSTART;TZID=Asia/Bangkok:' + startDt,
        'DTEND;TZID=Asia/Bangkok:' + endDt,
        'SUMMARY:' + escapeIcs('[' + req.Req_ID + '] ' + req.Project_Name),
        'LOCATION:' + escapeIcs(req.Location || 'ราชวิทยาลัยจุฬาภรณ์'),
        'DESCRIPTION:' + escapeIcs(desc),
        'STATUS:CONFIRMED',
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n');

      const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = req.Req_ID + '-CRA-EdTech.ics';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
      this.showToast('ดาวน์โหลดไฟล์ปฏิทิน ' + req.Req_ID + '.ics เรียบร้อยแล้ว', 'success');
    },

    /**
     * คืนค่า URL สำหรับนำไปกด Subscribe from web ใน Microsoft Outlook
     */
    getTeamIcsFeedUrl: function () {
      if (!CRA_CONFIG.API_URL) {
        return 'https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec?action=ics';
      }
      return CRA_CONFIG.API_URL + '?action=ics';
    }
  };

  window.CRA_CONFIG = CRA_CONFIG;
  window.CRA_UI = CRA_UI;

  // เริ่มต้นธีมทันทีที่โหลดสคริปต์เพื่อลดอาการหน้าจอกระพริบ
  CRA_UI.initTheme();
})(window);
