/**
 * ============================================================================
 * CRA EdTech — ลอจิกหลักหน้า Workspace (app.js)
 * งานเทคโนโลยีการศึกษา ราชวิทยาลัยจุฬาภรณ์ (ปีงบประมาณ พ.ศ. 2570)
 * ============================================================================
 * รองรับระบบสิทธิ์ 4 ระดับ:
 *   - admin      : เห็นและจัดการได้ทุกอย่าง (สมาชิก, แพทเทิร์นอีเมล, Dashboard, มอบหมายงาน, แก้สถานะ)
 *   - supervisor : คัดกรองคำขอ, ขอข้อมูลเพิ่ม, มอบหมายงานย่อย, ดู Dashboard, ส่งมอบงาน
 *   - staff      : เห็นเฉพาะงานที่ได้รับมอบหมาย และแก้สถานะ/ส่งมอบได้เฉพาะงานย่อยของตัวเอง
 *   - user       : ยื่นคำขอ, ติดตามสถานะของตนเอง, ตอบกลับข้อมูลเพิ่มเติม
 */

(function (window) {
  'use strict';

  const appState = {
    user: null,
    requests: [],
    staffList: [],
    currentView: 'requests',
    previousView: 'requests',
    currentDetailReqId: '',
    selectedServices: [],
    activeWizardStep: 1,
    activeServiceTab: '',
    graphicItems: [],
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(),
    assignSubtasksDraft: []
  };

  // ==========================================================================
  // 1. Role & Permission Helpers
  // ==========================================================================
  function getRole() {
    return (appState.user && appState.user.System_Role) || 'user';
  }
  function isAdmin() { return getRole() === 'admin'; }
  function isSupervisor() { return getRole() === 'supervisor'; }
  function isStaff() { return getRole() === 'staff'; }
  function isManagerOrAdmin() { return isAdmin() || isSupervisor(); }
  function canManageRequest() { return isAdmin() || isSupervisor() || isStaff(); }

  function isSubtaskAssignedToMe(subtask) {
    if (!appState.user || !subtask) return false;
    const myId = String(appState.user.User_ID || '').trim();
    const myEmail = String(appState.user.Email || '').trim().toLowerCase();
    const assignees = Array.isArray(subtask.assignees) ? subtask.assignees : [];
    return assignees.some(function (a) {
      const sameId = a.userId && myId && String(a.userId) === myId;
      const sameEmail = a.email && myEmail && String(a.email).toLowerCase() === myEmail;
      return sameId || sameEmail;
    });
  }

  function isRequestAssignedToMe(req) {
    if (!req) return false;
    return (req.Subtasks || []).some(isSubtaskAssignedToMe);
  }

  function getVisibleRequestsForRole() {
    const list = Array.isArray(appState.requests) ? appState.requests : [];
    if (isManagerOrAdmin()) return list;
    if (isStaff()) return list.filter(isRequestAssignedToMe);
    return list;
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function escapeAttr(str) {
    return window.CRA_UI.escapeHtml(str).replace(/`/g, '&#96;');
  }

  function formatSheetsTime(val, fallback) {
    if (!val && val !== 0) return fallback || '';
    const str = String(val).trim();
    if (str.indexOf('1899-12-30') > -1) return '';
    const hmMatch = str.match(/^(\d{1,2}):(\d{2})/);
    if (hmMatch) {
      return String(hmMatch[1]).padStart(2, '0') + ':' + hmMatch[2];
    }
    const isoTimeMatch = str.match(/T(\d{2}):(\d{2})/);
    if (isoTimeMatch) {
      return isoTimeMatch[1] + ':' + isoTimeMatch[2];
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      if (d.getUTCFullYear() === 1899) return '';
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Bangkok',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(d);
      const hh = (parts.find(function (p) { return p.type === 'hour'; }) || {}).value || '00';
      const mm = (parts.find(function (p) { return p.type === 'minute'; }) || {}).value || '00';
      return hh + ':' + mm;
    }
    return str;
  }

  function formatSheetsDate(val) {
    if (!val) return '';
    const str = String(val).trim();
    const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(d);
      const y = (parts.find(function (p) { return p.type === 'year'; }) || {}).value || '';
      const m = (parts.find(function (p) { return p.type === 'month'; }) || {}).value || '';
      const day = (parts.find(function (p) { return p.type === 'day'; }) || {}).value || '';
      if (y && m && day) return y + '-' + m + '-' + day;
    }
    return str;
  }

  function getServiceKeyByName(name) {
    const s = String(name || '');
    if (s.indexOf('ถ่ายภาพนิ่ง') > -1) return 'photo';
    if (s.indexOf('วิดีโอ') > -1) return 'video';
    if (s.indexOf('กราฟิก') > -1) return 'graphic';
    if (s.indexOf('ประชาสัมพันธ์') > -1) return 'pr';
    return '';
  }

  // ==========================================================================
  // 2. Theme Toggle (Synced with app.html)
  // ==========================================================================
  function syncAppThemeButton() {
    const isDark = document.documentElement.classList.contains('dark');
    const sun = document.getElementById('app-theme-icon-sun');
    const moon = document.getElementById('app-theme-icon-moon');
    const label = document.getElementById('app-theme-label');
    if (sun) sun.classList.toggle('hidden', !isDark);
    if (moon) moon.classList.toggle('hidden', isDark);
    if (label) label.textContent = isDark ? 'โหมดสว่าง' : 'โหมดมืด';
  }

  function toggleAppTheme() {
    window.CRA_UI.toggleTheme();
    syncAppThemeButton();
  }

  // ==========================================================================
  // 3. Initialization & Session
  // ==========================================================================
  async function initApp() {
    syncAppThemeButton();

    if (!window.CRA_API.getToken() || !window.CRA_API.getCurrentUser()) {
      window.location.href = 'index.html';
      return;
    }

    appState.user = window.CRA_API.getCurrentUser();
    const verifyRes = await window.CRA_API.verifySession();
    if (verifyRes && verifyRes.success && verifyRes.user) {
      appState.user = verifyRes.user;
      window.CRA_API.saveSession(window.CRA_API.getToken(), verifyRes.user);
    } else if (verifyRes && verifyRes.code === 'UNAUTHORIZED') {
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
      return;
    }

    renderSidebarUser();
    applyRolePermissionsToUi();
    initWizardServiceCards();
    initGraphicItemsDefault();
    bindGlobalEvents();

    await reloadAll();
    switchView('requests');
    refreshIcons();
  }

  function renderSidebarUser() {
    const u = appState.user;
    if (!u) return;
    const fullName = ((u.FirstName || '') + ' ' + (u.LastName || '')).trim() || u.Email;
    const avatarEl = document.getElementById('sidebar-user-avatar');
    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');

    if (avatarEl) avatarEl.textContent = (u.FirstName || u.Email || 'U').charAt(0).toUpperCase();
    if (nameEl) nameEl.textContent = fullName;

    const roleMap = {
      admin: { label: 'ผู้ดูแลระบบ', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300' },
      supervisor: { label: 'หัวหน้างาน', cls: 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300' },
      staff: { label: 'เจ้าหน้าที่ทีมงาน', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300' },
      user: { label: 'ผู้ขอรับบริการ', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' }
    };
    const meta = roleMap[getRole()] || roleMap.user;
    if (roleEl) {
      roleEl.textContent = meta.label;
      roleEl.className = 'inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold ' + meta.cls;
    }
  }

  function applyRolePermissionsToUi() {
    const adminGroup = document.getElementById('supervisor-nav-group');
    if (adminGroup) adminGroup.classList.toggle('hidden', !isManagerOrAdmin());

    const demoBox = document.getElementById('sidebar-demo-switcher');
    if (demoBox) demoBox.classList.toggle('hidden', !window.CRA_API.isDemoMode());

    const myTasksWrap = document.getElementById('filter-my-tasks-wrap');
    if (myTasksWrap) myTasksWrap.classList.toggle('hidden', !isManagerOrAdmin());

    const navRequestsLabel = document.getElementById('nav-label-requests');
    if (navRequestsLabel) {
      navRequestsLabel.textContent = isStaff() ? 'งานที่ได้รับมอบหมาย' : 'รายการคำขอรับบริการ';
    }
  }

  async function reloadAll() {
    renderRequestsLoading();

    const reqPromise = window.CRA_API.getRequests();
    const staffPromise = canManageRequest() ? window.CRA_API.getStaffList() : Promise.resolve({ success: true, staff: [] });

    const [reqRes, staffRes] = await Promise.all([reqPromise, staffPromise]);

    if (reqRes && reqRes.success) {
      appState.requests = reqRes.requests || [];
    } else {
      appState.requests = [];
      window.CRA_UI.showToast((reqRes && reqRes.error) || 'โหลดรายการคำขอไม่สำเร็จ', 'error');
    }

    if (staffRes && staffRes.success) {
      appState.staffList = staffRes.staff || [];
    }

    updatePendingReviewBadge();
    renderRequestsSummaryCards();
    renderRequestsList();

    if (appState.currentView === 'calendar') renderCalendar();
    if (appState.currentView === 'request-detail' && appState.currentDetailReqId) {
      openRequestDetailPage(appState.currentDetailReqId, true);
    }

    if (isAdmin() && window.CRA_ADMIN && typeof window.CRA_ADMIN.refreshPendingUsersBadge === 'function') {
      try { await window.CRA_ADMIN.refreshPendingUsersBadge(); } catch (e) {}
    }
  }

  function updatePendingReviewBadge() {
    const badge = document.getElementById('badge-pending-review');
    if (!badge) return;
    if (!isManagerOrAdmin()) {
      badge.classList.add('hidden');
      return;
    }
    const count = appState.requests.filter(function (r) { return r.Status === 'Pending_Review'; }).length;
    badge.textContent = count;
    badge.classList.toggle('hidden', count === 0);
  }

  // ==========================================================================
  // 4. Navigation & Mobile Drawer
  // ==========================================================================
  function switchView(viewName) {
    if ((viewName === 'analytics' || viewName === 'users' || viewName === 'templates') && !isManagerOrAdmin()) {
      viewName = 'requests';
    }

    if (viewName !== 'request-detail') {
      appState.previousView = appState.currentView === 'request-detail' ? 'requests' : appState.currentView;
    }
    appState.currentView = viewName;

    const views = ['requests', 'request-detail', 'new-request', 'calendar', 'analytics', 'users', 'templates'];
    views.forEach(function (v) {
      const el = document.getElementById('view-' + v);
      if (el) el.classList.toggle('hidden', v !== viewName);
    });

    const activeNavKey = viewName === 'request-detail' ? 'requests' : viewName;
    document.querySelectorAll('.nav-item[data-nav]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === activeNavKey);
    });

    const titles = {
      requests: [isStaff() ? 'งานที่ได้รับมอบหมาย' : 'รายการคำขอรับบริการ', isStaff() ? 'แสดงเฉพาะคำขอและงานย่อยที่หัวหน้ามอบหมายให้คุณ' : 'งานเทคโนโลยีการศึกษา ราชวิทยาลัยจุฬาภรณ์'],
      'request-detail': ['รายละเอียดคำขอรับบริการ', 'แยกข้อมูลผู้ขอ สิ่งที่ต้องทำ และเปิดดูประวัติได้ทันที'],
      'new-request': ['ยื่นคำขอรับบริการใหม่', 'แบบฟอร์ม 4 ขั้นตอน เลือกได้หลายบริการ'],
      calendar: ['ปฏิทินตารางงานทีม', 'ซิงก์ปฏิทินงานเข้า Microsoft Outlook ได้ทันที'],
      analytics: ['Executive Dashboard', 'สรุปปริมาณงาน ภาระงานทีม และคะแนนความพึงพอใจ'],
      users: ['จัดการสมาชิก & อนุมัติ', 'กำหนดบทบาทและอนุมัติบัญชีผู้ใช้งาน'],
      templates: ['แพทเทิร์นอีเมลแจ้งเตือน', 'แก้ไขข้อความอีเมลอัตโนมัติทั้ง 6 รูปแบบ']
    };
    const meta = titles[viewName] || titles.requests;
    const titleEl = document.getElementById('topbar-title');
    const subEl = document.getElementById('topbar-subtitle');
    if (titleEl) titleEl.textContent = meta[0];
    if (subEl) subEl.textContent = meta[1];

    if (viewName === 'new-request') goToWizardStep(appState.activeWizardStep || 1);
    if (viewName === 'calendar') renderCalendar();
    if (viewName === 'analytics' && window.CRA_ADMIN) window.CRA_ADMIN.loadAnalyticsView();
    if (viewName === 'users' && window.CRA_ADMIN) window.CRA_ADMIN.loadUsersView();
    if (viewName === 'templates' && window.CRA_ADMIN) window.CRA_ADMIN.loadTemplatesView();

    closeMobileDrawer();
    refreshIcons();
  }

  function openMobileDrawer() {
    const sb = document.getElementById('app-sidebar');
    const bd = document.getElementById('mobile-drawer-backdrop');
    if (sb) sb.classList.remove('-translate-x-full');
    if (bd) bd.classList.remove('hidden');
  }

  function closeMobileDrawer() {
    const sb = document.getElementById('app-sidebar');
    const bd = document.getElementById('mobile-drawer-backdrop');
    if (sb) sb.classList.add('-translate-x-full');
    if (bd) bd.classList.add('hidden');
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
  }

  // ==========================================================================
  // 5. Requests List & Summary Cards
  // ==========================================================================
  function renderRequestsLoading() {
    const container = document.getElementById('requests-list-container');
    if (!container) return;
    container.innerHTML =
      '<div class="bento-card p-10 text-center space-y-3">' +
        '<div class="w-9 h-9 mx-auto rounded-full border-4 border-blue-200 border-t-blue-700 animate-spin"></div>' +
        '<p class="text-sm text-slate-500">กำลังโหลดข้อมูลคำขอรับบริการ...</p>' +
      '</div>';
  }

  function renderRequestsSummaryCards() {
    const container = document.getElementById('requests-summary-cards');
    if (!container) return;

    const visible = getVisibleRequestsForRole();
    const total = visible.filter(function (r) { return r.Status !== 'Cancelled'; }).length;
    const pending = visible.filter(function (r) { return r.Status === 'Pending_Review' || r.Status === 'Need_More_Info'; }).length;
    const progress = visible.filter(function (r) { return r.Status === 'In_Progress'; }).length;
    const completed = visible.filter(function (r) { return r.Status === 'Completed'; }).length;

    const cards = [
      { label: isStaff() ? 'งานที่ได้รับมอบหมาย' : 'คำขอทั้งหมด', val: total, color: 'text-slate-900 dark:text-white', filter: 'ALL' },
      { label: 'รอคัดกรอง / เพิ่มข้อมูล', val: pending, color: 'text-amber-600 dark:text-amber-400', filter: 'Pending_Review' },
      { label: 'กำลังดำเนินการ', val: progress, color: 'text-blue-700 dark:text-blue-400', filter: 'In_Progress' },
      { label: 'ส่งมอบผลงานแล้ว', val: completed, color: 'text-emerald-600 dark:text-emerald-400', filter: 'Completed' }
    ];

    container.innerHTML = cards.map(function (c) {
      return (
        '<button type="button" data-quick-status="' + c.filter + '" class="bento-card bento-card-hover p-4 text-left space-y-1">' +
          '<div class="text-xs font-semibold text-slate-500 dark:text-slate-400">' + c.label + '</div>' +
          '<div class="text-2xl font-bold ' + c.color + '">' + c.val + '</div>' +
        '</button>'
      );
    }).join('');

    container.querySelectorAll('[data-quick-status]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sel = document.getElementById('filter-status');
        if (sel) sel.value = btn.getAttribute('data-quick-status');
        renderRequestsList();
      });
    });
  }

  function renderRequestsList() {
    const container = document.getElementById('requests-list-container');
    if (!container) return;

    const search = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('filter-status')?.value || 'ALL';
    const serviceFilter = document.getElementById('filter-service')?.value || 'ALL';
    const onlyMine = isManagerOrAdmin() && Boolean(document.getElementById('filter-my-tasks')?.checked);

    const filtered = getVisibleRequestsForRole().filter(function (r) {
      if (statusFilter !== 'ALL' && r.Status !== statusFilter) return false;
      if (serviceFilter !== 'ALL' && String(r.Services_List || '').indexOf(serviceFilter) === -1) return false;
      if (onlyMine && !isRequestAssignedToMe(r)) return false;
      if (search) {
        const hay = [r.Req_ID, r.Project_Name, r.Requester_Name, r.Requester_Dept, r.Services_List].join(' ').toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });

    if (!filtered.length) {
      container.innerHTML =
        '<div class="bento-card p-10 text-center space-y-2">' +
          '<p class="text-base font-bold text-slate-700 dark:text-slate-200">' + (isStaff() ? 'ยังไม่มีงานที่ได้รับมอบหมายให้คุณ' : 'ไม่พบรายการคำขอรับบริการ') + '</p>' +
          '<p class="text-sm text-slate-500">' + (isStaff() ? 'เมื่อหัวหน้างานมอบหมายงานย่อยให้คุณ งานจะปรากฏในหน้านี้อัตโนมัติ' : 'ลองเปลี่ยนตัวกรอง หรือกดปุ่ม "+ ยื่นคำขอใหม่"') + '</p>' +
        '</div>';
      return;
    }

    container.innerHTML = filtered.map(function (req) {
      const subtasks = Array.isArray(req.Subtasks) ? req.Subtasks : [];
      const doneCount = subtasks.filter(function (s) { return s.status === 'Completed'; }).length;
      const pct = subtasks.length ? Math.round((doneCount / subtasks.length) * 100) : (req.Status === 'Completed' ? 100 : 0);
      const dl = window.CRA_UI.getDeadlineStatus(req.Deadline, req.Status);

      const servicesChips = String(req.Services_List || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean)
        .map(function (s) {
          return '<span class="px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-medium border border-blue-200/70 dark:border-blue-800/60">' + window.CRA_UI.escapeHtml(s) + '</span>';
        }).join('');

      const mySubtaskBadges = isStaff()
        ? subtasks.filter(isSubtaskAssignedToMe).map(function (st) {
            return '<span class="px-2 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-xs font-semibold border border-orange-200/70 dark:border-orange-800/60">งานของคุณ: ' + window.CRA_UI.escapeHtml(st.title || st.service) + '</span>';
          }).join('')
        : '';

      return (
        '<article data-open-detail="' + escapeAttr(req.Req_ID) + '" class="bento-card bento-card-hover p-5 cursor-pointer space-y-4">' +
          '<div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">' +
            '<div class="space-y-1.5 min-w-0">' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="px-2.5 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold">' + window.CRA_UI.escapeHtml(req.Req_ID) + '</span>' +
                window.CRA_UI.renderStatusBadge(req.Status) +
                window.CRA_UI.renderPriorityBadge(req.Priority) +
                (dl ? '<span class="text-xs ' + dl.className + '">' + dl.label + '</span>' : '') +
              '</div>' +
              '<h3 class="text-lg font-bold text-slate-900 dark:text-white leading-snug">' + window.CRA_UI.escapeHtml(req.Project_Name) + '</h3>' +
              '<div class="flex flex-wrap items-center gap-1.5 pt-0.5">' + servicesChips + mySubtaskBadges + '</div>' +
            '</div>' +
            '<div class="text-left sm:text-right text-xs text-slate-500 shrink-0 space-y-0.5">' +
              '<div class="font-semibold text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(req.Requester_Name || '-') + '</div>' +
              '<div>' + window.CRA_UI.escapeHtml(req.Requester_Dept || '-') + '</div>' +
              '<div>กำหนดส่ง: ' + window.CRA_UI.formatThaiDate(formatSheetsDate(req.Deadline || req.Event_Date)) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="space-y-1.5">' +
            '<div class="flex items-center justify-between text-xs text-slate-500">' +
              '<span>ความคืบหน้างานย่อย (' + doneCount + '/' + subtasks.length + ')</span>' +
              '<span class="font-semibold text-blue-700 dark:text-blue-400">' + pct + '%</span>' +
            '</div>' +
            '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
              '<div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500" style="width:' + pct + '%"></div>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    container.querySelectorAll('[data-open-detail]').forEach(function (card) {
      card.addEventListener('click', function () {
        openRequestDetailPage(card.getAttribute('data-open-detail'));
      });
    });
  }

  // ==========================================================================
  // 6. Full-Page Split Detail View (แนวทางที่ 1: 2 ฝั่ง + ลิ้นชักประวัติ)
  // ==========================================================================
  function formatServiceDetailsHtml(req) {
    const details = req.Service_Details || {};
    const blocks = [];

    if (details.graphic && Array.isArray(details.graphic.items) && details.graphic.items.length) {
      const itemsHtml = details.graphic.items.map(function (it, i) {
        return '<li class="text-sm text-slate-700 dark:text-slate-200">' +
          (i + 1) + '. <strong>' + window.CRA_UI.escapeHtml(it.channel || '-') + '</strong> ขนาด ' +
          window.CRA_UI.escapeHtml(it.size || '-') + ' จำนวน ' + window.CRA_UI.escapeHtml(it.quantity || 1) + ' ชิ้น' +
        '</li>';
      }).join('');
      blocks.push(
        '<div class="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800/60 space-y-2">' +
          '<div class="text-xs font-bold text-purple-800 dark:text-purple-300">รายการชิ้นงานกราฟิกที่ขอ</div>' +
          '<ol class="space-y-1 pl-1">' + itemsHtml + '</ol>' +
        '</div>'
      );
    }

    if (details.video) {
      const formats = Array.isArray(details.video.formats) ? details.video.formats.join(', ') : (details.video.format || '');
      blocks.push(
        '<div class="p-4 rounded-2xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/60 space-y-1.5">' +
          '<div class="text-xs font-bold text-orange-800 dark:text-orange-300">รายละเอียดงานวิดีโอ</div>' +
          (formats ? '<div class="text-sm text-slate-700 dark:text-slate-200">รูปแบบ: ' + window.CRA_UI.escapeHtml(formats) + '</div>' : '') +
          (details.video.editOption ? '<div class="text-sm text-slate-700 dark:text-slate-200">การตัดต่อ: ' + window.CRA_UI.escapeHtml(details.video.editOption) + '</div>' : '') +
        '</div>'
      );
    }

    if (details.photo) {
      blocks.push(
        '<div class="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 space-y-1.5">' +
          '<div class="text-xs font-bold text-blue-800 dark:text-blue-300">รายละเอียดงานถ่ายภาพนิ่ง</div>' +
          (details.photo.style ? '<div class="text-sm text-slate-700 dark:text-slate-200">รูปแบบ: ' + window.CRA_UI.escapeHtml(details.photo.style) + '</div>' : '') +
          (details.photo.focus ? '<div class="text-sm text-slate-700 dark:text-slate-200">จุดเน้น: ' + window.CRA_UI.escapeHtml(details.photo.focus) + '</div>' : '') +
        '</div>'
      );
    }

    if (details.pr) {
      const ch = Array.isArray(details.pr.channels) ? details.pr.channels.join(', ') : '';
      const copyText = String(details.pr.copy || '');
      const isLong = copyText.split('\n').length > 8 || copyText.length > 460;
      blocks.push(
        '<div class="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="text-xs font-bold text-emerald-800 dark:text-emerald-300">รายละเอียดงานประชาสัมพันธ์</div>' +
            (copyText ? '<button type="button" id="btn-copy-pr-copy" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50">คัดลอกข้อความ PR</button>' : '') +
          '</div>' +
          (ch ? '<div class="text-xs font-semibold text-emerald-900 dark:text-emerald-200">ช่องทาง: ' + window.CRA_UI.escapeHtml(ch) + '</div>' : '') +
          (copyText
            ? '<div id="pr-copy-text" data-expanded="0" class="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line break-words" style="' + (isLong ? 'max-height:11.5rem;overflow:hidden;' : '') + '">' + window.CRA_UI.escapeHtml(copyText) + '</div>' +
              (isLong ? '<button type="button" id="btn-toggle-pr-copy" class="text-xs font-semibold text-emerald-700 dark:text-emerald-300 underline">ดูทั้งหมด</button>' : '')
            : '') +
        '</div>'
      );
    }

    return blocks.join('');
  }

  function openRequestDetailPage(reqId, silent) {
    const req = appState.requests.find(function (r) { return r.Req_ID === reqId; });
    if (!req) {
      if (!silent) window.CRA_UI.showToast('ไม่พบข้อมูลคำขอ', 'error');
      return;
    }

    appState.currentDetailReqId = reqId;
    document.getElementById('detail-page-req-id').textContent = req.Req_ID;
    document.getElementById('detail-page-status-wrap').innerHTML = window.CRA_UI.renderStatusBadge(req.Status);
    document.getElementById('detail-page-priority-wrap').innerHTML = window.CRA_UI.renderPriorityBadge(req.Priority);
    document.getElementById('detail-page-project-name').textContent = req.Project_Name || '-';

    const timeline = Array.isArray(req.Timeline) ? req.Timeline.slice().reverse() : [];

    // ปุ่ม Action ด้านบนขวา
    const actionsEl = document.getElementById('detail-page-actions');
    const actionBtns = [
      '<button type="button" id="detail-btn-timeline" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">ประวัติ (' + timeline.length + ')</button>'
    ];
    if (canManageRequest()) {
      actionBtns.push('<button type="button" id="detail-btn-outlook" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">Outlook Web</button>');
      actionBtns.push('<button type="button" id="detail-btn-ics" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold">.ics</button>');
    }
    if (isManagerOrAdmin() && req.Status !== 'Cancelled') {
      actionBtns.push('<button type="button" id="detail-btn-more-info" class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">ขอข้อมูลเพิ่ม</button>');
      actionBtns.push('<button type="button" id="detail-btn-assign" class="btn-cra-primary px-4 py-2 text-xs font-semibold">มอบหมายงาน</button>');
    }
    if (getRole() === 'user' && req.Status === 'Need_More_Info') {
      actionBtns.push('<button type="button" id="detail-btn-resubmit" class="btn-cra-primary px-4 py-2 text-xs font-semibold">ส่งข้อมูลเพิ่มเติม</button>');
    }
    if (canManageRequest() && req.Status !== 'Cancelled') {
      const canDeliver = isManagerOrAdmin() || isRequestAssignedToMe(req);
      if (canDeliver) {
        actionBtns.push('<button type="button" id="detail-btn-deliver" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">ส่งมอบผลงาน</button>');
      }
    }
    if (actionsEl) actionsEl.innerHTML = actionBtns.join('');

    // ฝั่งซ้าย (7): ข้อมูลที่ผู้ขอรับบริการส่งมา
    const evDate = formatSheetsDate(req.Event_Date);
    const startT = formatSheetsTime(req.Start_Time, '');
    const endT = formatSheetsTime(req.End_Time, '');
    const timeRangeText = (startT && endT) ? ' (' + startT + ' - ' + endT + ' น.)' : (startT ? ' (' + startT + ' น.)' : '');
    const hasSchedule = Boolean(evDate || req.Location);
    const objText = String(req.Objective || '');
    const isLongObj = objText.split('\n').length > 8 || objText.length > 460;

    const col1Html =
      '<section class="lg:col-span-7 lg:pr-8 space-y-5 min-w-0">' +
        '<div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">' +
          '<h3 class="text-base font-bold text-slate-900 dark:text-white">1. ข้อมูลที่ผู้ขอรับบริการส่งมา</h3>' +
          '<span class="text-xs text-slate-400">ต้นฉบับจากฟอร์ม</span>' +
        '</div>' +
        '<div class="grid grid-cols-1 ' + (hasSchedule ? 'sm:grid-cols-2' : 'sm:grid-cols-1') + ' gap-4 text-sm bg-slate-50/80 dark:bg-slate-900/50 rounded-2xl p-4">' +
          '<div><div class="text-xs text-slate-400">ผู้ขอรับบริการ</div><div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Requester_Name || '-') + '</div><div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Requester_Dept || '-') + ' • ' + window.CRA_UI.escapeHtml(req.Requester_Email || '-') + '</div></div>' +
          (hasSchedule
            ? '<div><div class="text-xs text-slate-400">วันเวลาและสถานที่</div><div class="font-bold text-slate-900 dark:text-white">' + (evDate ? window.CRA_UI.formatThaiDate(evDate) + timeRangeText : 'ไม่ระบุวันจัดงาน') + '</div><div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div></div>'
            : '') +
        '</div>' +
        formatServiceDetailsHtml(req) +
        (objText
          ? '<div class="space-y-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">' +
              '<div class="text-xs font-bold uppercase tracking-wide text-slate-400">วัตถุประสงค์ / รายละเอียด</div>' +
              '<div id="req-objective-text" data-expanded="0" class="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line break-words leading-relaxed" style="' + (isLongObj ? 'max-height:11.5rem;overflow:hidden;' : '') + '">' + window.CRA_UI.escapeHtml(objText) + '</div>' +
              (isLongObj ? '<button type="button" id="btn-toggle-objective" class="text-xs font-semibold text-blue-700 dark:text-blue-400 underline">ดูทั้งหมด</button>' : '') +
            '</div>'
          : '') +
        (req.Reference_Link ? '<div class="text-sm"><span class="text-xs font-semibold text-slate-500">ลิงก์แนบ: </span><a href="' + escapeAttr(req.Reference_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Reference_Link) + '</a></div>' : '') +
      '</section>';

    // ฝั่งขวา (5): สิ่งที่ต้องทำ + Progress + ลิงก์ผลงาน
    const subtasks = Array.isArray(req.Subtasks) ? req.Subtasks : [];
    const doneCount = subtasks.filter(function (s) { return s.status === 'Completed'; }).length;
    const pct = subtasks.length ? Math.round((doneCount / subtasks.length) * 100) : (req.Status === 'Completed' ? 100 : 0);

    const subtasksHtml = subtasks.length
      ? subtasks.map(function (st) {
          const assigneesText = (st.assignees || []).map(function (a) { return a.name; }).join(', ') || 'ยังไม่มอบหมาย';
          const canEditThisSubtask = isManagerOrAdmin() || isSubtaskAssignedToMe(st);
          const statusControl = canEditThisSubtask
            ? '<select data-subtask-id="' + escapeAttr(st.id) + '" class="subtask-status-select cra-input !py-2 !px-3 !text-xs w-full">' +
                '<option value="Pending"' + (st.status === 'Pending' ? ' selected' : '') + '>รอดำเนินการ</option>' +
                '<option value="In_Progress"' + (st.status === 'In_Progress' ? ' selected' : '') + '>กำลังดำเนินการ</option>' +
                '<option value="Completed"' + (st.status === 'Completed' ? ' selected' : '') + '>เสร็จแล้ว</option>' +
              '</select>'
            : '<div class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-semibold">' + window.CRA_UI.escapeHtml(st.status || 'Pending') + '</div>';

          return (
            '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5">' +
              '<div class="min-w-0">' +
                '<div class="text-sm font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(st.title || st.service) + '</div>' +
                '<div class="text-xs text-slate-500">ผู้รับผิดชอบ: ' + window.CRA_UI.escapeHtml(assigneesText) + '</div>' +
              '</div>' +
              statusControl +
            '</div>'
          );
        }).join('')
      : '<p class="text-sm text-slate-400">ยังไม่มีรายการงานย่อย</p>';

    const deliverableBox = req.Deliverable_Link
      ? '<div class="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1.5">' +
          '<div class="text-xs font-bold text-emerald-700 dark:text-emerald-300">ลิงก์ส่งมอบผลงาน</div>' +
          '<a href="' + escapeAttr(req.Deliverable_Link) + '" target="_blank" rel="noopener noreferrer" class="text-sm text-emerald-800 dark:text-emerald-200 underline break-all">' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '</a>' +
          (req.Deliverable_Note ? '<div class="text-xs text-slate-600 dark:text-slate-300 mt-1">' + window.CRA_UI.escapeHtml(req.Deliverable_Note) + '</div>' : '') +
        '</div>'
      : '';

    const surveyBox = (req.Status === 'Completed' && req.Survey_Token)
      ? (req.Survey_Done
          ? '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">' +
              '<span class="w-2 h-2 rounded-full bg-emerald-500"></span>' +
              '<span>ประเมินความพึงพอใจเรียบร้อยแล้ว ขอบพระคุณครับ</span>' +
            '</div>'
          : '<div class="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2.5">' +
              '<div class="text-xs font-bold text-blue-800 dark:text-blue-300">แบบประเมินความพึงพอใจ (PDPA Safe)</div>' +
              '<p class="text-xs text-slate-600 dark:text-slate-300">ร่วมให้คะแนนเพื่อช่วยทีมงานพัฒนาคุณภาพการให้บริการ (ไม่ระบุตัวตนผู้ประเมิน)</p>' +
              '<a href="survey.html?token=' + encodeURIComponent(req.Survey_Token) + '" class="btn-cra-primary w-full py-2.5 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5">' +
                '<span>★ ประเมินความพึงพอใจ</span>' +
              '</a>' +
            '</div>')
      : '';

    const supervisorNoteBox = req.Supervisor_Note
      ? '<div class="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200"><strong>หมายเหตุหัวหน้างาน:</strong> ' + window.CRA_UI.escapeHtml(req.Supervisor_Note) + '</div>'
      : '';

    const col2Html =
      '<section class="lg:col-span-5 lg:pl-8 space-y-4 min-w-0">' +
        '<div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">' +
          '<h3 class="text-base font-bold text-slate-900 dark:text-white">2. สิ่งที่ต้องทำ</h3>' +
          '<span class="text-xs text-slate-400">' + doneCount + '/' + subtasks.length + ' เสร็จแล้ว</span>' +
        '</div>' +
        '<div class="space-y-1.5">' +
          '<div class="flex items-center justify-between text-xs text-slate-500">' +
            '<span>ความคืบหน้างานย่อย</span>' +
            '<span class="font-semibold text-blue-700 dark:text-blue-400">' + pct + '%</span>' +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
            '<div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500" style="width:' + pct + '%"></div>' +
          '</div>' +
        '</div>' +
        supervisorNoteBox +
        '<div class="space-y-2.5">' + subtasksHtml + '</div>' +
        deliverableBox +
        surveyBox +
      '</section>';

    const bodyEl = document.getElementById('detail-page-body');
    if (bodyEl) bodyEl.innerHTML = col1Html + col2Html;

    // ใส่ประวัติลงในลิ้นชักด้านขวา (กดปุ่ม "ประวัติ" ค่อยเปิด)
    const drawerBody = document.getElementById('detail-timeline-drawer-body');
    if (drawerBody) {
      drawerBody.innerHTML = timeline.length
        ? '<ol class="relative border-l-2 border-blue-200 dark:border-blue-800 ml-2 space-y-4">' +
            timeline.map(function (t) {
              return (
                '<li class="pl-4 relative">' +
                  '<span class="w-2.5 h-2.5 rounded-full bg-blue-600 absolute -left-[6px] top-1.5 ring-4 ring-white dark:ring-slate-900"></span>' +
                  '<div class="text-xs font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(t.action || '-') + '</div>' +
                  '<div class="text-[11px] text-slate-500">โดย ' + window.CRA_UI.escapeHtml(t.by || '-') + ' • ' + window.CRA_UI.formatThaiDate(t.at, true) + '</div>' +
                  (t.note ? '<div class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
                '</li>'
              );
            }).join('') +
          '</ol>'
        : '<p class="text-sm text-slate-400">ยังไม่มีประวัติการดำเนินงาน</p>';
    }

    const drawerEl = document.getElementById('detail-timeline-drawer');
    if (actionsEl && !actionsEl.dataset.boundDetailActions) {
      actionsEl.dataset.boundDetailActions = '1';
      actionsEl.addEventListener('click', function (e) {
        const target = e.target.closest('button');
        if (!target) return;
        const currentReq = appState.requests.find(function (r) { return r.Req_ID === appState.currentDetailReqId; });
        if (!currentReq) return;

        if (target.id === 'detail-btn-timeline') {
          e.preventDefault();
          e.stopPropagation();
          drawerEl?.classList.remove('hidden');
        } else if (target.id === 'detail-btn-outlook') {
          window.CRA_UI.openOutlookWebCalendar(currentReq);
        } else if (target.id === 'detail-btn-ics') {
          window.CRA_UI.downloadRequestIcs(currentReq);
        } else if (target.id === 'detail-btn-more-info') {
          openMoreInfoModal(currentReq.Req_ID);
        } else if (target.id === 'detail-btn-assign') {
          openAssignModal(currentReq.Req_ID);
        } else if (target.id === 'detail-btn-deliver') {
          openDeliverModal(currentReq.Req_ID);
        } else if (target.id === 'detail-btn-resubmit') {
          openResubmitModal(currentReq);
        }
      });
    }

    if (drawerEl && !drawerEl.dataset.boundDrawer) {
      drawerEl.dataset.boundDrawer = '1';
      drawerEl.addEventListener('click', function (e) {
        if (e.target === drawerEl || e.target.closest('#btn-close-timeline-drawer')) {
          drawerEl.classList.add('hidden');
        }
      });
    }

    // Event delegation สำหรับปุ่มคัดลอก PR และปุ่ม "ดูทั้งหมด / ย่อข้อความ" (กันปุ่มหลุดหลังเรนเดอร์ซ้ำ)
    if (bodyEl && !bodyEl.dataset.boundDetailBody) {
      bodyEl.dataset.boundDetailBody = '1';
      bodyEl.addEventListener('click', function (e) {
        const currentReq = appState.requests.find(function (r) { return r.Req_ID === appState.currentDetailReqId; });

        if (e.target.closest('#btn-copy-pr-copy')) {
          const prCopy = (currentReq && currentReq.Service_Details && currentReq.Service_Details.pr && currentReq.Service_Details.pr.copy) || '';
          window.CRA_UI.copyToClipboard(prCopy, 'คัดลอกข้อความ PR แล้ว');
          return;
        }

        const toggleBtn = e.target.closest('#btn-toggle-pr-copy, #btn-toggle-objective');
        if (toggleBtn) {
          const isPr = toggleBtn.id === 'btn-toggle-pr-copy';
          const box = document.getElementById(isPr ? 'pr-copy-text' : 'req-objective-text');
          if (!box) return;
          const isExpanded = box.getAttribute('data-expanded') === '1';
          const nextExpanded = !isExpanded;
          box.setAttribute('data-expanded', nextExpanded ? '1' : '0');
          box.style.setProperty('max-height', nextExpanded ? 'none' : '11.5rem', 'important');
          box.style.setProperty('overflow', nextExpanded ? 'visible' : 'hidden', 'important');
          toggleBtn.textContent = nextExpanded ? 'ย่อข้อความ' : 'ดูทั้งหมด';
        }
      });
    }

    bodyEl?.querySelectorAll('.subtask-status-select').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        const subId = sel.getAttribute('data-subtask-id');
        const newStatus = sel.value;
        sel.disabled = true;
        const res = await window.CRA_API.updateSubtaskStatus(req.Req_ID, subId, newStatus, '');
        sel.disabled = false;
        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'อัปเดตสถานะไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message, 'success');
        await reloadAll();
      });
    });

    switchView('request-detail');
  }

  // ==========================================================================
  // 7. Action Modals (Assign / More Info / Deliver / Resubmit)
  // ==========================================================================
  function openAssignModal(reqId) {
    const req = appState.requests.find(function (r) { return r.Req_ID === reqId; });
    if (!req) return;
    document.getElementById('assign-req-id').value = req.Req_ID;
    document.getElementById('assign-supervisor-note').value = req.Supervisor_Note || '';
    const existing = Array.isArray(req.Subtasks) && req.Subtasks.length
      ? req.Subtasks
      : String(req.Services_List || 'งานบริการสื่อดิจิทัล').split(',').map(function (s, i) {
          return { id: 'SUB-' + (i + 1), service: s.trim(), title: s.trim(), assignees: [], status: 'Pending' };
        });
    appState.assignSubtasksDraft = JSON.parse(JSON.stringify(existing));
    renderAssignSubtasksRows();
    document.getElementById('assign-modal').classList.remove('hidden');
  }

  function renderAssignSubtasksRows() {
    const listEl = document.getElementById('assign-subtasks-list');
    if (!listEl) return;

    const staffOnlyList = (appState.staffList || []).filter(function (st) {
      return String(st.System_Role || '').trim().toLowerCase() === 'staff';
    });

    listEl.innerHTML = appState.assignSubtasksDraft.map(function (sub, idx) {
      const staffOptions = staffOnlyList.map(function (st) {
        const fullName = ((st.FirstName || '') + ' ' + (st.LastName || '')).trim() || st.Email;
        const checked = (sub.assignees || []).some(function (a) { return a.userId === st.User_ID || a.email === st.Email; });
        return (
          '<label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer">' +
            '<input type="checkbox" class="assign-staff-cb w-3.5 h-3.5 rounded text-blue-700" data-sub-idx="' + idx + '" data-uid="' + escapeAttr(st.User_ID) + '" data-name="' + escapeAttr(fullName) + '" data-email="' + escapeAttr(st.Email) + '"' + (checked ? ' checked' : '') + ' />' +
            '<span>' + window.CRA_UI.escapeHtml(fullName) + '</span>' +
          '</label>'
        );
      }).join('');

      return (
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">' +
          '<div class="flex items-center gap-2">' +
            '<input type="text" data-sub-title-idx="' + idx + '" value="' + escapeAttr(sub.title || sub.service || '') + '" class="cra-input !text-sm flex-1" placeholder="ชื่องานย่อย" />' +
            (appState.assignSubtasksDraft.length > 1
              ? '<button type="button" data-remove-sub-idx="' + idx + '" class="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold">ลบ</button>'
              : '') +
          '</div>' +
          '<div class="flex flex-wrap gap-2">' + (staffOptions || '<span class="text-xs text-slate-400">ไม่พบรายชื่อเจ้าหน้าที่ (staff)</span>') + '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-sub-title-idx]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        const i = Number(inp.getAttribute('data-sub-title-idx'));
        appState.assignSubtasksDraft[i].title = inp.value;
        appState.assignSubtasksDraft[i].service = inp.value;
      });
    });

    listEl.querySelectorAll('[data-remove-sub-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const i = Number(btn.getAttribute('data-remove-sub-idx'));
        appState.assignSubtasksDraft.splice(i, 1);
        renderAssignSubtasksRows();
      });
    });

    listEl.querySelectorAll('.assign-staff-cb').forEach(function (cb) {
      cb.addEventListener('change', function () {
        const i = Number(cb.getAttribute('data-sub-idx'));
        const uid = cb.getAttribute('data-uid');
        const name = cb.getAttribute('data-name');
        const email = cb.getAttribute('data-email');
        const current = appState.assignSubtasksDraft[i].assignees || [];
        if (cb.checked) {
          if (!current.some(function (a) { return a.userId === uid; })) {
            current.push({ userId: uid, name: name, email: email });
          }
        } else {
          appState.assignSubtasksDraft[i].assignees = current.filter(function (a) { return a.userId !== uid; });
          return;
        }
        appState.assignSubtasksDraft[i].assignees = current;
      });
    });
  }

  function openMoreInfoModal(reqId) {
    document.getElementById('more-info-req-id').value = reqId;
    document.getElementById('more-info-note').value = '';
    document.getElementById('more-info-modal').classList.remove('hidden');
  }

  function openDeliverModal(reqId) {
    const req = appState.requests.find(function (r) { return r.Req_ID === reqId; });
    document.getElementById('deliver-req-id').value = reqId;
    document.getElementById('deliver-link').value = (req && req.Deliverable_Link) || '';
    document.getElementById('deliver-note').value = (req && req.Deliverable_Note) || '';
    document.getElementById('deliver-modal').classList.remove('hidden');
  }

  function openResubmitModal(req) {
    document.getElementById('resubmit-req-id').value = req.Req_ID;
    document.getElementById('resubmit-sup-note-box').textContent = 'หมายเหตุจากหัวหน้างาน: ' + (req.Supervisor_Note || '-');
    document.getElementById('resubmit-objective').value = req.Objective || '';
    document.getElementById('resubmit-location').value = req.Location || '';
    document.getElementById('resubmit-ref-link').value = req.Reference_Link || '';
    document.getElementById('resubmit-reply-note').value = '';
    document.getElementById('resubmit-modal').classList.remove('hidden');
  }

  // ==========================================================================
  // 8. 4-Step Wizard Form Logic
  // ==========================================================================
  function initWizardServiceCards() {
    const grid = document.getElementById('service-selector-grid');
    if (!grid || !window.CRA_CONFIG) return;

    const icons = { camera: 'camera', video: 'video', palette: 'palette', megaphone: 'megaphone' };
    grid.innerHTML = window.CRA_CONFIG.SERVICES.map(function (svc) {
      return (
        '<button type="button" data-service-card="' + escapeAttr(svc.name) + '" class="service-select-card bento-card p-5 text-left relative flex flex-col gap-3">' +
          '<span class="svc-check-badge w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center absolute top-3.5 right-3.5">✓</span>' +
          '<div class="w-11 h-11 rounded-2xl flex items-center justify-center text-white" style="background:' + svc.color + '">' +
            '<i data-lucide="' + (icons[svc.icon] || 'layers') + '" class="w-5 h-5"></i>' +
          '</div>' +
          '<div>' +
            '<div class="font-bold text-base text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(svc.shortName) + '</div>' +
            '<p class="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">' + window.CRA_UI.escapeHtml(svc.description) + '</p>' +
          '</div>' +
        '</button>'
      );
    }).join('');

    grid.querySelectorAll('[data-service-card]').forEach(function (card) {
      card.addEventListener('click', function () {
        const name = card.getAttribute('data-service-card');
        const idx = appState.selectedServices.indexOf(name);
        if (idx > -1) appState.selectedServices.splice(idx, 1);
        else appState.selectedServices.push(name);
        syncServiceCardsUi();
      });
    });
  }

  function syncServiceCardsUi() {
    document.querySelectorAll('[data-service-card]').forEach(function (card) {
      const name = card.getAttribute('data-service-card');
      card.classList.toggle('selected', appState.selectedServices.indexOf(name) > -1);
    });

    const countEl = document.getElementById('wizard-selected-count-text');
    const badgesEl = document.getElementById('wizard-selected-badges');
    if (countEl) {
      countEl.textContent = appState.selectedServices.length
        ? 'เลือกแล้ว ' + appState.selectedServices.length + ' บริการ'
        : 'ยังไม่ได้เลือกบริการ กรุณาคลิกเลือกอย่างน้อย 1 ด้าน';
    }
    if (badgesEl) {
      badgesEl.innerHTML = appState.selectedServices.map(function (s) {
        return '<span class="px-2.5 py-1 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs font-semibold">' + window.CRA_UI.escapeHtml(s) + '</span>';
      }).join('');
    }
  }

  function updateScheduleVisibility() {
    const hasOnsite = appState.selectedServices.some(function (s) {
      return s.indexOf('ถ่ายภาพนิ่ง') > -1 || s.indexOf('วิดีโอ') > -1;
    });
    const onsiteBox = document.getElementById('onsite-schedule-section');
    const onlineNotice = document.getElementById('online-only-notice');
    if (onsiteBox) onsiteBox.classList.toggle('hidden', !hasOnsite);
    if (onlineNotice) onlineNotice.classList.toggle('hidden', hasOnsite || appState.selectedServices.length === 0);
  }

  function goToWizardStep(step) {
    appState.activeWizardStep = step;
    [1, 2, 3, 4].forEach(function (s) {
      const panel = document.getElementById('wizard-panel-' + s);
      if (panel) panel.classList.toggle('hidden', s !== step);

      const btn = document.querySelector('[data-wizard-step-btn="' + s + '"]');
      if (btn) {
        btn.classList.toggle('active', s === step);
        btn.classList.toggle('completed', s < step);
      }
    });

    const counter = document.getElementById('wizard-step-counter');
    if (counter) counter.textContent = 'ขั้นตอนที่ ' + step + ' จาก 4';

    const fill = document.getElementById('wizard-progress-fill');
    if (fill) fill.style.width = ((step - 1) / 3) * 75 + '%';

    if (step === 2) updateScheduleVisibility();
    if (step === 3) renderWizardServiceTabs();
    if (step === 4) renderWizardReview();
    refreshIcons();
  }

  function renderWizardServiceTabs() {
    const tabsEl = document.getElementById('wizard-service-tabs');
    if (!tabsEl) return;

    if (!appState.selectedServices.length) {
      tabsEl.innerHTML = '<span class="text-sm text-rose-600">กรุณากลับไปเลือกบริการในขั้นตอนที่ 1</span>';
      return;
    }

    if (appState.selectedServices.indexOf(appState.activeServiceTab) === -1) {
      appState.activeServiceTab = appState.selectedServices[0];
    }

    tabsEl.innerHTML = appState.selectedServices.map(function (svc) {
      const active = svc === appState.activeServiceTab;
      return '<button type="button" data-svc-tab="' + escapeAttr(svc) + '" class="svc-tab-btn' + (active ? ' active' : '') + '">' + window.CRA_UI.escapeHtml(svc) + '</button>';
    }).join('');

    tabsEl.querySelectorAll('[data-svc-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.activeServiceTab = btn.getAttribute('data-svc-tab');
        renderWizardServiceTabs();
      });
    });

    const activeKey = getServiceKeyByName(appState.activeServiceTab);
    ['photo', 'video', 'graphic', 'pr'].forEach(function (k) {
      const el = document.getElementById('fields-' + k);
      if (el) el.classList.toggle('hidden', k !== activeKey);
    });
  }

  function initGraphicItemsDefault() {
    if (!appState.graphicItems.length) {
      appState.graphicItems = [{ channel: 'Facebook', size: '1080x1350 (4:5 แนวตั้ง)', quantity: 1 }];
    }
    renderGraphicItems();
  }

  function renderGraphicItems() {
    const listEl = document.getElementById('graphic-items-list');
    if (!listEl) return;

    const sizesByChannel = {
      Facebook: ['1080x1350 (4:5 แนวตั้ง)', '1200x630 (แนวนอน)', '1080x1080 (จัตุรัส)'],
      Instagram: ['1080x1350 (4:5 แนวตั้ง)', '1080x1920 (Story/Reels)', '1080x1080 (จัตุรัส)'],
      LINE: ['1040x1350 (แนวตั้ง)', '1200x800 (Rich Message)'],
      Slide: ['1920x1080 (16:9)', 'A3 แนวตั้ง (พิมพ์)']
    };

    listEl.innerHTML = appState.graphicItems.map(function (it, idx) {
      const opts = sizesByChannel[it.channel] || sizesByChannel.Facebook;
      return (
        '<div class="p-4 rounded-xl bg-white/95 dark:bg-slate-900/75 border border-purple-200 dark:border-purple-800/60 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">' +
          '<select data-g-idx="' + idx + '" data-g-field="channel" class="cra-input sm:col-span-3 !text-sm">' +
            Object.keys(sizesByChannel).map(function (ch) {
              return '<option value="' + ch + '"' + (it.channel === ch ? ' selected' : '') + '>' + ch + '</option>';
            }).join('') +
          '</select>' +
          '<select data-g-idx="' + idx + '" data-g-field="size" class="cra-input sm:col-span-5 !text-sm">' +
            opts.map(function (sz) {
              return '<option value="' + sz + '"' + (it.size === sz ? ' selected' : '') + '>' + sz + '</option>';
            }).join('') +
          '</select>' +
          '<input type="number" min="1" data-g-idx="' + idx + '" data-g-field="quantity" value="' + (it.quantity || 1) + '" class="cra-input sm:col-span-2 !text-sm" />' +
          '<button type="button" data-g-remove="' + idx + '" class="sm:col-span-2 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold">ลบ</button>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-g-idx]').forEach(function (el) {
      el.addEventListener('change', function () {
        const i = Number(el.getAttribute('data-g-idx'));
        const f = el.getAttribute('data-g-field');
        appState.graphicItems[i][f] = f === 'quantity' ? Math.max(1, Number(el.value || 1)) : el.value;
        if (f === 'channel') {
          const nextSizes = sizesByChannel[el.value] || sizesByChannel.Facebook;
          appState.graphicItems[i].size = nextSizes[0];
          renderGraphicItems();
        }
      });
    });

    listEl.querySelectorAll('[data-g-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (appState.graphicItems.length <= 1) return;
        appState.graphicItems.splice(Number(btn.getAttribute('data-g-remove')), 1);
        renderGraphicItems();
      });
    });
  }

  function collectServiceDetails() {
    const details = {};
    if (appState.selectedServices.some(function (s) { return s.indexOf('ถ่ายภาพนิ่ง') > -1; })) {
      details.photo = {
        style: document.getElementById('photo-style')?.value || '',
        focus: document.getElementById('photo-focus')?.value.trim() || ''
      };
    }
    if (appState.selectedServices.some(function (s) { return s.indexOf('วิดีโอ') > -1; })) {
      const formats = Array.from(document.querySelectorAll('.video-format-cb:checked')).map(function (cb) { return cb.value; });
      details.video = {
        formats: formats,
        format: formats.join(', '),
        editOption: document.getElementById('video-edit')?.value || ''
      };
    }
    if (appState.selectedServices.some(function (s) { return s.indexOf('กราฟิก') > -1; })) {
      details.graphic = { items: appState.graphicItems.slice() };
    }
    if (appState.selectedServices.some(function (s) { return s.indexOf('ประชาสัมพันธ์') > -1; })) {
      const channels = Array.from(document.querySelectorAll('.pr-channel-cb:checked')).map(function (cb) { return cb.value; });
      details.pr = {
        channels: channels,
        copy: document.getElementById('pr-copy')?.value.trim() || ''
      };
    }
    return details;
  }

  function renderWizardReview() {
    const el = document.getElementById('wizard-review-container');
    if (!el) return;
    const name = document.getElementById('req-project-name')?.value.trim() || '-';
    const obj = document.getElementById('req-objective')?.value.trim() || '-';
    const deadline = document.getElementById('req-deadline')?.value || '-';
    const priority = document.getElementById('req-priority')?.value || 'ปกติ';

    el.innerHTML =
      '<div class="bento-card p-5 space-y-3 text-sm">' +
        '<div class="flex items-center justify-between"><span class="font-bold text-slate-900 dark:text-white">บริการที่เลือก</span><button type="button" data-jump-step="1" class="text-blue-700 text-xs font-semibold underline">แก้ไข</button></div>' +
        '<div class="text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(appState.selectedServices.join(', ') || '-') + '</div>' +
        '<div class="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800"><span class="font-bold text-slate-900 dark:text-white">ชื่องาน / ความเร่งด่วน</span><button type="button" data-jump-step="2" class="text-blue-700 text-xs font-semibold underline">แก้ไข</button></div>' +
        '<div class="text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml(name) + ' (' + window.CRA_UI.escapeHtml(priority) + ')</div>' +
        '<div class="text-xs text-slate-500">กำหนดรับผลงาน: ' + window.CRA_UI.formatThaiDate(deadline) + '</div>' +
        '<div class="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">' + window.CRA_UI.escapeHtml(obj) + '</div>' +
      '</div>';

    el.querySelectorAll('[data-jump-step]').forEach(function (btn) {
      btn.addEventListener('click', function () { goToWizardStep(Number(btn.getAttribute('data-jump-step'))); });
    });
  }

  function resetWizardForm() {
    document.getElementById('new-request-form')?.reset();
    appState.selectedServices = [];
    appState.activeServiceTab = '';
    appState.activeWizardStep = 1;
    appState.graphicItems = [{ channel: 'Facebook', size: '1080x1350 (4:5 แนวตั้ง)', quantity: 1 }];
    syncServiceCardsUi();
    renderGraphicItems();
    goToWizardStep(1);
  }

  // ==========================================================================
  // 9. Calendar View
  // ==========================================================================
  function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    const title = document.getElementById('cal-month-title');
    if (!grid || !title) return;

    const year = appState.calendarYear;
    const month = appState.calendarMonth;
    const thaiMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    title.textContent = thaiMonths[month] + ' ' + (year + 543);

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const visibleReqs = getVisibleRequestsForRole().filter(function (r) { return r.Status !== 'Cancelled'; });

    const cells = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push('<div class="cal-day-cell rounded-xl bg-slate-50/50 dark:bg-slate-900/30"></div>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const dayReqs = visibleReqs.filter(function (r) {
        return formatSheetsDate(r.Event_Date) === dateStr || (!r.Event_Date && formatSheetsDate(r.Deadline) === dateStr);
      });

      const itemsHtml = dayReqs.slice(0, 3).map(function (r) {
        const dot = r.Status === 'Completed' ? 'bg-emerald-500' : (r.Status === 'In_Progress' ? 'bg-blue-600' : 'bg-amber-500');
        return '<button type="button" data-cal-req="' + escapeAttr(r.Req_ID) + '" class="w-full text-left px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] truncate flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full shrink-0 ' + dot + '"></span><span class="truncate">' + window.CRA_UI.escapeHtml(r.Project_Name) + '</span></button>';
      }).join('');

      cells.push(
        '<div class="cal-day-cell p-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-1">' +
          '<div class="text-xs font-bold text-slate-700 dark:text-slate-300">' + day + '</div>' +
          itemsHtml +
        '</div>'
      );
    }

    grid.innerHTML = cells.join('');
    grid.querySelectorAll('[data-cal-req]').forEach(function (btn) {
      btn.addEventListener('click', function () { openRequestDetailPage(btn.getAttribute('data-cal-req')); });
    });
  }

  // ==========================================================================
  // 10. Global Events & Forms
  // ==========================================================================
  function bindGlobalEvents() {
    document.querySelectorAll('.nav-item[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () { switchView(btn.getAttribute('data-nav')); });
    });

    document.getElementById('btn-open-drawer')?.addEventListener('click', openMobileDrawer);
    document.getElementById('btn-close-drawer')?.addEventListener('click', closeMobileDrawer);
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', closeMobileDrawer);

    document.getElementById('btn-refresh-data')?.addEventListener('click', reloadAll);
    document.getElementById('btn-app-theme-toggle')?.addEventListener('click', toggleAppTheme);
    document.getElementById('btn-quick-new-req')?.addEventListener('click', function () { switchView('new-request'); });
    document.getElementById('btn-back-from-detail')?.addEventListener('click', function () { switchView(appState.previousView || 'requests'); });

    document.getElementById('btn-logout')?.addEventListener('click', function () {
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
    });

    document.querySelectorAll('[data-switch-demo]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const role = btn.getAttribute('data-switch-demo');
        const res = window.CRA_API.demoLoginAs(role);
        if (res) {
          appState.user = res.user;
          renderSidebarUser();
          applyRolePermissionsToUi();
          await reloadAll();
          switchView('requests');
          window.CRA_UI.showToast('สลับบทบาทเป็น ' + role.toUpperCase() + ' แล้ว', 'info');
        }
      });
    });

    document.getElementById('btn-reset-demo-db')?.addEventListener('click', async function () {
      window.CRA_API.resetDemoData();
      await reloadAll();
      window.CRA_UI.showToast('รีเซ็ตข้อมูล Demo เรียบร้อยแล้ว', 'success');
    });

    ['filter-search', 'filter-status', 'filter-service', 'filter-my-tasks'].forEach(function (id) {
      document.getElementById(id)?.addEventListener('input', renderRequestsList);
      document.getElementById(id)?.addEventListener('change', renderRequestsList);
    });

    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal(btn.getAttribute('data-close-modal')); });
    });

    // Wizard navigation
    document.getElementById('btn-cancel-new-req')?.addEventListener('click', function () { switchView('requests'); });
    document.getElementById('btn-wizard-next-1')?.addEventListener('click', function () {
      if (!appState.selectedServices.length) {
        window.CRA_UI.showToast('กรุณาเลือกบริการอย่างน้อย 1 ด้าน', 'warning');
        return;
      }
      goToWizardStep(2);
    });
    document.getElementById('btn-wizard-prev-2')?.addEventListener('click', function () { goToWizardStep(1); });
    document.getElementById('btn-wizard-next-2')?.addEventListener('click', function () {
      const name = document.getElementById('req-project-name')?.value.trim();
      const obj = document.getElementById('req-objective')?.value.trim();
      if (!name || !obj) {
        window.CRA_UI.showToast('กรุณากรอกชื่องานและวัตถุประสงค์', 'warning');
        return;
      }
      goToWizardStep(3);
    });
    document.getElementById('btn-wizard-prev-3')?.addEventListener('click', function () { goToWizardStep(2); });
    document.getElementById('btn-wizard-next-3')?.addEventListener('click', function () { goToWizardStep(4); });
    document.getElementById('btn-wizard-prev-4')?.addEventListener('click', function () { goToWizardStep(3); });
    document.getElementById('btn-add-graphic-item')?.addEventListener('click', function () {
      appState.graphicItems.push({ channel: 'Facebook', size: '1080x1350 (4:5 แนวตั้ง)', quantity: 1 });
      renderGraphicItems();
    });

    // Submit New Request
    document.getElementById('new-request-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-new-req');
      btn.disabled = true;
      const res = await window.CRA_API.createRequest({
        services: appState.selectedServices.slice(),
        projectName: document.getElementById('req-project-name')?.value.trim(),
        priority: document.getElementById('req-priority')?.value || 'ปกติ',
        objective: document.getElementById('req-objective')?.value.trim(),
        eventDate: document.getElementById('req-event-date')?.value || '',
        startTime: document.getElementById('req-start-time')?.value || '09:00',
        endTime: document.getElementById('req-end-time')?.value || '12:00',
        location: document.getElementById('req-location')?.value.trim() || '',
        deadline: document.getElementById('req-deadline')?.value || '',
        referenceLink: document.getElementById('req-reference-link')?.value.trim() || '',
        serviceDetails: collectServiceDetails()
      });
      btn.disabled = false;
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งคำขอไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message || 'ส่งคำขอเรียบร้อยแล้ว', 'success');
      resetWizardForm();
      await reloadAll();
      switchView('requests');
    });

    // Calendar navigation
    document.getElementById('cal-prev-month')?.addEventListener('click', function () {
      appState.calendarMonth--;
      if (appState.calendarMonth < 0) { appState.calendarMonth = 11; appState.calendarYear--; }
      renderCalendar();
    });
    document.getElementById('cal-next-month')?.addEventListener('click', function () {
      appState.calendarMonth++;
      if (appState.calendarMonth > 11) { appState.calendarMonth = 0; appState.calendarYear++; }
      renderCalendar();
    });
    document.getElementById('cal-today-btn')?.addEventListener('click', function () {
      const now = new Date();
      appState.calendarYear = now.getFullYear();
      appState.calendarMonth = now.getMonth();
      renderCalendar();
    });
    document.getElementById('btn-copy-ics-feed')?.addEventListener('click', function () {
      window.CRA_UI.copyToClipboard(window.CRA_UI.getTeamIcsFeedUrl(), 'คัดลอกลิงก์ซิงก์ Outlook (.ics) แล้ว');
    });

    // Assign Subtasks
    document.getElementById('btn-add-subtask-row')?.addEventListener('click', function () {
      appState.assignSubtasksDraft.push({
        id: 'SUB-' + (appState.assignSubtasksDraft.length + 1),
        service: 'งานย่อยเพิ่มเติม',
        title: 'งานย่อยเพิ่มเติม',
        assignees: [],
        status: 'Pending'
      });
      renderAssignSubtasksRows();
    });
    document.getElementById('assign-subtasks-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('assign-req-id').value;
      const note = document.getElementById('assign-supervisor-note').value.trim();
      const res = await window.CRA_API.assignSubtasks(reqId, appState.assignSubtasksDraft, note);
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'มอบหมายงานไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('assign-modal');
      await reloadAll();
    });

    // More Info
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
    });

    // Deliver
    document.getElementById('deliver-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('deliver-req-id').value;
      const link = document.getElementById('deliver-link').value.trim();
      const note = document.getElementById('deliver-note').value.trim();
      const res = await window.CRA_API.deliverRequest(reqId, link, note);
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งมอบงานไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('deliver-modal');
      await reloadAll();
    });

    // Resubmit
    document.getElementById('resubmit-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const res = await window.CRA_API.updateRequestUser({
        reqId: document.getElementById('resubmit-req-id').value,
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
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.getAttribute('data-page') === 'app') {
      initApp();
    }
  });

  window.CRA_APP = {
    switchView: switchView,
    closeModal: closeModal,
    reloadAll: reloadAll,
    getState: function () { return appState; }
  };
})(window);
