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
 *   - หน้าต่างรายละเอียดคำขอเต็มจอ คงการขึ้นบรรทัดใหม่ (whitespace-pre-line)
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

    // กรณีเป็น HH:mm อยู่แล้ว
    const hmMatch = str.match(/^(\d{1,2}):(\d{2})/);
    if (hmMatch && str.indexOf('T') === -1 && str.indexOf('-') === -1) {
      return String(hmMatch[1]).padStart(2, '0') + ':' + hmMatch[2] + ' น.';
    }

    // กรณี ISO / Date จาก Google Sheets
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      // หากเป็นวันที่ฐาน 1899-12-30 หรือ 1899-12-31 ให้ใช้ UTC เพื่อกัน timezone offset เพี้ยน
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
  async function initApp() {
    bindAppThemeToggleOnce();
    syncAppThemeButton();

    const token = window.CRA_API.getToken();
    const cachedUser = window.CRA_API.getCurrentUser();

    if (!token || !cachedUser) {
      window.location.href = 'index.html';
      return;
    }

    state.user = cachedUser;
    applyRolePermissionsToUi();

    if (!window.CRA_API.isDemoMode()) {
      const verifyRes = await window.CRA_API.verifySession();
      if (!verifyRes.success || !verifyRes.user) {
        window.CRA_API.clearSession();
        window.location.href = 'index.html';
        return;
      }
      state.user = verifyRes.user;
      window.CRA_API.saveSession(token, state.user);
      applyRolePermissionsToUi();
    }

    initWizardServiceCards();
    addGraphicItemRow();
    bindGlobalEvents();
    await reloadAll();
    refreshIcons();
  }

  function openMobileDrawer() {
    document.getElementById('app-sidebar')?.classList.remove('-translate-x-full');
    document.getElementById('mobile-drawer-backdrop')?.classList.remove('hidden');
  }

  function closeMobileDrawer() {
    document.getElementById('app-sidebar')?.classList.add('-translate-x-full');
    document.getElementById('mobile-drawer-backdrop')?.classList.add('hidden');
  }

  function closeModal(modalId) {
    document.getElementById(modalId)?.classList.add('hidden');
  }

  function getVisibleRequestsForRole() {
    const role = getRole();
    if (isAdminOrSupervisor()) return state.requests.slice();
    if (role === 'staff') {
      const myTasksOnly = document.getElementById('filter-my-tasks')?.checked;
      if (myTasksOnly !== false) {
        return state.requests.filter(isRequestAssignedToCurrentUser);
      }
      return state.requests.slice();
    }
    return state.requests.filter(function (r) {
      return String(r.Requester_ID) === String(state.user.User_ID);
    });
  }

  function renderRequestsLoading() {
    const container = document.getElementById('requests-list-container');
    if (!container) return;
    container.innerHTML =
      '<div class="bento-card p-10 text-center space-y-3">' +
        '<div class="w-9 h-9 mx-auto rounded-full border-4 border-blue-200 border-t-blue-700 animate-spin"></div>' +
        '<p class="text-sm text-slate-500">กำลังโหลดรายการคำขอรับบริการ...</p>' +
      '</div>';
  }

  function renderRequestsSummaryCards() {
    const el = document.getElementById('requests-summary-cards');
    if (!el) return;

    const list = getVisibleRequestsForRole().filter(function (r) { return r.Status !== 'Cancelled'; });
    const counts = {
      total: list.length,
      pending: list.filter(function (r) { return r.Status === 'Pending_Review'; }).length,
      progress: list.filter(function (r) { return r.Status === 'In_Progress'; }).length,
      done: list.filter(function (r) { return r.Status === 'Completed'; }).length
    };

    const cards = [
      { label: getRole() === 'staff' ? 'งานที่ได้รับมอบหมาย' : 'คำขอทั้งหมด', val: counts.total, status: 'ALL', color: 'text-blue-700 dark:text-blue-400' },
      { label: 'รอคัดกรอง', val: counts.pending, status: 'Pending_Review', color: 'text-amber-600 dark:text-amber-400' },
      { label: 'กำลังดำเนินการ', val: counts.progress, status: 'In_Progress', color: 'text-indigo-600 dark:text-indigo-400' },
      { label: 'ส่งมอบแล้ว', val: counts.done, status: 'Completed', color: 'text-emerald-600 dark:text-emerald-400' }
    ];

    el.innerHTML = cards.map(function (c) {
      return (
        '<button type="button" data-summary-status="' + c.status + '" class="bento-card bento-card-hover p-4 text-left space-y-1">' +
          '<div class="text-xs font-semibold text-slate-500 dark:text-slate-400">' + c.label + '</div>' +
          '<div class="text-2xl font-bold ' + c.color + '">' + c.val + '</div>' +
        '</button>'
      );
    }).join('');

    el.querySelectorAll('[data-summary-status]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sel = document.getElementById('filter-status');
        if (sel) {
          sel.value = btn.getAttribute('data-summary-status');
          renderRequestsList();
        }
      });
    });
  }

  function renderRequestsList() {
    const container = document.getElementById('requests-list-container');
    if (!container) return;

    const q = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const st = document.getElementById('filter-status')?.value || 'ALL';
    const svc = document.getElementById('filter-service')?.value || 'ALL';

    const list = getVisibleRequestsForRole().filter(function (r) {
      if (st !== 'ALL' && r.Status !== st) return false;
      if (svc !== 'ALL' && String(r.Services_List || '').indexOf(svc) === -1) return false;
      if (q) {
        const hay = [r.Req_ID, r.Project_Name, r.Requester_Name, r.Requester_Dept, r.Services_List].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    if (!list.length) {
      container.innerHTML =
        '<div class="bento-card p-10 text-center space-y-2">' +
          '<p class="text-base font-bold text-slate-700 dark:text-slate-200">ไม่พบรายการคำขอที่ตรงกับเงื่อนไข</p>' +
          '<p class="text-sm text-slate-500">ลองเปลี่ยนตัวกรองหรือกดยื่นคำขอรับบริการใหม่</p>' +
        '</div>';
      return;
    }

    container.innerHTML = list.map(function (r) {
      const deadlineInfo = window.CRA_UI.getDeadlineStatus(r.Deadline, r.Status);
      const subCount = (r.Subtasks || []).length;
      const doneCount = (r.Subtasks || []).filter(function (s) { return s.status === 'Completed' || r.Status === 'Completed'; }).length;

      return (
        '<div class="bento-card bento-card-hover p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">' +
          '<div class="space-y-1.5 min-w-0 flex-1">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<span class="px-2.5 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold">' + window.CRA_UI.escapeHtml(r.Req_ID) + '</span>' +
              window.CRA_UI.renderStatusBadge(r.Status) +
              window.CRA_UI.renderPriorityBadge(r.Priority) +
              (deadlineInfo ? '<span class="text-xs ' + deadlineInfo.className + '">' + deadlineInfo.label + '</span>' : '') +
            '</div>' +
            '<h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">' + window.CRA_UI.escapeHtml(r.Project_Name) + '</h3>' +
            '<div class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">' +
              '<span>ผู้ขอ: <strong class="text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(r.Requester_Name || '-') + '</strong> (' + window.CRA_UI.escapeHtml(r.Requester_Dept || '-') + ')</span>' +
              '<span>บริการ: ' + window.CRA_UI.escapeHtml(r.Services_List || '-') + '</span>' +
              (subCount > 0 ? '<span>งานย่อย: ' + doneCount + '/' + subCount + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<div class="flex items-center gap-2 shrink-0">' +
            '<button type="button" data-open-detail="' + window.CRA_UI.escapeHtml(r.Req_ID) + '" class="btn-cra-primary px-4 py-2 text-sm">เปิดดูรายละเอียด</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    container.querySelectorAll('[data-open-detail]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openRequestDetailModal(btn.getAttribute('data-open-detail'));
      });
    });
  }

  function initWizardServiceCards() {
    const grid = document.getElementById('service-selector-grid');
    if (!grid || !window.CRA_CONFIG) return;

    grid.innerHTML = window.CRA_CONFIG.SERVICES.map(function (svc) {
      const selected = state.selectedServices.indexOf(svc.name) !== -1;
      return (
        '<div class="bento-card service-select-card p-5 space-y-3 relative ' + (selected ? 'selected' : '') + '" data-svc-name="' + window.CRA_UI.escapeHtml(svc.name) + '">' +
          '<div class="svc-check-badge absolute top-3.5 right-3.5 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold">✓</div>' +
          '<div class="w-11 h-11 rounded-2xl flex items-center justify-center text-white" style="background:' + svc.color + '">' +
            '<i data-lucide="' + svc.icon + '" class="w-5 h-5"></i>' +
          '</div>' +
          '<div class="font-bold text-base text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(svc.name) + '</div>' +
          '<p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">' + window.CRA_UI.escapeHtml(svc.description) + '</p>' +
        '</div>'
      );
    }).join('');

    grid.querySelectorAll('[data-svc-name]').forEach(function (card) {
      card.addEventListener('click', function () {
        const name = card.getAttribute('data-svc-name');
        const idx = state.selectedServices.indexOf(name);
        if (idx === -1) state.selectedServices.push(name);
        else state.selectedServices.splice(idx, 1);
        initWizardServiceCards();
        updateWizardSelectedSummary();
        syncScheduleSectionByServices();
      });
    });

    updateWizardSelectedSummary();
    refreshIcons();
  }

  function updateWizardSelectedSummary() {
    const countEl = document.getElementById('wizard-selected-count-text');
    const badgesEl = document.getElementById('wizard-selected-badges');
    if (countEl) {
      countEl.textContent = state.selectedServices.length
        ? 'เลือกแล้ว ' + state.selectedServices.length + ' บริการ'
        : 'ยังไม่ได้เลือกบริการ กรุณาคลิกเลือกอย่างน้อย 1 ด้าน';
    }
    if (badgesEl) {
      badgesEl.innerHTML = state.selectedServices.map(function (s) {
        return '<span class="px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-xs font-semibold">' + window.CRA_UI.escapeHtml(s) + '</span>';
      }).join('');
    }
  }

  function syncScheduleSectionByServices() {
    const needsOnsite = state.selectedServices.some(function (s) {
      return s === 'บริการถ่ายภาพนิ่ง' || s === 'บริการถ่ายวิดีโอและตัดต่อ';
    });
    const onsiteSec = document.getElementById('onsite-schedule-section');
    const onlineNotice = document.getElementById('online-only-notice');
    if (onsiteSec) onsiteSec.classList.toggle('hidden', !needsOnsite);
    if (onlineNotice) onlineNotice.classList.toggle('hidden', needsOnsite || state.selectedServices.length === 0);
  }

  function goToWizardStep(step) {
    if (step > 1 && state.selectedServices.length === 0) {
      window.CRA_UI.showToast('กรุณาเลือกบริการอย่างน้อย 1 ด้านก่อนไปขั้นตอนถัดไป', 'warning');
      return;
    }

    state.wizardStep = step;
    [1, 2, 3, 4].forEach(function (n) {
      const panel = document.getElementById('wizard-panel-' + n);
      if (panel) panel.classList.toggle('hidden', n !== step);

      const btn = document.querySelector('[data-wizard-step-btn="' + n + '"]');
      if (btn) {
        btn.classList.toggle('active', n === step);
        btn.classList.toggle('completed', n < step);
      }
    });

    const counter = document.getElementById('wizard-step-counter');
    if (counter) counter.textContent = 'ขั้นตอนที่ ' + step + ' จาก 4';

    const fill = document.getElementById('wizard-progress-fill');
    if (fill) fill.style.width = ((step - 1) / 3) * 100 + '%';

    if (step === 2) syncScheduleSectionByServices();
    if (step === 3) renderWizardServiceTabs();
    if (step === 4) renderWizardReview();
    refreshIcons();
  }

  function updateBadges() {
    const pendingReviewCount = state.requests.filter(function (r) { return r.Status === 'Pending_Review'; }).length;
    const badgeReview = document.getElementById('badge-pending-review');
    if (badgeReview) {
      badgeReview.textContent = pendingReviewCount;
      badgeReview.classList.toggle('hidden', !isAdminOrSupervisor() || pendingReviewCount === 0);
    }
  }

  // ==========================================================================
  // 4. การสลับหน้า (Views) & Mobile Drawer
  // ==========================================================================
  function switchView(viewName) {
    if ((viewName === 'analytics' || viewName === 'users' || viewName === 'templates') && !isAdminOrSupervisor()) {
      window.CRA_UI.showToast('หน้านี้สงวนสิทธิ์สำหรับหัวหน้างานและผู้ดูแลระบบ', 'warning');
      viewName = 'requests';
    }

    state.currentView = viewName;

    const views = {
      requests: 'view-requests',
      'request-detail': 'view-request-detail',
      'new-request': 'view-new-request',
      calendar: 'view-calendar',
      analytics: 'view-analytics',
      users: 'view-users',
      templates: 'view-templates'
    };

    Object.keys(views).forEach(function (key) {
      const el = document.getElementById(views[key]);
      if (el) el.classList.toggle('hidden', key !== viewName);
    });

    const navKey = viewName === 'request-detail' ? 'requests' : viewName;
    document.querySelectorAll('.nav-item[data-nav]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === navKey);
    });

    const titles = {
      requests: [
        getRole() === 'staff' ? 'งานที่ได้รับมอบหมาย' : 'รายการคำขอรับบริการ',
        getRole() === 'staff' ? 'แสดงเฉพาะงานที่ได้รับมอบหมายเพื่อป้องกันการแก้ไขผิดคำขอ' : 'ติดตามสถานะ คัดกรอง และบริหารจัดการคำขอบริการสื่อดิจิทัล'
      ],
      'request-detail': ['รายละเอียดคำขอรับบริการ', 'แยกข้อมูลผู้ขอ สิ่งที่ต้องทำ และประวัติการดำเนินงาน'],
      'new-request': ['ยื่นคำขอรับบริการใหม่', 'กรอกแบบฟอร์มทีละขั้นตอน (Wizard 4 ขั้นตอน)'],
      calendar: ['ปฏิทินตารางงานทีม', 'ซิงก์นัดหมายกับ Microsoft Outlook Calendar (.ics)'],
      analytics: ['Executive Dashboard', 'ภาพรวม KPI ภาระงานทีม และแบบประเมิน PDPA'],
      users: ['จัดการสมาชิก & อนุมัติบัญชี', 'กำหนดสิทธิ์ 4 ระดับ (Admin / Supervisor / Staff / User)'],
      templates: ['แพทเทิร์นอีเมล (6 แบบ)', 'ปรับแต่งข้อความอีเมลแจ้งเตือนอัตโนมัติ']
    };

    const meta = titles[viewName] || titles.requests;
    const tEl = document.getElementById('topbar-title');
    const sEl = document.getElementById('topbar-subtitle');
    if (tEl) tEl.textContent = meta[0];
    if (sEl) sEl.textContent = meta[1];

    if (viewName === 'analytics' && window.CRA_ADMIN) window.CRA_ADMIN.loadAnalyticsView();
    if (viewName === 'users' && window.CRA_ADMIN) window.CRA_ADMIN.loadUsersView();
    if (viewName === 'templates' && window.CRA_ADMIN) window.CRA_ADMIN.loadTemplatesView();
    if (viewName === 'calendar') renderCalendar();

    closeMobileDrawer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    refreshIcons();
  }

  function getServiceTabKey(serviceName) {
    if (serviceName === 'บริการถ่ายภาพนิ่ง') return 'photo';
    if (serviceName === 'บริการถ่ายวิดีโอและตัดต่อ') return 'video';
    if (serviceName === 'บริการผลิตสื่อกราฟิก') return 'graphic';
    if (serviceName === 'บริการเผยแพร่ข่าวประชาสัมพันธ์') return 'pr';
    return '';
  }

  function renderWizardServiceTabs() {
    const tabsEl = document.getElementById('wizard-service-tabs');
    if (!tabsEl) return;

    const tabKeys = state.selectedServices.map(getServiceTabKey).filter(Boolean);
    if (!state.activeServiceTab || tabKeys.indexOf(state.activeServiceTab) === -1) {
      state.activeServiceTab = tabKeys[0] || '';
    }

    tabsEl.innerHTML = state.selectedServices.map(function (svcName, idx) {
      const key = getServiceTabKey(svcName);
      const isActive = key === state.activeServiceTab;
      return (
        '<button type="button" class="svc-tab-btn ' + (isActive ? 'active' : '') + '" data-svc-tab="' + key + '">' +
          '<span>' + (idx + 1) + '. ' + window.CRA_UI.escapeHtml(svcName) + '</span>' +
        '</button>'
      );
    }).join('');

    ['photo', 'video', 'graphic', 'pr'].forEach(function (k) {
      const panel = document.getElementById('fields-' + k);
      if (panel) panel.classList.toggle('hidden', k !== state.activeServiceTab);
    });

    tabsEl.querySelectorAll('[data-svc-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeServiceTab = btn.getAttribute('data-svc-tab');
        renderWizardServiceTabs();
      });
    });

    const curIdx = tabKeys.indexOf(state.activeServiceTab);
    const prevText = document.getElementById('btn-wizard-prev-3-text');
    const nextText = document.getElementById('btn-wizard-next-3-text');
    if (prevText) prevText.textContent = curIdx > 0 ? 'แท็บก่อนหน้า' : 'ย้อนกลับ (ข้อมูลโครงการ)';
    if (nextText) nextText.textContent = curIdx < tabKeys.length - 1 ? 'แท็บถัดไป' : 'ถัดไป: ตรวจสอบก่อนส่ง';
  }

  function addGraphicItemRow(item) {
    const listEl = document.getElementById('graphic-items-list');
    if (!listEl) return;

    const rowData = item || { channel: 'Facebook', size: GRAPHIC_CHANNEL_SIZES.Facebook[0], quantity: 1 };
    const rowId = 'gfx-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

    const row = document.createElement('div');
    row.className = 'p-4 rounded-xl bg-white/95 dark:bg-slate-900/75 border border-purple-200/80 dark:border-purple-800/60 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end';
    row.setAttribute('data-gfx-row', rowId);

    const channels = Object.keys(GRAPHIC_CHANNEL_SIZES);
    const sizes = GRAPHIC_CHANNEL_SIZES[rowData.channel] || GRAPHIC_CHANNEL_SIZES.Facebook;

    row.innerHTML =
      '<div class="sm:col-span-4">' +
        '<label class="block text-xs font-semibold mb-1">ช่องทางเผยแพร่</label>' +
        '<select class="cra-input gfx-channel">' +
          channels.map(function (ch) {
            return '<option value="' + window.CRA_UI.escapeHtml(ch) + '"' + (ch === rowData.channel ? ' selected' : '') + '>' + window.CRA_UI.escapeHtml(ch) + '</option>';
          }).join('') +
        '</select>' +
      '</div>' +
      '<div class="sm:col-span-5">' +
        '<label class="block text-xs font-semibold mb-1">ขนาด / สัดส่วน</label>' +
        '<select class="cra-input gfx-size">' +
          sizes.map(function (sz) {
            return '<option value="' + window.CRA_UI.escapeHtml(sz) + '"' + (sz === rowData.size ? ' selected' : '') + '>' + window.CRA_UI.escapeHtml(sz) + '</option>';
          }).join('') +
        '</select>' +
      '</div>' +
      '<div class="sm:col-span-2">' +
        '<label class="block text-xs font-semibold mb-1">จำนวน (ชิ้น)</label>' +
        '<input type="number" min="1" class="cra-input gfx-qty" value="' + (rowData.quantity || 1) + '" />' +
      '</div>' +
      '<div class="sm:col-span-1 flex justify-end">' +
        '<button type="button" class="p-2.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 gfx-remove" title="ลบรายการ"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' +
      '</div>';

    const chSel = row.querySelector('.gfx-channel');
    const szSel = row.querySelector('.gfx-size');
    chSel.addEventListener('change', function () {
      const nextSizes = GRAPHIC_CHANNEL_SIZES[chSel.value] || GRAPHIC_CHANNEL_SIZES.Facebook;
      szSel.innerHTML = nextSizes.map(function (sz) {
        return '<option value="' + window.CRA_UI.escapeHtml(sz) + '">' + window.CRA_UI.escapeHtml(sz) + '</option>';
      }).join('');
    });

    row.querySelector('.gfx-remove').addEventListener('click', function () {
      if (listEl.children.length > 1) {
        row.remove();
      } else {
        window.CRA_UI.showToast('ต้องมีชิ้นงานกราฟิกอย่างน้อย 1 รายการ', 'info');
      }
    });

    listEl.appendChild(row);
    refreshIcons();
  }

  function collectServiceDetails() {
    const details = {};

    if (state.selectedServices.indexOf('บริการถ่ายภาพนิ่ง') !== -1) {
      details.photo = {
        style: document.getElementById('photo-style')?.value || '',
        focus: (document.getElementById('photo-focus')?.value || '').trim()
      };
    }

    if (state.selectedServices.indexOf('บริการถ่ายวิดีโอและตัดต่อ') !== -1) {
      const formats = [];
      const liveChannels = [];
      document.querySelectorAll('.video-format-cb:checked').forEach(function (cb) {
        const val = cb.value;
        if (val === 'คลิปสั้น (Highlight / Reels)') {
          const mins = (document.getElementById('video-short-max-min')?.value || '').trim();
          formats.push(mins ? val + ' (ไม่เกิน ' + mins + ' นาที)' : val);
        } else if (val === 'บันทึกวิดีโอฉบับเต็มตลอดงาน') {
          const mins = (document.getElementById('video-long-max-min')?.value || '').trim();
          formats.push(mins ? val + ' (ไม่เกิน ' + mins + ' นาที)' : val);
        } else if (val === 'สื่อการสอน (e-Learning / สตูดิโอ)') {
          const mins = (document.getElementById('video-elearn-max-min')?.value || '').trim();
          formats.push(mins ? val + ' (ไม่เกิน ' + mins + ' นาที)' : val);
        } else {
          formats.push(val);
        }
      });

      document.querySelectorAll('.live-channel-cb:checked').forEach(function (cb) {
        const detailInput = document.getElementById(cb.getAttribute('data-detail-id'));
        const extra = detailInput ? detailInput.value.trim() : '';
        liveChannels.push(extra ? cb.value + ' (' + extra + ')' : cb.value);
      });

      details.video = {
        formats: formats,
        liveChannels: liveChannels,
        editOption: document.getElementById('video-edit')?.value || ''
      };
    }

    if (state.selectedServices.indexOf('บริการผลิตสื่อกราฟิก') !== -1) {
      const items = [];
      document.querySelectorAll('#graphic-items-list [data-gfx-row]').forEach(function (row) {
        items.push({
          channel: row.querySelector('.gfx-channel')?.value || 'Facebook',
          size: row.querySelector('.gfx-size')?.value || '',
          quantity: Number(row.querySelector('.gfx-qty')?.value || 1)
        });
      });
      details.graphic = { items: items };
    }

    if (state.selectedServices.indexOf('บริการเผยแพร่ข่าวประชาสัมพันธ์') !== -1) {
      const channels = [];
      document.querySelectorAll('.pr-channel-cb:checked').forEach(function (cb) {
        if (cb.value === 'Facebook') {
          const pages = [];
          document.querySelectorAll('.pr-fb-page-cb:checked').forEach(function (pcb) { pages.push(pcb.value); });
          channels.push(pages.length ? 'Facebook (' + pages.join(', ') + ')' : 'Facebook');
        } else if (cb.value === 'อื่นๆ') {
          const otherTxt = (document.getElementById('pr-channel-other-text')?.value || '').trim();
          channels.push(otherTxt ? 'อื่นๆ: ' + otherTxt : 'อื่นๆ');
        } else {
          channels.push(cb.value);
        }
      });

      details.pr = {
        channels: channels,
        copy: (document.getElementById('pr-copy')?.value || '').trim()
      };
    }

    return details;
  }

  function renderWizardReview() {
    const container = document.getElementById('wizard-review-container');
    if (!container) return;

    const projName = (document.getElementById('req-project-name')?.value || '').trim() || '-';
    const priority = document.getElementById('req-priority')?.value || 'ปกติ';
    const objective = (document.getElementById('req-objective')?.value || '').trim() || '-';
    const eventDate = document.getElementById('req-event-date')?.value || '-';
    const startTime = document.getElementById('req-start-time')?.value || '-';
    const endTime = document.getElementById('req-end-time')?.value || '-';
    const location = (document.getElementById('req-location')?.value || '').trim() || '-';
    const deadline = document.getElementById('req-deadline')?.value || '-';
    const refLink = (document.getElementById('req-reference-link')?.value || '').trim() || '-';
    const details = collectServiceDetails();

    let detailsHtml = '';
    if (details.photo) {
      detailsHtml += '<div class="text-sm"><strong>ถ่ายภาพนิ่ง:</strong> ' + window.CRA_UI.escapeHtml(details.photo.style) + (details.photo.focus ? ' — ' + window.CRA_UI.escapeHtml(details.photo.focus) : '') + '</div>';
    }
    if (details.video) {
      detailsHtml += '<div class="text-sm"><strong>วิดีโอ &amp; ตัดต่อ:</strong> ' + window.CRA_UI.escapeHtml((details.video.formats || []).join(', ') || '-') + ' (' + window.CRA_UI.escapeHtml(details.video.editOption || '-') + ')</div>';
    }
    if (details.graphic && details.graphic.items && details.graphic.items.length) {
      detailsHtml += '<div class="text-sm"><strong>สื่อกราฟิก:</strong> ' + details.graphic.items.map(function (it) {
        return window.CRA_UI.escapeHtml(it.channel + ' ' + it.size + ' x' + it.quantity);
      }).join(', ') + '</div>';
    }
    if (details.pr) {
      detailsHtml += '<div class="text-sm"><strong>ข่าวประชาสัมพันธ์:</strong> ' + window.CRA_UI.escapeHtml((details.pr.channels || []).join(', ') || '-') + '</div>';
      if (details.pr.copy) {
        detailsHtml += '<div class="text-sm whitespace-pre-line text-slate-600 dark:text-slate-300 mt-1"><strong>Caption:</strong> ' + window.CRA_UI.escapeHtml(details.pr.copy) + '</div>';
      }
    }

    container.innerHTML =
      '<div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">' +
        '<div class="flex items-center justify-between"><h4 class="font-bold text-base">1. บริการที่เลือก</h4><button type="button" data-jump-step="1" class="text-xs font-bold text-blue-700 dark:text-blue-400 underline">แก้ไข</button></div>' +
        '<div class="flex flex-wrap gap-2">' + state.selectedServices.map(function (s) {
          return '<span class="px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-xs font-semibold">' + window.CRA_UI.escapeHtml(s) + '</span>';
        }).join('') + '</div>' +
      '</div>' +

      '<div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-sm">' +
        '<div class="flex items-center justify-between"><h4 class="font-bold text-base">2. ข้อมูลโครงการ</h4><button type="button" data-jump-step="2" class="text-xs font-bold text-blue-700 dark:text-blue-400 underline">แก้ไข</button></div>' +
        '<div><strong>ชื่องาน:</strong> ' + window.CRA_UI.escapeHtml(projName) + ' (' + window.CRA_UI.escapeHtml(priority) + ')</div>' +
        '<div class="whitespace-pre-line"><strong>วัตถุประสงค์:</strong> ' + window.CRA_UI.escapeHtml(objective) + '</div>' +
        '<div><strong>กำหนดส่งมอบ:</strong> ' + window.CRA_UI.formatThaiDate(deadline) + '</div>' +
        '<div><strong>วัน-เวลา / สถานที่:</strong> ' + window.CRA_UI.formatThaiDate(eventDate) + ' (' + formatTimeDisplay(startTime) + ' - ' + formatTimeDisplay(endTime) + ') • ' + window.CRA_UI.escapeHtml(location) + '</div>' +
        '<div><strong>ลิงก์แนบ:</strong> ' + window.CRA_UI.escapeHtml(refLink) + '</div>' +
      '</div>' +

      '<div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">' +
        '<div class="flex items-center justify-between"><h4 class="font-bold text-base">3. สเปกเฉพาะบริการ</h4><button type="button" data-jump-step="3" class="text-xs font-bold text-blue-700 dark:text-blue-400 underline">แก้ไข</button></div>' +
        (detailsHtml || '<div class="text-sm text-slate-500">-</div>') +
      '</div>';

    container.querySelectorAll('[data-jump-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        goToWizardStep(Number(btn.getAttribute('data-jump-step')));
      });
    });
  }

  function resetNewRequestForm() {
    document.getElementById('new-request-form')?.reset();
    state.selectedServices = [];
    state.activeServiceTab = '';
    const gfxList = document.getElementById('graphic-items-list');
    if (gfxList) gfxList.innerHTML = '';
    addGraphicItemRow();
    initWizardServiceCards();
    goToWizardStep(1);
  }

  // ==========================================================================
  // 7. VIEW 3: ปฏิทินตารางงานทีม (Calendar + Outlook)
  // ==========================================================================
  function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    const titleEl = document.getElementById('cal-month-title');
    if (!grid || !titleEl) return;

    const year = state.calendarYear;
    const month = state.calendarMonth;
    const thaiMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    titleEl.textContent = thaiMonths[month] + ' พ.ศ. ' + (year + 543);

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const visibleReqs = getVisibleRequestsForRole().filter(function (r) { return r.Status !== 'Cancelled'; });

    const dotColors = {
      Pending_Review: 'bg-amber-500',
      Need_More_Info: 'bg-rose-500',
      In_Progress: 'bg-blue-600',
      Completed: 'bg-emerald-500'
    };

    let html = '';
    for (let i = 0; i < firstDay; i++) {
      html += '<div class="cal-day-cell rounded-xl bg-slate-50/50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/60"></div>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateIso = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const dayReqs = visibleReqs.filter(function (r) {
        return String(r.Event_Date || '').slice(0, 10) === dateIso || String(r.Deadline || '').slice(0, 10) === dateIso;
      });

      html +=
        '<div class="cal-day-cell rounded-xl p-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col gap-1">' +
          '<div class="text-xs font-bold text-slate-600 dark:text-slate-300 px-1">' + day + '</div>' +
          dayReqs.slice(0, 3).map(function (r) {
            return (
              '<button type="button" data-open-detail="' + window.CRA_UI.escapeHtml(r.Req_ID) + '" class="w-full text-left px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-900/40 text-[11px] truncate flex items-center gap-1">' +
                '<span class="w-2 h-2 rounded-full shrink-0 ' + (dotColors[r.Status] || 'bg-slate-400') + '"></span>' +
                '<span class="truncate">' + window.CRA_UI.escapeHtml(r.Req_ID + ' ' + r.Project_Name) + '</span>' +
              '</button>'
            );
          }).join('') +
          (dayReqs.length > 3 ? '<div class="text-[10px] text-slate-400 px-1">+' + (dayReqs.length - 3) + ' รายการ</div>' : '') +
        '</div>';
    }

    grid.innerHTML = html;
    grid.querySelectorAll('[data-open-detail]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openRequestDetailModal(btn.getAttribute('data-open-detail'));
      });
    });
  }

  // ==========================================================================
  // 8. MODAL รายละเอียดคำขอ (เต็มจอ + คงการขึ้นบรรทัดใหม่ + สิทธิ์ Staff)
  // ==========================================================================
  function openRequestDetailModal(reqId) {
    const req = state.requests.find(function (r) { return r.Req_ID === reqId; });
    if (!req) return;

    state.activeDetailReqId = reqId;
    const role = getRole();
    const isSupervisor = isAdminOrSupervisor();
    const isStaff = role === 'staff';
    const isAssignedToMe = isRequestAssignedToCurrentUser(req);
    const isRequester = String(req.Requester_ID) === String(state.user.User_ID);

    document.getElementById('detail-req-id').textContent = req.Req_ID;
    document.getElementById('detail-status-wrap').innerHTML = window.CRA_UI.renderStatusBadge(req.Status);
    document.getElementById('detail-priority-wrap').innerHTML = window.CRA_UI.renderPriorityBadge(req.Priority);
    document.getElementById('detail-project-name').textContent = req.Project_Name || '-';

    const details = req.Service_Details || {};
    let serviceSpecsHtml = '';

    if (details.graphic && Array.isArray(details.graphic.items) && details.graphic.items.length) {
      serviceSpecsHtml +=
        '<div class="space-y-2 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-purple-700 dark:text-purple-300">รายการชิ้นงานกราฟิกที่ขอ</h4>' +
          '<ul class="space-y-1.5 text-sm sm:text-base">' +
            details.graphic.items.map(function (it, i) {
              return '<li>' + (i + 1) + '. <strong>' + window.CRA_UI.escapeHtml(it.channel) + '</strong> ขนาด ' + window.CRA_UI.escapeHtml(it.size) + ' จำนวน ' + (it.quantity || 1) + ' ชิ้น</li>';
            }).join('') +
          '</ul>' +
        '</div>';
    }

    if (details.video) {
      serviceSpecsHtml +=
        '<div class="space-y-1.5 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-orange-700 dark:text-orange-300">รายละเอียดงานวิดีโอและตัดต่อ</h4>' +
          '<div class="text-sm sm:text-base whitespace-pre-line">' + window.CRA_UI.escapeHtml((details.video.formats || []).join('\n') || details.video.format || '-') + '</div>' +
          (details.video.editOption ? '<div class="text-sm text-slate-500">การตัดต่อ: ' + window.CRA_UI.escapeHtml(details.video.editOption) + '</div>' : '') +
        '</div>';
    }

    if (details.pr) {
      serviceSpecsHtml +=
        '<div class="space-y-1.5 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-emerald-700 dark:text-emerald-300">รายละเอียดงานเผยแพร่ข่าวประชาสัมพันธ์</h4>' +
          '<div class="text-sm"><strong>ช่องทาง:</strong> ' + window.CRA_UI.escapeHtml((details.pr.channels || []).join(', ') || '-') + '</div>' +
          (details.pr.copy ? '<div class="text-sm sm:text-base whitespace-pre-line break-words mt-2 text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(details.pr.copy) + '</div>' : '') +
        '</div>';
    }

    const subtasksHtml = (req.Subtasks || []).map(function (sub) {
      const assignees = (sub.assignees || []).map(function (a) { return a.name; }).join(', ') || 'ยังไม่มอบหมาย';
      const stMeta = window.CRA_CONFIG.SUBTASK_STATUS_META[sub.status] || { label: sub.status, badgeClass: 'bg-slate-100 text-slate-700' };
      const canEditThisSubtask = req.Status === 'In_Progress' && (
        isSupervisor || (isStaff && (sub.assignees || []).some(isAssigneeMatchCurrentUser))
      );

      const staffAction = canEditThisSubtask
        ? '<select data-subtask-status="' + window.CRA_UI.escapeHtml(sub.id) + '" class="cra-input !w-auto !py-1.5 !px-3 !text-xs">' +
            '<option value="Pending"' + (sub.status === 'Pending' ? ' selected' : '') + '>รอดำเนินการ</option>' +
            '<option value="In_Progress"' + (sub.status === 'In_Progress' ? ' selected' : '') + '>กำลังดำเนินการ</option>' +
            '<option value="Completed"' + (sub.status === 'Completed' ? ' selected' : '') + '>เสร็จแล้ว</option>' +
          '</select>'
        : '<span class="px-2.5 py-1 rounded-full text-xs font-semibold ' + stMeta.badgeClass + '">' + stMeta.label + '</span>';

      return (
        '<div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">' +
          '<div>' +
            '<div class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(sub.title || sub.service) + '</div>' +
            '<div class="text-xs sm:text-sm text-slate-500">ผู้รับผิดชอบ: ' + window.CRA_UI.escapeHtml(assignees) + '</div>' +
          '</div>' +
          staffAction +
        '</div>'
      );
    }).join('');

    const timelineHtml = (req.Timeline || []).slice().reverse().map(function (t) {
      return (
        '<div class="flex items-start gap-3 text-sm">' +
          '<span class="w-2.5 h-2.5 rounded-full bg-blue-600 mt-1.5 shrink-0"></span>' +
          '<div>' +
            '<div class="font-semibold text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(t.action) + ' <span class="font-normal text-slate-500">โดย ' + window.CRA_UI.escapeHtml(t.by) + ' • ' + window.CRA_UI.formatThaiDate(t.at, true) + '</span></div>' +
            (t.note ? '<div class="text-slate-500 whitespace-pre-line">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');

    const bodyEl = document.getElementById('detail-modal-body');
    bodyEl.innerHTML =
      '<div class="grid grid-cols-1 xl:grid-cols-12 gap-8">' +
        '<div class="xl:col-span-7 space-y-6">' +
          serviceSpecsHtml +
          '<div class="space-y-2">' +
            '<h4 class="text-sm font-bold text-slate-500 uppercase">วัตถุประสงค์ / รายละเอียด</h4>' +
            '<p class="text-sm sm:text-base whitespace-pre-line break-words leading-relaxed text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</p>' +
          '</div>' +
          (req.Supervisor_Note ? (
            '<div class="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-sm whitespace-pre-line">' +
              '<strong class="text-amber-800 dark:text-amber-300">หมายเหตุหัวหน้างาน:</strong> ' + window.CRA_UI.escapeHtml(req.Supervisor_Note) +
            '</div>'
          ) : '') +
          (req.Deliverable_Link ? (
            '<div class="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-sm space-y-1">' +
              '<div class="font-bold text-emerald-800 dark:text-emerald-300">ลิงก์ส่งมอบผลงาน</div>' +
              '<a href="' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '</a>' +
              (req.Deliverable_Note ? '<p class="whitespace-pre-line text-slate-700 dark:text-slate-200 mt-1">' + window.CRA_UI.escapeHtml(req.Deliverable_Note) + '</p>' : '') +
            '</div>'
          ) : '') +
        '</div>' +

        '<div class="xl:col-span-5 space-y-6">' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 text-sm">' +
            '<div>' +
              '<div class="text-xs text-slate-400">ผู้ขอรับบริการ</div>' +
              '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Requester_Name || '-') + '</div>' +
              '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Requester_Dept || '-') + ' • ' + window.CRA_UI.escapeHtml(req.Requester_Email || '-') + '</div>' +
            '</div>' +
            '<div>' +
              '<div class="text-xs text-slate-400">วันเวลาและสถานที่</div>' +
              '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.formatThaiDate(req.Event_Date) + ' (' + formatTimeDisplay(req.Start_Time) + ' - ' + formatTimeDisplay(req.End_Time) + ')</div>' +
              '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="space-y-2.5">' +
            '<h4 class="text-sm font-bold text-slate-700 dark:text-slate-200">งานย่อยและผู้รับผิดชอบ</h4>' +
            (subtasksHtml || '<p class="text-sm text-slate-400">ยังไม่มีงานย่อย</p>') +
          '</div>' +

          '<div class="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">' +
            '<h4 class="text-sm font-bold text-slate-700 dark:text-slate-200">ประวัติการดำเนินงาน (Timeline)</h4>' +
            '<div class="space-y-2.5">' + (timelineHtml || '-') + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    // ผูกเปลี่ยนสถานะงานย่อย
    bodyEl.querySelectorAll('[data-subtask-status]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        const subId = sel.getAttribute('data-subtask-status');
        const nextStatus = sel.value;
        const res = await window.CRA_API.updateSubtaskStatus(req.Req_ID, subId, nextStatus, '');
        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'อัปเดตสถานะไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message, 'success');
        await reloadAll();
        openRequestDetailModal(req.Req_ID);
      });
    });

    // Footer ปุ่ม Outlook & Action Buttons
    const footerEl = document.getElementById('detail-modal-footer');
    let rightBtns = '';

    if (isSupervisor && (req.Status === 'Pending_Review' || req.Status === 'Need_More_Info' || req.Status === 'In_Progress')) {
      rightBtns += '<button type="button" id="btn-detail-more-info" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">ขอข้อมูลเพิ่ม</button>';
      rightBtns += '<button type="button" id="btn-detail-assign" class="btn-cra-primary px-4 py-2 text-xs">มอบหมายงาน</button>';
    }

    if (isRequester && req.Status === 'Need_More_Info') {
      rightBtns += '<button type="button" id="btn-detail-resubmit" class="btn-cra-primary px-4 py-2 text-xs">แก้ไขและส่งข้อมูลเพิ่ม</button>';
    }

    if ((isSupervisor || (isStaff && isAssignedToMe)) && req.Status === 'In_Progress') {
      rightBtns += '<button type="button" id="btn-detail-deliver" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">ส่งมอบผลงาน</button>';
    }

    if ((isSupervisor || isRequester) && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      rightBtns += '<button type="button" id="btn-detail-cancel" class="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold">ยกเลิกคำขอ</button>';
    }

    footerEl.innerHTML =
      '<div class="flex flex-wrap items-center gap-2">' +
        '<button type="button" id="btn-detail-outlook-web" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">Outlook Web</button>' +
        '<button type="button" id="btn-detail-ics" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">.ics</button>' +
      '</div>' +
      '<div class="flex flex-wrap items-center gap-2">' + rightBtns + '</div>';

    document.getElementById('btn-detail-outlook-web')?.addEventListener('click', function () { window.CRA_UI.openOutlookWebCalendar(req); });
    document.getElementById('btn-detail-ics')?.addEventListener('click', function () { window.CRA_UI.downloadRequestIcs(req); });

    document.getElementById('btn-detail-assign')?.addEventListener('click', function () { openAssignModal(req); });
    document.getElementById('btn-detail-more-info')?.addEventListener('click', function () {
      document.getElementById('more-info-req-id').value = req.Req_ID;
      document.getElementById('more-info-note').value = '';
      document.getElementById('more-info-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-deliver')?.addEventListener('click', function () {
      document.getElementById('deliver-req-id').value = req.Req_ID;
      document.getElementById('deliver-link').value = req.Deliverable_Link || '';
      document.getElementById('deliver-note').value = req.Deliverable_Note || '';
      document.getElementById('deliver-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-resubmit')?.addEventListener('click', function () {
      document.getElementById('resubmit-req-id').value = req.Req_ID;
      document.getElementById('resubmit-sup-note-box').textContent = 'หมายเหตุจากหัวหน้างาน: ' + (req.Supervisor_Note || '-');
      document.getElementById('resubmit-objective').value = req.Objective || '';
      document.getElementById('resubmit-location').value = req.Location || '';
      document.getElementById('resubmit-ref-link').value = req.Reference_Link || '';
      document.getElementById('resubmit-reply-note').value = '';
      document.getElementById('resubmit-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-cancel')?.addEventListener('click', async function () {
      const ok = await window.CRA_UI.showConfirm({
        title: 'ยืนยันการยกเลิกคำขอ',
        message: 'ต้องการยกเลิกคำขอรหัส ' + req.Req_ID + ' ใช่หรือไม่?',
        confirmText: 'ยกเลิกคำขอ',
        variant: 'danger'
      });
      if (!ok) return;
      const res = await window.CRA_API.cancelRequest(req.Req_ID, 'ยกเลิกโดยผู้ใช้งาน');
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ยกเลิกไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'info');
      closeModal('request-detail-modal');
      await reloadAll();
    });

    document.getElementById('request-detail-modal').classList.remove('hidden');
  }

  // ==========================================================================
  // 9. MODAL มอบหมายงานย่อย (Supervisor / Admin)
  // ==========================================================================
  function openAssignModal(req) {
    document.getElementById('assign-req-id').value = req.Req_ID;
    document.getElementById('assign-supervisor-note').value = req.Supervisor_Note || '';

    state.assignSubtasksDraft = (req.Subtasks || []).map(function (s, idx) {
      return {
        id: s.id || ('SUB-' + (idx + 1)),
        service: s.service || s.title || 'งานย่อย',
        title: s.title || s.service || 'งานย่อย',
        assignees: Array.isArray(s.assignees) ? s.assignees.slice() : [],
        status: s.status || 'Pending',
        note: s.note || ''
      };
    });

    renderAssignSubtasksRows();
    document.getElementById('assign-modal').classList.remove('hidden');
  }

  function renderAssignSubtasksRows() {
    const listEl = document.getElementById('assign-subtasks-list');
    if (!listEl) return;

    const staffPool = state.staffList.length ? state.staffList : [];

    listEl.innerHTML = state.assignSubtasksDraft.map(function (sub, idx) {
      const assignedIds = (sub.assignees || []).map(function (a) { return a.userId; });

      return (
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">' +
          '<div class="flex items-center gap-2">' +
            '<input type="text" data-sub-title="' + idx + '" class="cra-input !text-sm font-semibold flex-1" value="' + window.CRA_UI.escapeHtml(sub.title) + '" />' +
            (state.assignSubtasksDraft.length > 1 ? '<button type="button" data-remove-sub="' + idx + '" class="p-2 text-rose-600 hover:bg-rose-50 rounded-xl"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' : '') +
          '</div>' +
          '<div class="flex flex-wrap gap-2">' +
            staffPool.map(function (st) {
              const checked = assignedIds.indexOf(st.User_ID) !== -1;
              const fullName = st.FirstName + ' ' + st.LastName;
              return (
                '<label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer">' +
                  '<input type="checkbox" class="sub-assignee-cb w-4 h-4 rounded text-blue-600" data-sub-idx="' + idx + '" data-uid="' + window.CRA_UI.escapeHtml(st.User_ID) + '" data-name="' + window.CRA_UI.escapeHtml(fullName) + '" data-email="' + window.CRA_UI.escapeHtml(st.Email) + '"' + (checked ? ' checked' : '') + ' />' +
                  '<span>' + window.CRA_UI.escapeHtml(fullName) + '</span>' +
                '</label>'
              );
            }).join('') +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-sub-title]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        const i = Number(inp.getAttribute('data-sub-title'));
        state.assignSubtasksDraft[i].title = inp.value;
        state.assignSubtasksDraft[i].service = inp.value;
      });
    });

    listEl.querySelectorAll('[data-remove-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const i = Number(btn.getAttribute('data-remove-sub'));
        state.assignSubtasksDraft.splice(i, 1);
        renderAssignSubtasksRows();
      });
    });

    refreshIcons();
  }

  // ==========================================================================
  // 8. หน้าดูรายละเอียดคำขอเต็มหน้า (3 คอลัมน์: ข้อมูลลูกค้า | สิ่งที่ต้องทำ | ประวัติ)
  // ==========================================================================
  function openRequestDetailModal(reqId) {
    const req = state.requests.find(function (r) { return r.Req_ID === reqId; });
    if (!req) return;

    state.activeDetailReqId = reqId;
    const role = getRole();
    const isSupervisor = isAdminOrSupervisor();
    const isStaff = role === 'staff';
    const isAssignedToMe = isRequestAssignedToCurrentUser(req);
    const isRequester = String(req.Requester_ID) === String(state.user.User_ID);

    document.getElementById('detail-page-req-id').textContent = req.Req_ID;
    document.getElementById('detail-page-status-wrap').innerHTML = window.CRA_UI.renderStatusBadge(req.Status);
    document.getElementById('detail-page-priority-wrap').innerHTML = window.CRA_UI.renderPriorityBadge(req.Priority);
    document.getElementById('detail-page-project-name').textContent = req.Project_Name || '-';

    const details = req.Service_Details || {};
    let serviceSpecsHtml = '';

    if (details.graphic && Array.isArray(details.graphic.items) && details.graphic.items.length) {
      serviceSpecsHtml +=
        '<div class="space-y-2 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-purple-700 dark:text-purple-300">รายการชิ้นงานกราฟิกที่ขอ</h4>' +
          '<ul class="space-y-1.5 text-sm sm:text-base">' +
            details.graphic.items.map(function (it, i) {
              return '<li>' + (i + 1) + '. <strong>' + window.CRA_UI.escapeHtml(it.channel) + '</strong> ขนาด ' + window.CRA_UI.escapeHtml(it.size) + ' จำนวน ' + (it.quantity || 1) + ' ชิ้น</li>';
            }).join('') +
          '</ul>' +
        '</div>';
    }

    if (details.video) {
      serviceSpecsHtml +=
        '<div class="space-y-1.5 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-orange-700 dark:text-orange-300">รายละเอียดงานวิดีโอและตัดต่อ</h4>' +
          '<div class="text-sm sm:text-base whitespace-pre-line">' + window.CRA_UI.escapeHtml((details.video.formats || []).join('\n') || details.video.format || '-') + '</div>' +
          (details.video.editOption ? '<div class="text-sm text-slate-500">การตัดต่อ: ' + window.CRA_UI.escapeHtml(details.video.editOption) + '</div>' : '') +
        '</div>';
    }

    if (details.pr) {
      serviceSpecsHtml +=
        '<div class="space-y-1.5 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-emerald-700 dark:text-emerald-300">รายละเอียดงานเผยแพร่ข่าวประชาสัมพันธ์</h4>' +
          '<div class="text-sm"><strong>ช่องทาง:</strong> ' + window.CRA_UI.escapeHtml((details.pr.channels || []).join(', ') || '-') + '</div>' +
          (details.pr.copy ? '<div class="text-sm sm:text-base whitespace-pre-line break-words mt-2 text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(details.pr.copy) + '</div>' : '') +
        '</div>';
    }

    const subtasksHtml = (req.Subtasks || []).map(function (sub) {
      const assignees = (sub.assignees || []).map(function (a) { return a.name; }).join(', ') || 'ยังไม่มอบหมาย';
      const stMeta = window.CRA_CONFIG.SUBTASK_STATUS_META[sub.status] || { label: sub.status, badgeClass: 'bg-slate-100 text-slate-700' };
      const canEditThisSubtask = req.Status === 'In_Progress' && (
        isSupervisor || (isStaff && (sub.assignees || []).some(isAssigneeMatchCurrentUser))
      );

      const staffAction = canEditThisSubtask
        ? '<select data-subtask-status="' + window.CRA_UI.escapeHtml(sub.id) + '" class="cra-input !w-auto !py-1.5 !px-3 !text-xs">' +
            '<option value="Pending"' + (sub.status === 'Pending' ? ' selected' : '') + '>รอดำเนินการ</option>' +
            '<option value="In_Progress"' + (sub.status === 'In_Progress' ? ' selected' : '') + '>กำลังดำเนินการ</option>' +
            '<option value="Completed"' + (sub.status === 'Completed' ? ' selected' : '') + '>เสร็จแล้ว</option>' +
          '</select>'
        : '<span class="px-2.5 py-1 rounded-full text-xs font-semibold ' + stMeta.badgeClass + '">' + stMeta.label + '</span>';

      return (
        '<div class="py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">' +
          '<div class="min-w-0">' +
            '<div class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(sub.title || sub.service) + '</div>' +
            '<div class="text-xs sm:text-sm text-slate-500">ผู้รับผิดชอบ: ' + window.CRA_UI.escapeHtml(assignees) + '</div>' +
          '</div>' +
          staffAction +
        '</div>'
      );
    }).join('');

    const timelineHtml = (req.Timeline || []).slice().reverse().map(function (t) {
      return (
        '<div class="relative pl-5 pb-4 border-l-2 border-blue-200 dark:border-blue-900 last:border-transparent text-sm">' +
          '<span class="w-2.5 h-2.5 rounded-full bg-blue-600 absolute -left-[6px] top-1.5"></span>' +
          '<div class="font-semibold text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(t.action) + '</div>' +
          '<div class="text-xs text-slate-500 mt-0.5">โดย ' + window.CRA_UI.escapeHtml(t.by) + ' • ' + window.CRA_UI.formatThaiDate(t.at, true) + '</div>' +
          (t.note ? '<div class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line mt-1">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
        '</div>'
      );
    }).join('');

    const bodyEl = document.getElementById('detail-page-body');
    bodyEl.innerHTML =
      // คอลัมน์ 1: ข้อมูลที่ลูกค้าส่งมา
      '<div class="lg:col-span-5 space-y-5 lg:pr-6 lg:border-r border-slate-200 dark:border-slate-800">' +
        '<h3 class="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">1. ข้อมูลที่ลูกค้าส่งมา</h3>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 text-sm">' +
          '<div>' +
            '<div class="text-xs text-slate-400">ผู้ขอรับบริการ</div>' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Requester_Name || '-') + '</div>' +
            '<div class="text-xs text-slate-500 break-all">' + window.CRA_UI.escapeHtml(req.Requester_Dept || '-') + ' • ' + window.CRA_UI.escapeHtml(req.Requester_Email || '-') + '</div>' +
          '</div>' +
          '<div>' +
            '<div class="text-xs text-slate-400">วันเวลาและสถานที่</div>' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.formatThaiDate(req.Event_Date) + ' (' + formatTimeDisplay(req.Start_Time) + ' - ' + formatTimeDisplay(req.End_Time) + ')</div>' +
            '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div>' +
          '</div>' +
        '</div>' +
        serviceSpecsHtml +
        '<div class="space-y-1.5">' +
          '<h4 class="text-sm font-bold text-slate-700 dark:text-slate-200">วัตถุประสงค์ / รายละเอียด</h4>' +
          '<p class="text-sm sm:text-base whitespace-pre-line break-words leading-relaxed text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</p>' +
        '</div>' +
        (req.Reference_Link ? (
          '<div class="text-sm pt-2">' +
            '<span class="text-slate-400">ลิงก์แนบจากผู้ขอ: </span>' +
            '<a href="' + window.CRA_UI.escapeHtml(req.Reference_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Reference_Link) + '</a>' +
          '</div>'
        ) : '') +
      '</div>' +

      // คอลัมน์ 2: สิ่งที่ต้องทำ
      '<div class="lg:col-span-4 space-y-5 lg:pr-6 lg:border-r border-slate-200 dark:border-slate-800">' +
        '<h3 class="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">2. สิ่งที่ต้องทำ</h3>' +
        '<div class="space-y-1">' + (subtasksHtml || '<p class="text-sm text-slate-400">ยังไม่มีงานย่อย</p>') + '</div>' +
        (req.Supervisor_Note ? (
          '<div class="pt-2 space-y-1 text-sm">' +
            '<div class="font-bold text-amber-700 dark:text-amber-300">หมายเหตุหัวหน้างาน</div>' +
            '<p class="whitespace-pre-line text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(req.Supervisor_Note) + '</p>' +
          '</div>'
        ) : '') +
        (req.Deliverable_Link ? (
          '<div class="pt-3 border-t border-slate-200 dark:border-slate-800 text-sm space-y-1">' +
            '<div class="font-bold text-emerald-700 dark:text-emerald-300">ลิงก์ส่งมอบผลงาน</div>' +
            '<a href="' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '</a>' +
            (req.Deliverable_Note ? '<p class="whitespace-pre-line text-slate-700 dark:text-slate-200 mt-1">' + window.CRA_UI.escapeHtml(req.Deliverable_Note) + '</p>' : '') +
          '</div>'
        ) : '') +
      '</div>' +

      // คอลัมน์ 3: ประวัติ (Timeline)
      '<div class="lg:col-span-3 space-y-5">' +
        '<h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">3. ประวัติการดำเนินงาน</h3>' +
        '<div class="space-y-1">' + (timelineHtml || '<p class="text-sm text-slate-400">-</p>') + '</div>' +
      '</div>';

    // ผูกเปลี่ยนสถานะงานย่อย
    bodyEl.querySelectorAll('[data-subtask-status]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        const subId = sel.getAttribute('data-subtask-status');
        const nextStatus = sel.value;
        const res = await window.CRA_API.updateSubtaskStatus(req.Req_ID, subId, nextStatus, '');
        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'อัปเดตสถานะไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message, 'success');
        await reloadAll();
        openRequestDetailModal(req.Req_ID);
      });
    });

    // ปุ่ม Action ด้านบนหน้าเต็ม
    const actionsEl = document.getElementById('detail-page-actions');
    let actionBtns =
      '<button type="button" id="btn-detail-outlook-web" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">Outlook Web</button>' +
      '<button type="button" id="btn-detail-ics" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">.ics</button>';

    if (isSupervisor && (req.Status === 'Pending_Review' || req.Status === 'Need_More_Info' || req.Status === 'In_Progress')) {
      actionBtns += '<button type="button" id="btn-detail-more-info" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">ขอข้อมูลเพิ่ม</button>';
      actionBtns += '<button type="button" id="btn-detail-assign" class="btn-cra-primary px-4 py-2 text-xs">มอบหมายงาน</button>';
    }

    if (isRequester && req.Status === 'Need_More_Info') {
      actionBtns += '<button type="button" id="btn-detail-resubmit" class="btn-cra-primary px-4 py-2 text-xs">แก้ไขและส่งข้อมูลเพิ่ม</button>';
    }

    if ((isSupervisor || (isStaff && isAssignedToMe)) && req.Status === 'In_Progress') {
      actionBtns += '<button type="button" id="btn-detail-deliver" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">ส่งมอบผลงาน</button>';
    }

    if ((isSupervisor || isRequester) && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      actionBtns += '<button type="button" id="btn-detail-cancel" class="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold">ยกเลิกคำขอ</button>';
    }

    actionsEl.innerHTML = actionBtns;

    document.getElementById('btn-detail-outlook-web')?.addEventListener('click', function () { window.CRA_UI.openOutlookWebCalendar(req); });
    document.getElementById('btn-detail-ics')?.addEventListener('click', function () { window.CRA_UI.downloadRequestIcs(req); });

    document.getElementById('btn-detail-assign')?.addEventListener('click', function () { openAssignModal(req); });
    document.getElementById('btn-detail-more-info')?.addEventListener('click', function () {
      document.getElementById('more-info-req-id').value = req.Req_ID;
      document.getElementById('more-info-note').value = '';
      document.getElementById('more-info-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-deliver')?.addEventListener('click', function () {
      document.getElementById('deliver-req-id').value = req.Req_ID;
      document.getElementById('deliver-link').value = req.Deliverable_Link || '';
      document.getElementById('deliver-note').value = req.Deliverable_Note || '';
      document.getElementById('deliver-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-resubmit')?.addEventListener('click', function () {
      document.getElementById('resubmit-req-id').value = req.Req_ID;
      document.getElementById('resubmit-sup-note-box').textContent = 'หมายเหตุจากหัวหน้างาน: ' + (req.Supervisor_Note || '-');
      document.getElementById('resubmit-objective').value = req.Objective || '';
      document.getElementById('resubmit-location').value = req.Location || '';
      document.getElementById('resubmit-ref-link').value = req.Reference_Link || '';
      document.getElementById('resubmit-reply-note').value = '';
      document.getElementById('resubmit-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-cancel')?.addEventListener('click', async function () {
      const ok = await window.CRA_UI.showConfirm({
        title: 'ยืนยันการยกเลิกคำขอ',
        message: 'ต้องการยกเลิกคำขอรหัส ' + req.Req_ID + ' ใช่หรือไม่?',
        confirmText: 'ยกเลิกคำขอ',
        variant: 'danger'
      });
      if (!ok) return;
      const res = await window.CRA_API.cancelRequest(req.Req_ID, 'ยกเลิกโดยผู้ใช้งาน');
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ยกเลิกไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'info');
      switchView('requests');
      await reloadAll();
    });

    switchView('request-detail');
  }

  // ==========================================================================
  // 9. MODAL มอบหมายงานย่อย (Supervisor / Admin)
  // ==========================================================================
    document.getElementById('btn-back-from-detail')?.addEventListener('click', function () {
      state.activeDetailReqId = null;
      switchView('requests');
    });

    document.getElementById('btn-open-drawer')?.addEventListener('click', openMobileDrawer);
  // ==========================================================================
  // 8. หน้าดูรายละเอียดคำขอเต็มหน้า (3 คอลัมน์: ข้อมูลลูกค้า | สิ่งที่ต้องทำ | ประวัติ)
  // ==========================================================================
  function openRequestDetailModal(reqId) {
    const req = state.requests.find(function (r) { return r.Req_ID === reqId; });
    if (!req) return;

    state.activeDetailReqId = reqId;
    const role = getRole();
    const isSupervisor = isAdminOrSupervisor();
    const isStaff = role === 'staff';
    const isAssignedToMe = isRequestAssignedToCurrentUser(req);
    const isRequester = String(req.Requester_ID) === String(state.user.User_ID);

    document.getElementById('detail-page-req-id').textContent = req.Req_ID;
    document.getElementById('detail-page-status-wrap').innerHTML = window.CRA_UI.renderStatusBadge(req.Status);
    document.getElementById('detail-page-priority-wrap').innerHTML = window.CRA_UI.renderPriorityBadge(req.Priority);
    document.getElementById('detail-page-project-name').textContent = req.Project_Name || '-';

    const details = req.Service_Details || {};
    let serviceSpecsHtml = '';

    if (details.graphic && Array.isArray(details.graphic.items) && details.graphic.items.length) {
      serviceSpecsHtml +=
        '<div class="space-y-2 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-purple-700 dark:text-purple-300">รายการชิ้นงานกราฟิกที่ขอ</h4>' +
          '<ul class="space-y-1.5 text-sm sm:text-base">' +
            details.graphic.items.map(function (it, i) {
              return '<li>' + (i + 1) + '. <strong>' + window.CRA_UI.escapeHtml(it.channel) + '</strong> ขนาด ' + window.CRA_UI.escapeHtml(it.size) + ' จำนวน ' + (it.quantity || 1) + ' ชิ้น</li>';
            }).join('') +
          '</ul>' +
        '</div>';
    }

    if (details.video) {
      serviceSpecsHtml +=
        '<div class="space-y-1.5 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-orange-700 dark:text-orange-300">รายละเอียดงานวิดีโอและตัดต่อ</h4>' +
          '<div class="text-sm sm:text-base whitespace-pre-line">' + window.CRA_UI.escapeHtml((details.video.formats || []).join('\n') || details.video.format || '-') + '</div>' +
          (details.video.editOption ? '<div class="text-sm text-slate-500">การตัดต่อ: ' + window.CRA_UI.escapeHtml(details.video.editOption) + '</div>' : '') +
        '</div>';
    }

    if (details.pr) {
      serviceSpecsHtml +=
        '<div class="space-y-1.5 pb-5 border-b border-slate-200 dark:border-slate-800">' +
          '<h4 class="text-sm font-bold text-emerald-700 dark:text-emerald-300">รายละเอียดงานเผยแพร่ข่าวประชาสัมพันธ์</h4>' +
          '<div class="text-sm"><strong>ช่องทาง:</strong> ' + window.CRA_UI.escapeHtml((details.pr.channels || []).join(', ') || '-') + '</div>' +
          (details.pr.copy ? '<div class="text-sm sm:text-base whitespace-pre-line break-words mt-2 text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(details.pr.copy) + '</div>' : '') +
        '</div>';
    }

    const subtasksHtml = (req.Subtasks || []).map(function (sub) {
      const assignees = (sub.assignees || []).map(function (a) { return a.name; }).join(', ') || 'ยังไม่มอบหมาย';
      const stMeta = window.CRA_CONFIG.SUBTASK_STATUS_META[sub.status] || { label: sub.status, badgeClass: 'bg-slate-100 text-slate-700' };
      const canEditThisSubtask = req.Status === 'In_Progress' && (
        isSupervisor || (isStaff && (sub.assignees || []).some(isAssigneeMatchCurrentUser))
      );

      const staffAction = canEditThisSubtask
        ? '<select data-subtask-status="' + window.CRA_UI.escapeHtml(sub.id) + '" class="cra-input !w-auto !py-1.5 !px-3 !text-xs">' +
            '<option value="Pending"' + (sub.status === 'Pending' ? ' selected' : '') + '>รอดำเนินการ</option>' +
            '<option value="In_Progress"' + (sub.status === 'In_Progress' ? ' selected' : '') + '>กำลังดำเนินการ</option>' +
            '<option value="Completed"' + (sub.status === 'Completed' ? ' selected' : '') + '>เสร็จแล้ว</option>' +
          '</select>'
        : '<span class="px-2.5 py-1 rounded-full text-xs font-semibold ' + stMeta.badgeClass + '">' + stMeta.label + '</span>';

      return (
        '<div class="py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">' +
          '<div class="min-w-0">' +
            '<div class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(sub.title || sub.service) + '</div>' +
            '<div class="text-xs sm:text-sm text-slate-500">ผู้รับผิดชอบ: ' + window.CRA_UI.escapeHtml(assignees) + '</div>' +
          '</div>' +
          staffAction +
        '</div>'
      );
    }).join('');

    const timelineHtml = (req.Timeline || []).slice().reverse().map(function (t) {
      return (
        '<div class="relative pl-5 pb-4 border-l-2 border-blue-200 dark:border-blue-900 last:border-transparent text-sm">' +
          '<span class="w-2.5 h-2.5 rounded-full bg-blue-600 absolute -left-[6px] top-1.5"></span>' +
          '<div class="font-semibold text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(t.action) + '</div>' +
          '<div class="text-xs text-slate-500 mt-0.5">โดย ' + window.CRA_UI.escapeHtml(t.by) + ' • ' + window.CRA_UI.formatThaiDate(t.at, true) + '</div>' +
          (t.note ? '<div class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line mt-1">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
        '</div>'
      );
    }).join('');

    const bodyEl = document.getElementById('detail-page-body');
    bodyEl.innerHTML =
      '<div class="lg:col-span-5 space-y-5 lg:pr-6 lg:border-r border-slate-200 dark:border-slate-800">' +
        '<h3 class="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">1. ข้อมูลที่ลูกค้าส่งมา</h3>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 text-sm">' +
          '<div>' +
            '<div class="text-xs text-slate-400">ผู้ขอรับบริการ</div>' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Requester_Name || '-') + '</div>' +
            '<div class="text-xs text-slate-500 break-all">' + window.CRA_UI.escapeHtml(req.Requester_Dept || '-') + ' • ' + window.CRA_UI.escapeHtml(req.Requester_Email || '-') + '</div>' +
          '</div>' +
          '<div>' +
            '<div class="text-xs text-slate-400">วันเวลาและสถานที่</div>' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.formatThaiDate(req.Event_Date) + ' (' + formatTimeDisplay(req.Start_Time) + ' - ' + formatTimeDisplay(req.End_Time) + ')</div>' +
            '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div>' +
          '</div>' +
        '</div>' +
        serviceSpecsHtml +
        '<div class="space-y-1.5">' +
          '<h4 class="text-sm font-bold text-slate-700 dark:text-slate-200">วัตถุประสงค์ / รายละเอียด</h4>' +
          '<p class="text-sm sm:text-base whitespace-pre-line break-words leading-relaxed text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</p>' +
        '</div>' +
        (req.Reference_Link ? (
          '<div class="text-sm pt-2">' +
            '<span class="text-slate-400">ลิงก์แนบจากผู้ขอ: </span>' +
            '<a href="' + window.CRA_UI.escapeHtml(req.Reference_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Reference_Link) + '</a>' +
          '</div>'
        ) : '') +
      '</div>' +

      '<div class="lg:col-span-4 space-y-5 lg:pr-6 lg:border-r border-slate-200 dark:border-slate-800">' +
        '<h3 class="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">2. สิ่งที่ต้องทำ</h3>' +
        '<div class="space-y-1">' + (subtasksHtml || '<p class="text-sm text-slate-400">ยังไม่มีงานย่อย</p>') + '</div>' +
        (req.Supervisor_Note ? (
          '<div class="pt-2 space-y-1 text-sm">' +
            '<div class="font-bold text-amber-700 dark:text-amber-300">หมายเหตุหัวหน้างาน</div>' +
            '<p class="whitespace-pre-line text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(req.Supervisor_Note) + '</p>' +
          '</div>'
        ) : '') +
        (req.Deliverable_Link ? (
          '<div class="pt-3 border-t border-slate-200 dark:border-slate-800 text-sm space-y-1">' +
            '<div class="font-bold text-emerald-700 dark:text-emerald-300">ลิงก์ส่งมอบผลงาน</div>' +
            '<a href="' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '</a>' +
            (req.Deliverable_Note ? '<p class="whitespace-pre-line text-slate-700 dark:text-slate-200 mt-1">' + window.CRA_UI.escapeHtml(req.Deliverable_Note) + '</p>' : '') +
          '</div>'
        ) : '') +
      '</div>' +

      '<div class="lg:col-span-3 space-y-5">' +
        '<h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">3. ประวัติการดำเนินงาน</h3>' +
        '<div class="space-y-1">' + (timelineHtml || '<p class="text-sm text-slate-400">-</p>') + '</div>' +
      '</div>';

    bodyEl.querySelectorAll('[data-subtask-status]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        const subId = sel.getAttribute('data-subtask-status');
        const nextStatus = sel.value;
        const res = await window.CRA_API.updateSubtaskStatus(req.Req_ID, subId, nextStatus, '');
        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'อัปเดตสถานะไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message, 'success');
        await reloadAll();
        openRequestDetailModal(req.Req_ID);
      });
    });

    const actionsEl = document.getElementById('detail-page-actions');
    let actionBtns =
      '<button type="button" id="btn-detail-outlook-web" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">Outlook Web</button>' +
      '<button type="button" id="btn-detail-ics" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">.ics</button>';

    if (isSupervisor && (req.Status === 'Pending_Review' || req.Status === 'Need_More_Info' || req.Status === 'In_Progress')) {
      actionBtns += '<button type="button" id="btn-detail-more-info" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">ขอข้อมูลเพิ่ม</button>';
      actionBtns += '<button type="button" id="btn-detail-assign" class="btn-cra-primary px-4 py-2 text-xs">มอบหมายงาน</button>';
    }

    if (isRequester && req.Status === 'Need_More_Info') {
      actionBtns += '<button type="button" id="btn-detail-resubmit" class="btn-cra-primary px-4 py-2 text-xs">แก้ไขและส่งข้อมูลเพิ่ม</button>';
    }

    if ((isSupervisor || (isStaff && isAssignedToMe)) && req.Status === 'In_Progress') {
      actionBtns += '<button type="button" id="btn-detail-deliver" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">ส่งมอบผลงาน</button>';
    }

    if ((isSupervisor || isRequester) && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      actionBtns += '<button type="button" id="btn-detail-cancel" class="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold">ยกเลิกคำขอ</button>';
    }

    actionsEl.innerHTML = actionBtns;

    document.getElementById('btn-detail-outlook-web')?.addEventListener('click', function () { window.CRA_UI.openOutlookWebCalendar(req); });
    document.getElementById('btn-detail-ics')?.addEventListener('click', function () { window.CRA_UI.downloadRequestIcs(req); });

    document.getElementById('btn-detail-assign')?.addEventListener('click', function () { openAssignModal(req); });
    document.getElementById('btn-detail-more-info')?.addEventListener('click', function () {
      document.getElementById('more-info-req-id').value = req.Req_ID;
      document.getElementById('more-info-note').value = '';
      document.getElementById('more-info-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-deliver')?.addEventListener('click', function () {
      document.getElementById('deliver-req-id').value = req.Req_ID;
      document.getElementById('deliver-link').value = req.Deliverable_Link || '';
      document.getElementById('deliver-note').value = req.Deliverable_Note || '';
      document.getElementById('deliver-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-resubmit')?.addEventListener('click', function () {
      document.getElementById('resubmit-req-id').value = req.Req_ID;
      document.getElementById('resubmit-sup-note-box').textContent = 'หมายเหตุจากหัวหน้างาน: ' + (req.Supervisor_Note || '-');
      document.getElementById('resubmit-objective').value = req.Objective || '';
      document.getElementById('resubmit-location').value = req.Location || '';
      document.getElementById('resubmit-ref-link').value = req.Reference_Link || '';
      document.getElementById('resubmit-reply-note').value = '';
      document.getElementById('resubmit-modal').classList.remove('hidden');
    });
    document.getElementById('btn-detail-cancel')?.addEventListener('click', async function () {
      const ok = await window.CRA_UI.showConfirm({
        title: 'ยืนยันการยกเลิกคำขอ',
        message: 'ต้องการยกเลิกคำขอรหัส ' + req.Req_ID + ' ใช่หรือไม่?',
        confirmText: 'ยกเลิกคำขอ',
        variant: 'danger'
      });
      if (!ok) return;
      const res = await window.CRA_API.cancelRequest(req.Req_ID, 'ยกเลิกโดยผู้ใช้งาน');
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ยกเลิกไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'info');
      switchView('requests');
      await reloadAll();
    });

    switchView('request-detail');
  }

  // ==========================================================================
  // 9. MODAL มอบหมายงานย่อย (Supervisor / Admin)
  // ==========================================================================
  function openAssignModal(req) {
    document.getElementById('assign-req-id').value = req.Req_ID;
    document.getElementById('assign-supervisor-note').value = req.Supervisor_Note || '';

    state.assignSubtasksDraft = (req.Subtasks || []).map(function (s, idx) {
      return {
        id: s.id || ('SUB-' + (idx + 1)),
        service: s.service || s.title || 'งานย่อย',
        title: s.title || s.service || 'งานย่อย',
        assignees: Array.isArray(s.assignees) ? s.assignees.slice() : [],
        status: s.status || 'Pending',
        note: s.note || ''
      };
    });

    renderAssignSubtasksRows();
    document.getElementById('assign-modal').classList.remove('hidden');
  }

  function renderAssignSubtasksRows() {
  // ==========================================================================
  // 8. หน้าดูรายละเอียดคำขอเต็มหน้า (3 คอลัมน์: ข้อมูลลูกค้า | สิ่งที่ต้องทำ | ประวัติ)
  // ==========================================================================
  function applyRolePermissionsToUi() {
    const user = state.user || {};
    const role = getRole();
    const isAdmin = role === 'admin';
    const isSupervisorOrAdmin = isAdminOrSupervisor();

    const fullName = ((user.FirstName || '') + ' ' + (user.LastName || '')).trim() || user.Email || 'ผู้ใช้งาน';
    const avatarEl = document.getElementById('sidebar-user-avatar');
    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');

    if (avatarEl) avatarEl.textContent = fullName.charAt(0).toUpperCase() || 'U';
    if (nameEl) nameEl.textContent = fullName;
    if (roleEl) {
      const roleLabels = {
        admin: 'ผู้ดูแลระบบ (Admin)',
        supervisor: 'หัวหน้างาน',
        staff: 'เจ้าหน้าที่ทีมงาน',
        user: 'ผู้ขอรับบริการ'
      };
      roleEl.textContent = roleLabels[role] || role;
    }

    const supNav = document.getElementById('supervisor-nav-group');
    if (supNav) supNav.classList.toggle('hidden', !isSupervisorOrAdmin);

    const usersNavBtn = document.querySelector('.nav-item[data-nav="users"]');
    const tplNavBtn = document.querySelector('.nav-item[data-nav="templates"]');
    if (usersNavBtn) usersNavBtn.classList.toggle('hidden', !isAdmin);
    if (tplNavBtn) tplNavBtn.classList.toggle('hidden', !isAdmin);

    const myTasksWrap = document.getElementById('filter-my-tasks-wrap');
    const myTasksCb = document.getElementById('filter-my-tasks');
    if (myTasksWrap) myTasksWrap.classList.toggle('hidden', role !== 'staff');
    if (myTasksCb && role === 'staff' && myTasksCb.dataset.initialized !== 'true') {
      myTasksCb.checked = true;
      myTasksCb.dataset.initialized = 'true';
    }

    const navReqLabel = document.getElementById('nav-label-requests');
    if (navReqLabel) {
      navReqLabel.textContent = role === 'staff' ? 'งานที่ได้รับมอบหมาย' : 'รายการคำขอรับบริการ';
    }

    const demoSwitcher = document.getElementById('sidebar-demo-switcher');
    if (demoSwitcher && window.CRA_API && window.CRA_API.isDemoMode()) {
      demoSwitcher.classList.remove('hidden');
    }
  }

  async function reloadAll() {
    state.isLoading = true;
    renderRequestsLoading();

    const [reqRes, staffRes] = await Promise.all([
      window.CRA_API.getRequests(),
      window.CRA_API.getStaffList()
    ]);

    state.isLoading = false;

    if (reqRes && reqRes.code === 'UNAUTHORIZED') {
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
      return;
    }

    if (reqRes && reqRes.success) {
      state.requests = Array.isArray(reqRes.requests) ? reqRes.requests : [];
    } else {
      state.requests = [];
      window.CRA_UI.showToast((reqRes && reqRes.error) || 'โหลดรายการคำขอไม่สำเร็จ', 'error');
    }

    if (staffRes && staffRes.success) {
      state.staffList = Array.isArray(staffRes.staff) ? staffRes.staff : [];
    }

    renderRequestsSummaryCards();
    renderRequestsList();
    updateBadges();

    if (getRole() === 'admin' && window.CRA_ADMIN && typeof window.CRA_ADMIN.refreshPendingUsersBadge === 'function') {
      await window.CRA_ADMIN.refreshPendingUsersBadge();
    }

    if (state.currentView === 'calendar') {
      renderCalendar();
    }

    refreshIcons();
  }

  function bindGlobalEvents() {
    document.getElementById('btn-back-from-detail')?.addEventListener('click', function () {
      state.activeDetailReqId = null;
      switchView('requests');
    });

    document.getElementById('btn-open-drawer')?.addEventListener('click', openMobileDrawer);
    document.getElementById('btn-close-drawer')?.addEventListener('click', closeMobileDrawer);
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', closeMobileDrawer);

    document.querySelectorAll('.nav-item[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.getAttribute('data-nav'));
      });
    });

    document.getElementById('btn-quick-new-req')?.addEventListener('click', function () {
      switchView('new-request');
    });

    document.getElementById('btn-refresh-data')?.addEventListener('click', async function () {
      await reloadAll();
      window.CRA_UI.showToast('อัปเดตข้อมูลล่าสุดแล้ว', 'success');
    });

    document.getElementById('btn-logout')?.addEventListener('click', function () {
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
    });

    document.querySelectorAll('[data-switch-demo]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const role = btn.getAttribute('data-switch-demo');
        const res = window.CRA_API.demoLoginAs(role);
        if (!res) return;
        state.user = res.user;
        applyRolePermissionsToUi();
        switchView('requests');
        await reloadAll();
        window.CRA_UI.showToast('สลับบทบาทเป็น ' + role.toUpperCase() + ' แล้ว', 'info');
      });
    });

    document.getElementById('btn-reset-demo-db')?.addEventListener('click', async function () {
      window.CRA_API.resetDemoData();
      await reloadAll();
      window.CRA_UI.showToast('รีเซ็ตข้อมูลทดลองเรียบร้อยแล้ว', 'info');
    });

    // Filters
    ['filter-search', 'filter-status', 'filter-service', 'filter-my-tasks'].forEach(function (id) {
      document.getElementById(id)?.addEventListener('input', renderRequestsList);
      document.getElementById(id)?.addEventListener('change', renderRequestsList);
    });

    // Wizard navigation
    document.getElementById('btn-cancel-new-req')?.addEventListener('click', function () { switchView('requests'); });
    document.getElementById('btn-wizard-next-1')?.addEventListener('click', function () { goToWizardStep(2); });
    document.getElementById('btn-wizard-prev-2')?.addEventListener('click', function () { goToWizardStep(1); });
    document.getElementById('btn-wizard-next-2')?.addEventListener('click', function () { goToWizardStep(3); });
    document.getElementById('btn-wizard-prev-3')?.addEventListener('click', function () {
      const tabKeys = state.selectedServices.map(getServiceTabKey).filter(Boolean);
      const idx = tabKeys.indexOf(state.activeServiceTab);
      if (idx > 0) {
        state.activeServiceTab = tabKeys[idx - 1];
        renderWizardServiceTabs();
      } else {
        goToWizardStep(2);
      }
    });
    document.getElementById('btn-wizard-next-3')?.addEventListener('click', function () {
      const tabKeys = state.selectedServices.map(getServiceTabKey).filter(Boolean);
      const idx = tabKeys.indexOf(state.activeServiceTab);
      if (idx > -1 && idx < tabKeys.length - 1) {
        state.activeServiceTab = tabKeys[idx + 1];
        renderWizardServiceTabs();
      } else {
        goToWizardStep(4);
      }
    });
    document.getElementById('btn-wizard-prev-4')?.addEventListener('click', function () { goToWizardStep(3); });

    document.querySelectorAll('[data-wizard-step-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () { goToWizardStep(Number(btn.getAttribute('data-wizard-step-btn'))); });
    });

    // Video format checkboxes
    document.querySelectorAll('.video-format-cb').forEach(function (cb) {
      cb.addEventListener('change', function () {
        const target = document.getElementById(cb.getAttribute('data-target'));
        if (target) target.classList.toggle('hidden', !cb.checked);
        const anyChecked = document.querySelectorAll('.video-format-cb:checked').length > 0;
        document.getElementById('video-edit-wrap')?.classList.toggle('hidden', !anyChecked);
      });
    });

    document.querySelectorAll('.live-channel-cb').forEach(function (cb) {
      cb.addEventListener('change', function () {
        const detail = document.getElementById(cb.getAttribute('data-detail-id'));
        if (detail) detail.classList.toggle('hidden', !cb.checked);
      });
    });

    // Graphic items
    document.getElementById('btn-add-graphic-item')?.addEventListener('click', function () { addGraphicItemRow(); });

    // PR channels
    document.getElementById('pr-channel-fb-cb')?.addEventListener('change', function (e) {
      document.getElementById('pr-fb-pages-wrap')?.classList.toggle('hidden', !e.target.checked);
    });
    document.getElementById('pr-channel-other-cb')?.addEventListener('change', function (e) {
      document.getElementById('pr-channel-other-text')?.classList.toggle('hidden', !e.target.checked);
    });

    // Submit New Request
    document.getElementById('new-request-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-new-req');
      btn.disabled = true;

      const payload = {
        services: state.selectedServices.slice(),
        projectName: (document.getElementById('req-project-name')?.value || '').trim(),
        priority: document.getElementById('req-priority')?.value || 'ปกติ',
        objective: (document.getElementById('req-objective')?.value || '').trim(),
        eventDate: document.getElementById('req-event-date')?.value || '',
        startTime: document.getElementById('req-start-time')?.value || '09:00',
        endTime: document.getElementById('req-end-time')?.value || '12:00',
        location: (document.getElementById('req-location')?.value || '').trim(),
        deadline: document.getElementById('req-deadline')?.value || '',
        referenceLink: (document.getElementById('req-reference-link')?.value || '').trim(),
        serviceDetails: collectServiceDetails()
      };

      const res = await window.CRA_API.createRequest(payload);
      btn.disabled = false;

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งคำขอไม่สำเร็จ', 'error');
        return;
      }

      window.CRA_UI.showToast(res.message || 'ส่งคำขอเรียบร้อยแล้ว', 'success');
      resetNewRequestForm();
      switchView('requests');
      await reloadAll();
    });

    // Calendar nav
    document.getElementById('cal-prev-month')?.addEventListener('click', function () {
      state.calendarMonth--;
      if (state.calendarMonth < 0) { state.calendarMonth = 11; state.calendarYear--; }
      renderCalendar();
    });
    document.getElementById('cal-next-month')?.addEventListener('click', function () {
      state.calendarMonth++;
      if (state.calendarMonth > 11) { state.calendarMonth = 0; state.calendarYear++; }
      renderCalendar();
    });
    document.getElementById('cal-today-btn')?.addEventListener('click', function () {
      const now = new Date();
      state.calendarYear = now.getFullYear();
      state.calendarMonth = now.getMonth();
      renderCalendar();
    });
    document.getElementById('btn-copy-ics-feed')?.addEventListener('click', function () {
      window.CRA_UI.copyToClipboard(window.CRA_UI.getTeamIcsFeedUrl(), 'คัดลอกลิงก์ฟีดปฏิทิน Outlook (.ics) แล้ว');
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal(btn.getAttribute('data-close-modal')); });
    });

    // Assign Subtasks Submit
    document.getElementById('btn-add-subtask-row')?.addEventListener('click', function () {
      state.assignSubtasksDraft.push({
        id: 'SUB-' + (state.assignSubtasksDraft.length + 1),
        service: 'งานย่อยเพิ่มเติม',
        title: 'งานย่อยเพิ่มเติม',
        assignees: [],
        status: 'Pending',
        note: ''
      });
      renderAssignSubtasksRows();
    });

    document.getElementById('assign-subtasks-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('assign-req-id').value;
      const note = document.getElementById('assign-supervisor-note').value.trim();

      const subtasks = state.assignSubtasksDraft.map(function (sub, idx) {
        const cbs = Array.from(document.querySelectorAll('.sub-assignee-cb[data-sub-idx="' + idx + '"]:checked'));
        return {
          id: sub.id,
          service: sub.title || sub.service,
          title: sub.title || sub.service,
          assignees: cbs.map(function (cb) {
            return {
              userId: cb.getAttribute('data-uid'),
              name: cb.getAttribute('data-name'),
              email: cb.getAttribute('data-email')
            };
          }),
          status: sub.status || 'Pending',
          note: sub.note || '',
          updatedAt: new Date().toISOString()
        };
      });

      const btn = document.getElementById('btn-confirm-assign');
      btn.disabled = true;
      const res = await window.CRA_API.assignSubtasks(reqId, subtasks, note);
      btn.disabled = false;

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'มอบหมายงานไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('assign-modal');
      await reloadAll();
      if (state.activeDetailReqId === reqId) openRequestDetailModal(reqId);
    });

    // More Info Submit
    document.getElementById('more-info-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('more-info-req-id').value;
      const note = document.getElementById('more-info-note').value.trim();
      const res = await window.CRA_API.requestMoreInfo(reqId, note);
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งคำขอไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('more-info-modal');
      await reloadAll();
      if (state.activeDetailReqId === reqId) openRequestDetailModal(reqId);
    });

    // Deliver Submit
    document.getElementById('deliver-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('deliver-req-id').value;
      const link = document.getElementById('deliver-link').value.trim();
      const note = document.getElementById('deliver-note').value.trim();
      const res = await window.CRA_API.deliverRequest(reqId, link, note);
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งมอบผลงานไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('deliver-modal');
      await reloadAll();
      if (state.activeDetailReqId === reqId) openRequestDetailModal(reqId);
    });

    // Resubmit Submit
    document.getElementById('resubmit-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('resubmit-req-id').value;
      const res = await window.CRA_API.updateRequestUser({
        reqId: reqId,
        objective: document.getElementById('resubmit-objective').value.trim(),
        location: document.getElementById('resubmit-location').value.trim(),
        referenceLink: document.getElementById('resubmit-ref-link').value.trim(),
        userReplyNote: document.getElementById('resubmit-reply-note').value.trim()
      });
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งข้อมูลไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('resubmit-modal');
      await reloadAll();
      if (state.activeDetailReqId === reqId) openRequestDetailModal(reqId);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.getAttribute('data-page') === 'app') {
      initApp();
    }
  });

  window.CRA_APP = {
    getState: function () { return state; },
    switchView: switchView,
    closeModal: closeModal,
    reloadAll: reloadAll
  };
})(window);
