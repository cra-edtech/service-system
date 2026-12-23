/**
 * ============================================================================
 * CRA EdTech — โมดูลหลักหน้า Workspace (app.js)
 * งานเทคโนโลยีการศึกษา ราชวิทยาลัยจุฬาภรณ์ (ปีงบประมาณ พ.ศ. 2570)
 * ============================================================================
 * รองรับ:
 *   - ระบบสิทธิ์ 4 ระดับ (admin, supervisor, staff, user)
 *   - Staff เห็นและแก้สถานะ/ส่งมอบเฉพาะงานย่อยที่ได้รับมอบหมาย
 *   - แบบฟอร์ม Step-by-Step Wizard 4 ขั้นตอน + แท็บแยกสเปกทีละบริการ
 *   - ปฏิทินตารางงานทีม + Outlook Web + ดาวน์โหลด .ics
 *   - หน้าดูรายละเอียดคำขอเต็มหน้า 3 คอลัมน์ คงการขึ้นบรรทัดใหม่ (whitespace-pre-line)
 *   - จัดรูปแบบเวลาจาก Google Sheets (1899-12-30T...) ให้แสดงเป็น HH:mm น.
 *   - ปุ่มสลับ Night Mode แบบกันสลับเบิ้ล (Double-toggle Guard)
 * ============================================================================
 */
 
(function (window) {
  'use strict';

  const state = {
    user: null,
    requests: [],
    staffList: [],
    currentView: 'requests',
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(),
    selectedServices: [],
    wizardStep: 1,
    activeServiceTab: '',
    graphicItems: [],
    activeDetailReqId: null,
    assignSubtasksDraft: [],
    isLoading: false
  };

  // ขนาดมาตรฐานของสื่อกราฟิกแยกตามช่องทางเผยแพร่
  const GRAPHIC_CHANNEL_SIZES = {
    Facebook: [
      '1080x1350 (4:5 แนวตั้ง)',
      '1080x1080 (1:1 จัตุรัส)',
      '1200x630 (Cover / ลิงก์แนวนอน)',
      '1080x1920 (Story / Reels)'
    ],
    Instagram: [
      '1080x1350 (4:5 แนวตั้ง)',
      '1080x1080 (1:1 จัตุรัส)',
      '1080x1920 (Story / Reels)'
    ],
    'LINE OA': [
      '1040x1350 (แนวตั้ง)',
      '1040x1040 (จัตุรัส)',
      '1200x870 (Rich Message)',
      '2500x1686 (Rich Menu)'
    ],
    Intranet: [
      '1200x628 (แบนเนอร์ข่าว)',
      '1920x1080 (16:9 แนวนอน)'
    ],
    'เว็บไซต์': [
      '1920x1080 (Hero Banner 16:9)',
      '1200x675 (Thumbnail ข่าว)'
    ],
    'โปสเตอร์ / สิ่งพิมพ์': [
      'A4 แนวตั้ง (2480x3508 px)',
      'A3 แนวตั้ง (3508x4961 px)',
      '1920x1080 (สไลด์ 16:9)'
    ]
  };

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function getRole() {
    return (state.user && state.user.System_Role) || 'user';
  }

  function isAdminOrSupervisor() {
    const r = getRole();
    return r === 'admin' || r === 'supervisor';
  }

  // ==========================================================================
  // 1. ระบบสลับธีม Light/Dark Mode (กันสลับเบิ้ล)
  // ==========================================================================
  function syncAppThemeButton() {
    const isDark = document.documentElement.classList.contains('dark');
    const sunIcon = document.getElementById('app-theme-icon-sun');
    const moonIcon = document.getElementById('app-theme-icon-moon');
    const labelEl = document.getElementById('app-theme-label');

    if (sunIcon) sunIcon.classList.toggle('hidden', !isDark);
    if (moonIcon) moonIcon.classList.toggle('hidden', isDark);
    if (labelEl) labelEl.textContent = isDark ? 'โหมดสว่าง' : 'โหมดมืด';
  }

  function bindAppThemeToggleOnce() {
    const btn = document.getElementById('btn-app-theme-toggle');
    if (!btn || btn.dataset.bound === 'true') return;
    btn.dataset.bound = 'true';

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      const nextDark = !document.documentElement.classList.contains('dark');
      document.documentElement.classList.toggle('dark', nextDark);
      try {
        localStorage.setItem('cra_edtech_theme', nextDark ? 'dark' : 'light');
      } catch (err) {}
      if (window.CRA_UI && typeof window.CRA_UI.syncThemeIcons === 'function') {
        window.CRA_UI.syncThemeIcons();
      }
      syncAppThemeButton();
      window.dispatchEvent(new CustomEvent('cra-theme-changed', { detail: { isDark: nextDark } }));
    });
  }

  // ==========================================================================
  // 2. ตัวช่วยตรวจสอบสิทธิ์งานที่ได้รับมอบหมาย & จัดรูปแบบเวลาจากชีท
  // ==========================================================================
  function isAssigneeMatchCurrentUser(assignee) {
    if (!assignee || !state.user) return false;
    const sameId = assignee.userId && state.user.User_ID && String(assignee.userId) === String(state.user.User_ID);
    const sameEmail = assignee.email && state.user.Email && String(assignee.email).toLowerCase() === String(state.user.Email).toLowerCase();
    const myFullName = ((state.user.FirstName || '') + ' ' + (state.user.LastName || '')).trim();
    const sameName = assignee.name && myFullName && String(assignee.name).trim() === myFullName;
    return Boolean(sameId || sameEmail || sameName);
  }

  function isRequestAssignedToCurrentUser(req) {
    return (req.Subtasks || []).some(function (sub) {
      return (sub.assignees || []).some(isAssigneeMatchCurrentUser);
    });
  }

  /**
   * แปลงค่าเวลาที่มาจาก Google Sheets (เช่น 1899-12-30T02:17:56.000Z หรือ HH:mm)
   * ให้เป็นรูปแบบ HH:mm น. โดยไม่ให้โผล่สตริง 1899-12-30T...
   */
  function formatTimeDisplay(timeVal) {
    if (!timeVal) return '-';
    const str = String(timeVal).trim();

    const hmMatch = str.match(/^(\d{1,2}):(\d{2})/);
    if (hmMatch && str.indexOf('T') === -1 && str.indexOf('-') === -1) {
      return String(hmMatch[1]).padStart(2, '0') + ':' + hmMatch[2] + ' น.';
    }

    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      if (str.indexOf('1899-') === 0) {
        const hhUtc = String(d.getUTCHours()).padStart(2, '0');
        const mmUtc = String(d.getUTCMinutes()).padStart(2, '0');
        return hhUtc + ':' + mmUtc + ' น.';
      }
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return hh + ':' + mm + ' น.';
    }

    return str;
  }

  // ==========================================================================
  // 3. การยืนยันตัวตนและเริ่มต้นหน้า Workspace
  // ==========================================================================
  async function init
