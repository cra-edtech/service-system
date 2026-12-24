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
    const str = String(val).trim().replace(/^'/, '');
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

    // ผูก Event ปุ่มทั้งหมดก่อน เพื่อให้ทุกปุ่มใช้งานได้ทันที
    try { bindGlobalEvents(); } catch (e) { console.error('bindGlobalEvents error:', e); }
    try { initWizardServiceCards(); } catch (e) { console.error('initWizardServiceCards error:', e); }
    try { initGraphicItemsDefault(); } catch (e) { console.error('initGraphicItemsDefault error:', e); }

    try { await reloadAll(); } catch (e) { console.error('reloadAll error:', e); }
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

    const usersNavBtn = document.querySelector('.nav-item[data-nav="users"]');
    if (usersNavBtn) usersNavBtn.classList.toggle('hidden', !isAdmin());

    const templatesNavBtn = document.querySelector('.nav-item[data-nav="templates"]');
    if (templatesNavBtn) templatesNavBtn.classList.toggle('hidden', !isAdmin());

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
    renderInAppNotifications();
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

  /**
   * ระบบแจ้งเตือนในหน้าเว็บ (In-App Notification)
   * แสดงรายการที่ต้องดำเนินการตามบทบาท โดยไม่ต้องพึ่งพาอีเมลเพียงอย่างเดียว
   */
  function buildInAppNotifications() {
    const items = [];
    const role = getRole();
    const list = getVisibleRequestsForRole();

    list.forEach(function (r) {
      if (role === 'user') {
        if (r.Status === 'Need_More_Info') {
          items.push({
            type: 'warning',
            reqId: r.Req_ID,
            title: 'ขอข้อมูลเพิ่มเติม: ' + r.Req_ID,
            desc: r.Project_Name || 'กรุณาแนบข้อมูลเพิ่มเติมตามหมายเหตุหัวหน้างาน',
            badge: 'รอคุณตอบกลับ'
          });
        } else if (r.Status === 'Completed' && !r.Survey_Done) {
          items.push({
            type: 'success',
            reqId: r.Req_ID,
            title: 'ส่งมอบผลงานแล้ว: ' + r.Req_ID,
            desc: r.Project_Name || 'กดดูลิงก์รับผลงานและร่วมประเมินความพึงพอใจ',
            badge: 'รอประเมิน',
            surveyToken: r.Survey_Token || ''
          });
        }
      } else if (isManagerOrAdmin()) {
        if (r.Status === 'Pending_Review') {
          items.push({
            type: 'warning',
            reqId: r.Req_ID,
            title: 'คำขอใหม่รอคัดกรอง: ' + r.Req_ID,
            desc: (r.Project_Name || '-') + ' • โดย ' + (r.Requester_Name || '-'),
            badge: 'รอมอบหมาย'
          });
        }
      } else if (isStaff()) {
        if (r.Status === 'In_Progress' && isRequestAssignedToMe(r)) {
          items.push({
            type: 'info',
            reqId: r.Req_ID,
            title: 'งานที่กำลังดำเนินการ: ' + r.Req_ID,
            desc: r.Project_Name || '-',
            badge: 'งานของคุณ'
          });
        }
      }
    });

    return items;
  }

  function renderInAppNotifications() {
    const items = buildInAppNotifications();
    const badge = document.getElementById('inapp-notif-badge');
    const countText = document.getElementById('inapp-notif-count-text');
    const listEl = document.getElementById('inapp-notif-list');
    const bannerEl = document.getElementById('inapp-banner-container');

    if (badge) {
      badge.textContent = items.length > 9 ? '9+' : String(items.length);
      badge.classList.toggle('hidden', items.length === 0);
    }
    if (countText) {
      countText.textContent = items.length + ' รายการ';
    }

    if (listEl) {
      if (!items.length) {
        listEl.innerHTML = '<div class="p-6 text-center text-xs text-slate-400">ไม่มีการแจ้งเตือนใหม่</div>';
      } else {
        listEl.innerHTML = items.map(function (it) {
          const dotCls = it.type === 'success'
            ? 'bg-emerald-500'
            : (it.type === 'warning' ? 'bg-amber-500' : 'bg-blue-600');
          return (
            '<button type="button" data-notif-req="' + escapeAttr(it.reqId) + '" class="w-full text-left p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition flex items-start gap-2.5">' +
              '<span class="w-2 h-2 rounded-full mt-1.5 shrink-0 ' + dotCls + '"></span>' +
              '<div class="min-w-0 flex-1 space-y-0.5">' +
                '<div class="flex items-center justify-between gap-2">' +
                  '<span class="text-xs font-bold text-slate-900 dark:text-white truncate">' + window.CRA_UI.escapeHtml(it.title) + '</span>' +
                  '<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">' + window.CRA_UI.escapeHtml(it.badge) + '</span>' +
                '</div>' +
                '<div class="text-xs text-slate-500 dark:text-slate-400 truncate">' + window.CRA_UI.escapeHtml(it.desc) + '</div>' +
              '</div>' +
            '</button>'
          );
        }).join('');

        listEl.querySelectorAll('[data-notif-req]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            document.getElementById('inapp-notif-dropdown')?.classList.add('hidden');
            openRequestDetailPage(btn.getAttribute('data-notif-req'));
          });
        });
      }
    }

    // แบนเนอร์บนหน้ารายการคำขอ (เน้นผู้ขอรับบริการที่ส่งมอบแล้ว หรือรอตอบข้อมูลเพิ่ม)
    if (bannerEl) {
      const role = getRole();
      const bannerItems = role === 'user' ? items.slice(0, 2) : [];
      if (!bannerItems.length) {
        bannerEl.classList.add('hidden');
        bannerEl.innerHTML = '';
      } else {
        bannerEl.classList.remove('hidden');
        bannerEl.innerHTML = bannerItems.map(function (it) {
          const isSuccess = it.type === 'success';
          const boxCls = isSuccess
            ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
            : 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100';
          return (
            '<div class="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ' + boxCls + '">' +
              '<div class="space-y-0.5 min-w-0">' +
                '<div class="text-sm font-bold">' + window.CRA_UI.escapeHtml(it.title) + '</div>' +
                '<div class="text-xs opacity-90 truncate">' + window.CRA_UI.escapeHtml(it.desc) + '</div>' +
              '</div>' +
              '<div class="flex items-center gap-2 shrink-0">' +
                '<button type="button" data-banner-open="' + escapeAttr(it.reqId) + '" class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50">เปิดดูรายละเอียด</button>' +
                (it.surveyToken
                  ? '<a href="survey.html?token=' + encodeURIComponent(it.surveyToken) + '" class="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold">★ ประเมินความพึงพอใจ</a>'
                  : '') +
              '</div>' +
            '</div>'
          );
        }).join('');

        bannerEl.querySelectorAll('[data-banner-open]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            openRequestDetailPage(btn.getAttribute('data-banner-open'));
          });
        });
      }
    }
  }

  // ==========================================================================
  // 4. Navigation, Drawer & Modal Helpers
  // ==========================================================================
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

  function switchView(viewName) {
    const allowedAdminViews = ['analytics', 'users', 'templates'];
    if (allowedAdminViews.indexOf(viewName) > -1 && !isManagerOrAdmin()) {
      window.CRA_UI.showToast('ไม่มีสิทธิ์เข้าถึงหน้านี้', 'warning');
      viewName = 'requests';
    }
    if ((viewName === 'users' || viewName === 'templates') && !isAdmin()) {
      window.CRA_UI.showToast('หน้านี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin)', 'warning');
      viewName = 'requests';
    }

    if (appState.currentView !== 'request-detail') {
      appState.previousView = appState.currentView;
    }
    appState.currentView = viewName;

    const allViews = ['requests', 'request-detail', 'new-request', 'calendar', 'analytics', 'users', 'templates'];
    allViews.forEach(function (v) {
      document.getElementById('view-' + v)?.classList.toggle('hidden', v !== viewName);
    });

    document.querySelectorAll('.nav-item[data-nav]').forEach(function (btn) {
      const target = btn.getAttribute('data-nav');
      const isActive = target === viewName || (viewName === 'request-detail' && target === 'requests');
      btn.classList.toggle('active', isActive);
    });

    const titles = {
      requests: { title: isStaff() ? 'งานที่ได้รับมอบหมาย' : 'รายการคำขอรับบริการ', sub: 'ติดตามสถานะและจัดการงานบริการสื่อดิจิทัล' },
      'request-detail': { title: 'รายละเอียดคำขอรับบริการ', sub: 'แยกข้อมูลผู้ขอ สิ่งที่ต้องทำ และเปิดดูประวัติได้ทันที' },
      'new-request': { title: 'ยื่นคำขอรับบริการใหม่', sub: 'เลือกบริการและกรอกรายละเอียดงานทีละขั้นตอน' },
      calendar: { title: 'ปฏิทินตารางงานทีม', sub: 'ตรวจสอบคิวงานและซิงก์เข้า Microsoft Outlook (.ics)' },
      analytics: { title: 'Executive Dashboard', sub: 'สรุปปริมาณงาน ภาระงานทีม และคะแนนความพึงพอใจ' },
      users: { title: 'จัดการสมาชิก & อนุมัติบัญชี', sub: 'กำหนดบทบาทและสิทธิ์การใช้งาน 4 ระดับ' },
      templates: { title: 'แพทเทิร์นอีเมลแจ้งเตือน', sub: 'แก้ไขหัวข้อและข้อความอีเมลอัตโนมัติ 6 รูปแบบ' }
    };
    const meta = titles[viewName] || titles.requests;
    const tEl = document.getElementById('topbar-title');
    const sEl = document.getElementById('topbar-subtitle');
    if (tEl) tEl.textContent = meta.title;
    if (sEl) sEl.textContent = meta.sub;

    closeMobileDrawer();

    if (viewName === 'calendar') renderCalendar();
    if (viewName === 'new-request') goToWizardStep(appState.activeWizardStep || 1);
    if (viewName === 'analytics' && window.CRA_ADMIN) window.CRA_ADMIN.loadAnalyticsView();
    if (viewName === 'users' && window.CRA_ADMIN) window.CRA_ADMIN.loadUsersView();
    if (viewName === 'templates' && window.CRA_ADMIN) window.CRA_ADMIN.loadTemplatesView();

    window.scrollTo({ top: 0, behavior: 'smooth' });
    refreshIcons();
  }

  // ==========================================================================
  // 5. Status Badges & Requests List
  // ==========================================================================
  function renderStatusBadge(status) {
    const map = {
      Pending_Review: { label: 'รอคัดกรอง', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
      Need_More_Info: { label: 'ขอข้อมูลเพิ่ม', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
      In_Progress: { label: 'กำลังดำเนินการ', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
      Completed: { label: 'ส่งมอบผลงานแล้ว', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
      Cancelled: { label: 'ยกเลิกแล้ว', cls: 'bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/60' }
    };
    const m = map[status] || { label: status || '-', cls: 'bg-slate-100 text-slate-700' };
    return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ' + m.cls + '">' + window.CRA_UI.escapeHtml(m.label) + '</span>';
  }

  function renderPriorityBadge(priority) {
    if (!priority || priority === 'ปกติ') return '';
    const cls = priority === 'ด่วนมาก'
      ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
      : 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300';
    return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ' + cls + '">' + window.CRA_UI.escapeHtml(priority) + '</span>';
  }

  function getSubtaskStatusLabel(status) {
    const map = {
      Pending: 'รอมอบหมาย',
      In_Progress: 'กำลังดำเนินการ',
      Completed: 'เสร็จสมบูรณ์'
    };
    return map[status] || status || 'รอมอบหมาย';
  }

  function getDeadlineUrgencyMeta(req) {
    if (!req || req.Status === 'Completed' || req.Status === 'Cancelled' || !req.Deadline) {
      return { isUrgent: false, isOverdue: false, diffDays: null, badgeHtml: '' };
    }
    const dStr = formatSheetsDate(req.Deadline);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      return { isUrgent: false, isOverdue: false, diffDays: null, badgeHtml: '' };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const parts = dStr.split('-');
    const due = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
    if (diffDays < 0) {
      return {
        isUrgent: true,
        isOverdue: true,
        diffDays: diffDays,
        badgeHtml: '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-600 text-white">เกินกำหนด ' + Math.abs(diffDays) + ' วัน</span>'
      };
    }
    if (diffDays <= 3) {
      const text = diffDays === 0 ? 'ครบกำหนดวันนี้' : ('เหลืออีก ' + diffDays + ' วัน');
      return {
        isUrgent: true,
        isOverdue: false,
        diffDays: diffDays,
        badgeHtml: '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border border-orange-200 dark:border-orange-800">' + text + '</span>'
      };
    }
    return { isUrgent: false, isOverdue: false, diffDays: diffDays, badgeHtml: '' };
  }

  function renderRequestsSummaryCards() {
    const el = document.getElementById('requests-summary-cards');
    if (!el) return;
    const list = getVisibleRequestsForRole();
    const active = list.filter(function (r) { return r.Status !== 'Cancelled'; });
    const pending = active.filter(function (r) { return r.Status === 'Pending_Review' || r.Status === 'Need_More_Info'; }).length;
    const inProg = active.filter(function (r) { return r.Status === 'In_Progress'; }).length;
    const done = active.filter(function (r) { return r.Status === 'Completed'; }).length;

    const cards = [
      { label: 'คำขอทั้งหมด', val: active.length, filter: 'ALL', color: 'text-blue-700 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/40' },
      { label: 'รอคัดกรอง / ขอข้อมูลเพิ่ม', val: pending, filter: 'Pending_Review', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/40' },
      { label: 'กำลังดำเนินการ', val: inProg, filter: 'In_Progress', color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40' },
      { label: 'ส่งมอบผลงานแล้ว', val: done, filter: 'Completed', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40' }
    ];

    el.innerHTML = cards.map(function (c) {
      return (
        '<button type="button" data-summary-filter="' + c.filter + '" class="bento-card bento-card-hover p-4 text-left space-y-1">' +
          '<div class="text-xs font-semibold text-slate-500 dark:text-slate-400">' + c.label + '</div>' +
          '<div class="text-2xl font-bold ' + c.color + '">' + c.val + '</div>' +
        '</button>'
      );
    }).join('');

    el.querySelectorAll('[data-summary-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sel = document.getElementById('filter-status');
        if (sel) {
          sel.value = btn.getAttribute('data-summary-filter');
          renderRequestsList();
        }
      });
    });
  }

  function renderRequestsList() {
    const container = document.getElementById('requests-list-container');
    if (!container) return;

    const q = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const statusF = document.getElementById('filter-status')?.value || 'ALL';
    const serviceF = document.getElementById('filter-service')?.value || 'ALL';
    const myTasksOnly = Boolean(document.getElementById('filter-my-tasks')?.checked);

    const visibleBase = getVisibleRequestsForRole();
    const cancelledCount = visibleBase.filter(function (r) { return r.Status === 'Cancelled'; }).length;

    const filtered = visibleBase.filter(function (r) {
      // โหมดปกติ (ALL) ซ่อนรายการที่ยกเลิกไว้ ไม่ให้ปนกับงานที่ใช้งานอยู่
      if (statusF === 'ALL' && r.Status === 'Cancelled') return false;
      if (statusF === 'URGENT_DUE') {
        if (!getDeadlineUrgencyMeta(r).isUrgent) return false;
      } else if (statusF !== 'ALL' && r.Status !== statusF) {
        return false;
      }
      if (serviceF !== 'ALL' && String(r.Services_List || '').indexOf(serviceF) === -1) return false;
      if (myTasksOnly && !isRequestAssignedToMe(r)) return false;
      if (q) {
        const hay = [r.Req_ID, r.Project_Name, r.Requester_Name, r.Requester_Dept, r.Services_List].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const cancelledShortcutHtml = (statusF === 'ALL' && cancelledCount > 0)
      ? '<div class="pt-1 flex justify-end">' +
          '<button type="button" id="btn-show-cancelled-list" class="px-3.5 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 transition">' +
            'มีคำขอที่ยกเลิกแล้ว ' + cancelledCount + ' รายการ • คลิกเพื่อดู' +
          '</button>' +
        '</div>'
      : '';

    if (!filtered.length) {
      container.innerHTML =
        '<div class="bento-card p-10 text-center space-y-2">' +
          '<div class="text-base font-bold text-slate-700 dark:text-slate-200">ไม่พบรายการคำขอรับบริการ</div>' +
          '<p class="text-xs text-slate-500">ลองเปลี่ยนตัวกรอง หรือกดปุ่ม "ยื่นคำขอใหม่" ด้านบน</p>' +
        '</div>' + cancelledShortcutHtml;
      document.getElementById('btn-show-cancelled-list')?.addEventListener('click', function () {
        const sel = document.getElementById('filter-status');
        if (sel) { sel.value = 'Cancelled'; renderRequestsList(); }
      });
      return;
    }

    container.innerHTML = filtered.map(function (r) {
      const subs = Array.isArray(r.Subtasks) ? r.Subtasks : [];
      const doneCount = subs.filter(function (s) { return s.status === 'Completed'; }).length;
      const pct = subs.length ? Math.round((doneCount / subs.length) * 100) : (r.Status === 'Completed' ? 100 : 0);
      const deadlineText = r.Deadline ? window.CRA_UI.formatThaiDate(formatSheetsDate(r.Deadline)) : '-';
      const isCancelled = r.Status === 'Cancelled';
      const urgency = getDeadlineUrgencyMeta(r);
      const cardTone = isCancelled
        ? 'bg-slate-50/85 dark:bg-slate-900/40 border-dashed border-slate-300 dark:border-slate-700 opacity-80'
        : 'bento-card-hover';
      const titleTone = isCancelled
        ? 'line-through text-slate-500 dark:text-slate-400'
        : 'text-slate-900 dark:text-white';

      return (
        '<div data-open-req="' + escapeAttr(r.Req_ID) + '" class="bento-card ' + cardTone + ' p-5 cursor-pointer space-y-3">' +
          '<div class="flex flex-wrap items-start justify-between gap-2">' +
            '<div class="space-y-1 min-w-0 flex-1">' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="px-2.5 py-0.5 rounded-lg ' + (isCancelled ? 'bg-slate-400 dark:bg-slate-700' : 'bg-slate-900 dark:bg-slate-800') + ' text-white text-xs font-bold">' + window.CRA_UI.escapeHtml(r.Req_ID) + '</span>' +
                renderStatusBadge(r.Status) +
                (isCancelled ? '' : renderPriorityBadge(r.Priority)) +
                (isCancelled ? '' : urgency.badgeHtml) +
              '</div>' +
              '<h3 class="text-base sm:text-lg font-bold leading-snug ' + titleTone + '">' + window.CRA_UI.escapeHtml(r.Project_Name) + '</h3>' +
            '</div>' +
            '<div class="text-right text-xs text-slate-500 shrink-0">' +
              '<div>กำหนดรับผลงาน</div>' +
              '<div class="font-bold text-slate-800 dark:text-slate-200">' + window.CRA_UI.escapeHtml(deadlineText) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<span class="font-semibold text-slate-700 dark:text-slate-300">' + window.CRA_UI.escapeHtml(r.Requester_Name || '-') + '</span>' +
              '<span>•</span>' +
              '<span>' + window.CRA_UI.escapeHtml(r.Services_List || '-') + '</span>' +
            '</div>' +
            '<div class="flex items-center gap-2 shrink-0">' +
              '<div class="w-24 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div class="h-full ' + (isCancelled ? 'bg-slate-400' : 'bg-blue-600') + ' rounded-full" style="width:' + pct + '%"></div></div>' +
              '<span class="font-semibold text-slate-700 dark:text-slate-300">' + doneCount + '/' + subs.length + '</span>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('') + cancelledShortcutHtml;

    container.querySelectorAll('[data-open-req]').forEach(function (card) {
      card.addEventListener('click', function () {
        openRequestDetailPage(card.getAttribute('data-open-req'));
      });
    });

    document.getElementById('btn-show-cancelled-list')?.addEventListener('click', function () {
      const sel = document.getElementById('filter-status');
      if (sel) { sel.value = 'Cancelled'; renderRequestsList(); }
    });
  }

  // ==========================================================================
  // 6. Request Detail Page (2-Column Split + Timeline Drawer + Survey Button)
  // ==========================================================================
  function renderServiceDetailsHtml(details, opts) {
    if (!details || typeof details !== 'object') return '';
    const hideCopy = Boolean(opts && opts.hideCopyBtn);
    const blocks = [];

    if (details.photo) {
      blocks.push(
        '<div class="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60 text-xs space-y-1">' +
          '<div class="font-bold text-blue-800 dark:text-blue-300">รายละเอียดงานถ่ายภาพนิ่ง</div>' +
          (details.photo.style ? '<div>รูปแบบ: ' + window.CRA_UI.escapeHtml(details.photo.style) + '</div>' : '') +
          (details.photo.focus ? '<div>จุดเน้น: ' + window.CRA_UI.escapeHtml(details.photo.focus) + '</div>' : '') +
        '</div>'
      );
    }
    if (details.video) {
      blocks.push(
        '<div class="p-3.5 rounded-xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/70 dark:border-orange-800/60 text-xs space-y-1">' +
          '<div class="font-bold text-orange-800 dark:text-orange-300">รายละเอียดงานวิดีโอและตัดต่อ</div>' +
          (details.video.format ? '<div>รูปแบบ: ' + window.CRA_UI.escapeHtml(details.video.format) + '</div>' : '') +
          (details.video.editOption ? '<div>การตัดต่อ: ' + window.CRA_UI.escapeHtml(details.video.editOption) + '</div>' : '') +
        '</div>'
      );
    }
    if (details.graphic && Array.isArray(details.graphic.items) && details.graphic.items.length) {
      const itemsHtml = details.graphic.items.map(function (it) {
        return '<li>' + window.CRA_UI.escapeHtml(it.channel + ' • ' + it.size + ' (' + (it.quantity || 1) + ' ชิ้น)') + '</li>';
      }).join('');
      blocks.push(
        '<div class="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-800/60 text-xs space-y-1">' +
          '<div class="font-bold text-purple-800 dark:text-purple-300">รายละเอียดงานผลิตสื่อกราฟิก</div>' +
          '<ul class="list-disc pl-4 space-y-0.5">' + itemsHtml + '</ul>' +
        '</div>'
      );
    }
    if (details.pr) {
      const ch = Array.isArray(details.pr.channels) ? details.pr.channels.join(', ') : '';
      blocks.push(
        '<div class="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 text-xs space-y-1.5">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="font-bold text-emerald-800 dark:text-emerald-300">รายละเอียดงานประชาสัมพันธ์</span>' +
            (!hideCopy && details.pr.copy ? '<button type="button" id="btn-copy-pr-caption" class="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">คัดลอก Caption</button>' : '') +
          '</div>' +
          (ch ? '<div>ช่องทาง: ' + window.CRA_UI.escapeHtml(ch) + '</div>' : '') +
          (details.pr.copy ? '<div class="whitespace-pre-line text-slate-700 dark:text-slate-200 pt-1">' + window.CRA_UI.escapeHtml(details.pr.copy) + '</div>' : '') +
        '</div>'
      );
    }

    return blocks.join('');
  }

  function openRequestDetailPage(reqId, keepPrevView) {
    const req = appState.requests.find(function (r) { return String(r.Req_ID) === String(reqId); });
    if (!req) {
      window.CRA_UI.showToast('ไม่พบข้อมูลคำขอรหัส ' + reqId, 'error');
      return;
    }

    appState.currentDetailReqId = req.Req_ID;
    if (!keepPrevView) switchView('request-detail');

    document.getElementById('detail-page-req-id').textContent = req.Req_ID;
    document.getElementById('detail-page-status-wrap').innerHTML = renderStatusBadge(req.Status);
    document.getElementById('detail-page-priority-wrap').innerHTML = renderPriorityBadge(req.Priority);
    document.getElementById('detail-page-project-name').textContent = req.Project_Name || '-';

    // Action Buttons
    const timeline = Array.isArray(req.Timeline) ? req.Timeline : [];
    const actionsEl = document.getElementById('detail-page-actions');
    const btns = [];

    btns.push('<button type="button" id="detail-btn-timeline" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700">ประวัติ (' + timeline.length + ')</button>');

    if (isManagerOrAdmin() && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      btns.push('<button type="button" id="detail-btn-assign" class="btn-cra-primary px-3.5 py-2 text-xs">อนุมัติ / มอบหมายงาน</button>');
      btns.push('<button type="button" id="detail-btn-more-info" class="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold">ขอข้อมูลเพิ่ม</button>');
    }
    if (canManageRequest() && (req.Status === 'In_Progress' || (isManagerOrAdmin() && req.Status === 'Pending_Review'))) {
      btns.push('<button type="button" id="detail-btn-deliver" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">ส่งมอบผลงาน</button>');
    }
    if (getRole() === 'user' && req.Status === 'Need_More_Info') {
      btns.push('<button type="button" id="detail-btn-resubmit" class="btn-cra-primary px-3.5 py-2 text-xs">ตอบกลับข้อมูลเพิ่มเติม</button>');
    }
    if ((isManagerOrAdmin() || (getRole() === 'user' && req.Status === 'Pending_Review')) && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      btns.push('<button type="button" id="detail-btn-cancel" class="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-rose-600 hover:bg-rose-50">ยกเลิกคำขอ</button>');
    }
    actionsEl.innerHTML = btns.join('');

    // Left Column: Requester Info + Specs + Objective
    const evDate = formatSheetsDate(req.Event_Date);
    const evStart = formatSheetsTime(req.Start_Time);
    const evEnd = formatSheetsTime(req.End_Time);
    const evTimeStr = (evStart && evEnd) ? ' (' + evStart + ' - ' + evEnd + ' น.)' : (evStart ? ' (' + evStart + ' น.)' : '');
    const scheduleBlock = (evDate || req.Location)
      ? '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-0.5">' +
          '<div class="text-slate-400 font-semibold">วันเวลาและสถานที่</div>' +
          '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml((evDate ? window.CRA_UI.formatThaiDate(evDate) : '-') + evTimeStr) + '</div>' +
          '<div class="text-slate-600 dark:text-slate-300">' + window.CRA_UI.escapeHtml(req.Location || '-') + '</div>' +
        '</div>'
      : '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-0.5">' +
          '<div class="text-slate-400 font-semibold">กำหนดรับผลงาน</div>' +
          '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Deadline ? window.CRA_UI.formatThaiDate(formatSheetsDate(req.Deadline)) : '-') + '</div>' +
          '<div class="text-slate-500">งานออนไลน์ / ไม่ลงพื้นที่</div>' +
        '</div>';

    const leftHtml =
      '<div class="lg:col-span-7 space-y-4">' +
        (function () {
          if (req.Status !== 'Cancelled') return '';
          const cInfo = (req.Service_Details && req.Service_Details._cancelInfo) || null;
          const fallbackTl = timeline.slice().reverse().find(function (t) { return String(t.action || '').indexOf('ยกเลิก') > -1; });
          const cReason = (cInfo && cInfo.reason) || (fallbackTl && fallbackTl.note) || 'ไม่ระบุสาเหตุ';
          const cBy = (cInfo && cInfo.by) || (fallbackTl && fallbackTl.by) || '-';
          const cAt = (cInfo && cInfo.at) || (fallbackTl && fallbackTl.at) || '';
          return (
            '<div class="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 space-y-1">' +
              '<div class="font-bold text-rose-700 dark:text-rose-300">คำขอนี้ถูกยกเลิกแล้ว</div>' +
              '<div><strong>สาเหตุการยกเลิก:</strong> ' + window.CRA_UI.escapeHtml(cReason) + '</div>' +
              '<div class="text-[11px] opacity-80">ดำเนินการโดย ' + window.CRA_UI.escapeHtml(cBy) + (cAt ? ' • ' + window.CRA_UI.formatThaiDate(cAt) : '') + '</div>' +
            '</div>'
          );
        })() +
        '<div class="flex items-center justify-between"><h3 class="text-sm font-bold text-slate-900 dark:text-white">1. ข้อมูลที่ผู้ขอรับบริการส่งมา</h3><span class="text-xs text-slate-400">ต้นฉบับจากฟอร์ม</span></div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
          '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-0.5">' +
            '<div class="text-slate-400 font-semibold">ผู้ขอรับบริการ</div>' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Requester_Name || '-') + '</div>' +
            '<div class="text-slate-500 truncate">' + window.CRA_UI.escapeHtml((req.Requester_Dept || '-') + (req.Requester_Email ? ' • ' + req.Requester_Email : '')) + '</div>' +
          '</div>' +
          scheduleBlock +
        '</div>' +
        renderServiceDetailsHtml(req.Service_Details) +
        '<div class="space-y-1">' +
          '<div class="text-xs font-semibold text-slate-400">วัตถุประสงค์ / รายละเอียด</div>' +
          '<div class="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</div>' +
        '</div>' +
        (req.Reference_Link
          ? '<div class="text-xs space-y-1"><div class="font-semibold text-slate-400">ลิงก์ไฟล์ประกอบ</div><a href="' + escapeAttr(req.Reference_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Reference_Link) + '</a></div>'
          : '') +
        (req.Service_Details && req.Service_Details._moreInfoNote
          ? '<div class="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200"><strong>หมายเหตุขอข้อมูลเพิ่มเติม:</strong> ' + window.CRA_UI.escapeHtml(req.Service_Details._moreInfoNote) + '</div>'
          : '') +
        (req.Supervisor_Note
          ? '<div class="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200"><strong>คำสั่งการ / หมายเหตุหัวหน้างาน (ถึงทีมงาน):</strong> ' + window.CRA_UI.escapeHtml(req.Supervisor_Note) + '</div>'
          : '') +
      '</div>';

    // Right Column: Subtasks + Deliverable + Survey Button
    const subs = Array.isArray(req.Subtasks) ? req.Subtasks : [];
    const doneCount = subs.filter(function (s) { return s.status === 'Completed'; }).length;
    const pct = subs.length ? Math.round((doneCount / subs.length) * 100) : (req.Status === 'Completed' ? 100 : 0);

    const subtasksHtml = subs.map(function (sub) {
      const names = (sub.assignees || []).map(function (a) { return a.name || a.email; }).join(', ') || 'ยังไม่มอบหมาย';
      // สงวนสิทธิ์เปลี่ยนสถานะงานย่อยให้เฉพาะเจ้าหน้าที่ผู้รับผิดชอบ (Staff) และ Admin เท่านั้น (หัวหน้างานดูสถานะอย่างเดียว)
      const canEditSub = (isAdmin() || isSubtaskAssignedToMe(sub)) && req.Status !== 'Completed' && req.Status !== 'Cancelled';
      const subBadgeTone = sub.status === 'Completed'
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
        : (sub.status === 'In_Progress'
            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300');
      const control = canEditSub
        ? '<select data-sub-status="' + escapeAttr(sub.id) + '" class="cra-input !py-1.5 !text-xs mt-2">' +
            ['Pending', 'In_Progress', 'Completed'].map(function (st) {
              return '<option value="' + st + '"' + (sub.status === st ? ' selected' : '') + '>' + getSubtaskStatusLabel(st) + '</option>';
            }).join('') +
          '</select>'
        : '<div class="mt-2 inline-flex px-3 py-1 rounded-lg text-xs font-semibold ' + subBadgeTone + '">' + window.CRA_UI.escapeHtml(getSubtaskStatusLabel(sub.status)) + '</div>';

      return (
        '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">' +
          '<div class="text-xs font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(sub.title || sub.service) + '</div>' +
          '<div class="text-[11px] text-slate-500 mt-0.5">ผู้รับผิดชอบ: ' + window.CRA_UI.escapeHtml(names) + '</div>' +
          control +
        '</div>'
      );
    }).join('');

    const deliverableHtml = req.Deliverable_Link
      ? '<div class="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">' +
          '<div class="font-bold text-emerald-800 dark:text-emerald-300">ลิงก์ส่งมอบผลงาน</div>' +
          '<a href="' + escapeAttr(req.Deliverable_Link) + '" target="_blank" rel="noopener noreferrer" class="block text-emerald-700 dark:text-emerald-300 underline break-all font-medium">' + window.CRA_UI.escapeHtml(req.Deliverable_Link) + '</a>' +
          (req.Deliverable_Note ? '<div class="text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed pt-1">' + window.CRA_UI.escapeHtml(req.Deliverable_Note) + '</div>' : '') +
        '</div>'
      : '';

    const myId = String((appState.user && appState.user.User_ID) || '').trim();
    const myEmail = String((appState.user && appState.user.Email) || '').trim().toLowerCase();
    const isRequesterOfThisReq =
      (myId && String(req.Requester_ID || '').trim() === myId) ||
      (myEmail && String(req.Requester_Email || '').trim().toLowerCase() === myEmail);
    const canTakeSurvey = isRequesterOfThisReq && !isRequestAssignedToMe(req);

    const surveyCtaHtml = (req.Status === 'Completed' && req.Survey_Token)
      ? (canTakeSurvey
          ? (req.Survey_Done
              ? '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">' +
                  '<span class="text-emerald-600 font-bold">✓</span> ท่านได้ทำแบบประเมินความพึงพอใจสำหรับคำขอนี้เรียบร้อยแล้ว' +
                '</div>'
              : '<div class="p-4 rounded-2xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/70 space-y-2.5">' +
                  '<div class="text-xs font-bold text-blue-900 dark:text-blue-200">ร่วมประเมินความพึงพอใจการให้บริการ (PDPA)</div>' +
                  '<p class="text-[11px] text-blue-800/80 dark:text-blue-300/80">แบบประเมินไม่ระบุตัวตน เพื่อนำไปพัฒนาคุณภาพบริการและทีมงาน</p>' +
                  '<a href="survey.html?token=' + encodeURIComponent(req.Survey_Token) + '" class="btn-cra-primary w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5">★ ประเมินความพึงพอใจ</a>' +
                '</div>')
          : '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">' +
              (req.Survey_Done
                ? '<span class="text-emerald-600 font-bold">✓</span> ผู้รับบริการทำแบบประเมินความพึงพอใจเรียบร้อยแล้ว'
                : '<span class="text-amber-500 font-bold">•</span> รอผู้รับบริการทำแบบประเมินความพึงพอใจ') +
            '</div>')
      : '';

    const rightHtml =
      '<div class="lg:col-span-5 lg:pl-6 space-y-4">' +
        '<div class="flex items-center justify-between"><h3 class="text-sm font-bold text-slate-900 dark:text-white">2. สิ่งที่ต้องทำ</h3><span class="text-xs text-slate-400">' + doneCount + '/' + subs.length + ' เสร็จแล้ว</span></div>' +
        '<div class="space-y-1.5">' +
          '<div class="flex justify-between text-xs"><span class="text-slate-500">ความคืบหน้างานย่อย</span><span class="font-bold text-blue-700 dark:text-blue-400">' + pct + '%</span></div>' +
          '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500" style="width:' + pct + '%"></div></div>' +
        '</div>' +
        '<div class="space-y-2.5">' + (subtasksHtml || '<p class="text-xs text-slate-400">ยังไม่มีงานย่อย</p>') + '</div>' +
        deliverableHtml +
        surveyCtaHtml +
      '</div>';

    document.getElementById('detail-page-body').innerHTML = leftHtml + rightHtml;

    // Populate Timeline Drawer
    const tlBody = document.getElementById('detail-timeline-drawer-body');
    if (tlBody) {
      tlBody.innerHTML = timeline.slice().reverse().map(function (t) {
        return (
          '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1">' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(t.action || '-') + '</div>' +
            (t.note ? '<div class="text-slate-600 dark:text-slate-300">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
            '<div class="text-[11px] text-slate-400">' + window.CRA_UI.escapeHtml((t.by || '-') + ' • ' + window.CRA_UI.formatThaiDate(t.at)) + '</div>' +
          '</div>'
        );
      }).join('') || '<p class="text-xs text-slate-400">ยังไม่มีประวัติ</p>';
    }

    // Bind detail events
    document.getElementById('detail-btn-timeline')?.addEventListener('click', function () {
      document.getElementById('detail-timeline-drawer')?.classList.remove('hidden');
    });
    document.getElementById('detail-btn-assign')?.addEventListener('click', function () { openAssignModal(req); });
    document.getElementById('detail-btn-more-info')?.addEventListener('click', function () { openMoreInfoModal(req); });
    document.getElementById('detail-btn-deliver')?.addEventListener('click', function () { openDeliverModal(req); });
    document.getElementById('detail-btn-resubmit')?.addEventListener('click', function () { openResubmitModal(req); });
    document.getElementById('detail-btn-cancel')?.addEventListener('click', function () { openCancelModal(req); });
    document.getElementById('btn-copy-pr-caption')?.addEventListener('click', function () {
      window.CRA_UI.copyToClipboard(req.Service_Details?.pr?.copy || '', 'คัดลอกข้อความประชาสัมพันธ์แล้ว');
    });

    document.querySelectorAll('[data-sub-status]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        const subId = sel.getAttribute('data-sub-status');
        const res = await window.CRA_API.updateSubtaskStatus(req.Req_ID, subId, sel.value, '');
        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'อัปเดตสถานะไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast('อัปเดตสถานะงานย่อยแล้ว', 'success');
        await reloadAll();
      });
    });

    refreshIcons();
  }

  // ==========================================================================
  // 7. Action Modals (Assign, More Info, Deliver, Resubmit, Cancel)
  // ==========================================================================
  function openAssignModal(req) {
    document.getElementById('assign-req-id').value = req.Req_ID;
    // แสดงคำสั่งการเดิมเฉพาะเมื่อเคยมอบหมายงานแล้วเท่านั้น (ไม่ดึงหมายเหตุขอข้อมูลเพิ่มเติมมาปน)
    document.getElementById('assign-supervisor-note').value = (req.Status === 'In_Progress' && req.Supervisor_Note) ? req.Supervisor_Note : '';
    appState.assignSubtasksDraft = JSON.parse(JSON.stringify(req.Subtasks || []));
    renderAssignSubtasksRows();
    document.getElementById('assign-modal')?.classList.remove('hidden');
  }

  function renderAssignSubtasksRows() {
    const listEl = document.getElementById('assign-subtasks-list');
    if (!listEl) return;

    listEl.innerHTML = appState.assignSubtasksDraft.map(function (sub, idx) {
      const selectedIds = (sub.assignees || []).map(function (a) { return String(a.userId); });
      const staffChecks = appState.staffList.map(function (st) {
        const checked = selectedIds.indexOf(String(st.User_ID)) > -1;
        return (
          '<label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs cursor-pointer">' +
            '<input type="checkbox" data-sub-idx="' + idx + '" data-staff-id="' + escapeAttr(st.User_ID) + '" ' + (checked ? 'checked' : '') + ' class="rounded text-blue-700" />' +
            '<span>' + window.CRA_UI.escapeHtml(st.FirstName + ' ' + st.LastName) + '</span>' +
          '</label>'
        );
      }).join('');

      return (
        '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">' +
          '<div class="flex items-center gap-2">' +
            '<input type="text" data-sub-title="' + idx + '" value="' + escapeAttr(sub.title || sub.service || '') + '" class="cra-input !py-1.5 !text-xs flex-1" />' +
            '<button type="button" data-sub-remove="' + idx + '" class="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold">ลบ</button>' +
          '</div>' +
          '<div class="flex flex-wrap gap-1.5">' + (staffChecks || '<span class="text-xs text-slate-400">ยังไม่มีรายชื่อเจ้าหน้าที่</span>') + '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-sub-title]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        const i = Number(inp.getAttribute('data-sub-title'));
        appState.assignSubtasksDraft[i].title = inp.value;
      });
    });

    listEl.querySelectorAll('[data-sub-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.assignSubtasksDraft.splice(Number(btn.getAttribute('data-sub-remove')), 1);
        renderAssignSubtasksRows();
      });
    });

    listEl.querySelectorAll('input[data-staff-id]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        const i = Number(cb.getAttribute('data-sub-idx'));
        const sid = cb.getAttribute('data-staff-id');
        const staff = appState.staffList.find(function (s) { return String(s.User_ID) === String(sid); });
        if (!staff) return;
        const arr = appState.assignSubtasksDraft[i].assignees || [];
        if (cb.checked) {
          if (!arr.some(function (a) { return String(a.userId) === String(sid); })) {
            arr.push({ userId: staff.User_ID, name: staff.FirstName + ' ' + staff.LastName, email: staff.Email });
          }
        } else {
          appState.assignSubtasksDraft[i].assignees = arr.filter(function (a) { return String(a.userId) !== String(sid); });
        }
      });
    });
  }

  function openMoreInfoModal(req) {
    document.getElementById('more-info-req-id').value = req.Req_ID;
    document.getElementById('more-info-note').value = '';
    document.getElementById('more-info-modal')?.classList.remove('hidden');
  }

  function openDeliverModal(req) {
    document.getElementById('deliver-req-id').value = req.Req_ID;
    document.getElementById('deliver-link').value = req.Deliverable_Link || '';
    document.getElementById('deliver-note').value = req.Deliverable_Note || '';
    document.getElementById('deliver-modal')?.classList.remove('hidden');
  }

  function openResubmitModal(req) {
    document.getElementById('resubmit-req-id').value = req.Req_ID;
    const moreInfoNote = (req.Service_Details && req.Service_Details._moreInfoNote) || req.Supervisor_Note || '-';
    document.getElementById('resubmit-sup-note-box').textContent = 'หมายเหตุหัวหน้างาน: ' + moreInfoNote;
    document.getElementById('resubmit-objective').value = req.Objective || '';
    document.getElementById('resubmit-location').value = req.Location || '';
    document.getElementById('resubmit-ref-link').value = req.Reference_Link || '';
    document.getElementById('resubmit-reply-note').value = '';
    document.getElementById('resubmit-modal')?.classList.remove('hidden');
  }

  function openCancelModal(req) {
    document.getElementById('cancel-req-id').value = req.Req_ID;
    const labelEl = document.getElementById('cancel-modal-req-label');
    if (labelEl) labelEl.textContent = req.Req_ID + ' • ' + (req.Project_Name || '-');
    const reasonEl = document.getElementById('cancel-req-reason');
    if (reasonEl) reasonEl.value = '';
    document.getElementById('cancel-request-modal')?.classList.remove('hidden');
    if (reasonEl) reasonEl.focus();
  }

  // ==========================================================================
  // 8. New Request Wizard (Service Selector Cards)
  // ==========================================================================
  const SERVICE_CARDS_META = [
    { name: 'บริการถ่ายภาพนิ่ง', desc: 'พิธีการ กิจกรรม และภาพบุคคล', icon: 'camera', color: 'from-blue-600 to-blue-700' },
    { name: 'บริการถ่ายวิดีโอและตัดต่อ', desc: 'คลิปสั้น บันทึกเต็ม สตูดิโอ Live', icon: 'video', color: 'from-orange-500 to-orange-600' },
    { name: 'บริการผลิตสื่อกราฟิก', desc: 'โปสเตอร์ โซเชียล สไลด์ แบนเนอร์', icon: 'palette', color: 'from-purple-600 to-indigo-600' },
    { name: 'บริการเผยแพร่ข่าวประชาสัมพันธ์', desc: 'Facebook, IG, LINE OA, Intranet', icon: 'megaphone', color: 'from-emerald-500 to-teal-600' }
  ];

  function initWizardServiceCards() {
    const grid = document.getElementById('service-selector-grid');
    if (!grid) return;

    grid.innerHTML = SERVICE_CARDS_META.map(function (svc) {
      return (
        '<button type="button" data-service-card="' + escapeAttr(svc.name) + '" class="service-select-card relative p-5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-left space-y-3">' +
          '<span class="svc-check-badge absolute top-3 right-3 w-6 h-6 rounded-full bg-blue-700 text-white flex items-center justify-center text-xs font-bold">✓</span>' +
          '<div class="w-11 h-11 rounded-xl bg-gradient-to-br ' + svc.color + ' text-white flex items-center justify-center"><i data-lucide="' + svc.icon + '" class="w-5 h-5"></i></div>' +
          '<div>' +
            '<div class="font-bold text-sm text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(svc.name) + '</div>' +
            '<div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">' + window.CRA_UI.escapeHtml(svc.desc) + '</div>' +
          '</div>' +
        '</button>'
      );
    }).join('');

    grid.querySelectorAll('[data-service-card]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const name = btn.getAttribute('data-service-card');
        const idx = appState.selectedServices.indexOf(name);
        if (idx > -1) appState.selectedServices.splice(idx, 1);
        else appState.selectedServices.push(name);
        syncServiceCardsUi();
      });
    });

    syncServiceCardsUi();
  }

  function syncServiceCardsUi() {
    document.querySelectorAll('[data-service-card]').forEach(function (btn) {
      const name = btn.getAttribute('data-service-card');
      btn.classList.toggle('selected', appState.selectedServices.indexOf(name) > -1);
    });

    const countText = document.getElementById('wizard-selected-count-text');
    const badgesWrap = document.getElementById('wizard-selected-badges');
    if (countText) {
      countText.textContent = appState.selectedServices.length
        ? 'เลือกแล้ว ' + appState.selectedServices.length + ' บริการ'
        : 'ยังไม่ได้เลือกบริการ กรุณาคลิกเลือกอย่างน้อย 1 ด้าน';
    }
    if (badgesWrap) {
      badgesWrap.innerHTML = appState.selectedServices.map(function (s) {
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
      ['photo', 'video', 'graphic', 'pr'].forEach(function (k) {
        document.getElementById('fields-' + k)?.classList.add('hidden');
      });
      return;
    }

    // แสดงป้ายสรุปบริการที่เลือก (กดเพื่อเลื่อนไปยังกล่องขอบเขตงานของบริการนั้นได้ทันที)
    tabsEl.innerHTML =
      '<span class="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">กรอกขอบเขตงานบริการครบทั้ง ' + appState.selectedServices.length + ' บริการด้านล่าง:</span>' +
      appState.selectedServices.map(function (svc, idx) {
        const key = getServiceKeyByName(svc);
        return '<button type="button" data-jump-svc-field="' + escapeAttr(key) + '" class="svc-tab-btn active !py-1.5 !px-3 !text-xs">' + (idx + 1) + '. ' + window.CRA_UI.escapeHtml(svc) + '</button>';
      }).join('');

    tabsEl.querySelectorAll('[data-jump-svc-field]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.getAttribute('data-jump-svc-field');
        document.getElementById('fields-' + key)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });

    // กางกล่องกรอกสเปกของทุกบริการที่เลือกพร้อมกัน เพื่อไม่ให้ผู้ขอเผลอกดข้ามบริการที่ 2
    const selectedKeys = appState.selectedServices.map(getServiceKeyByName).filter(Boolean);
    const fieldsWrap = document.getElementById('fields-photo')?.parentElement;
    if (fieldsWrap) fieldsWrap.classList.add('space-y-5');

    ['photo', 'video', 'graphic', 'pr'].forEach(function (k) {
      const el = document.getElementById('fields-' + k);
      if (el) el.classList.toggle('hidden', selectedKeys.indexOf(k) === -1);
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
    const evDate = document.getElementById('req-event-date')?.value || '';
    const startTime = document.getElementById('req-start-time')?.value || '';
    const endTime = document.getElementById('req-end-time')?.value || '';
    const location = document.getElementById('req-location')?.value.trim() || '';
    const refLink = document.getElementById('req-reference-link')?.value.trim() || '';

    const hasOnsite = appState.selectedServices.some(function (s) {
      return s.indexOf('ถ่ายภาพนิ่ง') > -1 || s.indexOf('วิดีโอ') > -1;
    });
    const evTimeStr = (startTime && endTime) ? ' (' + startTime + ' - ' + endTime + ' น.)' : (startTime ? ' (' + startTime + ' น.)' : '');
    const details = collectServiceDetails();
    const specsHtml = renderServiceDetailsHtml(details, { hideCopyBtn: true });

    el.innerHTML =
      '<div class="bento-card p-5 space-y-4 text-sm">' +
        '<div class="space-y-1.5">' +
          '<div class="flex items-center justify-between"><span class="font-bold text-slate-900 dark:text-white">1. บริการที่เลือก</span><button type="button" data-jump-step="1" class="text-blue-700 dark:text-blue-400 text-xs font-semibold underline">แก้ไข</button></div>' +
          '<div class="flex flex-wrap gap-1.5">' +
            appState.selectedServices.map(function (s) {
              return '<span class="px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-semibold">' + window.CRA_UI.escapeHtml(s) + '</span>';
            }).join('') +
          '</div>' +
        '</div>' +

        '<div class="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">' +
          '<div class="flex items-center justify-between"><span class="font-bold text-slate-900 dark:text-white">2. ข้อมูลโครงการ / กำหนดส่ง</span><button type="button" data-jump-step="2" class="text-blue-700 dark:text-blue-400 text-xs font-semibold underline">แก้ไข</button></div>' +
          '<div class="font-semibold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(name) + ' <span class="text-xs font-normal text-slate-500">(' + window.CRA_UI.escapeHtml(priority) + ')</span></div>' +
          '<div class="text-xs text-slate-500">กำหนดรับผลงาน: <strong class="text-slate-700 dark:text-slate-200">' + window.CRA_UI.formatThaiDate(deadline) + '</strong></div>' +
          (hasOnsite && (evDate || location)
            ? '<div class="text-xs text-slate-500">วันเวลาและสถานที่: <strong class="text-slate-700 dark:text-slate-200">' + window.CRA_UI.escapeHtml((evDate ? window.CRA_UI.formatThaiDate(evDate) : '-') + evTimeStr) + '</strong>' + (location ? ' • ' + window.CRA_UI.escapeHtml(location) : '') + '</div>'
            : '') +
          '<div class="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed pt-1">' + window.CRA_UI.escapeHtml(obj) + '</div>' +
          (refLink
            ? '<div class="text-xs text-slate-500 pt-1">ลิงก์ไฟล์ประกอบ: <a href="' + escapeAttr(refLink) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(refLink) + '</a></div>'
            : '') +
        '</div>' +

        '<div class="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">' +
          '<div class="flex items-center justify-between"><span class="font-bold text-slate-900 dark:text-white">3. ขอบเขตงานบริการ</span><button type="button" data-jump-step="3" class="text-blue-700 dark:text-blue-400 text-xs font-semibold underline">แก้ไข</button></div>' +
          '<div class="space-y-2.5">' + (specsHtml || '<div class="text-xs text-slate-400">ไม่ได้ระบุขอบเขตงานบริการเพิ่มเติม</div>') + '</div>' +
        '</div>' +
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

    // ปุ่มยื่นคำขอใหม่, ปุ่มออกจากระบบ, ปุ่มกลับจากหน้ารายละเอียด และปุ่มปิดลิ้นชักประวัติ
    document.getElementById('btn-quick-new-req')?.addEventListener('click', function () {
      switchView('new-request');
    });
    document.getElementById('btn-logout')?.addEventListener('click', function () {
      window.CRA_API.clearSession();
      window.location.href = 'index.html';
    });
    document.getElementById('btn-back-from-detail')?.addEventListener('click', function () {
      switchView(appState.previousView || 'requests');
    });
    document.getElementById('btn-close-timeline-drawer')?.addEventListener('click', function () {
      document.getElementById('detail-timeline-drawer')?.classList.add('hidden');
    });
    document.getElementById('detail-timeline-drawer')?.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'detail-timeline-drawer') {
        e.target.classList.add('hidden');
      }
    });

    // เปิด/ปิด Dropdown กระดิ่งแจ้งเตือนในหน้าเว็บ
    document.getElementById('btn-inapp-notif')?.addEventListener('click', function (e) {
      e.stopPropagation();
      document.getElementById('inapp-notif-dropdown')?.classList.toggle('hidden');
    });
    document.addEventListener('click', function (e) {
      const wrap = document.getElementById('inapp-notif-wrap');
      const dd = document.getElementById('inapp-notif-dropdown');
      if (wrap && dd && !wrap.contains(e.target)) {
        dd.classList.add('hidden');
      }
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
      const evDateVal = document.getElementById('req-event-date')?.value || '';
      const res = await window.CRA_API.createRequest({
        services: appState.selectedServices.slice(),
        projectName: document.getElementById('req-project-name')?.value.trim(),
        priority: document.getElementById('req-priority')?.value || 'ปกติ',
        objective: document.getElementById('req-objective')?.value.trim(),
        eventDate: evDateVal,
        startTime: evDateVal ? (document.getElementById('req-start-time')?.value || '09:00') : '',
        endTime: evDateVal ? (document.getElementById('req-end-time')?.value || '12:00') : '',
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

    // Cancel Request with Required Reason
    document.getElementById('cancel-request-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const reqId = document.getElementById('cancel-req-id').value;
      const reason = document.getElementById('cancel-req-reason').value.trim();
      if (!reason) {
        window.CRA_UI.showToast('กรุณาระบุสาเหตุการยกเลิกคำขอ', 'warning');
        return;
      }
      const btn = document.getElementById('btn-confirm-cancel-req');
      if (btn) btn.disabled = true;
      const res = await window.CRA_API.cancelRequest(reqId, reason);
      if (btn) btn.disabled = false;
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'ยกเลิกไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message || 'ยกเลิกคำขอเรียบร้อยแล้ว', 'info');
      closeModal('cancel-request-modal');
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
    renderRequestsList: renderRequestsList,
    getState: function () { return appState; }
  };
})(window);
