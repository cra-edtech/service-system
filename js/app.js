/**
 * ============================================================================
 * CRA EdTech — Workspace Core Application (js/app.js)
 * งานเทคโนโลยีการศึกษา ราชวิทยาลัยจุฬาภรณ์ (ปีงบประมาณ พ.ศ. 2570)
 * ============================================================================
 * รองรับระบบสิทธิ์ 4 ระดับ: admin, supervisor, staff, user
 * พร้อมแบบฟอร์มขอรับบริการแบบ 4-Step Wizard + แท็บแยกสเปกทีละบริการ
 * และระบบสลับ Night Mode ที่แยกอิสระไม่เกิด Double-Toggle
 */

(function (window) {
  'use strict';

  const state = {
    user: null,
    requests: [],
    staffList: [],
    selectedServices: [], // array of service objects { id, name, shortName, icon, color }
    wizardStep: 1,
    activeServiceTabId: '',
    currentView: 'requests',
    calendarDate: new Date(),
    activeRequest: null
  };

  // ==========================================================================
  // 0. Night Mode Toggle (แยกปุ่ม #btn-app-theme-toggle ไม่ซ้อนกับ api.js)
  // ==========================================================================
  function syncAppThemeButtonUI() {
    const isDark = document.documentElement.classList.contains('dark');
    const sunIcon = document.getElementById('app-theme-icon-sun');
    const moonIcon = document.getElementById('app-theme-icon-moon');
    const labelEl = document.getElementById('app-theme-label');

    if (sunIcon) sunIcon.classList.toggle('hidden', !isDark);
    if (moonIcon) moonIcon.classList.toggle('hidden', isDark);
    if (labelEl) labelEl.textContent = isDark ? 'โหมดสว่าง' : 'โหมดมืด';
  }

  function setupAppThemeToggle() {
    const btn = document.getElementById('btn-app-theme-toggle');
    syncAppThemeButtonUI();
    if (!btn || btn.dataset.appThemeBound) return;
    btn.dataset.appThemeBound = '1';

    btn.addEventListener('click', function () {
      const isDark = document.documentElement.classList.toggle('dark');
      try {
        localStorage.setItem('cra_edtech_theme', isDark ? 'dark' : 'light');
      } catch (e) {}
      syncAppThemeButtonUI();
      window.dispatchEvent(new CustomEvent('cra-theme-changed', { detail: { isDark: isDark } }));
    });
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
    syncAppThemeButtonUI();
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  // ==========================================================================
  // 1. Initialization & User Session
  // ==========================================================================
  async function initApp() {
    // ผูกปุ่ม Night Mode ทันทีตั้งแต่วินาทีแรกที่หน้าโหลด
    setupAppThemeToggle();

    const token = window.CRA_API.getToken();
    if (!token) {
      window.location.href = 'index.html';
      return;
    }

    const cachedUser = window.CRA_API.getCurrentUser();
    if (cachedUser) {
      state.user = cachedUser;
      applyUserProfileUI(cachedUser);
    }

    const verifyRes = await window.CRA_API.verifySession();
    if (!verifyRes.success || !verifyRes.user) {
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
      return;
    }

    state.user = verifyRes.user;
    window.CRA_API.saveSession(token, verifyRes.user);
    applyUserProfileUI(verifyRes.user);

    renderServiceSelectorCards();
    initGraphicItemsBuilder();
    initVideoOptionsBuilder();
    bindWizardEvents();
    bindGlobalEvents();
    goToWizardStep(1);

    await reloadAll();

    if (window.CRA_API.isDemoMode()) {
      document.getElementById('sidebar-demo-switcher')?.classList.remove('hidden');
    }

    switchView('requests');
    refreshIcons();
  }

  function applyUserProfileUI(user) {
    if (!user) return;
    const fullName = ((user.FirstName || '') + ' ' + (user.LastName || '')).trim() || user.Email;
    const role = user.System_Role || 'user';

    const roleMeta = {
      admin: { label: 'ผู้ดูแลระบบ (Admin)', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300' },
      supervisor: { label: 'หัวหน้างาน', cls: 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300' },
      staff: { label: 'เจ้าหน้าที่ทีมงาน', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300' },
      user: { label: 'ผู้ขอรับบริการ', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' }
    }[role] || { label: role, cls: 'bg-slate-100 text-slate-700' };

    const avatarEl = document.getElementById('sidebar-user-avatar');
    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');

    if (avatarEl) avatarEl.textContent = (user.FirstName || user.Email || 'U').charAt(0).toUpperCase();
    if (nameEl) nameEl.textContent = fullName;
    if (roleEl) {
      roleEl.textContent = roleMeta.label;
      roleEl.className = 'inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold ' + roleMeta.cls;
    }

    const isAdmin = role === 'admin';
    const isSupervisorOrAdmin = role === 'supervisor' || isAdmin;
    const isStaffOrHigher = role === 'staff' || isSupervisorOrAdmin;

    const supGroup = document.getElementById('supervisor-nav-group');
    if (supGroup) supGroup.classList.toggle('hidden', !isSupervisorOrAdmin);

    const navUsers = document.querySelector('[data-nav="users"]');
    const navTemplates = document.querySelector('[data-nav="templates"]');
    if (navUsers) navUsers.classList.toggle('hidden', !isAdmin);
    if (navTemplates) navTemplates.classList.toggle('hidden', !isAdmin);

    const myTasksWrap = document.getElementById('filter-my-tasks-wrap');
    if (myTasksWrap) myTasksWrap.classList.toggle('hidden', !isStaffOrHigher);
  }

  async function reloadAll() {
    const reqRes = await window.CRA_API.getRequests();
    if (reqRes.success) {
      state.requests = reqRes.requests || [];
    } else {
      window.CRA_UI.showToast(reqRes.error || 'โหลดรายการคำขอไม่สำเร็จ', 'error');
    }

    const staffRes = await window.CRA_API.getStaffList();
    if (staffRes.success) {
      state.staffList = staffRes.staff || [];
    }

    const pendingReviewCount = state.requests.filter(function (r) {
      return r.Status === 'Pending_Review';
    }).length;
    const badgeReview = document.getElementById('badge-pending-review');
    if (badgeReview) {
      badgeReview.textContent = pendingReviewCount;
      const isSupOrAdmin = state.user && (state.user.System_Role === 'supervisor' || state.user.System_Role === 'admin');
      badgeReview.classList.toggle('hidden', !isSupOrAdmin || pendingReviewCount === 0);
    }

    if (state.user && state.user.System_Role === 'admin' && window.CRA_ADMIN) {
      window.CRA_ADMIN.refreshPendingUsersBadge();
    }

    renderRequestsSummary();
    renderRequestsList();
    if (state.currentView === 'calendar') renderCalendar();
    refreshIcons();
  }

  // ==========================================================================
  // 2. Navigation & View Switching
  // ==========================================================================
  function switchView(viewName) {
    const role = state.user ? state.user.System_Role : 'user';
    if (viewName === 'analytics' && role !== 'supervisor' && role !== 'admin') {
      window.CRA_UI.showToast('หน้านี้สงวนสิทธิ์เฉพาะหัวหน้างานหรือแอดมินเท่านั้น', 'warning');
      return;
    }
    if ((viewName === 'users' || viewName === 'templates') && role !== 'admin') {
      window.CRA_UI.showToast('หน้านี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น', 'warning');
      return;
    }

    state.currentView = viewName;
    const allViews = ['requests', 'new-request', 'calendar', 'analytics', 'users', 'templates'];
    allViews.forEach(function (v) {
      const el = document.getElementById('view-' + v);
      if (el) el.classList.toggle('hidden', v !== viewName);
    });

    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === viewName);
    });

    const titles = {
      'requests': { title: 'รายการคำขอรับบริการ', sub: 'ติดตามสถานะคำขอและการดำเนินงานของทีม' },
      'new-request': { title: 'ยื่นคำขอรับบริการใหม่', sub: 'กรอกทีละขั้นตอน เลือกได้มากกว่า 1 บริการในคำขอเดียว' },
      'calendar': { title: 'ปฏิทินตารางงานทีม', sub: 'เชื่อมโยงและซิงก์ตารางงานเข้า Microsoft Outlook (.ics)' },
      'analytics': { title: 'Executive Dashboard', sub: 'ภาพรวม KPI ภาระงานทีม และคะแนนความพึงพอใจ' },
      'users': { title: 'จัดการสมาชิก & อนุมัติบัญชี', sub: 'ตรวจสอบบัญชีผู้ใช้งาน กำหนดบทบาท และอนุมัติสิทธิ์' },
      'templates': { title: 'แพทเทิร์นอีเมลแจ้งเตือน', sub: 'ปรับแต่งหัวข้อและเนื้อหาอีเมลอัตโนมัติทั้ง 6 รูปแบบ' }
    };
    const meta = titles[viewName] || titles['requests'];
    const titleEl = document.getElementById('topbar-title');
    const subEl = document.getElementById('topbar-subtitle');
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.sub;

    closeMobileDrawer();

    if (viewName === 'analytics' && window.CRA_ADMIN) window.CRA_ADMIN.loadAnalyticsView();
    if (viewName === 'users' && window.CRA_ADMIN) window.CRA_ADMIN.loadUsersView();
    if (viewName === 'templates' && window.CRA_ADMIN) window.CRA_ADMIN.loadTemplatesView();
    if (viewName === 'calendar') renderCalendar();
    if (viewName === 'new-request') {
      updateWizardStepperUI();
      syncCommonFieldsByServices();
    }

    refreshIcons();
  }

  function closeMobileDrawer() {
    document.getElementById('app-sidebar')?.classList.add('-translate-x-full');
    document.getElementById('mobile-drawer-backdrop')?.classList.add('hidden');
  }

  // ==========================================================================
  // 3. Requests Summary & List Rendering
  // ==========================================================================
  function renderRequestsSummary() {
    const el = document.getElementById('requests-summary-cards');
    if (!el) return;

    const total = state.requests.length;
    const pending = state.requests.filter(function (r) {
      return r.Status === 'Pending_Review' || r.Status === 'Need_More_Info';
    }).length;
    const inProg = state.requests.filter(function (r) { return r.Status === 'In_Progress'; }).length;
    const done = state.requests.filter(function (r) { return r.Status === 'Completed'; }).length;

    const cards = [
      { label: 'คำขอทั้งหมด', val: total, icon: 'layers', cls: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400' },
      { label: 'รอคัดกรอง / ข้อมูลเพิ่ม', val: pending, icon: 'clock', cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400' },
      { label: 'กำลังดำเนินการ', val: inProg, icon: 'loader', cls: 'bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400' },
      { label: 'ส่งมอบผลงานแล้ว', val: done, icon: 'check-circle-2', cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400' }
    ];

    el.innerHTML = cards.map(function (c) {
      return (
        '<div class="bento-card p-4 flex items-center gap-3.5">' +
          '<div class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ' + c.cls + '">' +
            '<i data-lucide="' + c.icon + '" class="w-5 h-5"></i>' +
          '</div>' +
          '<div>' +
            '<div class="text-xs text-slate-500 dark:text-slate-400">' + c.label + '</div>' +
            '<div class="text-2xl font-bold text-slate-900 dark:text-white">' + c.val + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderRequestsList() {
    const container = document.getElementById('requests-list-container');
    if (!container) return;

    const query = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('filter-status')?.value || 'ALL';
    const serviceFilter = document.getElementById('filter-service')?.value || 'ALL';
    const myTasksOnly = document.getElementById('filter-my-tasks')?.checked || false;
    const role = state.user ? state.user.System_Role : 'user';

    const filtered = state.requests.filter(function (r) {
      if (role === 'staff' && !isRequestAssignedToCurrentUser(r)) return false;
      if (statusFilter !== 'ALL' && r.Status !== statusFilter) return false;
      if (serviceFilter !== 'ALL' && String(r.Services_List || '').indexOf(serviceFilter) === -1) return false;
      if (myTasksOnly) {
        if (!isRequestAssignedToCurrentUser(r)) return false;
      }
      if (query) {
        const haystack = [r.Req_ID, r.Project_Name, r.Requester_Name, r.Requester_Dept, r.Services_List].join(' ').toLowerCase();
        if (haystack.indexOf(query) === -1) return false;
      }
      return true;
    });

    if (!filtered.length) {
      container.innerHTML =
        '<div class="bento-card p-10 text-center space-y-2">' +
          '<i data-lucide="inbox" class="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600"></i>' +
          '<div class="font-bold text-slate-700 dark:text-slate-200">ไม่พบรายการคำขอรับบริการ</div>' +
          '<p class="text-xs text-slate-500">ลองปรับตัวกรองการค้นหา หรือกดปุ่ม "ยื่นคำขอใหม่"</p>' +
        '</div>';
      refreshIcons();
      return;
    }

    container.innerHTML = filtered.map(function (r) {
      const subs = r.Subtasks || [];
      const doneCount = subs.filter(function (s) { return s.status === 'Completed'; }).length;
      const pct = subs.length > 0 ? Math.round((doneCount / subs.length) * 100) : 0;
      const staffNames = [];
      subs.forEach(function (s) {
        (s.assignees || []).forEach(function (a) {
          if (staffNames.indexOf(a.name) === -1) staffNames.push(a.name);
        });
      });

      const dlInfo = window.CRA_UI.getDeadlineStatus(r.Deadline, r.Status);
      const dlHtml = dlInfo
        ? '<span class="text-xs ' + dlInfo.className + '">(' + dlInfo.label + ')</span>'
        : '';

      return (
        '<div class="bento-card bento-card-hover p-4 sm:p-5 cursor-pointer" data-open-req="' + window.CRA_UI.escapeHtml(r.Req_ID) + '">' +
          '<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">' +
            '<div class="space-y-2 flex-1 min-w-0">' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="px-2.5 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold">' + window.CRA_UI.escapeHtml(r.Req_ID) + '</span>' +
                window.CRA_UI.renderStatusBadge(r.Status) +
                window.CRA_UI.renderPriorityBadge(r.Priority) +
              '</div>' +
              '<h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">' + window.CRA_UI.escapeHtml(r.Project_Name) + '</h3>' +
              '<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">' +
                '<span class="inline-flex items-center gap-1.5"><i data-lucide="layers" class="w-4 h-4 text-blue-600"></i> ' + window.CRA_UI.escapeHtml(r.Services_List || '-') + '</span>' +
                '<span class="inline-flex items-center gap-1.5"><i data-lucide="calendar" class="w-4 h-4 text-orange-500"></i> ' + window.CRA_UI.formatThaiDate(r.Event_Date || r.Deadline) + '</span>' +
                '<span class="inline-flex items-center gap-1.5"><i data-lucide="user" class="w-4 h-4 text-slate-400"></i> ' + window.CRA_UI.escapeHtml(r.Requester_Name) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="lg:min-w-[210px] space-y-1.5 shrink-0">' +
              '<div class="text-xs text-slate-500 lg:text-right">กำหนดส่ง: <strong class="text-slate-800 dark:text-slate-200">' + window.CRA_UI.formatThaiDate(r.Deadline) + '</strong> ' + dlHtml + '</div>' +
              '<div class="flex justify-between text-[11px] text-slate-500"><span>ความคืบหน้า (' + doneCount + '/' + subs.length + ')</span><span class="font-bold text-blue-700 dark:text-blue-400">' + pct + '%</span></div>' +
              '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-orange-500" style="width:' + pct + '%"></div></div>' +
              '<div class="text-[11px] text-slate-500 truncate">ทีมงาน: ' + (staffNames.length ? window.CRA_UI.escapeHtml(staffNames.join(', ')) : 'รอมอบหมาย') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    container.querySelectorAll('[data-open-req]').forEach(function (card) {
      card.addEventListener('click', function () {
        const req = state.requests.find(function (item) { return item.Req_ID === card.getAttribute('data-open-req'); });
        if (req) openRequestDetailModal(req);
      });
    });

    refreshIcons();
  }

  // ==========================================================================
  // 4. Request Detail Modal + Role Actions
  // ==========================================================================
  function isAssigneeMatchCurrentUser(assignee) {
    if (!assignee || !state.user) return false;
    const sameId = assignee.userId && state.user.User_ID && String(assignee.userId) === String(state.user.User_ID);
    const sameEmail = assignee.email && state.user.Email && String(assignee.email).toLowerCase() === String(state.user.Email).toLowerCase();
    return Boolean(sameId || sameEmail);
  }

  function isRequestAssignedToCurrentUser(req) {
    return (req.Subtasks || []).some(function (sub) {
      return (sub.assignees || []).some(isAssigneeMatchCurrentUser);
    });
  }

  function formatTimeDisplay(timeVal) {
    if (!timeVal) return '';
    const str = String(timeVal).trim();
    const hhmmMatch = str.match(/^(\d{1,2}:\d{2})/);
    if (hhmmMatch && str.indexOf('T') === -1) return hhmmMatch[1] + ' น.';
    // Google Sheets serial time (1899-12-30T...) มักคลาดเคลื่อนตาม timezone offset ของชีท
    const sheetsTimeMatch = str.match(/1899-12-30T(\d{2}):(\d{2})/);
    if (sheetsTimeMatch) {
      return sheetsTimeMatch[1] + ':' + sheetsTimeMatch[2] + ' น.';
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return hh + ':' + mm + ' น.';
    }
    return str;
  }

  function openRequestDetailModal(req) {
    state.activeRequest = req;
    const isAdmin = state.user.System_Role === 'admin';
    const isSupervisor = state.user.System_Role === 'supervisor' || isAdmin;
    const isStaff = state.user.System_Role === 'staff';
    const isAssignedToMe = isRequestAssignedToCurrentUser(req);
    const isOwner = String(req.Requester_ID) === String(state.user.User_ID);

    document.getElementById('detail-req-id').textContent = req.Req_ID;
    document.getElementById('detail-status-wrap').innerHTML = window.CRA_UI.renderStatusBadge(req.Status);
    document.getElementById('detail-priority-wrap').innerHTML = window.CRA_UI.renderPriorityBadge(req.Priority);
    document.getElementById('detail-project-name').textContent = req.Project_Name;

    const bodyEl = document.getElementById('detail-modal-body');
    const subtasksHtml = (req.Subtasks || []).map(function (sub) {
      const assignees = (sub.assignees || []).map(function (a) { return a.name; }).join(', ') || 'ยังไม่มอบหมาย';
      const stMeta = window.CRA_CONFIG.SUBTASK_STATUS_META[sub.status] || { label: sub.status, badgeClass: 'bg-slate-100 text-slate-700' };
      const canEditThisSubtask = req.Status === 'In_Progress' && (
        isSupervisor || (isStaff && (sub.assignees || []).some(isAssigneeMatchCurrentUser))
      );
      const staffAction = canEditThisSubtask
        ? '<select data-subtask-status="' + window.CRA_UI.escapeHtml(sub.id) + '" class="cra-input !py-1 !px-2 !text-xs !w-auto">' +
            '<option value="Pending"' + (sub.status === 'Pending' ? ' selected' : '') + '>รอดำเนินการ</option>' +
            '<option value="In_Progress"' + (sub.status === 'In_Progress' ? ' selected' : '') + '>กำลังดำเนินการ</option>' +
            '<option value="Completed"' + (sub.status === 'Completed' ? ' selected' : '') + '>เสร็จแล้ว</option>' +
          '</select>'
        : '<span class="px-2 py-0.5 rounded-md text-xs font-semibold ' + stMeta.badgeClass + '">' + stMeta.label + '</span>';

      return (
        '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">' +
          '<div class="space-y-0.5">' +
            '<div class="text-sm font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(sub.title || sub.service) + '</div>' +
            '<div class="text-xs text-slate-500">ผู้รับผิดชอบ: ' + window.CRA_UI.escapeHtml(assignees) + '</div>' +
          '</div>' +
          staffAction +
        '</div>'
      );
    }).join('');

    const timelineHtml = (req.Timeline || []).slice().reverse().map(function (t) {
      return (
        '<div class="flex items-start gap-3 text-xs">' +
          '<div class="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0"></div>' +
          '<div>' +
            '<span class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(t.action) + '</span>' +
            '<span class="text-slate-500"> โดย ' + window.CRA_UI.escapeHtml(t.by || '-') + ' • ' + window.CRA_UI.formatThaiDate(t.at, true) + '</span>' +
            (t.note ? '<div class="text-slate-600 dark:text-slate-300 mt-0.5">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');

    const deliverableBox = req.Deliverable_Link
      ? '<div class="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">' +
          '<div class="text-sm font-bold text-emerald-800 dark:text-emerald-300">ลิงก์ส่งมอบผลงาน</div>' +
          '<a href="' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '" target="_blank" rel="noopener noreferrer" class="text-sm text-blue-700 dark:text-blue-400 font-semibold underline break-all">' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '</a>' +
          (req.Deliverable_Note ? '<p class="text-xs text-slate-700 dark:text-slate-300">' + window.CRA_UI.escapeHtml(req.Deliverable_Note) + '</p>' : '') +
          (req.Survey_Token ? '<div class="pt-1"><a href="survey.html?token=' + encodeURIComponent(req.Survey_Token) + '" target="_blank" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">★ ทำแบบประเมินความพึงพอใจ</a></div>' : '') +
        '</div>'
      : '';

    const supNoteBox = req.Supervisor_Note
      ? '<div class="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200"><strong>หมายเหตุจากหัวหน้างาน:</strong> ' + window.CRA_UI.escapeHtml(req.Supervisor_Note) + '</div>'
      : '';

    const photoDetailsHtml = (req.Service_Details && req.Service_Details.photo)
      ? '<div class="py-4 border-b border-slate-200 dark:border-slate-800 space-y-2">' +
          '<div class="text-sm font-bold text-blue-700 dark:text-blue-400">รายละเอียดงานถ่ายภาพนิ่ง</div>' +
          '<div class="text-base text-slate-800 dark:text-slate-100">รูปแบบ: <strong>' + window.CRA_UI.escapeHtml(req.Service_Details.photo.style || '-') + '</strong></div>' +
          (req.Service_Details.photo.focus ? '<div class="text-base text-slate-700 dark:text-slate-200 whitespace-pre-line break-words">จุดเน้น: ' + window.CRA_UI.escapeHtml(req.Service_Details.photo.focus) + '</div>' : '') +
        '</div>'
      : '';

    const videoDetailsHtml = (req.Service_Details && req.Service_Details.video)
      ? '<div class="py-4 border-b border-slate-200 dark:border-slate-800 space-y-2">' +
          '<div class="text-sm font-bold text-orange-700 dark:text-orange-400">รายละเอียดงานวิดีโอและตัดต่อ</div>' +
          '<div class="text-base text-slate-800 dark:text-slate-100 space-y-1.5">' +
            (Array.isArray(req.Service_Details.video.items)
              ? req.Service_Details.video.items.map(function (v) {
                  let extra = '';
                  if (v.maxMinutes) extra += ' (ไม่เกิน ' + window.CRA_UI.escapeHtml(v.maxMinutes) + ' นาที)';
                  if (Array.isArray(v.liveChannels) && v.liveChannels.length) {
                    extra += '<div class="pl-5 pt-1 space-y-1 text-sm text-slate-700 dark:text-slate-300">' +
                      v.liveChannels.map(function (ch) {
                        return '<div>- <strong>' + window.CRA_UI.escapeHtml(ch.channel) + ':</strong> ' + window.CRA_UI.escapeHtml(ch.detail || 'ไม่ระบุ') + '</div>';
                      }).join('') +
                    '</div>';
                  } else if (v.liveChannel) {
                    extra += ' — ช่องทาง: ' + window.CRA_UI.escapeHtml(v.liveChannel);
                  }
                  return '<div>• <strong>' + window.CRA_UI.escapeHtml(v.format) + '</strong>' + extra + '</div>';
                }).join('')
              : '<div>• ' + window.CRA_UI.escapeHtml(req.Service_Details.video.format || '-') + '</div>') +
            (req.Service_Details.video.editOption ? '<div class="text-sm text-slate-600 dark:text-slate-400 pt-1">การตัดต่อ: ' + window.CRA_UI.escapeHtml(req.Service_Details.video.editOption) + '</div>' : '') +
          '</div>' +
        '</div>'
      : '';

    const graphicItemsHtml = (req.Service_Details && req.Service_Details.graphic && Array.isArray(req.Service_Details.graphic.items) && req.Service_Details.graphic.items.length)
      ? '<div class="py-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">' +
          '<div class="text-sm font-bold text-purple-700 dark:text-purple-400">รายการชิ้นงานกราฟิกที่ขอ</div>' +
          '<div class="space-y-2">' +
            req.Service_Details.graphic.items.map(function (g, i) {
              return '<div class="text-base text-slate-800 dark:text-slate-100 flex flex-wrap items-center gap-2.5">' +
                '<span class="w-6 h-6 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-xs font-bold inline-flex items-center justify-center">' + (i + 1) + '</span>' +
                '<span class="font-semibold">' + window.CRA_UI.escapeHtml(g.channel || '-') + '</span>' +
                '<span>ขนาด ' + window.CRA_UI.escapeHtml(g.size || '-') + '</span>' +
                '<span class="text-slate-500 dark:text-slate-400">จำนวน ' + (g.quantity || 1) + ' ชิ้น</span>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>'
      : '';

    const prDetailsHtml = (req.Service_Details && req.Service_Details.pr)
      ? '<div class="py-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">' +
          '<div class="text-sm font-bold text-emerald-700 dark:text-emerald-400">รายละเอียดงานเผยแพร่ข่าวประชาสัมพันธ์</div>' +
          '<div class="text-base text-slate-800 dark:text-slate-100">ช่องทาง: <strong>' + window.CRA_UI.escapeHtml(Array.isArray(req.Service_Details.pr.channels) ? req.Service_Details.pr.channels.join(', ') : (req.Service_Details.pr.channels || '-')) + '</strong></div>' +
          (req.Service_Details.pr.copy ? '<div class="space-y-1"><div class="text-xs font-semibold text-slate-500 dark:text-slate-400">ข้อความเบื้องต้น (Caption)</div><div class="text-base text-slate-800 dark:text-slate-100 whitespace-pre-line break-words leading-relaxed">' + window.CRA_UI.escapeHtml(req.Service_Details.pr.copy) + '</div></div>' : '') +
        '</div>'
      : '';

    const hasScheduleInfo = Boolean(req.Location || (req.Start_Time && req.End_Time));
    const startDisp = formatTimeDisplay(req.Start_Time);
    const endDisp = formatTimeDisplay(req.End_Time);
    const timeRangeText = (startDisp || endDisp) ? ' (' + [startDisp, endDisp].filter(Boolean).join(' - ') + ')' : '';
    const scheduleSummaryHtml = hasScheduleInfo
      ? '<div class="py-3 border-b border-slate-200 dark:border-slate-800"><div class="text-xs font-semibold text-slate-500 dark:text-slate-400">วันเวลาและสถานที่</div><div class="text-base font-semibold text-slate-900 dark:text-white mt-0.5">' + window.CRA_UI.formatThaiDate(req.Event_Date) + timeRangeText + '</div><div class="text-sm text-slate-600 dark:text-slate-300 mt-0.5">' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div></div>'
      : '<div class="py-3 border-b border-slate-200 dark:border-slate-800"><div class="text-xs font-semibold text-slate-500 dark:text-slate-400">กำหนดวันรับผลงาน / เผยแพร่</div><div class="text-base font-semibold text-slate-900 dark:text-white mt-0.5">' + window.CRA_UI.formatThaiDate(req.Deadline || req.Event_Date) + '</div><div class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">งานออนไลน์ (ไม่ต้องลงพื้นที่ถ่ายทำ)</div></div>';

    bodyEl.innerHTML =
      supNoteBox +
      deliverableBox +
      '<div class="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">' +
        '<div class="xl:col-span-7 space-y-1">' +
          photoDetailsHtml +
          videoDetailsHtml +
          graphicItemsHtml +
          prDetailsHtml +
          '<div class="py-4 space-y-2">' +
            '<div class="text-sm font-bold text-slate-900 dark:text-white">วัตถุประสงค์ / รายละเอียด</div>' +
            '<p class="text-base text-slate-800 dark:text-slate-100 whitespace-pre-line break-words leading-relaxed">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</p>' +
            (req.Reference_Link ? '<a href="' + window.CRA_UI.escapeHtml(req.Reference_Link) + '" target="_blank" class="inline-block text-sm font-semibold text-blue-700 dark:text-blue-400 underline pt-1 break-all">เปิดลิงก์ไฟล์ประกอบ/อ้างอิง →</a>' : '') +
          '</div>' +
        '</div>' +
        '<div class="xl:col-span-5 space-y-5 xl:border-l xl:border-slate-200 xl:dark:border-slate-800 xl:pl-8">' +
          '<div class="py-3 border-b border-slate-200 dark:border-slate-800">' +
            '<div class="text-xs font-semibold text-slate-500 dark:text-slate-400">ผู้ขอรับบริการ</div>' +
            '<div class="text-base font-semibold text-slate-900 dark:text-white mt-0.5">' + window.CRA_UI.escapeHtml(req.Requester_Name) + '</div>' +
            '<div class="text-sm text-slate-600 dark:text-slate-300 mt-0.5">' + window.CRA_UI.escapeHtml(req.Requester_Dept) + ' • ' + window.CRA_UI.escapeHtml(req.Requester_Email) + '</div>' +
          '</div>' +
          scheduleSummaryHtml +
          '<div class="space-y-2.5"><div class="text-sm font-bold text-slate-900 dark:text-white">งานย่อยและผู้รับผิดชอบ</div>' + subtasksHtml + '</div>' +
          '<div class="space-y-2.5"><div class="text-sm font-bold text-slate-900 dark:text-white">ประวัติการดำเนินงาน (Timeline)</div><div class="space-y-2.5">' + timelineHtml + '</div></div>' +
        '</div>' +
      '</div>';
                  } else if (v.liveChannel) {
                    extra += ' — ช่องทาง: ' + window.CRA_UI.escapeHtml(v.liveChannel);
                  }
                  return '<div>• <strong>' + window.CRA_UI.escapeHtml(v.format) + '</strong>' + extra + '</div>';
                }).join('')
              : '<div>• ' + window.CRA_UI.escapeHtml(req.Service_Details.video.format || '-') + '</div>') +
            (req.Service_Details.video.editOption ? '<div class="text-xs text-slate-500 pt-1">การตัดต่อ: ' + window.CRA_UI.escapeHtml(req.Service_Details.video.editOption) + '</div>' : '') +
          '</div>' +
        '</div>'
      : '';

    const graphicItemsHtml = (req.Service_Details && req.Service_Details.graphic && Array.isArray(req.Service_Details.graphic.items) && req.Service_Details.graphic.items.length)
      ? '<div class="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800 space-y-2">' +
          '<div class="text-sm font-bold text-purple-800 dark:text-purple-300">รายการชิ้นงานกราฟิกที่ขอ</div>' +
          '<div class="space-y-1.5">' +
            req.Service_Details.graphic.items.map(function (g, i) {
              return '<div class="text-xs sm:text-sm text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-2">' +
                '<span class="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-bold">' + (i + 1) + '</span>' +
                '<span class="font-semibold">' + window.CRA_UI.escapeHtml(g.channel || '-') + '</span>' +
                '<span>ขนาด ' + window.CRA_UI.escapeHtml(g.size || '-') + '</span>' +
                '<span class="text-slate-500">จำนวน ' + (g.quantity || 1) + ' ชิ้น</span>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>'
      : '';

    const prDetailsHtml = (req.Service_Details && req.Service_Details.pr)
      ? '<div class="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800 space-y-1.5">' +
          '<div class="text-sm font-bold text-emerald-800 dark:text-emerald-300">รายละเอียดงานเผยแพร่ข่าวประชาสัมพันธ์</div>' +
          '<div class="text-xs sm:text-sm text-slate-700 dark:text-slate-200">ช่องทาง: <strong>' + window.CRA_UI.escapeHtml(Array.isArray(req.Service_Details.pr.channels) ? req.Service_Details.pr.channels.join(', ') : (req.Service_Details.pr.channels || '-')) + '</strong></div>' +
          (req.Service_Details.pr.copy ? '<div class="text-xs text-slate-600 dark:text-slate-300">ข้อความเบื้องต้น: ' + window.CRA_UI.escapeHtml(req.Service_Details.pr.copy) + '</div>' : '') +
        '</div>'
      : '';

    const hasScheduleInfo = Boolean(req.Location || (req.Start_Time && req.End_Time));
    const startDisp = formatTimeDisplay(req.Start_Time);
    const endDisp = formatTimeDisplay(req.End_Time);
    const timeRangeText = (startDisp || endDisp) ? ' (' + [startDisp, endDisp].filter(Boolean).join(' - ') + ')' : '';
    const scheduleSummaryHtml = hasScheduleInfo
      ? '<div><div class="text-xs text-slate-500">วันเวลาและสถานที่</div><div class="font-semibold">' + window.CRA_UI.formatThaiDate(req.Event_Date) + timeRangeText + '</div><div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div></div>'
      : '<div><div class="text-xs text-slate-500">กำหนดวันรับผลงาน / เผยแพร่</div><div class="font-semibold">' + window.CRA_UI.formatThaiDate(req.Deadline || req.Event_Date) + '</div><div class="text-xs text-slate-500">งานออนไลน์ (ไม่ต้องลงพื้นที่ถ่ายทำ)</div></div>';

    bodyEl.innerHTML =
      supNoteBox +
      deliverableBox +
      photoDetailsHtml +
      videoDetailsHtml +
      graphicItemsHtml +
      prDetailsHtml +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">' +
        '<div><div class="text-xs text-slate-500">ผู้ขอรับบริการ</div><div class="font-semibold">' + window.CRA_UI.escapeHtml(req.Requester_Name) + '</div><div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(req.Requester_Dept) + ' • ' + window.CRA_UI.escapeHtml(req.Requester_Email) + '</div></div>' +
        scheduleSummaryHtml +
      '</div>' +
      '<div class="space-y-1"><div class="text-xs font-bold text-slate-500">วัตถุประสงค์ / รายละเอียด</div><p class="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</p>' +
      (req.Reference_Link ? '<a href="' + window.CRA_UI.escapeHtml(req.Reference_Link) + '" target="_blank" class="inline-block text-xs text-blue-700 dark:text-blue-400 underline mt-1">เปิดลิงก์ไฟล์ประกอบ/อ้างอิง →</a>' : '') + '</div>' +
      '<div class="space-y-2.5"><div class="text-sm font-bold text-slate-900 dark:text-white">งานย่อยและผู้รับผิดชอบ</div>' + subtasksHtml + '</div>' +
      '<div class="space-y-2.5"><div class="text-sm font-bold text-slate-900 dark:text-white">ประวัติการดำเนินงาน (Timeline)</div><div class="space-y-2.5">' + timelineHtml + '</div></div>';

    bodyEl.querySelectorAll('[data-subtask-status]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        const subId = sel.getAttribute('data-subtask-status');
        const res = await window.CRA_API.updateSubtaskStatus(req.Req_ID, subId, sel.value, '');
        if (!res.success) window.CRA_UI.showToast(res.error || 'อัปเดตไม่สำเร็จ', 'error');
        else window.CRA_UI.showToast(res.message, 'success');
        await reloadAll();
        const updated = state.requests.find(function (x) { return x.Req_ID === req.Req_ID; });
        if (updated) openRequestDetailModal(updated);
      });
    });

    const footerEl = document.getElementById('detail-modal-footer');
    let leftBtns =
      '<button type="button" id="btn-detail-outlook" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"><i data-lucide="calendar-plus" class="w-4 h-4 text-blue-600"></i> Outlook Web</button>' +
      '<button type="button" id="btn-detail-ics" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"><i data-lucide="download" class="w-4 h-4 text-orange-500"></i> .ics</button>';

    let rightBtns = '';
    if (isOwner && req.Status === 'Need_More_Info') {
      rightBtns += '<button type="button" id="btn-detail-resubmit" class="btn-cra-primary px-4 py-2 text-xs font-semibold">แก้ไข/ส่งข้อมูลเพิ่มเติม</button>';
    }
    if (isOwner && (req.Status === 'Pending_Review' || req.Status === 'Need_More_Info')) {
      rightBtns += '<button type="button" id="btn-detail-cancel" class="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 text-xs font-semibold">ยกเลิกคำขอ</button>';
    }
    if (isSupervisor && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      rightBtns += '<button type="button" id="btn-detail-more-info" class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">ขอข้อมูลเพิ่ม</button>';
      rightBtns += '<button type="button" id="btn-detail-assign" class="btn-cra-primary px-4 py-2 text-xs font-semibold">มอบหมายงาน</button>';
    }
    if ((isSupervisor || (isStaff && isAssignedToMe)) && req.Status === 'In_Progress') {
      rightBtns += '<button type="button" id="btn-detail-deliver" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">ส่งมอบผลงาน</button>';
    }

    footerEl.innerHTML =
      '<div class="flex flex-wrap items-center gap-2">' + leftBtns + '</div>' +
      '<div class="flex flex-wrap items-center gap-2">' + rightBtns + '</div>';

    document.getElementById('btn-detail-outlook')?.addEventListener('click', function () { window.CRA_UI.openOutlookWebCalendar(req); });
    document.getElementById('btn-detail-ics')?.addEventListener('click', function () { window.CRA_UI.downloadRequestIcs(req); });
    document.getElementById('btn-detail-more-info')?.addEventListener('click', function () {
      document.getElementById('more-info-req-id').value = req.Req_ID;
      document.getElementById('more-info-note').value = '';
      openModal('more-info-modal');
    });
    document.getElementById('btn-detail-assign')?.addEventListener('click', function () { openAssignModal(req); });
    document.getElementById('btn-detail-deliver')?.addEventListener('click', function () {
      document.getElementById('deliver-req-id').value = req.Req_ID;
      document.getElementById('deliver-link').value = '';
      document.getElementById('deliver-note').value = '';
      openModal('deliver-modal');
    });
    document.getElementById('btn-detail-resubmit')?.addEventListener('click', function () {
      document.getElementById('resubmit-req-id').value = req.Req_ID;
      document.getElementById('resubmit-sup-note-box').textContent = 'คำขอจากหัวหน้างาน: ' + (req.Supervisor_Note || '-');
      document.getElementById('resubmit-objective').value = req.Objective || '';
      document.getElementById('resubmit-location').value = req.Location || '';
      document.getElementById('resubmit-ref-link').value = req.Reference_Link || '';
      document.getElementById('resubmit-reply-note').value = '';
      openModal('resubmit-modal');
    });
    document.getElementById('btn-detail-cancel')?.addEventListener('click', async function () {
      const ok = await window.CRA_UI.showConfirm({
        title: 'ยกเลิกคำขอรับบริการ',
        message: 'ยืนยันการยกเลิกคำขอรหัส ' + req.Req_ID + ' ใช่หรือไม่?',
        confirmText: 'ยกเลิกคำขอ',
        variant: 'danger'
      });
      if (!ok) return;
      const res = await window.CRA_API.cancelRequest(req.Req_ID, 'ยกเลิกโดยผู้ขอรับบริการ');
      if (!res.success) window.CRA_UI.showToast(res.error || 'ยกเลิกไม่สำเร็จ', 'error');
      else window.CRA_UI.showToast(res.message, 'info');
      closeModal('request-detail-modal');
      await reloadAll();
    });

    openModal('request-detail-modal');
    refreshIcons();
  }

  // ==========================================================================
  // 5. Assign Subtasks Modal (Multi-Assignee Support)
  // ==========================================================================
  function openAssignModal(req) {
    document.getElementById('assign-req-id').value = req.Req_ID;
    document.getElementById('assign-supervisor-note').value = req.Supervisor_Note || '';
    const listEl = document.getElementById('assign-subtasks-list');
    listEl.innerHTML = '';

    const subs = (req.Subtasks && req.Subtasks.length)
      ? req.Subtasks
      : [{ id: 'SUB-1', title: req.Services_List || 'งานบริการสื่อดิจิทัล', service: req.Services_List, assignees: [], status: 'Pending' }];
    subs.forEach(function (s) { appendSubtaskRow(s); });
    openModal('assign-modal');
  }

  function appendSubtaskRow(sub) {
    const listEl = document.getElementById('assign-subtasks-list');
    const rowId = 'sub-row-' + Math.random().toString(36).slice(2, 8);
    const assignedIds = (sub.assignees || []).map(function (a) { return String(a.userId); });

    const staffCheckboxes = state.staffList.map(function (st) {
      const checked = assignedIds.indexOf(String(st.User_ID)) !== -1 ? ' checked' : '';
      return (
        '<label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs cursor-pointer">' +
          '<input type="checkbox" class="sub-assignee-cb w-3.5 h-3.5 rounded text-blue-700" value="' + window.CRA_UI.escapeHtml(st.User_ID) + '" data-name="' + window.CRA_UI.escapeHtml(st.FirstName + ' ' + st.LastName) + '" data-email="' + window.CRA_UI.escapeHtml(st.Email) + '"' + checked + ' />' +
          '<span>' + window.CRA_UI.escapeHtml(st.FirstName + ' ' + st.LastName) + '</span>' +
        '</label>'
      );
    }).join('');

    const div = document.createElement('div');
    div.className = 'p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5';
    div.setAttribute('data-sub-row', rowId);
    div.setAttribute('data-sub-id', sub.id || ('SUB-' + Date.now()));
    div.setAttribute('data-sub-service', sub.service || '');
    div.innerHTML =
      '<div class="flex items-center gap-2">' +
        '<input type="text" class="sub-title-input cra-input !py-1.5 !text-sm flex-1" value="' + window.CRA_UI.escapeHtml(sub.title || '') + '" placeholder="ชื่องานย่อย..." required />' +
        '<button type="button" class="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg" data-remove-sub="' + rowId + '" title="ลบ"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' +
      '</div>' +
      '<div class="flex flex-wrap gap-1.5">' + staffCheckboxes + '</div>';

    div.querySelector('[data-remove-sub]').addEventListener('click', function () {
      div.remove();
    });
    listEl.appendChild(div);
    refreshIcons();
  }

  // ==========================================================================
  // 6. Step-by-Step 4-Step Wizard + Tabbed Service Specs
  // ==========================================================================
  function hasSelectedServiceId(id) {
    return state.selectedServices.some(function (s) { return s.id === id; });
  }

  function hasOnsiteServiceSelected() {
    return hasSelectedServiceId('photo') || hasSelectedServiceId('video');
  }

  function renderServiceSelectorCards() {
    const grid = document.getElementById('service-selector-grid');
    if (!grid) return;

    grid.innerHTML = window.CRA_CONFIG.SERVICES.map(function (svc) {
      return (
        '<div class="service-select-card relative p-5 rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2.5" data-svc-id="' + svc.id + '">' +
          '<div class="svc-check-badge absolute top-3.5 right-3.5 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-sm">' +
            '<i data-lucide="check" class="w-3.5 h-3.5"></i>' +
          '</div>' +
          '<div class="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-sm" style="background-color:' + svc.color + '">' +
            '<i data-lucide="' + svc.icon + '" class="w-5 h-5"></i>' +
          '</div>' +
          '<div class="font-bold text-base text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(svc.shortName) + '</div>' +
          '<p class="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">' + window.CRA_UI.escapeHtml(svc.description) + '</p>' +
        '</div>'
      );
    }).join('');

    grid.querySelectorAll('.service-select-card').forEach(function (card) {
      card.addEventListener('click', function () {
        const id = card.getAttribute('data-svc-id');
        const svcObj = window.CRA_CONFIG.SERVICES.find(function (s) { return s.id === id; });
        if (!svcObj) return;

        card.classList.toggle('selected');
        if (card.classList.contains('selected')) {
          if (!hasSelectedServiceId(id)) state.selectedServices.push(svcObj);
        } else {
          state.selectedServices = state.selectedServices.filter(function (s) { return s.id !== id; });
        }

        // เรียงลำดับบริการที่เลือกให้ตรงกับลำดับมาตรฐานเสมอ
        const order = ['photo', 'video', 'graphic', 'pr'];
        state.selectedServices.sort(function (a, b) {
          return order.indexOf(a.id) - order.indexOf(b.id);
        });

        renderSelectedServicesSummary();
        syncCommonFieldsByServices();
      });
    });

    renderSelectedServicesSummary();
    syncCommonFieldsByServices();
    refreshIcons();
  }

  function renderSelectedServicesSummary() {
    const countText = document.getElementById('wizard-selected-count-text');
    const badgesWrap = document.getElementById('wizard-selected-badges');
    if (!countText || !badgesWrap) return;

    if (!state.selectedServices.length) {
      countText.innerHTML = 'ยังไม่ได้เลือกบริการ กรุณาคลิกเลือกอย่างน้อย 1 ด้าน';
      badgesWrap.innerHTML = '';
      return;
    }

    countText.innerHTML = 'เลือกแล้ว <strong class="text-blue-700 dark:text-blue-400">' + state.selectedServices.length + ' บริการ</strong>:';
    badgesWrap.innerHTML = state.selectedServices.map(function (s) {
      return '<span class="px-3 py-1 rounded-full text-xs sm:text-sm font-semibold text-white" style="background-color:' + s.color + '">' + window.CRA_UI.escapeHtml(s.shortName) + '</span>';
    }).join('');
  }

  function syncCommonFieldsByServices() {
    const hasOnsite = hasOnsiteServiceSelected();
    const onsiteSection = document.getElementById('onsite-schedule-section');
    const onlineNotice = document.getElementById('online-only-notice');
    const eventDateInput = document.getElementById('req-event-date');
    const locationInput = document.getElementById('req-location');
    const deadlineLabel = document.getElementById('label-deadline');
    const refLinkLabel = document.getElementById('label-reference-link');
    const refLinkInput = document.getElementById('req-reference-link');

    if (onsiteSection) onsiteSection.classList.toggle('hidden', !hasOnsite);
    if (onlineNotice) onlineNotice.classList.toggle('hidden', hasOnsite || state.selectedServices.length === 0);

    if (eventDateInput && !hasOnsite) eventDateInput.value = '';
    if (locationInput && !hasOnsite) locationInput.value = '';

    const onlyPr = state.selectedServices.length === 1 && state.selectedServices[0].id === 'pr';
    const onlyGraphic = state.selectedServices.length === 1 && state.selectedServices[0].id === 'graphic';

    if (deadlineLabel) {
      if (onlyPr) deadlineLabel.textContent = 'วันที่ต้องการเผยแพร่ข่าว *';
      else if (onlyGraphic) deadlineLabel.textContent = 'กำหนดวันรับชิ้นงานกราฟิก (Deadline) *';
      else deadlineLabel.textContent = 'กำหนดวันรับผลงาน (Deadline) *';
    }

    if (refLinkLabel && refLinkInput) {
      if (onlyPr) {
        refLinkLabel.innerHTML = 'ลิงก์สื่อที่เตรียมมาเอง / ไฟล์ประกอบข่าว <span class="font-normal text-slate-400 text-sm">(ถ้ามี)</span>';
        refLinkInput.placeholder = 'วางลิงก์รูปภาพ โปสเตอร์ หรือวิดีโอที่พร้อมเผยแพร่ (OneDrive / Google Drive)';
      } else {
        refLinkLabel.innerHTML = 'ลิงก์ไฟล์ประกอบ / กำหนดการ / รูปภาพอ้างอิง <span class="font-normal text-slate-400 text-sm">(ไม่บังคับ)</span>';
        refLinkInput.placeholder = 'https://onedrive.live.com/... หรือ Google Drive';
      }
    }
  }

  // สร้างแท็บแยกบริการในขั้นที่ 3 และโชว์เฉพาะแท็บที่เลือกทีละ 1 บริการ
  function renderStep3ServiceTabs(targetTabId) {
    const tabsEl = document.getElementById('wizard-service-tabs');
    if (!tabsEl || !state.selectedServices.length) return;

    const validIds = state.selectedServices.map(function (s) { return s.id; });
    if (targetTabId && validIds.indexOf(targetTabId) !== -1) {
      state.activeServiceTabId = targetTabId;
    } else if (validIds.indexOf(state.activeServiceTabId) === -1) {
      state.activeServiceTabId = validIds[0];
    }

    tabsEl.innerHTML = state.selectedServices.map(function (svc, idx) {
      const isActive = svc.id === state.activeServiceTabId;
      return (
        '<button type="button" class="svc-tab-btn' + (isActive ? ' active' : '') + '" data-svc-tab="' + svc.id + '">' +
          '<span class="w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center ' + (isActive ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300') + '">' + (idx + 1) + '</span>' +
          '<i data-lucide="' + svc.icon + '" class="w-4 h-4"></i>' +
          '<span>' + window.CRA_UI.escapeHtml(svc.shortName) + '</span>' +
        '</button>'
      );
    }).join('');

    tabsEl.querySelectorAll('[data-svc-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderStep3ServiceTabs(btn.getAttribute('data-svc-tab'));
      });
    });

    // ซ่อนกล่องบริการทั้งหมด แล้วเปิดเฉพาะแท็บที่กำลังดูอยู่
    ['photo', 'video', 'graphic', 'pr'].forEach(function (id) {
      document.getElementById('fields-' + id)?.classList.toggle('hidden', id !== state.activeServiceTabId);
    });

    // อัปเดตข้อความปุ่ม ย้อนกลับ / ถัดไป ในขั้นที่ 3 ให้สลับแท็บต่อกันอัตโนมัติ
    const curIdx = validIds.indexOf(state.activeServiceTabId);
    const prevTxt = document.getElementById('btn-wizard-prev-3-text');
    const nextTxt = document.getElementById('btn-wizard-next-3-text');

    if (prevTxt) {
      prevTxt.textContent = curIdx > 0
        ? 'ก่อนหน้า: ' + state.selectedServices[curIdx - 1].shortName
        : 'ย้อนกลับ: ข้อมูลโครงการ';
    }
    if (nextTxt) {
      nextTxt.textContent = curIdx < state.selectedServices.length - 1
        ? 'ถัดไป: ' + state.selectedServices[curIdx + 1].shortName
        : 'ถัดไป: ตรวจสอบก่อนส่ง';
    }

    refreshIcons();
  }

  // เก็บข้อมูลสเปกทั้งหมดจากขั้นที่ 3
  function collectServiceDetailsPayload() {
    const serviceDetails = {};

    if (hasSelectedServiceId('photo')) {
      serviceDetails.photo = {
        style: document.getElementById('photo-style')?.value || '',
        focus: document.getElementById('photo-focus')?.value.trim() || ''
      };
    }

    if (hasSelectedServiceId('video')) {
      const checkedVideos = Array.from(document.querySelectorAll('.video-format-cb:checked'));
      const items = checkedVideos.map(function (cb) {
        const val = cb.value;
        const item = { format: val };
        if (val === 'คลิปสั้น (Highlight / Reels)') {
          item.maxMinutes = document.getElementById('video-short-max-min')?.value.trim() || '';
        } else if (val === 'บันทึกวิดีโอฉบับเต็มตลอดงาน') {
          item.maxMinutes = document.getElementById('video-long-max-min')?.value.trim() || '';
        } else if (val === 'สื่อการสอน (e-Learning / สตูดิโอ)') {
          item.maxMinutes = document.getElementById('video-elearn-max-min')?.value.trim() || '';
        } else if (val === 'ถ่ายทอดสด (Live Streaming)') {
          const liveChannels = Array.from(document.querySelectorAll('.live-channel-cb:checked')).map(function (lcb) {
            const detailId = lcb.getAttribute('data-detail-id');
            const detailVal = detailId ? (document.getElementById(detailId)?.value.trim() || '') : '';
            return { channel: lcb.value, detail: detailVal };
          });
          item.liveChannels = liveChannels;
          item.liveChannel = liveChannels.map(function (c) {
            return c.channel + (c.detail ? ' (' + c.detail + ')' : '');
          }).join(', ');
        }
        return item;
      });
      const needsEdit = items.some(function (it) { return it.format !== 'ถ่ายทอดสด (Live Streaming)'; });
      serviceDetails.video = {
        items: items,
        format: items.map(function (it) { return it.format; }).join(', '),
        editOption: needsEdit ? (document.getElementById('video-edit')?.value || '') : ''
      };
    }

    if (hasSelectedServiceId('graphic')) {
      const graphicRows = Array.from(document.querySelectorAll('#graphic-items-list .graphic-item-row'));
      const items = graphicRows.map(function (row) {
        const channel = row.querySelector('.graphic-channel')?.value || 'Facebook';
        const customVal = row.querySelector('.graphic-size-custom')?.value.trim() || '';
        const sizeVal = channel === 'อื่นๆ'
          ? (customVal || 'ระบุขนาดเอง')
          : (row.querySelector('.graphic-size-select')?.value || '');
        const qty = Math.max(1, Number(row.querySelector('.graphic-qty')?.value || 1));
        return { channel: channel, size: sizeVal, quantity: qty };
      });
      serviceDetails.graphic = {
        items: items,
        channels: items.map(function (it) { return it.channel; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', '),
        quantity: items.reduce(function (sum, it) { return sum + it.quantity; }, 0)
      };
    }

    if (hasSelectedServiceId('pr')) {
      const selectedPrChannels = Array.from(document.querySelectorAll('.pr-channel-cb:checked')).map(function (cb) {
        if (cb.value === 'Facebook') {
          const fbPages = Array.from(document.querySelectorAll('.pr-fb-page-cb:checked')).map(function (p) { return p.value; });
          return fbPages.length ? 'Facebook (' + fbPages.join(', ') + ')' : 'Facebook';
        }
        if (cb.value === 'อื่นๆ') {
          const otherTxt = document.getElementById('pr-channel-other-text')?.value.trim();
          return otherTxt ? 'อื่นๆ (' + otherTxt + ')' : 'อื่นๆ';
        }
        return cb.value;
      });
      serviceDetails.pr = {
        channels: selectedPrChannels,
        copy: document.getElementById('pr-copy')?.value.trim() || ''
      };
    }

    return serviceDetails;
  }

  // สร้างหน้าสรุปก่อนส่งในขั้นที่ 4
  function renderStep4ReviewSummary() {
    const container = document.getElementById('wizard-review-container');
    if (!container) return;

    const projectName = document.getElementById('req-project-name')?.value.trim() || '-';
    const priority = document.getElementById('req-priority')?.value || 'ปกติ';
    const objective = document.getElementById('req-objective')?.value.trim() || '-';
    const deadline = document.getElementById('req-deadline')?.value || '';
    const refLink = document.getElementById('req-reference-link')?.value.trim() || '';
    const hasOnsite = hasOnsiteServiceSelected();
    const eventDate = document.getElementById('req-event-date')?.value || '';
    const startTime = document.getElementById('req-start-time')?.value || '';
    const endTime = document.getElementById('req-end-time')?.value || '';
    const location = document.getElementById('req-location')?.value.trim() || '';
    const details = collectServiceDetailsPayload();

    const serviceBadgesHtml = state.selectedServices.map(function (s) {
      return '<span class="px-3 py-1 rounded-full text-sm font-semibold text-white" style="background-color:' + s.color + '">' + window.CRA_UI.escapeHtml(s.shortName) + '</span>';
    }).join('');

    let specsHtml = '';
    if (details.photo) {
      specsHtml +=
        '<div class="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800 space-y-1">' +
          '<div class="flex items-center justify-between"><strong class="text-blue-800 dark:text-blue-300">ถ่ายภาพนิ่ง</strong><button type="button" data-review-edit-tab="photo" class="text-xs font-bold text-blue-700 dark:text-blue-400 underline">แก้ไข</button></div>' +
          '<div class="text-sm text-slate-700 dark:text-slate-200">รูปแบบ: ' + window.CRA_UI.escapeHtml(details.photo.style) + '</div>' +
          (details.photo.focus ? '<div class="text-sm text-slate-600 dark:text-slate-300">จุดเน้น: ' + window.CRA_UI.escapeHtml(details.photo.focus) + '</div>' : '') +
        '</div>';
    }
    if (details.video) {
      const vList = (details.video.items || []).length
        ? details.video.items.map(function (it) {
            let line = '• ' + window.CRA_UI.escapeHtml(it.format);
            if (it.maxMinutes) line += ' (ไม่เกิน ' + window.CRA_UI.escapeHtml(it.maxMinutes) + ' นาที)';
            if (it.liveChannel) line += ' — ' + window.CRA_UI.escapeHtml(it.liveChannel);
            return '<div>' + line + '</div>';
          }).join('')
        : '<div class="text-amber-600">ยังไม่ได้ติ๊กรูปแบบวิดีโอ</div>';
      specsHtml +=
        '<div class="p-4 rounded-xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800 space-y-1">' +
          '<div class="flex items-center justify-between"><strong class="text-orange-800 dark:text-orange-300">วิดีโอและตัดต่อ</strong><button type="button" data-review-edit-tab="video" class="text-xs font-bold text-orange-700 dark:text-orange-400 underline">แก้ไข</button></div>' +
          '<div class="text-sm text-slate-700 dark:text-slate-200 space-y-0.5">' + vList + '</div>' +
          (details.video.editOption ? '<div class="text-xs text-slate-500 pt-1">การตัดต่อ: ' + window.CRA_UI.escapeHtml(details.video.editOption) + '</div>' : '') +
        '</div>';
    }
    if (details.graphic) {
      const gList = (details.graphic.items || []).map(function (g, i) {
        return '<div>' + (i + 1) + '. ' + window.CRA_UI.escapeHtml(g.channel) + ' — ขนาด ' + window.CRA_UI.escapeHtml(g.size) + ' (' + g.quantity + ' ชิ้น)</div>';
      }).join('');
      specsHtml +=
        '<div class="p-4 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800 space-y-1">' +
          '<div class="flex items-center justify-between"><strong class="text-purple-800 dark:text-purple-300">ผลิตสื่อกราฟิก (รวม ' + details.graphic.quantity + ' ชิ้น)</strong><button type="button" data-review-edit-tab="graphic" class="text-xs font-bold text-purple-700 dark:text-purple-400 underline">แก้ไข</button></div>' +
          '<div class="text-sm text-slate-700 dark:text-slate-200 space-y-0.5">' + gList + '</div>' +
        '</div>';
    }
    if (details.pr) {
      const chText = (details.pr.channels || []).length ? details.pr.channels.join(', ') : 'ยังไม่ได้เลือกช่องทาง';
      specsHtml +=
        '<div class="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800 space-y-1">' +
          '<div class="flex items-center justify-between"><strong class="text-emerald-800 dark:text-emerald-300">เผยแพร่ข่าวประชาสัมพันธ์</strong><button type="button" data-review-edit-tab="pr" class="text-xs font-bold text-emerald-700 dark:text-emerald-400 underline">แก้ไข</button></div>' +
          '<div class="text-sm text-slate-700 dark:text-slate-200">ช่องทาง: ' + window.CRA_UI.escapeHtml(chText) + '</div>' +
          (details.pr.copy ? '<div class="text-sm text-slate-600 dark:text-slate-300">ข้อความเบื้องต้น: ' + window.CRA_UI.escapeHtml(details.pr.copy) + '</div>' : '') +
        '</div>';
    }

    container.innerHTML =
      '<div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">' +
        '<div class="flex items-center justify-between">' +
          '<h4 class="font-bold text-base text-slate-900 dark:text-white">1. ประเภทบริการที่เลือก (' + state.selectedServices.length + ' ด้าน)</h4>' +
          '<button type="button" data-jump-step="1" class="text-sm font-semibold text-blue-700 dark:text-blue-400 underline">แก้ไข</button>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' + serviceBadgesHtml + '</div>' +
      '</div>' +

      '<div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">' +
        '<div class="flex items-center justify-between">' +
          '<h4 class="font-bold text-base text-slate-900 dark:text-white">2. ข้อมูลโครงการและกำหนดการ</h4>' +
          '<button type="button" data-jump-step="2" class="text-sm font-semibold text-blue-700 dark:text-blue-400 underline">แก้ไข</button>' +
        '</div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm sm:text-base">' +
          '<div><span class="text-slate-500">ชื่องาน:</span> <strong class="text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(projectName) + '</strong></div>' +
          '<div><span class="text-slate-500">ความเร่งด่วน:</span> ' + window.CRA_UI.renderPriorityBadge(priority) + '</div>' +
          (hasOnsite
            ? '<div><span class="text-slate-500">วันถ่ายทำ:</span> <strong>' + window.CRA_UI.formatThaiDate(eventDate) + ' (' + window.CRA_UI.escapeHtml(startTime) + '-' + window.CRA_UI.escapeHtml(endTime) + ')</strong></div>' +
              '<div><span class="text-slate-500">สถานที่:</span> <strong>' + window.CRA_UI.escapeHtml(location) + '</strong></div>'
            : '<div class="sm:col-span-2 text-emerald-700 dark:text-emerald-400 text-sm">งานออนไลน์ (ไม่ต้องลงพื้นที่ถ่ายทำ)</div>') +
          '<div><span class="text-slate-500">กำหนดส่ง / เผยแพร่:</span> <strong>' + window.CRA_UI.formatThaiDate(deadline) + '</strong></div>' +
          (refLink ? '<div class="truncate"><span class="text-slate-500">ลิงก์แนบ:</span> <a href="' + window.CRA_UI.escapeHtml(refLink) + '" target="_blank" class="text-blue-700 dark:text-blue-400 underline">' + window.CRA_UI.escapeHtml(refLink) + '</a></div>' : '') +
        '</div>' +
        '<div class="text-sm text-slate-600 dark:text-slate-300 pt-1"><span class="text-slate-500">รายละเอียด:</span> ' + window.CRA_UI.escapeHtml(objective) + '</div>' +
      '</div>' +

      '<div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">' +
        '<div class="flex items-center justify-between">' +
          '<h4 class="font-bold text-base text-slate-900 dark:text-white">3. สเปกเฉพาะแต่ละบริการ</h4>' +
          '<button type="button" data-jump-step="3" class="text-sm font-semibold text-blue-700 dark:text-blue-400 underline">แก้ไข</button>' +
        '</div>' +
        '<div class="space-y-3">' + specsHtml + '</div>' +
      '</div>';

    container.querySelectorAll('[data-jump-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        goToWizardStep(Number(btn.getAttribute('data-jump-step')));
      });
    });
    container.querySelectorAll('[data-review-edit-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const tabId = btn.getAttribute('data-review-edit-tab');
        goToWizardStep(3, tabId);
      });
    });
  }

  // ตรวจสอบความครบถ้วนก่อนข้ามขั้นตอน
  function validateWizardStep(step) {
    if (step === 1) {
      if (!state.selectedServices.length) {
        window.CRA_UI.showToast('กรุณาคลิกเลือกประเภทบริการอย่างน้อย 1 ด้านก่อนครับ', 'warning');
        return false;
      }
      return true;
    }

    if (step === 2) {
      const name = document.getElementById('req-project-name')?.value.trim();
      const obj = document.getElementById('req-objective')?.value.trim();
      const dl = document.getElementById('req-deadline')?.value;
      if (!name) {
        window.CRA_UI.showToast('กรุณากรอกชื่องาน / ชื่อโครงการ', 'warning');
        document.getElementById('req-project-name')?.focus();
        return false;
      }
      if (!obj) {
        window.CRA_UI.showToast('กรุณากรอกวัตถุประสงค์และรายละเอียดเพิ่มเติม', 'warning');
        document.getElementById('req-objective')?.focus();
        return false;
      }
      if (hasOnsiteServiceSelected()) {
        const evDate = document.getElementById('req-event-date')?.value;
        const loc = document.getElementById('req-location')?.value.trim();
        if (!evDate) {
          window.CRA_UI.showToast('กรุณาระบุวันจัดกิจกรรม / วันถ่ายทำ', 'warning');
          document.getElementById('req-event-date')?.focus();
          return false;
        }
        if (!loc) {
          window.CRA_UI.showToast('กรุณาระบุสถานที่จัดกิจกรรม / ถ่ายทำ', 'warning');
          document.getElementById('req-location')?.focus();
          return false;
        }
      }
      if (!dl) {
        window.CRA_UI.showToast('กรุณาระบุกำหนดวันรับผลงาน / วันที่ต้องการเผยแพร่', 'warning');
        document.getElementById('req-deadline')?.focus();
        return false;
      }
      return true;
    }

    if (step === 3) {
      if (hasSelectedServiceId('video')) {
        const checkedVideos = document.querySelectorAll('.video-format-cb:checked').length;
        if (checkedVideos === 0) {
          window.CRA_UI.showToast('กรุณาเลือกรูปแบบงานวิดีโออย่างน้อย 1 รูปแบบ', 'warning');
          renderStep3ServiceTabs('video');
          return false;
        }
      }
      if (hasSelectedServiceId('pr')) {
        const checkedPr = document.querySelectorAll('.pr-channel-cb:checked').length;
        if (checkedPr === 0) {
          window.CRA_UI.showToast('กรุณาเลือกช่องทางเผยแพร่ข่าวประชาสัมพันธ์อย่างน้อย 1 ช่องทาง', 'warning');
          renderStep3ServiceTabs('pr');
          return false;
        }
      }
      return true;
    }

    return true;
  }

  function updateWizardStepperUI() {
    const step = state.wizardStep;
    const counterEl = document.getElementById('wizard-step-counter');
    const progressEl = document.getElementById('wizard-progress-fill');

    if (counterEl) counterEl.textContent = 'ขั้นตอนที่ ' + step + ' จาก 4';
    if (progressEl) {
      const pctMap = { 1: '0%', 2: '25%', 3: '50%', 4: '75%' };
      progressEl.style.width = pctMap[step] || '0%';
    }

    [1, 2, 3, 4].forEach(function (n) {
      const panel = document.getElementById('wizard-panel-' + n);
      if (panel) panel.classList.toggle('hidden', n !== step);

      const btn = document.querySelector('[data-wizard-step-btn="' + n + '"]');
      const circle = document.querySelector('[data-step-circle="' + n + '"]');
      if (btn && circle) {
        btn.classList.toggle('active', n === step);
        btn.classList.toggle('completed', n < step);
        circle.textContent = n < step ? '✓' : String(n);
      }
    });
  }

  function goToWizardStep(targetStep, optionalServiceTabId) {
    // หากกดข้ามไปข้างหน้า ให้เช็กเงื่อนไขขั้นก่อนหน้าก่อน
    if (targetStep > state.wizardStep) {
      for (let s = state.wizardStep; s < targetStep; s++) {
        if (!validateWizardStep(s)) return;
      }
    }

    state.wizardStep = targetStep;
    updateWizardStepperUI();

    if (targetStep === 2) syncCommonFieldsByServices();
    if (targetStep === 3) renderStep3ServiceTabs(optionalServiceTabId);
    if (targetStep === 4) renderStep4ReviewSummary();

    document.getElementById('wizard-card-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    refreshIcons();
  }

  function bindWizardEvents() {
    document.querySelectorAll('[data-wizard-step-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        goToWizardStep(Number(btn.getAttribute('data-wizard-step-btn')));
      });
    });

    document.querySelectorAll('[data-jump-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        goToWizardStep(Number(btn.getAttribute('data-jump-step')));
      });
    });

    document.getElementById('btn-wizard-next-1')?.addEventListener('click', function () {
      if (validateWizardStep(1)) goToWizardStep(2);
    });
    document.getElementById('btn-wizard-prev-2')?.addEventListener('click', function () {
      goToWizardStep(1);
    });
    document.getElementById('btn-wizard-next-2')?.addEventListener('click', function () {
      if (validateWizardStep(2)) goToWizardStep(3, state.selectedServices[0]?.id);
    });

    // ปุ่ม ย้อนกลับ / ถัดไป ในขั้นที่ 3 จะพาไล่ทีละแท็บของบริการที่เลือกก่อน แล้วค่อยไปขั้นที่ 4
    document.getElementById('btn-wizard-prev-3')?.addEventListener('click', function () {
      const ids = state.selectedServices.map(function (s) { return s.id; });
      const idx = ids.indexOf(state.activeServiceTabId);
      if (idx > 0) {
        renderStep3ServiceTabs(ids[idx - 1]);
      } else {
        goToWizardStep(2);
      }
    });
    document.getElementById('btn-wizard-next-3')?.addEventListener('click', function () {
      const ids = state.selectedServices.map(function (s) { return s.id; });
      const idx = ids.indexOf(state.activeServiceTabId);
      if (idx > -1 && idx < ids.length - 1) {
        renderStep3ServiceTabs(ids[idx + 1]);
      } else {
        if (validateWizardStep(3)) goToWizardStep(4);
      }
    });

    document.getElementById('btn-wizard-prev-4')?.addEventListener('click', function () {
      const lastId = state.selectedServices[state.selectedServices.length - 1]?.id;
      goToWizardStep(3, lastId);
    });
  }

  // Video & Graphic Builders
  function initVideoOptionsBuilder() {
    const checkboxes = Array.from(document.querySelectorAll('.video-format-cb'));
    const liveChannelCbs = Array.from(document.querySelectorAll('.live-channel-cb'));
    const editWrap = document.getElementById('video-edit-wrap');
    if (!checkboxes.length) return;

    function syncVideoExtras() {
      let needsEditOption = false;
      checkboxes.forEach(function (cb) {
        const targetId = cb.getAttribute('data-target');
        const targetEl = targetId ? document.getElementById(targetId) : null;
        if (targetEl) targetEl.classList.toggle('hidden', !cb.checked);
        if (cb.checked && cb.value !== 'ถ่ายทอดสด (Live Streaming)') {
          needsEditOption = true;
        }
      });
      if (editWrap) editWrap.classList.toggle('hidden', !needsEditOption);
    }

    function syncLiveChannelDetails() {
      liveChannelCbs.forEach(function (cb) {
        const detailId = cb.getAttribute('data-detail-id');
        const detailInput = detailId ? document.getElementById(detailId) : null;
        if (detailInput) detailInput.classList.toggle('hidden', !cb.checked);
      });
    }

    checkboxes.forEach(function (cb) { cb.addEventListener('change', syncVideoExtras); });
    liveChannelCbs.forEach(function (cb) { cb.addEventListener('change', syncLiveChannelDetails); });

    syncVideoExtras();
    syncLiveChannelDetails();
  }

  const GRAPHIC_CHANNEL_SIZES = {
    'Facebook': ['1080x1350 (4:5 แนวตั้ง)', '1080x1080 (1:1 จัตุรัส)'],
    'IG': ['1080x1350 (4:5 แนวตั้ง)', '1080x1080 (1:1 จัตุรัส)'],
    'LINE': ['1040x1350 (แนวตั้ง)', '1040x1040 (1:1 จัตุรัส)'],
    'สไลด์': ['16:9 (1920x1080)'],
    'อื่นๆ': ['ระบุขนาดเอง']
  };

  function initGraphicItemsBuilder() {
    const listEl = document.getElementById('graphic-items-list');
    const addBtn = document.getElementById('btn-add-graphic-item');
    if (!listEl || !addBtn) return;

    listEl.innerHTML = '';
    appendGraphicItemRow();

    addBtn.addEventListener('click', function () {
      appendGraphicItemRow();
    });
  }

  function appendGraphicItemRow() {
    const listEl = document.getElementById('graphic-items-list');
    if (!listEl) return;

    const row = document.createElement('div');
    row.className = 'graphic-item-row p-4 rounded-xl bg-white/95 dark:bg-slate-900/70 border border-purple-200/80 dark:border-purple-800/60 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end';
    row.innerHTML =
      '<div class="sm:col-span-4">' +
        '<label class="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">ช่องทางเผยแพร่</label>' +
        '<select class="graphic-channel cra-input">' +
          '<option value="Facebook">Facebook</option>' +
          '<option value="IG">IG (Instagram)</option>' +
          '<option value="LINE">LINE</option>' +
          '<option value="สไลด์">สไลด์ (16:9)</option>' +
          '<option value="อื่นๆ">อื่นๆ (ระบุเอง)</option>' +
        '</select>' +
      '</div>' +
      '<div class="sm:col-span-5">' +
        '<label class="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">ขนาด / สัดส่วน</label>' +
        '<select class="graphic-size-select cra-input"></select>' +
        '<input type="text" class="graphic-size-custom cra-input mt-1.5 hidden" placeholder="เช่น A3 แนวตั้ง, จอ LED 3840x1080" />' +
      '</div>' +
      '<div class="sm:col-span-2">' +
        '<label class="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">จำนวน (ชิ้น)</label>' +
        '<input type="number" min="1" value="1" class="graphic-qty cra-input" />' +
      '</div>' +
      '<div class="sm:col-span-1 flex justify-end">' +
        '<button type="button" class="btn-remove-graphic p-2.5 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition" title="ลบรายการ">' +
          '<i data-lucide="trash-2" class="w-5 h-5"></i>' +
        '</button>' +
      '</div>';

    const channelSel = row.querySelector('.graphic-channel');
    const sizeSel = row.querySelector('.graphic-size-select');
    const customInput = row.querySelector('.graphic-size-custom');

    function syncSizes() {
      const ch = channelSel.value;
      const options = GRAPHIC_CHANNEL_SIZES[ch] || ['ระบุขนาดเอง'];
      sizeSel.innerHTML = options.map(function (opt) {
        return '<option value="' + window.CRA_UI.escapeHtml(opt) + '">' + window.CRA_UI.escapeHtml(opt) + '</option>';
      }).join('');
      const isCustom = ch === 'อื่นๆ';
      customInput.classList.toggle('hidden', !isCustom);
      sizeSel.classList.toggle('hidden', isCustom);
    }

    channelSel.addEventListener('change', syncSizes);
    row.querySelector('.btn-remove-graphic').addEventListener('click', function () {
      if (listEl.querySelectorAll('.graphic-item-row').length <= 1) {
        window.CRA_UI.showToast('ต้องมีอย่างน้อย 1 รายการกราฟิก', 'warning');
        return;
      }
      row.remove();
    });

    syncSizes();
    listEl.appendChild(row);
    refreshIcons();
  }

  // ==========================================================================
  // 7. Team Calendar View
  // ==========================================================================
  function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    const titleEl = document.getElementById('cal-month-title');
    if (!grid || !titleEl) return;

    const months = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    const y = state.calendarDate.getFullYear();
    const m = state.calendarDate.getMonth();
    titleEl.textContent = months[m] + ' ' + (y + 543);

    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const todayStr = new Date().toISOString().slice(0, 10);

    let html = '';
    for (let i = 0; i < firstDay; i++) {
      html += '<div class="cal-day-cell p-1.5 rounded-xl bg-slate-50/60 dark:bg-slate-900/30"></div>';
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const isToday = dateStr === todayStr;
      const dayEvents = state.requests.filter(function (r) {
        return r.Status !== 'Cancelled' && String(r.Event_Date || '').slice(0, 10) === dateStr;
      });

      const eventsHtml = dayEvents.map(function (ev) {
        const cls = ev.Status === 'Completed'
          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
          : (ev.Status === 'In_Progress'
            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200'
            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200');
        return '<button type="button" data-cal-req="' + window.CRA_UI.escapeHtml(ev.Req_ID) + '" class="w-full text-left px-1.5 py-0.5 rounded-md text-[11px] font-medium truncate ' + cls + '">' + window.CRA_UI.escapeHtml(ev.Project_Name) + '</button>';
      }).join('');

      html +=
        '<div class="cal-day-cell p-1.5 sm:p-2 rounded-xl border ' + (isToday ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20' : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60') + ' flex flex-col gap-1">' +
          '<div class="text-xs font-bold ' + (isToday ? 'text-blue-700 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300') + '">' + d + '</div>' +
          eventsHtml +
        '</div>';
    }

    grid.innerHTML = html;
    grid.querySelectorAll('[data-cal-req]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const req = state.requests.find(function (r) { return r.Req_ID === btn.getAttribute('data-cal-req'); });
        if (req) openRequestDetailModal(req);
      });
    });
  }

  // ==========================================================================
  // 8. Global Event Bindings
  // ==========================================================================
  function bindGlobalEvents() {
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.getAttribute('data-nav'));
      });
    });

    document.getElementById('btn-open-drawer')?.addEventListener('click', function () {
      document.getElementById('app-sidebar')?.classList.remove('-translate-x-full');
      document.getElementById('mobile-drawer-backdrop')?.classList.remove('hidden');
    });
    document.getElementById('btn-close-drawer')?.addEventListener('click', closeMobileDrawer);
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', closeMobileDrawer);

    document.getElementById('btn-quick-new-req')?.addEventListener('click', function () { switchView('new-request'); });
    document.getElementById('btn-cancel-new-req')?.addEventListener('click', function () { switchView('requests'); });
    document.getElementById('btn-refresh-data')?.addEventListener('click', async function () {
      await reloadAll();
      window.CRA_UI.showToast('รีเฟรชข้อมูลล่าสุดเรียบร้อยแล้ว', 'success');
    });

    document.getElementById('btn-logout')?.addEventListener('click', function () {
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
    });

    document.getElementById('filter-search')?.addEventListener('input', renderRequestsList);
    document.getElementById('filter-status')?.addEventListener('change', renderRequestsList);
    document.getElementById('filter-service')?.addEventListener('change', renderRequestsList);
    document.getElementById('filter-my-tasks')?.addEventListener('change', renderRequestsList);

    document.getElementById('cal-prev-month')?.addEventListener('click', function () {
      state.calendarDate.setMonth(state.calendarDate.getMonth() - 1);
      renderCalendar();
    });
    document.getElementById('cal-next-month')?.addEventListener('click', function () {
      state.calendarDate.setMonth(state.calendarDate.getMonth() + 1);
      renderCalendar();
    });
    document.getElementById('cal-today-btn')?.addEventListener('click', function () {
      state.calendarDate = new Date();
      renderCalendar();
    });
    document.getElementById('btn-copy-ics-feed')?.addEventListener('click', function () {
      window.CRA_UI.copyToClipboard(window.CRA_UI.getTeamIcsFeedUrl(), 'คัดลอกลิงก์ฟีด Outlook (.ics) เรียบร้อยแล้ว');
    });

    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    document.querySelectorAll('[data-switch-demo]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const res = window.CRA_API.demoLoginAs(btn.getAttribute('data-switch-demo'));
        if (res) {
          state.user = res.user;
          applyUserProfileUI(state.user);
          await reloadAll();
          switchView('requests');
          window.CRA_UI.showToast('สลับเป็นบทบาท ' + res.user.System_Role.toUpperCase() + ' แล้ว', 'info');
        }
      });
    });
    document.getElementById('btn-reset-demo-db')?.addEventListener('click', async function () {
      window.CRA_API.resetDemoData();
      await reloadAll();
      window.CRA_UI.showToast('รีเซ็ตข้อมูลทดลอง (Demo Data) เรียบร้อยแล้ว', 'success');
    });

    document.getElementById('pr-channel-fb-cb')?.addEventListener('change', function (e) {
      document.getElementById('pr-fb-pages-wrap')?.classList.toggle('hidden', !e.target.checked);
    });
    document.getElementById('pr-channel-other-cb')?.addEventListener('change', function (e) {
      document.getElementById('pr-channel-other-text')?.classList.toggle('hidden', !e.target.checked);
    });

    // Submit New Request (Wizard Step 4)
    document.getElementById('new-request-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!validateWizardStep(1)) { goToWizardStep(1); return; }
      if (!validateWizardStep(2)) { goToWizardStep(2); return; }
      if (!validateWizardStep(3)) { goToWizardStep(3); return; }

      const btn = document.getElementById('btn-submit-new-req');
      btn.disabled = true;
      btn.textContent = 'กำลังส่งคำขอ...';

      const serviceDetails = collectServiceDetailsPayload();
      const hasOnsite = hasOnsiteServiceSelected();

      const res = await window.CRA_API.createRequest({
        projectName: document.getElementById('req-project-name').value.trim(),
        priority: document.getElementById('req-priority').value,
        objective: document.getElementById('req-objective').value.trim(),
        eventDate: hasOnsite ? document.getElementById('req-event-date').value : document.getElementById('req-deadline').value,
        startTime: hasOnsite ? document.getElementById('req-start-time').value : '',
        endTime: hasOnsite ? document.getElementById('req-end-time').value : '',
        deadline: document.getElementById('req-deadline').value,
        location: hasOnsite ? document.getElementById('req-location').value.trim() : '',
        referenceLink: document.getElementById('req-reference-link').value.trim(),
        services: state.selectedServices.map(function (s) { return s.name; }),
        serviceDetails: serviceDetails
      });

      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="send" class="w-5 h-5"></i> ยืนยันและส่งคำขอรับบริการ';
      refreshIcons();

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'สร้างคำขอไม่สำเร็จ', 'error');
        return;
      }

      window.CRA_UI.showToast(res.message || 'ส่งคำขอรับบริการเรียบร้อยแล้ว', 'success');

      // รีเซ็ตฟอร์มและ Wizard กลับขั้นที่ 1
      e.target.reset();
      state.selectedServices = [];
      state.activeServiceTabId = '';
      document.querySelectorAll('.service-select-card').forEach(function (c) { c.classList.remove('selected'); });
      document.getElementById('pr-fb-pages-wrap')?.classList.add('hidden');
      document.getElementById('pr-channel-other-text')?.classList.add('hidden');
      document.querySelectorAll('.video-format-cb').forEach(function (cb) {
        cb.checked = false;
        const tid = cb.getAttribute('data-target');
        if (tid) document.getElementById(tid)?.classList.add('hidden');
      });
      document.querySelectorAll('.live-channel-cb').forEach(function (cb) {
        cb.checked = false;
        const did = cb.getAttribute('data-detail-id');
        if (did) document.getElementById(did)?.classList.add('hidden');
      });
      document.getElementById('video-edit-wrap')?.classList.add('hidden');

      const gList = document.getElementById('graphic-items-list');
      if (gList) {
        gList.innerHTML = '';
        appendGraphicItemRow();
      }

      renderSelectedServicesSummary();
      syncCommonFieldsByServices();
      goToWizardStep(1);

      await reloadAll();
      switchView('requests');
    });

    // Assign Subtasks Modal
    document.getElementById('btn-add-subtask-row')?.addEventListener('click', function () {
      appendSubtaskRow({ id: 'SUB-' + Date.now(), title: '', service: 'งานเพิ่มเติม', assignees: [], status: 'Pending' });
    });

    document.getElementById('assign-subtasks-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('assign-req-id').value;
      const note = document.getElementById('assign-supervisor-note').value.trim();
      const rows = Array.from(document.querySelectorAll('#assign-subtasks-list [data-sub-row]'));

      const subtasks = rows.map(function (row) {
        const assignees = Array.from(row.querySelectorAll('.sub-assignee-cb:checked')).map(function (cb) {
          return {
            userId: cb.value,
            name: cb.getAttribute('data-name'),
            email: cb.getAttribute('data-email')
          };
        });
        return {
          id: row.getAttribute('data-sub-id'),
          service: row.getAttribute('data-sub-service'),
          title: row.querySelector('.sub-title-input').value.trim(),
          assignees: assignees,
          status: 'In_Progress',
          note: '',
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
      closeModal('request-detail-modal');
      await reloadAll();
    });

    // Request More Info
    document.getElementById('more-info-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('more-info-req-id').value;
      const note = document.getElementById('more-info-note').value.trim();
      const btn = document.getElementById('btn-confirm-more-info');
      btn.disabled = true;
      const res = await window.CRA_API.requestMoreInfo(reqId, note);
      btn.disabled = false;
      if (!res.success) { window.CRA_UI.showToast(res.error || 'ส่งไม่สำเร็จ', 'error'); return; }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('more-info-modal');
      closeModal('request-detail-modal');
      await reloadAll();
    });

    // Deliver Work
    document.getElementById('deliver-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('deliver-req-id').value;
      const link = document.getElementById('deliver-link').value.trim();
      const note = document.getElementById('deliver-note').value.trim();
      const btn = document.getElementById('btn-confirm-deliver');
      btn.disabled = true;
      const res = await window.CRA_API.deliverRequest(reqId, link, note);
      btn.disabled = false;
      if (!res.success) { window.CRA_UI.showToast(res.error || 'ส่งมอบไม่สำเร็จ', 'error'); return; }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('deliver-modal');
      closeModal('request-detail-modal');
      await reloadAll();
    });

    // Resubmit (User)
    document.getElementById('resubmit-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('btn-confirm-resubmit');
      btn.disabled = true;
      const res = await window.CRA_API.updateRequestUser({
        reqId: document.getElementById('resubmit-req-id').value,
        objective: document.getElementById('resubmit-objective').value.trim(),
        location: document.getElementById('resubmit-location').value.trim(),
        referenceLink: document.getElementById('resubmit-ref-link').value.trim(),
        userReplyNote: document.getElementById('resubmit-reply-note').value.trim()
      });
      btn.disabled = false;
      if (!res.success) { window.CRA_UI.showToast(res.error || 'ส่งข้อมูลไม่สำเร็จ', 'error'); return; }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('resubmit-modal');
      closeModal('request-detail-modal');
      await reloadAll();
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
    reloadAll: reloadAll,
    openModal: openModal,
    closeModal: closeModal
  };
})(window);
