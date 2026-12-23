/**
 * ============================================================================
 * CRA EdTech — ลอจิกหลักหน้า Workspace (app.js)
 * รองรับบทบาท ผู้ขอรับบริการ (user), เจ้าหน้าที่ (staff) และหัวหน้างาน (supervisor)
 * ============================================================================
 */

(function (window) {
  'use strict';

  // สถานะกลางของหน้า Workspace
  const state = {
    user: null,
    requests: [],
    staffList: [],
    currentView: 'requests',
    selectedServices: new Set(),
    calendarDate: new Date(),
    activeDetailReqId: null
  };

  const VIEW_META = {
    requests: { title: 'รายการคำขอรับบริการ', subtitle: 'ติดตามความคืบหน้า คัดกรอง และจัดการงานสื่อดิจิทัล' },
    'new-request': { title: 'ยื่นคำขอรับบริการใหม่', subtitle: 'เลือกบริการสื่อดิจิทัลได้หลายรายการพร้อมกันในคำขอเดียว' },
    calendar: { title: 'ปฏิทินตารางงานทีม', subtitle: 'ตรวจสอบคิวงานและซิงก์เข้า Microsoft Outlook Calendar' },
    analytics: { title: 'Executive Dashboard', subtitle: 'วิเคราะห์ปริมาณงาน ภาระงานทีม และความพึงพอใจแบบไม่ระบุตัวตน' },
    users: { title: 'จัดการสมาชิก & อนุมัติบัญชี', subtitle: 'ตรวจสอบสิทธิ์การใช้งานและกำหนดบทบาททีมงาน' },
    templates: { title: 'แพทเทิร์นอีเมลแจ้งเตือน (6 แบบ)', subtitle: 'ปรับแต่งข้อความอีเมลอัตโนมัติของระบบ CRA EdTech' }
  };

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  // ==========================================================================
  // 1. การเริ่มต้นระบบและตรวจสอบสิทธิ์ (Bootstrap & Session Guard)
  // ==========================================================================
  async function initApp() {
    if (!window.CRA_API || !window.CRA_UI) return;

    const token = window.CRA_API.getToken();
    const cachedUser = window.CRA_API.getCurrentUser();

    if (!token || !cachedUser) {
      window.location.href = 'index.html';
      return;
    }

    state.user = cachedUser;
    setupHeaderAndRoleUI();
    bindGlobalEvents();
    renderServiceSelectorCards();

    // ตรวจสอบ Session กับเซิร์ฟเวอร์ (เฉพาะโหมดจริง)
    if (!window.CRA_API.isDemoMode()) {
      const verifyRes = await window.CRA_API.verifySession();
      if (!verifyRes.success || !verifyRes.user) {
        window.CRA_API.clearSession();
        window.location.href = 'index.html';
        return;
      }
      state.user = verifyRes.user;
      window.CRA_API.saveSession(token, state.user);
      setupHeaderAndRoleUI();
    }

    // โหลดข้อมูลหลัก
    await loadAllWorkspaceData();
    switchView('requests');
  }

  function setupHeaderAndRoleUI() {
    const u = state.user;
    const roleLabelMap = {
      user: 'ผู้ขอรับบริการ',
      staff: 'เจ้าหน้าที่ทีมงาน',
      supervisor: 'หัวหน้างาน'
    };

    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');
    const avatarEl = document.getElementById('sidebar-user-avatar');
    const supNav = document.getElementById('supervisor-nav-group');
    const myTasksWrap = document.getElementById('filter-my-tasks-wrap');
    const demoSwitcher = document.getElementById('sidebar-demo-switcher');

    if (nameEl) nameEl.textContent = (u.FirstName || '') + ' ' + (u.LastName || '');
    if (roleEl) roleEl.textContent = roleLabelMap[u.System_Role] || u.System_Role;
    if (avatarEl) avatarEl.textContent = String(u.FirstName || 'U').trim().charAt(0).toUpperCase();

    if (supNav) {
      supNav.classList.toggle('hidden', u.System_Role !== 'supervisor');
    }
    if (myTasksWrap) {
      myTasksWrap.classList.toggle('hidden', u.System_Role !== 'staff');
    }
    if (demoSwitcher) {
      demoSwitcher.classList.toggle('hidden', !window.CRA_API.isDemoMode());
    }
  }

  async function loadAllWorkspaceData() {
    const [reqRes, staffRes] = await Promise.all([
      window.CRA_API.getRequests(),
      window.CRA_API.getStaffList()
    ]);

    if (reqRes.success) {
      state.requests = reqRes.requests || [];
    } else {
      window.CRA_UI.showToast(reqRes.error || 'โหลดรายการคำขอไม่สำเร็จ', 'error');
    }

    if (staffRes.success) {
      state.staffList = staffRes.staff || [];
    }

    updateSidebarBadges();
    renderRequestsView();
    if (state.currentView === 'calendar') renderCalendarView();

    // หากเป็นหัวหน้างาน ให้โหลดแจ้งเตือนคิวรออนุมัติผู้ใช้ด้วย
    if (state.user.System_Role === 'supervisor' && window.CRA_ADMIN) {
      window.CRA_ADMIN.refreshPendingUsersBadge();
      if (state.currentView === 'analytics') window.CRA_ADMIN.loadAnalyticsView();
      if (state.currentView === 'users') window.CRA_ADMIN.loadUsersView();
      if (state.currentView === 'templates') window.CRA_ADMIN.loadTemplatesView();
    }
  }

  function updateSidebarBadges() {
    const badgeReview = document.getElementById('badge-pending-review');
    if (!badgeReview) return;
    const pendingReviewCount = state.requests.filter(function (r) {
      return r.Status === 'Pending_Review';
    }).length;
    if (state.user.System_Role === 'supervisor' && pendingReviewCount > 0) {
      badgeReview.textContent = pendingReviewCount;
      badgeReview.classList.remove('hidden');
    } else {
      badgeReview.classList.add('hidden');
    }
  }

  // ==========================================================================
  // 2. การสลับหน้าจอ (Navigation) & Mobile Drawer
  // ==========================================================================
  function switchView(viewName) {
    // ป้องกันบทบาทอื่นเข้าหน้าหัวหน้างาน
    if (['analytics', 'users', 'templates'].indexOf(viewName) > -1 && state.user.System_Role !== 'supervisor') {
      window.CRA_UI.showToast('หน้านี้สงวนสิทธิ์เฉพาะหัวหน้างานเท่านั้น', 'warning');
      return;
    }

    state.currentView = viewName;

    // ซ่อนทุก view และเปิดเฉพาะ view ที่เลือก
    ['requests', 'new-request', 'calendar', 'analytics', 'users', 'templates'].forEach(function (v) {
      const el = document.getElementById('view-' + v);
      if (el) el.classList.toggle('hidden', v !== viewName);
    });

    // อัปเดตสถานะ Active บน Sidebar
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === viewName);
    });

    // อัปเดตหัวข้อ Topbar
    const meta = VIEW_META[viewName] || VIEW_META.requests;
    document.getElementById('topbar-title').textContent = meta.title;
    document.getElementById('topbar-subtitle').textContent = meta.subtitle;

    closeMobileDrawer();

    // เรียกเรนเดอร์ข้อมูลเฉพาะหน้านั้นๆ
    if (viewName === 'requests') renderRequestsView();
    if (viewName === 'calendar') renderCalendarView();
    if (viewName === 'analytics' && window.CRA_ADMIN) window.CRA_ADMIN.loadAnalyticsView();
    if (viewName === 'users' && window.CRA_ADMIN) window.CRA_ADMIN.loadUsersView();
    if (viewName === 'templates' && window.CRA_ADMIN) window.CRA_ADMIN.loadTemplatesView();

    refreshIcons();
  }

  function openMobileDrawer() {
    const sidebar = document.getElementById('app-sidebar');
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    if (sidebar) sidebar.classList.remove('-translate-x-full');
    if (backdrop) backdrop.classList.remove('hidden');
  }

  function closeMobileDrawer() {
    const sidebar = document.getElementById('app-sidebar');
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    if (sidebar) sidebar.classList.add('-translate-x-full');
    if (backdrop) backdrop.classList.add('hidden');
  }

  // ==========================================================================
  // 3. VIEW 1: รายการคำขอรับบริการ (Summary Cards + Filter + List)
  // ==========================================================================
  function renderRequestsView() {
    const list = state.requests;
    const summaryContainer = document.getElementById('requests-summary-cards');

    const total = list.filter(function (r) { return r.Status !== 'Cancelled'; }).length;
    const pendingReview = list.filter(function (r) { return r.Status === 'Pending_Review' || r.Status === 'Need_More_Info'; }).length;
    const inProgress = list.filter(function (r) { return r.Status === 'In_Progress'; }).length;
    const completed = list.filter(function (r) { return r.Status === 'Completed'; }).length;

    if (summaryContainer) {
      summaryContainer.innerHTML =
        buildSummaryCard('คำขอทั้งหมด', total, 'layers', 'text-blue-700 dark:text-blue-400', 'bg-blue-50 dark:bg-blue-950/50') +
        buildSummaryCard('รอคัดกรอง / ข้อมูลเพิ่ม', pendingReview, 'clock', 'text-amber-600 dark:text-amber-400', 'bg-amber-50 dark:bg-amber-950/40') +
        buildSummaryCard('กำลังดำเนินการ', inProgress, 'loader', 'text-orange-600 dark:text-orange-400', 'bg-orange-50 dark:bg-orange-950/40') +
        buildSummaryCard('ส่งมอบผลงานแล้ว', completed, 'check-circle-2', 'text-emerald-600 dark:text-emerald-400', 'bg-emerald-50 dark:bg-emerald-950/40');
    }

    const searchQ = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('filter-status')?.value || 'ALL';
    const serviceFilter = document.getElementById('filter-service')?.value || 'ALL';
    const onlyMyTasks = document.getElementById('filter-my-tasks')?.checked || false;

    const filtered = list.filter(function (req) {
      if (statusFilter !== 'ALL' && req.Status !== statusFilter) return false;
      if (serviceFilter !== 'ALL' && String(req.Services_List || '').indexOf(serviceFilter) === -1) return false;
      if (onlyMyTasks && state.user.System_Role === 'staff') {
        const isAssigned = (req.Subtasks || []).some(function (st) {
          return (st.assignees || []).some(function (a) { return a.userId === state.user.User_ID; });
        });
        if (!isAssigned) return false;
      }
      if (searchQ) {
        const hay = [
          req.Req_ID, req.Project_Name, req.Requester_Name,
          req.Requester_Dept, req.Services_List, req.Location
        ].join(' ').toLowerCase();
        if (hay.indexOf(searchQ) === -1) return false;
      }
      return true;
    });

    const container = document.getElementById('requests-list-container');
    if (!container) return;

    if (filtered.length === 0) {
      container.innerHTML =
        '<div class="bento-card p-10 text-center space-y-3">' +
          '<div class="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">' +
            '<i data-lucide="inbox" class="w-7 h-7"></i>' +
          '</div>' +
          '<div class="font-bold text-slate-800 dark:text-slate-200">ไม่พบรายการคำขอรับบริการที่ตรงกับเงื่อนไข</div>' +
          '<p class="text-sm text-slate-500 dark:text-slate-400">ลองเปลี่ยนตัวกรอง หรือกดปุ่ม "ยื่นคำขอใหม่" เพื่อสร้างคำขอรับบริการ</p>' +
        '</div>';
      refreshIcons();
      return;
    }

    container.innerHTML = filtered.map(function (req) {
      const dlInfo = window.CRA_UI.getDeadlineStatus(req.Deadline, req.Status);
      const subtasks = req.Subtasks || [];
      const doneSub = subtasks.filter(function (s) { return s.status === 'Completed'; }).length;
      const pct = subtasks.length > 0 ? Math.round((doneSub / subtasks.length) * 100) : 0;

      // รวบรวมผู้รับผิดชอบไม่ซ้ำ
      const staffNames = [];
      subtasks.forEach(function (st) {
        (st.assignees || []).forEach(function (a) {
          if (a.name && staffNames.indexOf(a.name) === -1) staffNames.push(a.name);
        });
      });

      const needsActionBadge = (req.Status === 'Need_More_Info' && req.Requester_ID === state.user.User_ID)
        ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-600 text-white animate-pulse">กรุณาส่งข้อมูลเพิ่ม</span>'
        : '';

      return (
        '<div class="bento-card bento-card-hover p-4 sm:p-5 cursor-pointer" data-open-req="' + window.CRA_UI.escapeHtml(req.Req_ID) + '">' +
          '<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">' +
            '<div class="space-y-2 min-w-0 flex-1">' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="px-2.5 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold tracking-wide">' + window.CRA_UI.escapeHtml(req.Req_ID) + '</span>' +
                window.CRA_UI.renderStatusBadge(req.Status) +
                window.CRA_UI.renderPriorityBadge(req.Priority) +
                needsActionBadge +
              '</div>' +

              '<h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">' + window.CRA_UI.escapeHtml(req.Project_Name) + '</h3>' +

              '<div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">' +
                '<span class="inline-flex items-center gap-1.5"><i data-lucide="layers" class="w-4 h-4 text-blue-600"></i> ' + window.CRA_UI.escapeHtml(req.Services_List || '-') + '</span>' +
                '<span class="inline-flex items-center gap-1.5"><i data-lucide="calendar" class="w-4 h-4 text-orange-500"></i> กิจกรรม: ' + window.CRA_UI.formatThaiDate(req.Event_Date) + '</span>' +
                '<span class="inline-flex items-center gap-1.5"><i data-lucide="user" class="w-4 h-4 text-slate-400"></i> ' + window.CRA_UI.escapeHtml(req.Requester_Name) + ' (' + window.CRA_UI.escapeHtml(req.Requester_Dept) + ')</span>' +
              '</div>' +
            '</div>' +

            '<div class="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800 shrink-0 lg:min-w-[200px]">' +
              '<div class="text-left lg:text-right">' +
                '<div class="text-xs text-slate-500 dark:text-slate-400">กำหนดส่ง: <strong class="text-slate-800 dark:text-slate-200">' + window.CRA_UI.formatThaiDate(req.Deadline) + '</strong></div>' +
                (dlInfo ? '<div class="text-xs mt-0.5 ' + dlInfo.className + '">' + dlInfo.label + '</div>' : '') +
              '</div>' +

              '<div class="w-36 lg:w-full space-y-1">' +
                '<div class="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">' +
                  '<span>งานย่อย (' + doneSub + '/' + subtasks.length + ')</span>' +
                  '<span class="font-bold text-blue-700 dark:text-blue-400">' + pct + '%</span>' +
                '</div>' +
                '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
                  '<div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-orange-500 transition-all duration-300" style="width:' + pct + '%"></div>' +
                '</div>' +
                (staffNames.length ? '<div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">ทีมงาน: ' + window.CRA_UI.escapeHtml(staffNames.join(', ')) + '</div>' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    container.querySelectorAll('[data-open-req]').forEach(function (card) {
      card.addEventListener('click', function () {
        openRequestDetailModal(card.getAttribute('data-open-req'));
      });
    });

    refreshIcons();
  }

  function buildSummaryCard(label, value, icon, colorClass, bgClass) {
    return (
      '<div class="bento-card p-4 flex items-center gap-3.5">' +
        '<div class="w-11 h-11 rounded-2xl ' + bgClass + ' ' + colorClass + ' flex items-center justify-center shrink-0">' +
          '<i data-lucide="' + icon + '" class="w-5 h-5"></i>' +
        '</div>' +
        '<div class="min-w-0">' +
          '<div class="text-xs text-slate-500 dark:text-slate-400 truncate">' + label + '</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white leading-tight">' + value + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  // ==========================================================================
  // 4. VIEW 2: แบบฟอร์มยื่นคำขอรับบริการใหม่ (Multi-Service Form)
  // ==========================================================================
  function renderServiceSelectorCards() {
    const grid = document.getElementById('service-selector-grid');
    if (!grid) return;

    grid.innerHTML = window.CRA_CONFIG.SERVICES.map(function (svc) {
      return (
        '<div class="service-select-card p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2" data-svc-id="' + svc.id + '" data-svc-name="' + window.CRA_UI.escapeHtml(svc.name) + '">' +
          '<div class="flex items-center justify-between">' +
            '<div class="w-10 h-10 rounded-xl flex items-center justify-center text-white" style="background-color:' + svc.color + '">' +
              '<i data-lucide="' + svc.icon + '" class="w-5 h-5"></i>' +
            '</div>' +
            '<span class="svc-check w-6 h-6 rounded-full border-2 border-slate-300 dark:border-slate-600 flex items-center justify-center text-white text-xs font-bold"></span>' +
          '</div>' +
          '<div class="font-bold text-sm text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(svc.shortName) + '</div>' +
          '<p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">' + window.CRA_UI.escapeHtml(svc.description) + '</p>' +
        '</div>'
      );
    }).join('');

    grid.querySelectorAll('[data-svc-id]').forEach(function (card) {
      card.addEventListener('click', function () {
        const id = card.getAttribute('data-svc-id');
        if (state.selectedServices.has(id)) {
          state.selectedServices.delete(id);
          card.classList.remove('selected');
          const chk = card.querySelector('.svc-check');
          chk.textContent = '';
          chk.style.backgroundColor = '';
          chk.style.borderColor = '';
        } else {
          state.selectedServices.add(id);
          card.classList.add('selected');
          const chk = card.querySelector('.svc-check');
          chk.textContent = '✓';
          chk.style.backgroundColor = '#1D4ED8';
          chk.style.borderColor = '#1D4ED8';
        }
        syncDynamicServiceFields();
      });
    });

    refreshIcons();
  }

  function syncDynamicServiceFields() {
    const wrapper = document.getElementById('dynamic-service-fields');
    const hasAny = state.selectedServices.size > 0;
    if (wrapper) wrapper.classList.toggle('hidden', !hasAny);

    ['photo', 'video', 'graphic', 'pr'].forEach(function (id) {
      const box = document.getElementById('fields-' + id);
      if (box) box.classList.toggle('hidden', !state.selectedServices.has(id));
    });
  }

  async function handleNewRequestSubmit(e) {
    e.preventDefault();
    if (state.selectedServices.size === 0) {
      window.CRA_UI.showToast('กรุณาเลือกประเภทบริการอย่างน้อย 1 รายการ', 'warning');
      return;
    }

    const selectedServiceNames = [];
    const serviceDetails = {};

    window.CRA_CONFIG.SERVICES.forEach(function (svc) {
      if (state.selectedServices.has(svc.id)) {
        selectedServiceNames.push(svc.name);
      }
    });

    if (state.selectedServices.has('photo')) {
      serviceDetails.photo = {
        style: document.getElementById('photo-style').value,
        focus: document.getElementById('photo-focus').value.trim()
      };
    }
    if (state.selectedServices.has('video')) {
      serviceDetails.video = {
        format: document.getElementById('video-format').value,
        editOption: document.getElementById('video-edit').value
      };
    }
    if (state.selectedServices.has('graphic')) {
      serviceDetails.graphic = {
        size: document.getElementById('graphic-size').value.trim(),
        quantity: Number(document.getElementById('graphic-qty').value || 1),
        channels: document.getElementById('graphic-channels').value.trim().split(',').map(function (s) { return s.trim(); }).filter(Boolean)
      };
    }
    if (state.selectedServices.has('pr')) {
      serviceDetails.pr = {
        channels: document.getElementById('pr-channels').value.trim().split(',').map(function (s) { return s.trim(); }).filter(Boolean),
        copy: document.getElementById('pr-copy').value.trim()
      };
    }

    const submitBtn = document.getElementById('btn-submit-new-req');
    submitBtn.disabled = true;
    submitBtn.textContent = 'กำลังบันทึกคำขอ...';

    const res = await window.CRA_API.createRequest({
      projectName: document.getElementById('req-project-name').value.trim(),
      objective: document.getElementById('req-objective').value.trim(),
      eventDate: document.getElementById('req-event-date').value,
      startTime: document.getElementById('req-start-time').value,
      endTime: document.getElementById('req-end-time').value,
      location: document.getElementById('req-location').value.trim(),
      deadline: document.getElementById('req-deadline').value,
      priority: document.getElementById('req-priority').value,
      services: selectedServiceNames,
      serviceDetails: serviceDetails,
      referenceLink: document.getElementById('req-reference-link').value.trim()
    });

    submitBtn.disabled = false;
    submitBtn.innerHTML = '<i data-lucide="send" class="w-4 h-4"></i> ส่งคำขอรับบริการ';
    refreshIcons();

    if (!res.success) {
      window.CRA_UI.showToast(res.error || 'บันทึกคำขอไม่สำเร็จ', 'error');
      return;
    }

    window.CRA_UI.showToast(res.message || 'ส่งคำขอรับบริการเรียบร้อยแล้ว', 'success');
    document.getElementById('new-request-form').reset();
    state.selectedServices.clear();
    renderServiceSelectorCards();
    syncDynamicServiceFields();
    await loadAllWorkspaceData();
    switchView('requests');
  }

  // ==========================================================================
  // 5. MODAL รายละเอียดคำขอ + งานย่อย + Timeline + คำสั่งตามบทบาท
  // ==========================================================================
  function openRequestDetailModal(reqId) {
    const req = state.requests.find(function (r) { return r.Req_ID === reqId; });
    if (!req) return;

    state.activeDetailReqId = reqId;
    document.getElementById('detail-req-id').textContent = req.Req_ID;
    document.getElementById('detail-status-wrap').innerHTML = window.CRA_UI.renderStatusBadge(req.Status);
    document.getElementById('detail-priority-wrap').innerHTML = window.CRA_UI.renderPriorityBadge(req.Priority);
    document.getElementById('detail-project-name').textContent = req.Project_Name;

    const body = document.getElementById('detail-modal-body');
    const footer = document.getElementById('detail-modal-footer');
    const isStaffOrSup = state.user.System_Role === 'staff' || state.user.System_Role === 'supervisor';
    const isSupervisor = state.user.System_Role === 'supervisor';
    const isOwner = req.Requester_ID === state.user.User_ID;

    // 1. กล่องหมายเหตุจากหัวหน้างาน (ถ้ามี)
    let supNoteHtml = '';
    if (req.Supervisor_Note) {
      const boxColor = req.Status === 'Need_More_Info'
        ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
        : 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100';
      supNoteHtml =
        '<div class="p-4 rounded-2xl border ' + boxColor + ' space-y-1">' +
          '<div class="text-xs font-bold uppercase">หมายเหตุจากหัวหน้างาน</div>' +
          '<p class="text-sm leading-relaxed">' + window.CRA_UI.escapeHtml(req.Supervisor_Note) + '</p>' +
        '</div>';
    }

    // 2. กล่องส่งมอบผลงานและแบบประเมิน (เมื่อสถานะ Completed)
    let deliverableHtml = '';
    if (req.Status === 'Completed' && req.Deliverable_Link) {
      const surveyUrl = 'survey.html?token=' + encodeURIComponent(req.Survey_Token || '');
      deliverableHtml =
        '<div class="p-4 sm:p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="font-bold text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2"><i data-lucide="package-check" class="w-5 h-5"></i> ส่งมอบผลงานเรียบร้อยแล้ว</div>' +
            (req.Survey_Done
              ? '<span class="px-2.5 py-0.5 rounded-full bg-emerald-200/70 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 text-xs font-semibold">ประเมินความพึงพอใจแล้ว ✓</span>'
              : '<a href="' + surveyUrl + '" target="_blank" class="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"><i data-lucide="star" class="w-3.5 h-3.5"></i> ทำแบบประเมินความพึงพอใจ</a>'
            ) +
          '</div>' +
          (req.Deliverable_Note ? '<p class="text-sm text-emerald-900 dark:text-emerald-100">' + window.CRA_UI.escapeHtml(req.Deliverable_Note) + '</p>' : '') +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<a href="' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '" target="_blank" rel="noopener noreferrer" class="btn-cra-primary px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-2">' +
              '<i data-lucide="external-link" class="w-4 h-4"></i> เปิดลิงก์รับผลงาน' +
            '</a>' +
            '<button type="button" id="btn-copy-deliverable-link" class="px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50">คัดลอกลิงก์</button>' +
          '</div>' +
        '</div>';
    }

    // 3. รายละเอียดเฉพาะของแต่ละบริการ
    const svcDetailsHtml = renderServiceDetailsBlock(req.Service_Details || {});

    // 4. รายการงานย่อย (Subtasks) + ตัวอัปเดตสถานะสำหรับ Staff/Supervisor
    const subtasksHtml = (req.Subtasks || []).map(function (st) {
      const stMeta = window.CRA_CONFIG.SUBTASK_STATUS_META[st.status] || window.CRA_CONFIG.SUBTASK_STATUS_META.Pending;
      const assigneesText = (st.assignees || []).map(function (a) { return a.name; }).join(', ') || 'ยังไม่มอบหมาย';

      const staffControl = (isStaffOrSup && req.Status === 'In_Progress')
        ? '<div class="flex flex-wrap items-center gap-2 mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">' +
            '<select data-subtask-status="' + window.CRA_UI.escapeHtml(st.id) + '" class="cra-input !w-auto !py-1.5 !px-3 !text-xs">' +
              '<option value="Pending"' + (st.status === 'Pending' ? ' selected' : '') + '>รอดำเนินการ</option>' +
              '<option value="In_Progress"' + (st.status === 'In_Progress' ? ' selected' : '') + '>กำลังดำเนินการ</option>' +
              '<option value="Completed"' + (st.status === 'Completed' ? ' selected' : '') + '>เสร็จแล้ว</option>' +
            '</select>' +
            '<input type="text" data-subtask-note="' + window.CRA_UI.escapeHtml(st.id) + '" value="' + window.CRA_UI.escapeHtml(st.note || '') + '" placeholder="บันทึกความคืบหน้า..." class="cra-input flex-1 !py-1.5 !px-3 !text-xs" />' +
            '<button type="button" data-save-subtask="' + window.CRA_UI.escapeHtml(st.id) + '" class="px-3 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shrink-0">อัปเดต</button>' +
          '</div>'
        : '';

      return (
        '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="font-bold text-sm text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(st.title || st.service) + '</div>' +
            '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold ' + stMeta.badgeClass + '">' + stMeta.label + '</span>' +
          '</div>' +
          '<div class="text-xs text-slate-600 dark:text-slate-300 mt-1">ผู้รับผิดชอบ: <strong>' + window.CRA_UI.escapeHtml(assigneesText) + '</strong></div>' +
          (st.note && !staffControl ? '<div class="text-xs text-slate-500 dark:text-slate-400 mt-1">บันทึก: ' + window.CRA_UI.escapeHtml(st.note) + '</div>' : '') +
          staffControl +
        '</div>'
      );
    }).join('');

    // 5. ประวัติการดำเนินงาน (Timeline)
    const timelineHtml = (req.Timeline || []).slice().reverse().map(function (t) {
      return (
        '<div class="flex items-start gap-3 text-xs">' +
          '<div class="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0"></div>' +
          '<div class="flex-1 min-w-0">' +
            '<div class="font-semibold text-slate-800 dark:text-slate-200">' + window.CRA_UI.escapeHtml(t.action) + '</div>' +
            (t.note ? '<div class="text-slate-600 dark:text-slate-400 mt-0.5">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
            '<div class="text-[11px] text-slate-400 mt-0.5">โดย ' + window.CRA_UI.escapeHtml(t.by) + ' • ' + window.CRA_UI.formatThaiDate(t.at, true) + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    body.innerHTML =
      supNoteHtml +
      deliverableHtml +
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">' +
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-2">' +
          '<div class="text-xs font-bold text-slate-400 uppercase">ข้อมูลกิจกรรมและกำหนดการ</div>' +
          '<div><span class="text-slate-500">วันจัดกิจกรรม:</span> <strong>' + window.CRA_UI.formatThaiDate(req.Event_Date) + '</strong> (' + window.CRA_UI.escapeHtml(req.Start_Time || '-') + ' - ' + window.CRA_UI.escapeHtml(req.End_Time || '-') + ')</div>' +
          '<div><span class="text-slate-500">กำหนดส่งมอบ:</span> <strong class="text-orange-600 dark:text-orange-400">' + window.CRA_UI.formatThaiDate(req.Deadline) + '</strong></div>' +
          '<div><span class="text-slate-500">สถานที่:</span> ' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div>' +
          '<div><span class="text-slate-500">บริการที่ขอ:</span> ' + window.CRA_UI.escapeHtml(req.Services_List || '-') + '</div>' +
          (req.Reference_Link ? '<div><span class="text-slate-500">ไฟล์อ้างอิง:</span> <a href="' + window.CRA_UI.escapeHtml(req.Reference_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">เปิดลิงก์แนบ</a></div>' : '') +
        '</div>' +
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-2">' +
          '<div class="text-xs font-bold text-slate-400 uppercase">ผู้ขอรับบริการ</div>' +
          '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Requester_Name) + '</div>' +
          '<div><span class="text-slate-500">สังกัด:</span> ' + window.CRA_UI.escapeHtml(req.Requester_Dept) + '</div>' +
          '<div><span class="text-slate-500">อีเมล:</span> ' + window.CRA_UI.escapeHtml(req.Requester_Email) + '</div>' +
          '<div><span class="text-slate-500">โทรศัพท์:</span> ' + window.CRA_UI.escapeHtml(req.Requester_Phone || '-') + '</div>' +
          '<div class="pt-2 flex flex-wrap gap-2">' +
            '<button type="button" id="btn-detail-outlook-web" class="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-50 inline-flex items-center gap-1.5"><i data-lucide="calendar-plus" class="w-3.5 h-3.5"></i> เปิดใน Outlook Web</button>' +
            '<button type="button" id="btn-detail-download-ics" class="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 inline-flex items-center gap-1.5"><i data-lucide="download" class="w-3.5 h-3.5"></i> ดาวน์โหลด .ics</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="space-y-1.5">' +
        '<div class="text-xs font-bold text-slate-400 uppercase">วัตถุประสงค์และรายละเอียด</div>' +
        '<p class="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</p>' +
      '</div>' +

      svcDetailsHtml +

      '<div class="space-y-2.5">' +
        '<div class="text-xs font-bold text-slate-400 uppercase">ความคืบหน้างานย่อย (' + (req.Subtasks || []).length + ' รายการ)</div>' +
        '<div class="space-y-2.5">' + (subtasksHtml || '<p class="text-xs text-slate-400">ไม่มีรายการงานย่อย</p>') + '</div>' +
      '</div>' +

      '<div class="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">' +
        '<div class="text-xs font-bold text-slate-400 uppercase">ประวัติการดำเนินงาน (Timeline)</div>' +
        '<div class="space-y-3">' + timelineHtml + '</div>' +
      '</div>';

    // ปุ่ม Action ด้านล่าง Modal ตามบทบาทและสถานะ
    const leftBtns = [];
    const rightBtns = [];

    if ((isOwner || isSupervisor) && (req.Status === 'Pending_Review' || req.Status === 'Need_More_Info')) {
      leftBtns.push('<button type="button" id="btn-detail-cancel" class="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-sm font-semibold">ยกเลิกคำขอ</button>');
    }

    if (req.Status === 'Need_More_Info' && (isOwner || isSupervisor)) {
      rightBtns.push('<button type="button" id="btn-detail-resubmit" class="btn-cra-accent px-5 py-2 text-sm font-semibold">แก้ไขและส่งข้อมูลเพิ่ม</button>');
    }

    if (isSupervisor && (req.Status === 'Pending_Review' || req.Status === 'In_Progress')) {
      if (req.Status === 'Pending_Review') {
        rightBtns.push('<button type="button" id="btn-detail-more-info" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold">ขอข้อมูลเพิ่มเติม</button>');
      }
      rightBtns.push('<button type="button" id="btn-detail-assign" class="btn-cra-primary px-5 py-2 text-sm font-semibold">' + (req.Status === 'In_Progress' ? 'ปรับแก้ผู้รับผิดชอบ' : 'อนุมัติ & มอบหมายงาน') + '</button>');
    }

    if (isStaffOrSup && req.Status === 'In_Progress') {
      rightBtns.push('<button type="button" id="btn-detail-deliver" class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"><i data-lucide="send" class="w-4 h-4"></i> ส่งมอบผลงาน</button>');
    }

    rightBtns.push('<button type="button" data-close-modal="request-detail-modal" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold">ปิด</button>');

    footer.innerHTML =
      '<div class="flex flex-wrap items-center gap-2">' + leftBtns.join('') + '</div>' +
      '<div class="flex flex-wrap items-center gap-2">' + rightBtns.join('') + '</div>';

    // ผูก Event ปุ่มภายใน Detail Modal
    const btnOutlook = document.getElementById('btn-detail-outlook-web');
    if (btnOutlook) btnOutlook.addEventListener('click', function () { window.CRA_UI.openOutlookWebCalendar(req); });

    const btnIcs = document.getElementById('btn-detail-download-ics');
    if (btnIcs) btnIcs.addEventListener('click', function () { window.CRA_UI.downloadRequestIcs(req); });

    const btnCopyDeliv = document.getElementById('btn-copy-deliverable-link');
    if (btnCopyDeliv) {
      btnCopyDeliv.addEventListener('click', function () {
        window.CRA_UI.copyToClipboard(req.Deliverable_Link, 'คัดลอกลิงก์รับผลงานเรียบร้อยแล้ว');
      });
    }

    // ผูกปุ่มอัปเดตสถานะงานย่อย
    body.querySelectorAll('[data-save-subtask]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const subId = btn.getAttribute('data-save-subtask');
        const statusVal = body.querySelector('[data-subtask-status="' + subId + '"]').value;
        const noteVal = body.querySelector('[data-subtask-note="' + subId + '"]').value.trim();

        btn.disabled = true;
        btn.textContent = '...';
        const res = await window.CRA_API.updateSubtaskStatus(req.Req_ID, subId, statusVal, noteVal);
        btn.disabled = false;
        btn.textContent = 'อัปเดต';

        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'อัปเดตไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message, 'success');
        await loadAllWorkspaceData();
        openRequestDetailModal(req.Req_ID);
      });
    });

    const btnAssign = document.getElementById('btn-detail-assign');
    if (btnAssign) btnAssign.addEventListener('click', function () { openAssignModal(req); });

    const btnMoreInfo = document.getElementById('btn-detail-more-info');
    if (btnMoreInfo) btnMoreInfo.addEventListener('click', function () { openMoreInfoModal(req); });

    const btnDeliver = document.getElementById('btn-detail-deliver');
    if (btnDeliver) btnDeliver.addEventListener('click', function () { openDeliverModal(req); });

    const btnResubmit = document.getElementById('btn-detail-resubmit');
    if (btnResubmit) btnResubmit.addEventListener('click', function () { openResubmitModal(req); });

    const btnCancel = document.getElementById('btn-detail-cancel');
    if (btnCancel) {
      btnCancel.addEventListener('click', async function () {
        const ok = await window.CRA_UI.showConfirm({
          title: 'ยืนยันการยกเลิกคำขอ',
          message: 'คุณต้องการยกเลิกคำขอรหัส ' + req.Req_ID + ' (' + req.Project_Name + ') ใช่หรือไม่?',
          confirmText: 'ยืนยันยกเลิก',
          variant: 'danger'
        });
        if (!ok) return;
        const res = await window.CRA_API.cancelRequest(req.Req_ID, 'ยกเลิกโดย ' + state.user.FirstName);
        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'ยกเลิกไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message, 'success');
        closeModal('request-detail-modal');
        await loadAllWorkspaceData();
      });
    }

    footer.querySelectorAll('[data-close-modal]').forEach(function (b) {
      b.addEventListener('click', function () { closeModal(b.getAttribute('data-close-modal')); });
    });

    document.getElementById('request-detail-modal').classList.remove('hidden');
    refreshIcons();
  }

  function renderServiceDetailsBlock(details) {
    const blocks = [];
    if (details.photo) {
      blocks.push('<div><strong>ถ่ายภาพนิ่ง:</strong> รูปแบบ ' + window.CRA_UI.escapeHtml(details.photo.style || '-') + (details.photo.focus ? ' | จุดเน้น: ' + window.CRA_UI.escapeHtml(details.photo.focus) : '') + '</div>');
    }
    if (details.video) {
      blocks.push('<div><strong>วิดีโอ & ตัดต่อ:</strong> ' + window.CRA_UI.escapeHtml(details.video.format || '-') + ' | ' + window.CRA_UI.escapeHtml(details.video.editOption || '-') + '</div>');
    }
    if (details.graphic) {
      const ch = Array.isArray(details.graphic.channels) ? details.graphic.channels.join(', ') : (details.graphic.channels || '-');
      blocks.push('<div><strong>สื่อกราฟิก:</strong> ขนาด ' + window.CRA_UI.escapeHtml(details.graphic.size || '-') + ' (' + (details.graphic.quantity || 1) + ' ชิ้น) | ช่องทาง: ' + window.CRA_UI.escapeHtml(ch) + '</div>');
    }
    if (details.pr) {
      const ch = Array.isArray(details.pr.channels) ? details.pr.channels.join(', ') : (details.pr.channels || '-');
      blocks.push('<div><strong>ประชาสัมพันธ์:</strong> ช่องทาง ' + window.CRA_UI.escapeHtml(ch) + (details.pr.copy ? ' | ข้อความ: ' + window.CRA_UI.escapeHtml(details.pr.copy) : '') + '</div>');
    }
    if (!blocks.length) return '';
    return (
      '<div class="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 space-y-1.5 text-xs sm:text-sm">' +
        '<div class="text-xs font-bold text-blue-700 dark:text-blue-300 uppercase mb-1">รายละเอียดเฉพาะของบริการ</div>' +
        blocks.join('') +
      '</div>'
    );
  }

  // ==========================================================================
  // 6. MODALS การทำงาน (Assign / More Info / Deliver / Resubmit)
  // ==========================================================================
  function openAssignModal(req) {
    document.getElementById('assign-req-id').value = req.Req_ID;
    document.getElementById('assign-supervisor-note').value = req.Supervisor_Note || '';
    const container = document.getElementById('assign-subtasks-list');
    container.innerHTML = '';

    const subtasks = (req.Subtasks && req.Subtasks.length)
      ? req.Subtasks
      : [{ id: 'SUB-1', service: req.Services_List, title: req.Project_Name, assignees: [], status: 'Pending' }];

    subtasks.forEach(function (st) {
      addSubtaskAssignRow(st);
    });

    document.getElementById('assign-modal').classList.remove('hidden');
    refreshIcons();
  }

  function addSubtaskAssignRow(subtask) {
    subtask = subtask || {
      id: 'SUB-' + (Date.now().toString().slice(-4)),
      service: 'งานเพิ่มเติม',
      title: '',
      assignees: [],
      status: 'Pending'
    };

    const container = document.getElementById('assign-subtasks-list');
    const selectedIds = new Set((subtask.assignees || []).map(function (a) { return a.userId; }));

    const staffCheckboxes = state.staffList.map(function (st) {
      const fullName = st.FirstName + ' ' + st.LastName;
      const checked = selectedIds.has(st.User_ID) ? 'checked' : '';
      return (
        '<label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs cursor-pointer hover:border-blue-400">' +
          '<input type="checkbox" class="assign-staff-cb rounded text-blue-700" value="' + window.CRA_UI.escapeHtml(st.User_ID) + '" data-name="' + window.CRA_UI.escapeHtml(fullName) + '" data-email="' + window.CRA_UI.escapeHtml(st.Email) + '" ' + checked + ' />' +
          '<span>' + window.CRA_UI.escapeHtml(fullName) + '</span>' +
        '</label>'
      );
    }).join('');

    const row = document.createElement('div');
    row.className = 'assign-subtask-row p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3';
    row.setAttribute('data-sub-id', subtask.id);
    row.setAttribute('data-sub-service', subtask.service || '');
    row.setAttribute('data-sub-status', subtask.status || 'Pending');

    row.innerHTML =
      '<div class="flex items-center gap-2">' +
        '<input type="text" class="assign-sub-title cra-input !py-2 !text-sm flex-1" value="' + window.CRA_UI.escapeHtml(subtask.title || subtask.service || '') + '" placeholder="ชื่องานย่อย เช่น ถ่ายภาพนิ่งช่วงพิธีเปิด..." required />' +
        '<button type="button" class="btn-remove-sub-row p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30" title="ลบงานย่อย">' +
          '<i data-lucide="trash-2" class="w-4 h-4"></i>' +
        '</button>' +
      '</div>' +
      '<div class="space-y-1.5">' +
        '<div class="text-xs font-semibold text-slate-500 dark:text-slate-400">เลือกผู้รับผิดชอบ (เลือกได้หลายคน):</div>' +
        '<div class="flex flex-wrap gap-2">' + (staffCheckboxes || '<span class="text-xs text-rose-500">ไม่พบรายชื่อเจ้าหน้าที่</span>') + '</div>' +
      '</div>';

    row.querySelector('.btn-remove-sub-row').addEventListener('click', function () {
      if (container.querySelectorAll('.assign-subtask-row').length <= 1) {
        window.CRA_UI.showToast('ต้องมีอย่างน้อย 1 งานย่อย', 'warning');
        return;
      }
      row.remove();
    });

    container.appendChild(row);
    refreshIcons();
  }

  function openMoreInfoModal(req) {
    document.getElementById('more-info-req-id').value = req.Req_ID;
    document.getElementById('more-info-note').value = '';
    document.getElementById('more-info-modal').classList.remove('hidden');
  }

  function openDeliverModal(req) {
    document.getElementById('deliver-req-id').value = req.Req_ID;
    document.getElementById('deliver-link').value = req.Deliverable_Link || '';
    document.getElementById('deliver-note').value = req.Deliverable_Note || '';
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

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
  }

  // ==========================================================================
  // 7. VIEW 3: ปฏิทินตารางงานทีม (Monthly Calendar Grid)
  // ==========================================================================
  function renderCalendarView() {
    const grid = document.getElementById('calendar-grid');
    const titleEl = document.getElementById('cal-month-title');
    if (!grid || !titleEl) return;

    const year = state.calendarDate.getFullYear();
    const month = state.calendarDate.getMonth();
    const thaiMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    titleEl.textContent = thaiMonths[month] + ' ' + (year + 543);

    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = new Date().toISOString().slice(0, 10);

    // จัดกลุ่มคำขอตาม Event_Date
    const eventsByDate = {};
    state.requests.forEach(function (req) {
      if (req.Status === 'Cancelled' || !req.Event_Date) return;
      const key = String(req.Event_Date).slice(0, 10);
      if (!eventsByDate[key]) eventsByDate[key] = [];
      eventsByDate[key].push(req);
    });

    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push('<div class="cal-day-cell rounded-xl bg-slate-50/50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/50"></div>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const isToday = dateKey === todayStr;
      const dayEvents = eventsByDate[dateKey] || [];

      const evHtml = dayEvents.map(function (ev) {
        const dotColor = ev.Status === 'Completed'
          ? 'bg-emerald-500'
          : (ev.Status === 'In_Progress' ? 'bg-blue-600' : 'bg-amber-500');
        return (
          '<button type="button" data-cal-req="' + window.CRA_UI.escapeHtml(ev.Req_ID) + '" class="w-full text-left px-1.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-[11px] leading-tight truncate flex items-center gap-1 transition" title="' + window.CRA_UI.escapeHtml(ev.Project_Name) + '">' +
            '<span class="w-1.5 h-1.5 rounded-full shrink-0 ' + dotColor + '"></span>' +
            '<span class="truncate">' + window.CRA_UI.escapeHtml(ev.Project_Name) + '</span>' +
          '</button>'
        );
      }).join('');

      cells.push(
        '<div class="cal-day-cell p-1.5 sm:p-2 rounded-xl border ' + (isToday ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/30' : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60') + ' flex flex-col gap-1 overflow-hidden">' +
          '<div class="text-xs font-bold ' + (isToday ? 'text-blue-700 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300') + '">' + day + '</div>' +
          '<div class="space-y-1 overflow-y-auto">' + evHtml + '</div>' +
        '</div>'
      );
    }

    grid.innerHTML = cells.join('');
    grid.querySelectorAll('[data-cal-req]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openRequestDetailModal(btn.getAttribute('data-cal-req'));
      });
    });
  }

  // ==========================================================================
  // 8. ผูก Event Listeners ทั้งหมดของหน้า Workspace
  // ==========================================================================
  function bindGlobalEvents() {
    // Sidebar Navigation
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.getAttribute('data-nav'));
      });
    });

    // Mobile Drawer
    document.getElementById('btn-open-drawer')?.addEventListener('click', openMobileDrawer);
    document.getElementById('btn-close-drawer')?.addEventListener('click', closeMobileDrawer);
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', closeMobileDrawer);

    // Topbar Actions
    document.getElementById('btn-quick-new-req')?.addEventListener('click', function () { switchView('new-request'); });
    document.getElementById('btn-cancel-new-req')?.addEventListener('click', function () { switchView('requests'); });
    document.getElementById('btn-refresh-data')?.addEventListener('click', async function () {
      window.CRA_UI.showToast('กำลังอัปเดตข้อมูลล่าสุด...', 'info');
      await loadAllWorkspaceData();
    });

    // Logout
    document.getElementById('btn-logout')?.addEventListener('click', async function () {
      const ok = await window.CRA_UI.showConfirm({
        title: 'ออกจากระบบ',
        message: 'คุณต้องการออกจากระบบ CRA EdTech ใช่หรือไม่?',
        confirmText: 'ออกจากระบบ'
      });
      if (!ok) return;
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
    });

    // Demo Role Switcher
    document.querySelectorAll('[data-switch-demo]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const role = btn.getAttribute('data-switch-demo');
        const res = window.CRA_API.demoLoginAs(role);
        if (res) {
          state.user = res.user;
          setupHeaderAndRoleUI();
          await loadAllWorkspaceData();
          switchView('requests');
          window.CRA_UI.showToast('สลับบทบาททดลองเป็น ' + role.toUpperCase() + ' แล้ว', 'success');
        }
      });
    });

    document.getElementById('btn-reset-demo-db')?.addEventListener('click', async function () {
      window.CRA_API.resetDemoData();
      window.CRA_UI.showToast('รีเซ็ตข้อมูลจำลองเรียบร้อยแล้ว', 'info');
      await loadAllWorkspaceData();
    });

    // Filters
    document.getElementById('filter-search')?.addEventListener('input', renderRequestsView);
    document.getElementById('filter-status')?.addEventListener('change', renderRequestsView);
    document.getElementById('filter-service')?.addEventListener('change', renderRequestsView);
    document.getElementById('filter-my-tasks')?.addEventListener('change', renderRequestsView);

    // New Request Form
    document.getElementById('new-request-form')?.addEventListener('submit', handleNewRequestSubmit);

    // Calendar Controls
    document.getElementById('cal-prev-month')?.addEventListener('click', function () {
      state.calendarDate.setMonth(state.calendarDate.getMonth() - 1);
      renderCalendarView();
    });
    document.getElementById('cal-next-month')?.addEventListener('click', function () {
      state.calendarDate.setMonth(state.calendarDate.getMonth() + 1);
      renderCalendarView();
    });
    document.getElementById('cal-today-btn')?.addEventListener('click', function () {
      state.calendarDate = new Date();
      renderCalendarView();
    });
    document.getElementById('btn-copy-ics-feed')?.addEventListener('click', function () {
      window.CRA_UI.copyToClipboard(
        window.CRA_UI.getTeamIcsFeedUrl(),
        'คัดลอกลิงก์ฟีดปฏิทิน Outlook (.ics) เรียบร้อยแล้ว'
      );
    });

    // Close Modal Buttons
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    // Add Subtask Row in Assign Modal
    document.getElementById('btn-add-subtask-row')?.addEventListener('click', function () {
      addSubtaskAssignRow();
    });

    // Submit Assign Subtasks
    document.getElementById('assign-subtasks-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('assign-req-id').value;
      const supNote = document.getElementById('assign-supervisor-note').value.trim();
      const rows = Array.from(document.querySelectorAll('#assign-subtasks-list .assign-subtask-row'));

      const subtasks = rows.map(function (row, idx) {
        const title = row.querySelector('.assign-sub-title').value.trim();
        const assignees = Array.from(row.querySelectorAll('.assign-staff-cb:checked')).map(function (cb) {
          return {
            userId: cb.value,
            name: cb.getAttribute('data-name'),
            email: cb.getAttribute('data-email')
          };
        });
        return {
          id: row.getAttribute('data-sub-id') || ('SUB-' + (idx + 1)),
          service: row.getAttribute('data-sub-service') || title,
          title: title,
          assignees: assignees,
          status: row.getAttribute('data-sub-status') || 'Pending',
          note: '',
          updatedAt: new Date().toISOString()
        };
      });

      const hasAnyAssignee = subtasks.some(function (s) { return s.assignees.length > 0; });
      if (!hasAnyAssignee) {
        window.CRA_UI.showToast('กรุณาเลือกผู้รับผิดชอบอย่างน้อย 1 ท่าน', 'warning');
        return;
      }

      const btn = document.getElementById('btn-confirm-assign');
      btn.disabled = true;
      btn.textContent = 'กำลังมอบหมายงาน...';

      const res = await window.CRA_API.assignSubtasks(reqId, subtasks, supNote);
      btn.disabled = false;
      btn.textContent = 'ยืนยันมอบหมายงาน & ส่ง .ics';

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'มอบหมายงานไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('assign-modal');
      await loadAllWorkspaceData();
      openRequestDetailModal(reqId);
    });

    // Submit Request More Info
    document.getElementById('more-info-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('more-info-req-id').value;
      const note = document.getElementById('more-info-note').value.trim();
      const btn = document.getElementById('btn-confirm-more-info');
      btn.disabled = true;

      const res = await window.CRA_API.requestMoreInfo(reqId, note);
      btn.disabled = false;

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งคำขอไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('more-info-modal');
      await loadAllWorkspaceData();
      openRequestDetailModal(reqId);
    });

    // Submit Deliver Work
    document.getElementById('deliver-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('deliver-req-id').value;
      const link = document.getElementById('deliver-link').value.trim();
      const note = document.getElementById('deliver-note').value.trim();
      const btn = document.getElementById('btn-confirm-deliver');
      btn.disabled = true;

      const res = await window.CRA_API.deliverRequest(reqId, link, note);
      btn.disabled = false;

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งมอบผลงานไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('deliver-modal');
      await loadAllWorkspaceData();
      openRequestDetailModal(reqId);
    });

    // Submit User Resubmit (after Need_More_Info)
    document.getElementById('resubmit-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('resubmit-req-id').value;
      const btn = document.getElementById('btn-confirm-resubmit');
      btn.disabled = true;

      const res = await window.CRA_API.updateRequestUser({
        reqId: reqId,
        objective: document.getElementById('resubmit-objective').value.trim(),
        location: document.getElementById('resubmit-location').value.trim(),
        referenceLink: document.getElementById('resubmit-ref-link').value.trim(),
        userReplyNote: document.getElementById('resubmit-reply-note').value.trim()
      });
      btn.disabled = false;

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ส่งข้อมูลเพิ่มเติมไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('resubmit-modal');
      await loadAllWorkspaceData();
      openRequestDetailModal(reqId);
    });
  }

  // เปิดเผยเมธอดให้ js/admin.js เรียกใช้ได้
  window.CRA_APP = {
    getState: function () { return state; },
    switchView: switchView,
    reloadAll: loadAllWorkspaceData,
    closeModal: closeModal
  };

  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.getAttribute('data-page') === 'app') {
      initApp();
    }
  });
})(window);
