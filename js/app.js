/**
 * ============================================================================
 * CRA EdTech — ลอจิกหลักหน้า Workspace (app.js v2608)
 * งานเทคโนโลยีการศึกษา ราชวิทยาลัยจุฬาภรณ์ (ปีงบประมาณ พ.ศ. 2570)
 * ============================================================================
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
    videoFormatSpecs: {},
    eventSchedules: [],
    busySlots: [],
    holidays: [],
    totalStaffCount: 0,
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(),
    assignSubtasksDraft: [],
    assignTargetReq: null,
    systemSurvey: {
      active: false,
      phase: 'Launch-2570',
      hasRated: false,
      loaded: false,
      overallScore: 0,
      coreScores: {},
      roleScores: {},
      selectedTags: []
    }
  };

  // ==========================================================================
  // 1. Core Utilities, Role Helpers & Date Pickers
  // ==========================================================================
  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function getRole() {
    return (appState.user && appState.user.System_Role) || 'user';
  }

  function isAdmin() { return getRole() === 'admin'; }
  function isSupervisor() { return getRole() === 'supervisor'; }
  function isManagerOrAdmin() { return isAdmin() || isSupervisor(); }
  function isStaff() { return getRole() === 'staff'; }
  function canManageRequest() { return isAdmin() || isSupervisor() || isStaff(); }

  function isSubtaskAssignedToMe(sub) {
    if (!appState.user || !sub) return false;
    const myId = String(appState.user.User_ID || '').trim();
    const myEmail = String(appState.user.Email || '').trim().toLowerCase();
    return (sub.assignees || []).some(function (a) {
      return (a.userId && myId && String(a.userId) === myId) ||
        (a.email && myEmail && String(a.email).trim().toLowerCase() === myEmail);
    });
  }

  function isRequestAssignedToMe(req) {
    return Boolean(req && Array.isArray(req.Subtasks) && req.Subtasks.some(isSubtaskAssignedToMe));
  }

  function getVisibleRequestsForRole() {
    const all = Array.isArray(appState.requests) ? appState.requests : [];
    const role = getRole();
    if (role === 'admin' || role === 'supervisor') return all;
    if (role === 'staff') {
      return all.filter(isRequestAssignedToMe);
    }
    const myId = String((appState.user && appState.user.User_ID) || '').trim();
    const myEmail = String((appState.user && appState.user.Email) || '').trim().toLowerCase();
    return all.filter(function (r) {
      return (myId && String(r.Requester_ID || '').trim() === myId) ||
        (myEmail && String(r.Requester_Email || '').trim().toLowerCase() === myEmail);
    });
  }

  function isStudioOnlyRequest(req) {
    if (!req) return false;
    const arr = String(req.Services_List || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    return arr.length > 0 && arr.every(function (s) { return s.indexOf('สตูดิโอ') > -1; });
  }

  function escapeAttr(val) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function formatSheetsDate(val) {
    if (!val) return '';
    if (val instanceof Date && !isNaN(val.getTime())) {
      return val.getFullYear() + '-' + String(val.getMonth() + 1).padStart(2, '0') + '-' + String(val.getDate()).padStart(2, '0');
    }
    const s = String(val).trim();
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) {
      let yr = Number(dmy[3]);
      if (yr > 2400) yr -= 543;
      return yr + '-' + String(dmy[2]).padStart(2, '0') + '-' + String(dmy[1]).padStart(2, '0');
    }
    return '';
  }

  function formatSheetsTime(val, fallback) {
    if (val === null || val === undefined || val === '') return fallback || '';
    const s = String(val).trim().replace(/^'/, '');
    const m = s.match(/(\d{1,2}):(\d{2})/);
    if (m) return String(m[1]).padStart(2, '0') + ':' + m[2];
    return fallback || '';
  }

  function formatDateDMY(val) {
    const iso = formatSheetsDate(val);
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return val ? String(val) : '-';
    const p = iso.split('-');
    return p[2] + '/' + p[1] + '/' + (Number(p[0]) + 543);
  }

  function setDateInputValue(id, val) {
    const el = document.getElementById(id);
    if (!el) return;
    const iso = formatSheetsDate(val);
    if (el._flatpickr) {
      if (iso) el._flatpickr.setDate(iso, true);
      else el._flatpickr.clear();
    } else {
      el.value = iso || '';
    }
  }

  function getThaiFlatpickrLocale() {
    if (window.flatpickr && window.flatpickr.l10ns && window.flatpickr.l10ns.th) {
      // กำหนดให้ปฏิทินเริ่มวันอาทิตย์ (0) และจบวันเสาร์ (6) ตรงกันทุกจุดในระบบ
      window.flatpickr.l10ns.th.firstDayOfWeek = 0;
      return Object.assign({}, window.flatpickr.l10ns.th, { firstDayOfWeek: 0 });
    }
    return { firstDayOfWeek: 0 };
  }

  function initDatePickers() {
    if (typeof window.flatpickr !== 'function') return;
    const thLocale = getThaiFlatpickrLocale();
    document.querySelectorAll('.cra-date-picker').forEach(function (inp) {
      if (inp._flatpickr) return;
      window.flatpickr(inp, {
        locale: thLocale,
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        altInputClass: inp.className.replace('cra-date-picker', '').trim(),
        allowInput: false,
        disableMobile: true
      });
    });
  }

  // ==========================================================================
  // 2. Theme Toggle & Custom Popovers (Select Dropdown + Time Picker)
  // ==========================================================================
  let activeCustomPopover = null;
  let activePopoverAnchor = null;

  function closeCustomPopover() {
    if (activeCustomPopover) {
      activeCustomPopover.remove();
      activeCustomPopover = null;
    }
    activePopoverAnchor = null;
  }
  function positionPopoverNear(popover, anchor, minWidth, maxWidth) {
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let width = Math.max(rect.width, minWidth || 180);
    if (maxWidth) width = Math.min(width, maxWidth);
    const clampedWidth = Math.min(width, vw - 16);

    popover.style.width = clampedWidth + 'px';
    popover.style.left = Math.max(8, Math.min(rect.left, vw - clampedWidth - 8)) + 'px';

    const popHeight = popover.offsetHeight || 240;
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;

    if (spaceBelow >= popHeight || spaceBelow >= spaceAbove) {
      popover.style.top = Math.min(vh - popHeight - 8, rect.bottom + 6) + 'px';
    } else {
      popover.style.top = Math.max(8, rect.top - popHeight - 6) + 'px';
    }
  }

  function openCustomSelectPopover(selectEl) {
    if (!selectEl || selectEl.disabled) return;
    if (activePopoverAnchor === selectEl && activeCustomPopover) {
      closeCustomPopover();
      return;
    }
    closeCustomPopover();

    const pop = document.createElement('div');
    pop.className = 'cra-custom-popover p-1.5 max-h-72 overflow-y-auto';
    pop.setAttribute('role', 'listbox');

    const buildOptionBtn = function (opt) {
      const isSelected = opt.value === selectEl.value;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cra-select-option' + (isSelected ? ' selected' : '');
      btn.disabled = Boolean(opt.disabled);
      btn.innerHTML =
        '<span class="truncate">' + window.CRA_UI.escapeHtml(opt.textContent || opt.label || '') + '</span>' +
        (isSelected ? '<span class="text-blue-600 dark:text-blue-300 font-bold shrink-0">✓</span>' : '');
      btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const prev = selectEl.value;
        selectEl.value = opt.value;
        closeCustomPopover();
        if (prev !== opt.value) {
          selectEl.dispatchEvent(new Event('input', { bubbles: true }));
          selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      return btn;
    };

    Array.from(selectEl.children).forEach(function (child) {
      if (child.tagName === 'OPTGROUP') {
        const grp = document.createElement('div');
        grp.className = 'pt-2 pb-1 px-2.5 text-xs font-bold text-slate-400 dark:text-slate-500';
        grp.textContent = child.label || '';
        pop.appendChild(grp);
        Array.from(child.children).forEach(function (opt) {
          if (opt.tagName === 'OPTION') pop.appendChild(buildOptionBtn(opt));
        });
      } else if (child.tagName === 'OPTION') {
        pop.appendChild(buildOptionBtn(child));
      }
    });

    document.body.appendChild(pop);
    positionPopoverNear(pop, selectEl, 200);
    activeCustomPopover = pop;
    activePopoverAnchor = selectEl;

    const selectedBtn = pop.querySelector('.cra-select-option.selected');
    if (selectedBtn && typeof selectedBtn.scrollIntoView === 'function') {
      selectedBtn.scrollIntoView({ block: 'nearest' });
    }
  }

  function openCustomTimePopover(inputEl) {
    if (!inputEl || inputEl.disabled) return;
    if (activePopoverAnchor === inputEl && activeCustomPopover) {
      closeCustomPopover();
      return;
    }
    closeCustomPopover();

    const curParts = formatSheetsTime(inputEl.value, '09:00').split(':');
    let selHour = curParts[0] || '09';
    let selMin = curParts[1] || '00';

    const pop = document.createElement('div');
    pop.className = 'cra-custom-popover p-2.5 space-y-2';

    const hours = Array.from({ length: 24 }, function (_, i) { return String(i).padStart(2, '0'); });
    const mins = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

    const applyTime = function (h, m, shouldClose) {
      selHour = h;
      selMin = m;
      const nextVal = h + ':' + m;
      inputEl.value = nextVal;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
      if (shouldClose) {
        closeCustomPopover();
      } else {
        pop.querySelectorAll('[data-tp-h]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-tp-h') === selHour);
        });
        pop.querySelectorAll('[data-tp-m]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-tp-m') === selMin);
        });
      }
    };

    pop.innerHTML =
      '<div class="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 px-1">' +
        '<span>เลือกเวลา</span>' +
        '<button type="button" data-tp-done class="text-blue-700 dark:text-blue-400 hover:underline">ตกลง</button>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-2">' +
        '<div>' +
          '<div class="text-center text-[11px] font-semibold text-slate-400 mb-1">ชั่วโมง</div>' +
          '<div class="cra-time-col space-y-0.5 pr-1">' +
            hours.map(function (h) {
              return '<button type="button" data-tp-h="' + h + '" class="cra-time-cell' + (h === selHour ? ' active' : '') + '">' + h + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div class="text-center text-[11px] font-semibold text-slate-400 mb-1">นาที</div>' +
          '<div class="cra-time-col space-y-0.5 pr-1">' +
            mins.map(function (m) {
              return '<button type="button" data-tp-m="' + m + '" class="cra-time-cell' + (m === selMin ? ' active' : '') + '">' + m + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>';

    pop.querySelectorAll('[data-tp-h]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        applyTime(btn.getAttribute('data-tp-h'), selMin, false);
      });
    });
    pop.querySelectorAll('[data-tp-m]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        applyTime(selHour, btn.getAttribute('data-tp-m'), true);
      });
    });
    pop.querySelector('[data-tp-done]')?.addEventListener('click', function (ev) {
      ev.stopPropagation();
      closeCustomPopover();
    });

    document.body.appendChild(pop);
    positionPopoverNear(pop, inputEl, 220, 260);
    activeCustomPopover = pop;
    activePopoverAnchor = inputEl;

    const activeHour = pop.querySelector('.cra-time-cell.active[data-tp-h]');
    if (activeHour && typeof activeHour.scrollIntoView === 'function') {
      activeHour.scrollIntoView({ block: 'center' });
    }
  }

  function isTouchOrCompactScreen() {
    try {
      return (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 768;
    } catch (e) {
      return window.innerWidth < 768;
    }
  }

  function initCustomPopovers() {
    // ครอบทุก select.cra-input ให้เปิด Custom Dropdown โทนสีเข้ากับเว็บบนโน้ตบุ๊ก/คอมพิวเตอร์
    // ส่วนหน้าจอสัมผัส/มือถือ (< 768px) ปล่อยให้ใช้ Native Select ของเครื่องเพื่อความลื่นไหล
    document.addEventListener('mousedown', function (e) {
      const sel = e.target && e.target.closest ? e.target.closest('select.cra-input') : null;
      if (sel && !sel.disabled) {
        if (isTouchOrCompactScreen()) {
          closeCustomPopover();
          return;
        }
        e.preventDefault();
        sel.focus();
        openCustomSelectPopover(sel);
        return;
      }
      const timeInp = e.target && e.target.closest ? e.target.closest('.cra-time-picker') : null;
      if (timeInp && !timeInp.disabled) {
        e.preventDefault();
        openCustomTimePopover(timeInp);
        return;
      }
      if (activeCustomPopover && !activeCustomPopover.contains(e.target)) {
        closeCustomPopover();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && activeCustomPopover) {
        closeCustomPopover();
      }
      const active = document.activeElement;
      if (active && active.matches && active.matches('select.cra-input') && !isTouchOrCompactScreen() && (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown')) {
        e.preventDefault();
        openCustomSelectPopover(active);
      }
    });

    window.addEventListener('resize', closeCustomPopover);
    window.addEventListener('scroll', function (e) {
      if (activeCustomPopover && e.target !== activeCustomPopover && !activeCustomPopover.contains(e.target)) {
        closeCustomPopover();
      }
    }, true);
  }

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
    renderSidebarUser();
    applyRolePermissionsToUi();

    try { initDatePickers(); } catch (e) { console.error('initDatePickers error:', e); }
    try { initCustomPopovers(); } catch (e) { console.error('initCustomPopovers error:', e); }
    try { bindGlobalEvents(); } catch (e) { console.error('bindGlobalEvents error:', e); }
    try { initWizardServiceCards(); } catch (e) { console.error('initWizardServiceCards error:', e); }
    try { initGraphicItemsDefault(); } catch (e) { console.error('initGraphicItemsDefault error:', e); }
    try { initEventSchedulesDefault(); } catch (e) { console.error('initEventSchedulesDefault error:', e); }

    switchView('requests');
    refreshIcons();

    try {
      const verifyRes = await window.CRA_API.verifySession();
      if (verifyRes && verifyRes.success && verifyRes.user) {
        appState.user = verifyRes.user;
        window.CRA_API.saveSession(window.CRA_API.getToken(), verifyRes.user);
        renderSidebarUser();
        applyRolePermissionsToUi();
      } else if (verifyRes && verifyRes.code === 'UNAUTHORIZED') {
        window.CRA_API.clearSession();
        window.location.href = 'index.html';
        return;
      }
    } catch (e) {
      console.error('verifySession error:', e);
    }

    try { await reloadAll(); } catch (e) { console.error('reloadAll error:', e); }
    try { await initSystemSurvey(); } catch (e) { console.error('initSystemSurvey error:', e); }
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

    const holidaysNavBtn = document.querySelector('.nav-item[data-nav="holidays"]');
    if (holidaysNavBtn) holidaysNavBtn.classList.toggle('hidden', !isAdmin());

    const demoBox = document.getElementById('sidebar-demo-switcher');
    if (demoBox) demoBox.classList.toggle('hidden', !window.CRA_API.isDemoMode());

    const myTasksWrap = document.getElementById('filter-my-tasks-wrap');
    if (myTasksWrap) myTasksWrap.classList.toggle('hidden', !isManagerOrAdmin());

    const navRequestsLabel = document.getElementById('nav-label-requests');
    if (navRequestsLabel) {
      navRequestsLabel.textContent = isStaff() ? 'งานที่ได้รับมอบหมาย' : 'รายการคำขอรับบริการ';
    }
  }

  function renderRequestsLoading() {
    const container = document.getElementById('requests-list-container');
    if (!container) return;
    container.innerHTML =
      '<div class="bento-card p-10 text-center space-y-3">' +
        '<div class="w-8 h-8 mx-auto rounded-full border-4 border-blue-200 border-t-blue-700 animate-spin"></div>' +
        '<p class="text-xs text-slate-500 dark:text-slate-400">กำลังโหลดรายการคำขอรับบริการ...</p>' +
      '</div>';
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
    if (countText) countText.textContent = items.length + ' รายการ';

    if (listEl) {
      if (!items.length) {
        listEl.innerHTML = '<div class="p-6 text-center text-xs text-slate-400">ไม่มีการแจ้งเตือนใหม่</div>';
      } else {
        listEl.innerHTML = items.map(function (it) {
          const dotCls = it.type === 'success' ? 'bg-emerald-500' : (it.type === 'warning' ? 'bg-amber-500' : 'bg-blue-600');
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
          btn.addEventListener('click', function () { openRequestDetailPage(btn.getAttribute('data-banner-open')); });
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
    const allowedAdminViews = ['analytics', 'users', 'templates', 'holidays'];
    if (allowedAdminViews.indexOf(viewName) > -1 && !isManagerOrAdmin()) {
      window.CRA_UI.showToast('ไม่มีสิทธิ์เข้าถึงหน้านี้', 'warning');
      viewName = 'requests';
    }
    if ((viewName === 'users' || viewName === 'templates' || viewName === 'holidays') && !isAdmin()) {
      window.CRA_UI.showToast('หน้านี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin)', 'warning');
      viewName = 'requests';
    }

    if (appState.currentView !== 'request-detail') {
      appState.previousView = appState.currentView;
    }
    appState.currentView = viewName;

    const allViews = ['requests', 'request-detail', 'new-request', 'calendar', 'analytics', 'users', 'templates', 'holidays'];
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
      templates: { title: 'แพทเทิร์นอีเมลแจ้งเตือน', sub: 'แก้ไขหัวข้อและข้อความอีเมลอัตโนมัติ 6 รูปแบบ' },
      holidays: { title: 'จัดการวันหยุด & คิวปิดรับงาน', sub: 'นำเข้าวันหยุดราชการและล็อกวันติดภารกิจของหน่วยงาน' }
    };
    const meta = titles[viewName] || titles.requests;
    const tEl = document.getElementById('topbar-title');
    const sEl = document.getElementById('topbar-subtitle');
    if (tEl) tEl.textContent = meta.title;
    if (sEl) sEl.textContent = meta.sub;

    closeMobileDrawer();

    if (viewName === 'calendar') {
      renderCalendar();
      loadBusySlots();
    }
    if (viewName === 'new-request') {
      loadBusySlots();
      goToWizardStep(appState.activeWizardStep || 1);
    }
    if (viewName === 'analytics' && window.CRA_ADMIN) window.CRA_ADMIN.loadAnalyticsView();
    if (viewName === 'users' && window.CRA_ADMIN) window.CRA_ADMIN.loadUsersView();
    if (viewName === 'templates' && window.CRA_ADMIN) window.CRA_ADMIN.loadTemplatesView();
    if (viewName === 'holidays' && window.CRA_ADMIN) {
      initDatePickers();
      window.CRA_ADMIN.loadHolidaysView();
    }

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
    const map = { Pending: 'รอมอบหมาย', In_Progress: 'กำลังดำเนินการ', Completed: 'เสร็จสมบูรณ์' };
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
    const pendingReview = active.filter(function (r) { return r.Status === 'Pending_Review'; }).length;
    const needMoreInfo = active.filter(function (r) { return r.Status === 'Need_More_Info'; }).length;
    const inProg = active.filter(function (r) { return r.Status === 'In_Progress'; }).length;
    const done = active.filter(function (r) { return r.Status === 'Completed'; }).length;

    const cards = [
      { label: 'คำขอทั้งหมด', val: active.length, filter: 'ALL', color: 'text-blue-700 dark:text-blue-400' },
      { label: 'รอคัดกรอง', val: pendingReview, filter: 'Pending_Review', color: 'text-amber-600 dark:text-amber-400' },
      { label: 'ขอข้อมูลเพิ่ม', val: needMoreInfo, filter: 'Need_More_Info', color: 'text-rose-600 dark:text-rose-400' },
      { label: 'กำลังดำเนินการ', val: inProg, filter: 'In_Progress', color: 'text-indigo-600 dark:text-indigo-400' },
      { label: 'ส่งมอบผลงานแล้ว', val: done, filter: 'Completed', color: 'text-emerald-600 dark:text-emerald-400' }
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
      const deadlineText = r.Deadline ? formatDateDMY(r.Deadline) : '-';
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
  // 6. Request Detail Page
  // ==========================================================================
  function renderServiceDetailsHtml(details, opts) {
    if (!details || typeof details !== 'object') return '';
    const hideCopy = Boolean(opts && opts.hideCopyBtn);
    const blocks = [];

    if (details.photo) {
      const photoStyles = Array.isArray(details.photo.styles) && details.photo.styles.length
        ? details.photo.styles.join(', ')
        : (details.photo.style || '');
      blocks.push(
        '<div class="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60 text-sm leading-relaxed space-y-1.5">' +
          '<div class="text-[15px] font-bold text-blue-800 dark:text-blue-300">รายละเอียดงานถ่ายภาพนิ่ง (Photography)</div>' +
          (photoStyles ? '<div><strong>รูปแบบบรรยากาศ:</strong> ' + window.CRA_UI.escapeHtml(photoStyles) + '</div>' : '') +
          (details.photo.timeNote ? '<div><strong>หมายเหตุแยกช่วงเวลา:</strong> ' + window.CRA_UI.escapeHtml(details.photo.timeNote) + '</div>' : '') +
          (details.photo.focus ? '<div><strong>จุดเน้น/ภาพสำคัญ:</strong> ' + window.CRA_UI.escapeHtml(details.photo.focus) + '</div>' : '') +
        '</div>'
      );
    }
    if (details.video) {
      const formatItemsHtml = (Array.isArray(details.video.formatItems) && details.video.formatItems.length)
        ? '<ul class="list-disc pl-5 space-y-1 pt-0.5">' +
            details.video.formatItems.map(function (fi) {
              const isEduItem = String(fi.format || '').indexOf('สื่อการสอน') > -1;
              if (isEduItem && details.video.eduLessons && details.video.eduMinutesPerLesson) {
                const totalTxt = details.video.eduTotalText || formatMinutesToThaiDuration(Number(details.video.eduLessons) * Number(details.video.eduMinutesPerLesson));
                return '<li><strong>' + window.CRA_UI.escapeHtml(fi.format || '-') + '</strong> — ' +
                  window.CRA_UI.escapeHtml(details.video.eduLessons + ' บทเรียน × ' + details.video.eduMinutesPerLesson + ' นาที/บท (รวม ' + totalTxt + ')') + '</li>';
              }
              const unit = String(fi.format || '').indexOf('ถ่ายทอดสด') > -1 ? 'รอบ' : 'ชิ้น';
              const qtyText = fi.quantity ? (fi.quantity + ' ' + unit) : '';
              const durText = fi.duration ? ('ความยาว/เวลา ' + fi.duration) : '';
              const meta = [qtyText, durText].filter(Boolean).join(' • ');
              return '<li><strong>' + window.CRA_UI.escapeHtml(fi.format || '-') + '</strong>' + (meta ? ' — ' + window.CRA_UI.escapeHtml(meta) : '') + '</li>';
            }).join('') +
          '</ul>'
        : ((details.video.format ? '<div><strong>รูปแบบ:</strong> ' + window.CRA_UI.escapeHtml(details.video.format) + '</div>' : '') +
           ((details.video.quantity || details.video.duration)
            ? '<div><strong>จำนวน / ความยาว:</strong> ' +
                (details.video.quantity ? window.CRA_UI.escapeHtml(String(details.video.quantity)) + ' ชิ้น' : '-') +
                (details.video.duration ? ' • ความยาว ' + window.CRA_UI.escapeHtml(details.video.duration) : '') +
              '</div>'
            : ''));

      blocks.push(
        '<div class="p-4 rounded-xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/70 dark:border-orange-800/60 text-sm leading-relaxed space-y-1.5">' +
          '<div class="text-[15px] font-bold text-orange-800 dark:text-orange-300">รายละเอียดงานวิดีโอและตัดต่อ (Video Production)</div>' +
          formatItemsHtml +
          (details.video.eduLessons && details.video.eduMinutesPerLesson
            ? '<div><strong>สรุประยะเวลาสื่อการสอน:</strong> ' +
                window.CRA_UI.escapeHtml(details.video.eduLessons + ' บทเรียน × ' + details.video.eduMinutesPerLesson + ' นาที/บท = ' + (details.video.eduTotalText || formatMinutesToThaiDuration(Number(details.video.eduLessons) * Number(details.video.eduMinutesPerLesson)))) +
              '</div>'
            : '') +
          (details.video.eduLocation ? '<div><strong>สถานที่ถ่ายทำสื่อการสอน:</strong> ' + window.CRA_UI.escapeHtml(details.video.eduLocation) + '</div>' : '') +
          (details.video.aspectRatio ? '<div><strong>สัดส่วนภาพ:</strong> ' + window.CRA_UI.escapeHtml(details.video.aspectRatio) + '</div>' : '') +
          (details.video.editOption ? '<div><strong>การตัดต่อ:</strong> ' + window.CRA_UI.escapeHtml(details.video.editOption) + '</div>' : '') +
          (details.video.note ? '<div><strong>หมายเหตุเพิ่มเติม:</strong> ' + window.CRA_UI.escapeHtml(details.video.note) + '</div>' : '') +
        '</div>'
      );
    }
    if (details.graphic && Array.isArray(details.graphic.items) && details.graphic.items.length) {
      const itemsHtml = details.graphic.items.map(function (it) {
        const typeTag = it.mediaType ? '[' + it.mediaType + '] ' : '';
        const durTag = it.duration ? ' • ยาว ' + it.duration : '';
        return '<li>' + window.CRA_UI.escapeHtml(typeTag + it.channel + ' • ' + it.size + durTag + ' (' + (it.quantity || 1) + ' ชิ้น)') + '</li>';
      }).join('');
      blocks.push(
        '<div class="p-4 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-800/60 text-sm leading-relaxed space-y-1.5">' +
          '<div class="text-[15px] font-bold text-purple-800 dark:text-purple-300">รายละเอียดงานผลิตสื่อกราฟิก (Graphic &amp; Motion)</div>' +
          '<ul class="list-disc pl-5 space-y-1">' + itemsHtml + '</ul>' +
        '</div>'
      );
    }
    if (details.pr) {
      const ch = Array.isArray(details.pr.channels) ? details.pr.channels.join(', ') : '';
      blocks.push(
        '<div class="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 text-sm leading-relaxed space-y-1.5">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="text-[15px] font-bold text-emerald-800 dark:text-emerald-300">รายละเอียดงานประชาสัมพันธ์</span>' +
            (!hideCopy && details.pr.copy ? '<button type="button" id="btn-copy-pr-caption" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-xs font-semibold text-emerald-700 dark:text-emerald-300">คัดลอก Caption</button>' : '') +
          '</div>' +
          (ch ? '<div><strong>ช่องทาง:</strong> ' + window.CRA_UI.escapeHtml(ch) + '</div>' : '') +
          (details.pr.copy ? '<div class="whitespace-pre-line text-slate-700 dark:text-slate-200 pt-1">' + window.CRA_UI.escapeHtml(details.pr.copy) + '</div>' : '') +
        '</div>'
      );
    }
    if (details.studio) {
      blocks.push(
        '<div class="p-4 rounded-xl bg-cyan-50/70 dark:bg-cyan-950/30 border border-cyan-200/70 dark:border-cyan-800/60 text-sm leading-relaxed space-y-1.5">' +
          '<div class="text-[15px] font-bold text-cyan-800 dark:text-cyan-300">รายละเอียดบริการห้องสตูดิโอ (EdTech Studio)</div>' +
          (details.studio.packageType ? '<div><strong>รูปแบบบริการ:</strong> ' + window.CRA_UI.escapeHtml(details.studio.packageType) + '</div>' : '') +
          (details.studio.equipment ? '<div><strong>อุปกรณ์เพิ่มเติม:</strong> ' + window.CRA_UI.escapeHtml(details.studio.equipment) + '</div>' : '') +
          (details.studio.note ? '<div><strong>หมายเหตุ / จำนวนผู้ใช้งาน:</strong> ' + window.CRA_UI.escapeHtml(details.studio.note) + '</div>' : '') +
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

    const timeline = Array.isArray(req.Timeline) ? req.Timeline : [];
    const actionsEl = document.getElementById('detail-page-actions');
    const btns = [];

    btns.push('<button type="button" id="detail-btn-timeline" class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700">ประวัติ (' + timeline.length + ')</button>');

    if (isManagerOrAdmin() && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      btns.push('<button type="button" id="detail-btn-assign" class="btn-cra-primary px-4 py-2.5 text-sm">อนุมัติ / มอบหมายงาน</button>');
      btns.push('<button type="button" id="detail-btn-more-info" class="px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-sm font-semibold">ขอข้อมูลเพิ่ม</button>');
    }
    if (canManageRequest() && (req.Status === 'In_Progress' || (isManagerOrAdmin() && req.Status === 'Pending_Review'))) {
      const deliverBtnLabel = isStudioOnlyRequest(req) ? 'ยืนยันการให้บริการเสร็จสิ้น (ปิดงาน)' : 'ส่งมอบผลงาน';
      btns.push('<button type="button" id="detail-btn-deliver" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">' + deliverBtnLabel + '</button>');
    }
    if (getRole() === 'user' && req.Status === 'Need_More_Info') {
      btns.push('<button type="button" id="detail-btn-resubmit" class="btn-cra-primary px-4 py-2.5 text-sm">ตอบกลับข้อมูลเพิ่มเติม</button>');
    }
    if ((isManagerOrAdmin() || (getRole() === 'user' && req.Status === 'Pending_Review')) && req.Status !== 'Completed' && req.Status !== 'Cancelled') {
      btns.push('<button type="button" id="detail-btn-cancel" class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-rose-600 hover:bg-rose-50">ยกเลิกคำขอ</button>');
    }
    actionsEl.innerHTML = btns.join('');

    const evDate = formatSheetsDate(req.Event_Date);
    const evStart = formatSheetsTime(req.Start_Time);
    const evEnd = formatSheetsTime(req.End_Time);
    const reqDeadlineIso = formatSheetsDate(req.Deadline);
    const reqDeadlineDmy = reqDeadlineIso ? formatDateDMY(reqDeadlineIso) : '-';

    const sameDeadlineReqs = (isManagerOrAdmin() && reqDeadlineIso && req.Status !== 'Completed' && req.Status !== 'Cancelled')
      ? appState.requests.filter(function (other) {
          return String(other.Req_ID) !== String(req.Req_ID) &&
            other.Status !== 'Completed' &&
            other.Status !== 'Cancelled' &&
            formatSheetsDate(other.Deadline) === reqDeadlineIso;
        })
      : [];

    const deadlineConflictHtml = sameDeadlineReqs.length
      ? '<div class="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-sm text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
          '<div class="space-y-1">' +
            '<div class="font-bold text-amber-800 dark:text-amber-300">⚠️ กำหนดรับผลงาน (Deadline) ชนกับงานอื่น ' + sameDeadlineReqs.length + ' รายการ</div>' +
            '<div>วันที่ ' + window.CRA_UI.escapeHtml(reqDeadlineDmy) + ' มีคำขออื่นครบกำหนดส่งด้วย: ' +
              window.CRA_UI.escapeHtml(sameDeadlineReqs.map(function (o) { return o.Req_ID; }).join(', ')) +
            '</div>' +
          '</div>' +
          '<button type="button" id="detail-btn-reschedule-deadline" class="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold shrink-0">แจ้งผู้ขอปรับวันรับผลงาน</button>' +
        '</div>'
      : '';

    const evSchedules = (req.Service_Details && Array.isArray(req.Service_Details.eventSchedules) && req.Service_Details.eventSchedules.length)
      ? req.Service_Details.eventSchedules
      : (evDate ? [{ date: evDate, startTime: evStart, endTime: evEnd, location: req.Location }] : []);

    const scheduleBlock = (evSchedules.length > 0 || req.Location)
      ? '<div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm space-y-1.5">' +
          '<div class="text-xs text-slate-500 dark:text-slate-400 font-semibold">วันเวลา สถานที่ และกำหนดส่ง' + (evSchedules.length > 1 ? ' (' + evSchedules.length + ' วัน)' : '') + '</div>' +
          evSchedules.map(function (sc, idx) {
            const st = formatSheetsTime(sc.startTime);
            const et = formatSheetsTime(sc.endTime);
            const tm = (st && et) ? (' (' + st + ' - ' + et + ' น.)') : (st ? ' (' + st + ' น.)' : '');
            const dayTag = evSchedules.length > 1 ? ('วันที่ ' + (idx + 1) + ': ') : '';
            return '<div class="space-y-0.5' + (idx > 0 ? ' pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70' : '') + '">' +
              '<div class="text-[15px] font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(dayTag + (sc.date ? formatDateDMY(sc.date) : '-') + tm) + '</div>' +
              '<div class="text-slate-600 dark:text-slate-300">' + window.CRA_UI.escapeHtml(sc.location || req.Location || '-') + '</div>' +
            '</div>';
          }).join('') +
          '<div class="text-sm text-blue-700 dark:text-blue-400 font-semibold pt-1">กำหนดรับผลงาน: ' + window.CRA_UI.escapeHtml(reqDeadlineDmy) + '</div>' +
        '</div>'
      : '<div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm space-y-1">' +
          '<div class="text-xs text-slate-500 dark:text-slate-400 font-semibold">กำหนดรับผลงาน (Deadline)</div>' +
          '<div class="text-[15px] font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(reqDeadlineDmy) + '</div>' +
          '<div class="text-slate-500 dark:text-slate-400">งานออนไลน์ / ไม่ลงพื้นที่</div>' +
        '</div>';

    const leftHtml =
      '<div class="lg:col-span-7 space-y-5">' +
        deadlineConflictHtml +
        (function () {
          if (req.Status !== 'Cancelled') return '';
          const cInfo = (req.Service_Details && req.Service_Details._cancelInfo) || null;
          const fallbackTl = timeline.slice().reverse().find(function (t) { return String(t.action || '').indexOf('ยกเลิก') > -1; });
          const cReason = (cInfo && cInfo.reason) || (fallbackTl && fallbackTl.note) || 'ไม่ระบุสาเหตุ';
          const cBy = (cInfo && cInfo.by) || (fallbackTl && fallbackTl.by) || '-';
          const cAt = (cInfo && cInfo.at) || (fallbackTl && fallbackTl.at) || '';
          return (
            '<div class="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-900 dark:text-rose-200 space-y-1">' +
              '<div class="text-[15px] font-bold text-rose-700 dark:text-rose-300">คำขอนี้ถูกยกเลิกแล้ว</div>' +
              '<div><strong>สาเหตุการยกเลิก:</strong> ' + window.CRA_UI.escapeHtml(cReason) + '</div>' +
              '<div class="text-xs opacity-85">ดำเนินการโดย ' + window.CRA_UI.escapeHtml(cBy) + (cAt ? ' • ' + window.CRA_UI.formatThaiDate(cAt) : '') + '</div>' +
            '</div>'
          );
        })() +
        '<div class="flex items-center justify-between"><h3 class="text-base font-bold text-slate-900 dark:text-white">1. ข้อมูลที่ผู้ขอรับบริการส่งมา</h3><span class="text-xs text-slate-400">ต้นฉบับจากฟอร์ม</span></div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">' +
          '<div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm space-y-1">' +
            '<div class="text-xs text-slate-500 dark:text-slate-400 font-semibold">ผู้ขอรับบริการ</div>' +
            '<div class="text-[15px] font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(req.Requester_Name || '-') + '</div>' +
            '<div class="text-slate-600 dark:text-slate-300 break-words">' + window.CRA_UI.escapeHtml((req.Requester_Dept || '-') + (req.Requester_Email ? ' • ' + req.Requester_Email : '')) + '</div>' +
          '</div>' +
          scheduleBlock +
        '</div>' +
        renderServiceDetailsHtml(req.Service_Details) +
        '<div class="space-y-1.5">' +
          '<div class="text-sm font-semibold text-slate-500 dark:text-slate-400">วัตถุประสงค์ / รายละเอียด</div>' +
          '<div class="text-[15px] text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">' + window.CRA_UI.escapeHtml(req.Objective || '-') + '</div>' +
        '</div>' +
        (req.Reference_Link
          ? '<div class="text-sm space-y-1"><div class="font-semibold text-slate-500 dark:text-slate-400">ลิงก์ไฟล์ประกอบ</div><a href="' + escapeAttr(req.Reference_Link) + '" target="_blank" rel="noopener noreferrer" class="text-blue-700 dark:text-blue-400 underline break-all">' + window.CRA_UI.escapeHtml(req.Reference_Link) + '</a></div>'
          : '') +
        (req.Service_Details && req.Service_Details._moreInfoNote
          ? '<div class="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-sm leading-relaxed text-rose-900 dark:text-rose-200"><strong>หมายเหตุขอข้อมูลเพิ่มเติม:</strong> ' + window.CRA_UI.escapeHtml(req.Service_Details._moreInfoNote) + '</div>'
          : '') +
        (req.Supervisor_Note
          ? '<div class="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-sm leading-relaxed text-amber-900 dark:text-amber-200"><strong>คำสั่งการ / หมายเหตุหัวหน้างาน (ถึงทีมงาน):</strong> ' + window.CRA_UI.escapeHtml(req.Supervisor_Note) + '</div>'
          : '') +
      '</div>';

    const subs = Array.isArray(req.Subtasks) ? req.Subtasks : [];
    const doneCount = subs.filter(function (s) { return s.status === 'Completed'; }).length;
    const pct = subs.length ? Math.round((doneCount / subs.length) * 100) : (req.Status === 'Completed' ? 100 : 0);

    const subtasksHtml = subs.map(function (sub) {
      const names = (sub.assignees || []).map(function (a) { return a.name || a.email; }).join(', ') || 'ยังไม่มอบหมาย';
      const canEditSub = (isAdmin() || isSubtaskAssignedToMe(sub)) && req.Status !== 'Completed' && req.Status !== 'Cancelled';
      const subBadgeTone = sub.status === 'Completed'
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
        : (sub.status === 'In_Progress'
            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300');
      const control = canEditSub
        ? '<select data-sub-status="' + escapeAttr(sub.id) + '" class="cra-input !py-2 !text-sm mt-2.5">' +
            ['Pending', 'In_Progress', 'Completed'].map(function (st) {
              return '<option value="' + st + '"' + (sub.status === st ? ' selected' : '') + '>' + getSubtaskStatusLabel(st) + '</option>';
            }).join('') +
          '</select>'
        : '<div class="mt-2.5 inline-flex px-3.5 py-1.5 rounded-lg text-sm font-semibold ' + subBadgeTone + '">' + window.CRA_UI.escapeHtml(getSubtaskStatusLabel(sub.status)) + '</div>';

      return (
        '<div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">' +
          '<div class="text-[15px] font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(sub.title || sub.service) + '</div>' +
          '<div class="text-sm text-slate-600 dark:text-slate-300 mt-1">ผู้รับผิดชอบ: ' + window.CRA_UI.escapeHtml(names) + '</div>' +
          control +
        '</div>'
      );
    }).join('');

    const deliverableHtml = req.Deliverable_Link
      ? '<div class="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2 text-sm">' +
          '<div class="text-[15px] font-bold text-emerald-800 dark:text-emerald-300">ลิงก์ส่งมอบผลงาน</div>' +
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
              ? '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 flex items-center gap-2">' +
                  '<span class="text-emerald-600 font-bold">✓</span> ท่านได้ทำแบบประเมินความพึงพอใจสำหรับคำขอนี้เรียบร้อยแล้ว' +
                '</div>'
              : '<div class="p-4 rounded-2xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/70 space-y-2.5">' +
                  '<div class="text-sm font-bold text-blue-900 dark:text-blue-200">ร่วมประเมินความพึงพอใจการให้บริการ (PDPA)</div>' +
                  '<p class="text-xs text-blue-800/85 dark:text-blue-300/85">แบบประเมินไม่ระบุตัวตน เพื่อนำไปพัฒนาคุณภาพบริการและทีมงาน</p>' +
                  '<a href="survey.html?token=' + encodeURIComponent(req.Survey_Token) + '" class="btn-cra-primary w-full py-2.5 px-4 text-sm inline-flex items-center justify-center gap-1.5">★ ประเมินความพึงพอใจ</a>' +
                '</div>')
          : '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 flex items-center gap-2">' +
              (req.Survey_Done
                ? '<span class="text-emerald-600 font-bold">✓</span> ผู้รับบริการทำแบบประเมินความพึงพอใจเรียบร้อยแล้ว'
                : '<span class="text-amber-500 font-bold">•</span> รอผู้รับบริการทำแบบประเมินความพึงพอใจ') +
            '</div>')
      : '';

    const rightHtml =
      '<div class="lg:col-span-5 lg:pl-6 space-y-4">' +
        '<div class="flex items-center justify-between"><h3 class="text-base font-bold text-slate-900 dark:text-white">2. สิ่งที่ต้องทำ</h3><span class="text-sm text-slate-500">' + doneCount + '/' + subs.length + ' เสร็จแล้ว</span></div>' +
        '<div class="space-y-1.5">' +
          '<div class="flex justify-between text-sm"><span class="text-slate-500">ความคืบหน้างานย่อย</span><span class="font-bold text-blue-700 dark:text-blue-400">' + pct + '%</span></div>' +
          '<div class="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500" style="width:' + pct + '%"></div></div>' +
        '</div>' +
        '<div class="space-y-3">' + (subtasksHtml || '<p class="text-sm text-slate-400">ยังไม่มีงานย่อย</p>') + '</div>' +
        deliverableHtml +
        surveyCtaHtml +
      '</div>';

    document.getElementById('detail-page-body').innerHTML = leftHtml + rightHtml;

    const tlBody = document.getElementById('detail-timeline-drawer-body');
    if (tlBody) {
      tlBody.innerHTML = timeline.slice().reverse().map(function (t) {
        return (
          '<div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-sm space-y-1">' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(t.action || '-') + '</div>' +
            (t.note ? '<div class="text-slate-600 dark:text-slate-300">' + window.CRA_UI.escapeHtml(t.note) + '</div>' : '') +
            '<div class="text-xs text-slate-400">' + window.CRA_UI.escapeHtml((t.by || '-') + ' • ' + window.CRA_UI.formatThaiDate(t.at)) + '</div>' +
          '</div>'
        );
      }).join('') || '<p class="text-sm text-slate-400">ยังไม่มีประวัติ</p>';
    }

    document.getElementById('detail-btn-timeline')?.addEventListener('click', function () {
      document.getElementById('detail-timeline-drawer')?.classList.remove('hidden');
    });
    document.getElementById('detail-btn-assign')?.addEventListener('click', function () { openAssignModal(req); });
    document.getElementById('detail-btn-more-info')?.addEventListener('click', function () { openMoreInfoModal(req); });
    document.getElementById('detail-btn-reschedule-deadline')?.addEventListener('click', function () {
      const prefill =
        'เรียนผู้ขอรับบริการ\n\nเนื่องจากวันที่ ' + reqDeadlineDmy + ' มีกำหนดส่งมอบงานอื่นในคิวของหน่วยงานแล้ว ' +
        'จึงขอความอนุเคราะห์ปรับกำหนดรับผลงาน (Deadline) ออกไปเป็นวันอื่นที่สะดวก โดยสามารถกดปุ่ม "ตอบกลับข้อมูลเพิ่มเติม" เพื่อเลือกวันรับผลงานใหม่ในระบบได้ทันทีครับ';
      openMoreInfoModal(req, prefill);
    });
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
  // 7. Action Modals
  // ==========================================================================
  function getRequestSchedulesList(req) {
    if (!req) return [];
    const scs = (req.Service_Details && Array.isArray(req.Service_Details.eventSchedules) && req.Service_Details.eventSchedules.length)
      ? req.Service_Details.eventSchedules
      : (req.Event_Date ? [{ date: req.Event_Date, startTime: req.Start_Time || '09:00', endTime: req.End_Time || '12:00', location: req.Location || '' }] : []);
    return scs
      .map(function (sc) {
        return {
          date: formatSheetsDate(sc.date),
          startTime: formatSheetsTime(sc.startTime, '09:00'),
          endTime: formatSheetsTime(sc.endTime, '12:00'),
          location: sc.location || ''
        };
      })
      .filter(function (sc) { return Boolean(sc.date); });
  }

  function getStaffConflictsForRequest(targetReq) {
    const conflictsByStaff = {};
    const targetSchedules = getRequestSchedulesList(targetReq);
    if (!targetSchedules.length) return conflictsByStaff;

    (appState.requests || []).forEach(function (other) {
      if (!other || String(other.Req_ID) === String(targetReq.Req_ID)) return;
      if (other.Status === 'Cancelled' || other.Status === 'Completed') return;

      const otherSchedules = getRequestSchedulesList(other);
      if (!otherSchedules.length) return;

      const overlapHits = [];
      targetSchedules.forEach(function (tsc) {
        otherSchedules.forEach(function (osc) {
          if (tsc.date === osc.date && isTimeOverlapLocal(tsc.startTime, tsc.endTime, osc.startTime, osc.endTime)) {
            overlapHits.push({
              reqId: other.Req_ID,
              projectName: other.Project_Name || '-',
              date: osc.date,
              startTime: osc.startTime,
              endTime: osc.endTime
            });
          }
        });
      });

      if (!overlapHits.length) return;

      const assignedKeys = {};
      (other.Subtasks || []).forEach(function (sub) {
        (sub.assignees || []).forEach(function (a) {
          const uid = String(a.userId || '').trim();
          const em = String(a.email || '').trim().toLowerCase();
          if (uid) assignedKeys['id:' + uid] = true;
          if (em) assignedKeys['em:' + em] = true;
        });
      });

      Object.keys(assignedKeys).forEach(function (k) {
        if (!conflictsByStaff[k]) conflictsByStaff[k] = [];
        const firstHit = overlapHits[0];
        if (!conflictsByStaff[k].some(function (c) { return c.reqId === firstHit.reqId && c.date === firstHit.date; })) {
          conflictsByStaff[k].push(firstHit);
        }
      });
    });

    return conflictsByStaff;
  }

  function openAssignModal(req) {
    appState.assignTargetReq = req;
    document.getElementById('assign-req-id').value = req.Req_ID;
    document.getElementById('assign-supervisor-note').value = (req.Status === 'In_Progress' && req.Supervisor_Note) ? req.Supervisor_Note : '';
    appState.assignSubtasksDraft = JSON.parse(JSON.stringify(req.Subtasks || []));
    renderAssignSubtasksRows();
    document.getElementById('assign-modal')?.classList.remove('hidden');
  }

  function renderAssignSubtasksRows() {
    const listEl = document.getElementById('assign-subtasks-list');
    if (!listEl) return;

    const targetReq = appState.assignTargetReq;
    const targetSchedules = getRequestSchedulesList(targetReq);
    const conflictsMap = targetReq ? getStaffConflictsForRequest(targetReq) : {};

    const scheduleBannerHtml = targetSchedules.length
      ? '<div class="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-800/70 text-xs space-y-1">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<span class="font-bold text-blue-800 dark:text-blue-300">ตรวจความว่างทีมงานตามวันจัดกิจกรรม (' + targetSchedules.length + ' วัน)</span>' +
            '<span class="flex items-center gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">' +
              '<span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span> ว่าง</span>' +
              '<span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span> ติดงานอื่นช่วงเวลาเดียวกัน</span>' +
            '</span>' +
          '</div>' +
          '<div class="text-[11px] text-slate-600 dark:text-slate-300">' +
            targetSchedules.slice(0, 3).map(function (sc) {
              return formatDateDMY(sc.date) + ' (' + sc.startTime + '–' + sc.endTime + ' น.)';
            }).join(' • ') +
            (targetSchedules.length > 3 ? ' และอีก ' + (targetSchedules.length - 3) + ' วัน' : '') +
          '</div>' +
        '</div>'
      : '';

    const rowsHtml = appState.assignSubtasksDraft.map(function (sub, idx) {
      const selectedIds = (sub.assignees || []).map(function (a) { return String(a.userId); });
      const staffChecks = appState.staffList.map(function (st) {
        const checked = selectedIds.indexOf(String(st.User_ID)) > -1;
        const stConflicts = conflictsMap['id:' + String(st.User_ID)] || conflictsMap['em:' + String(st.Email || '').trim().toLowerCase()] || [];
        const isBusy = stConflicts.length > 0;
        const firstHit = isBusy ? stConflicts[0] : null;
        const busyTitle = isBusy
          ? stConflicts.map(function (c) { return c.reqId + ': ' + c.projectName + ' (' + formatDateDMY(c.date) + ' ' + c.startTime + '-' + c.endTime + ' น.)'; }).join('\n')
          : 'ว่างในช่วงเวลานี้';

        const statusBadge = targetSchedules.length
          ? (isBusy
              ? '<span class="px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[10px] font-bold whitespace-nowrap">ติดงาน ' + window.CRA_UI.escapeHtml(firstHit.reqId) + ' (' + firstHit.startTime + '-' + firstHit.endTime + ')</span>'
              : '<span class="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold whitespace-nowrap">ว่าง</span>')
          : '';

        const labelTone = isBusy
          ? 'border-rose-200 dark:border-rose-800/80 bg-rose-50/50 dark:bg-rose-950/25'
          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800';

        return (
          '<label title="' + escapeAttr(busyTitle) + '" class="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ' + labelTone + ' text-xs cursor-pointer">' +
            '<input type="checkbox" data-sub-idx="' + idx + '" data-staff-id="' + escapeAttr(st.User_ID) + '" ' + (checked ? 'checked' : '') + ' class="rounded text-blue-700" />' +
            '<span class="font-medium">' + window.CRA_UI.escapeHtml(st.FirstName + ' ' + st.LastName) + '</span>' +
            statusBadge +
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

    listEl.innerHTML = scheduleBannerHtml + rowsHtml;

    listEl.querySelectorAll('[data-sub-title]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        appState.assignSubtasksDraft[Number(inp.getAttribute('data-sub-title'))].title = inp.value;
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

  function openMoreInfoModal(req, prefillNote) {
    document.getElementById('more-info-req-id').value = req.Req_ID;
    document.getElementById('more-info-note').value = prefillNote || '';
    setDateInputValue('more-info-suggest-deadline', '');
    document.getElementById('more-info-modal')?.classList.remove('hidden');
  }

  function openDeliverModal(req) {
    const isStudioOnly = isStudioOnlyRequest(req);
    document.getElementById('deliver-req-id').value = req.Req_ID;
    const linkInput = document.getElementById('deliver-link');
    const titleEl = document.getElementById('deliver-modal-title');
    const labelEl = document.getElementById('deliver-link-label');
    const hintEl = document.getElementById('deliver-link-optional-hint');
    const btnEl = document.getElementById('btn-confirm-deliver');

    if (linkInput) {
      linkInput.value = req.Deliverable_Link || '';
      linkInput.required = !isStudioOnly;
    }
    if (titleEl) titleEl.textContent = isStudioOnly ? 'ยืนยันการให้บริการห้องสตูดิโอเสร็จสิ้น (ปิดงาน)' : 'ส่งมอบผลงานและลิงก์แบบประเมิน';
    if (labelEl) labelEl.textContent = isStudioOnly ? 'ลิงก์ไฟล์เพิ่มเติม (ไม่บังคับ)' : 'ลิงก์ดาวน์โหลดผลงาน (OneDrive / Google Drive / URL) *';
    if (hintEl) hintEl.classList.toggle('hidden', !isStudioOnly);
    if (btnEl) btnEl.textContent = isStudioOnly ? 'ยืนยันปิดงานและส่งแบบประเมิน' : 'ยืนยันส่งมอบผลงาน';

    document.getElementById('deliver-note').value = req.Deliverable_Note || '';
    document.getElementById('deliver-modal')?.classList.remove('hidden');
  }

  function openResubmitModal(req) {
    document.getElementById('resubmit-req-id').value = req.Req_ID;
    const moreInfoNote = (req.Service_Details && req.Service_Details._moreInfoNote) || req.Supervisor_Note || '-';
    document.getElementById('resubmit-sup-note-box').textContent = 'หมายเหตุหัวหน้างาน: ' + moreInfoNote;
    setDateInputValue('resubmit-deadline', req.Deadline || '');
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
  // 8. New Request Wizard
  // ==========================================================================
  const SERVICE_CARDS_META = [
    { name: 'บริการถ่ายภาพนิ่ง', desc: 'พิธีการ กิจกรรม และภาพบุคคล', icon: 'camera', color: 'from-blue-600 to-blue-700' },
    { name: 'บริการถ่ายวิดีโอและตัดต่อ', desc: 'คลิปสั้น บันทึกเต็ม สื่อการสอน Live', icon: 'video', color: 'from-orange-500 to-orange-600' },
    { name: 'บริการผลิตสื่อกราฟิก', desc: 'ภาพนิ่ง โปสเตอร์ ภาพเคลื่อนไหว', icon: 'palette', color: 'from-purple-600 to-indigo-600' },
    { name: 'บริการเผยแพร่ข่าวประชาสัมพันธ์', desc: 'Facebook, IG, LINE OA, Intranet', icon: 'megaphone', color: 'from-emerald-500 to-teal-600' },
    { name: 'บริการห้องสตูดิโอ', desc: 'สถานที่ อุปกรณ์ หรือพร้อมเจ้าหน้าที่', icon: 'clapperboard', color: 'from-cyan-600 to-teal-600' }
  ];

  function initWizardServiceCards() {
    const grid = document.getElementById('service-selector-grid');
    if (!grid) return;

    grid.innerHTML = SERVICE_CARDS_META.map(function (svc, idx) {
      // จัดเลย์เอาต์ 3 ใบแรกเต็มแถวบน และ 2 ใบสุดท้ายอยู่กึ่งกลางแถวล่างบนจอใหญ่
      const spanClass = idx < 3
        ? 'lg:col-span-2'
        : (idx === 3 ? 'lg:col-span-2 lg:col-start-2' : 'lg:col-span-2');

      return (
        '<button type="button" data-service-card="' + escapeAttr(svc.name) + '" class="' + spanClass + ' service-select-card relative p-5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-left space-y-3">' +
          '<span class="svc-check-badge absolute top-3 right-3 w-6 h-6 rounded-full bg-blue-700 text-white flex items-center justify-center text-xs font-bold">✓</span>' +
          '<div class="w-12 h-12 rounded-xl bg-gradient-to-br ' + svc.color + ' text-white flex items-center justify-center"><i data-lucide="' + svc.icon + '" class="w-6 h-6"></i></div>' +
          '<div>' +
            '<div class="font-bold text-base text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(svc.name) + '</div>' +
            '<div class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">' + window.CRA_UI.escapeHtml(svc.desc) + '</div>' +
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
      return s.indexOf('ถ่ายภาพนิ่ง') > -1 || s.indexOf('วิดีโอ') > -1 || s.indexOf('สตูดิโอ') > -1;
    });
    const hasStudioOnly = appState.selectedServices.length > 0 && appState.selectedServices.every(function (s) {
      return s.indexOf('สตูดิโอ') > -1;
    });
    document.getElementById('onsite-schedule-section')?.classList.toggle('hidden', !hasOnsite);
    updateDeadlinePickerConstraints();
    if (hasOnsite) {
      if (!appState.eventSchedules.length) initEventSchedulesDefault();
      if (hasStudioOnly) {
        let changed = false;
        appState.eventSchedules.forEach(function (sc) {
          if (!String(sc.location || '').trim()) {
            sc.location = 'ห้องสตูดิโอ งานเทคโนโลยีการศึกษา';
            changed = true;
          }
        });
        if (changed) renderEventSchedules();
      }
      redrawScheduleCalendars();
      evaluateScheduleConflicts();
      loadBusySlots();
    }
  }

  async function loadBusySlots() {
    try {
      if (window.CRA_API && typeof window.CRA_API.request === 'function' && !window.CRA_API.isDemoMode()) {
        const res = await window.CRA_API.request('getBusySlots', {}, true);
        if (res && res.success) {
          appState.totalStaffCount = Math.max(1, Number(res.totalStaff || 1));
          appState.busySlots = (res.slots || []).map(function (sl) {
            const st = formatSheetsTime(sl.startTime, sl.isHoliday ? '00:00' : '09:00');
            const et = formatSheetsTime(sl.endTime, sl.isHoliday ? '23:59' : '12:00');
            const ids = Array.isArray(sl.assignedStaffIds) ? sl.assignedStaffIds : [];
            const isFullDay = sl.isFullDay !== undefined
              ? Boolean(sl.isFullDay)
              : (Boolean(sl.isHoliday) && timeToMinutesLocal(st) <= 0 && timeToMinutesLocal(et) >= 1439);
            return {
              date: formatSheetsDate(sl.date),
              startTime: st,
              endTime: et,
              isStudio: Boolean(sl.isStudio),
              isHoliday: Boolean(sl.isHoliday),
              isFullDay: isFullDay,
              holidayTitle: sl.holidayTitle || '',
              holidayCategory: sl.holidayCategory || '',
              staffCount: sl.staffCount !== undefined ? Number(sl.staffCount) : (ids.length > 0 ? ids.length : 1),
              assignedStaffIds: ids
            };
          }).filter(function (sl) { return Boolean(sl.date); });
          appState.holidays = (res.holidays || []).map(function (h) {
            const st = formatSheetsTime(h.startTime, '00:00');
            const et = formatSheetsTime(h.endTime, '23:59');
            const isFullDay = h.isFullDay !== undefined
              ? Boolean(h.isFullDay)
              : (timeToMinutesLocal(st) <= 0 && timeToMinutesLocal(et) >= 1439);
            return {
              id: h.id || '',
              date: formatSheetsDate(h.date),
              title: h.title || 'วันหยุด',
              category: h.category || 'วันหยุดราชการ',
              startTime: isFullDay ? '00:00' : st,
              endTime: isFullDay ? '23:59' : et,
              isFullDay: isFullDay
            };
          }).filter(function (h) { return Boolean(h.date); });
          redrawScheduleCalendars();
          evaluateScheduleConflicts();
          if (appState.currentView === 'calendar') renderCalendar();
          return;
        }
      }
    } catch (e) {
      console.error('loadBusySlots error:', e);
    }
    const fallbackSlots = [];
    (appState.requests || []).forEach(function (r) {
      if (r.Status === 'Cancelled' || r.Status === 'Completed') return;
      const svcStr = String(r.Services_List || '');
      const isStudio = svcStr.indexOf('สตูดิโอ') > -1 || (r.Service_Details && r.Service_Details.video && String(r.Service_Details.video.eduLocation || '').indexOf('สตูดิโอ') > -1);
      const studioPkg = String((r.Service_Details && r.Service_Details.studio && r.Service_Details.studio.packageType) || '');
      const isStudioSpaceOnly = isStudio && svcStr.indexOf('ถ่ายภาพนิ่ง') === -1 && svcStr.indexOf('วิดีโอ') === -1 && studioPkg.indexOf('Space Only') > -1;
      const staffSet = {};
      (r.Subtasks || []).forEach(function (sub) {
        (sub.assignees || []).forEach(function (a) {
          const k = String(a.userId || a.email || '').trim().toLowerCase();
          if (k) staffSet[k] = true;
        });
      });
      const assignedIds = Object.keys(staffSet);
      const scs = (r.Service_Details && Array.isArray(r.Service_Details.eventSchedules) && r.Service_Details.eventSchedules.length)
        ? r.Service_Details.eventSchedules
        : (r.Event_Date ? [{ date: r.Event_Date, startTime: r.Start_Time || '09:00', endTime: r.End_Time || '12:00' }] : []);
      scs.forEach(function (sc) {
        const d = formatSheetsDate(sc.date);
        if (!d) return;
        fallbackSlots.push({
          date: d,
          startTime: formatSheetsTime(sc.startTime, '09:00'),
          endTime: formatSheetsTime(sc.endTime, '12:00'),
          isStudio: isStudio,
          isHoliday: false,
          isFullDay: false,
          staffCount: assignedIds.length > 0 ? assignedIds.length : (isStudioSpaceOnly ? 0 : 1),
          assignedStaffIds: assignedIds
        });
      });
    });
    appState.busySlots = fallbackSlots;
    appState.totalStaffCount = Math.max(1, (appState.staffList && appState.staffList.length) ? appState.staffList.length : 3);
    redrawScheduleCalendars();
    evaluateScheduleConflicts();
  }

  function timeToMinutesLocal(tStr) {
    const parts = String(tStr || '00:00').split(':');
    return (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
  }

  function minutesToTimeLocal(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  function formatDateObjToIso(d) {
    if (!d || isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function getGraphicMinDeadlineIso() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 7);
    return formatDateObjToIso(d);
  }

  function hasGraphicServiceSelected() {
    return appState.selectedServices.some(function (s) {
      return s.indexOf('กราฟิก') > -1;
    });
  }

  function updateDeadlinePickerConstraints() {
    const el = document.getElementById('req-deadline');
    const hintEl = document.getElementById('req-deadline-leadtime-hint');
    const needGraphicLead = hasGraphicServiceSelected();
    const minIso = needGraphicLead ? getGraphicMinDeadlineIso() : null;

    if (el && el._flatpickr) {
      el._flatpickr.set('minDate', minIso);
      const curVal = formatSheetsDate(el.value);
      if (minIso && curVal && curVal < minIso) {
        el._flatpickr.clear();
      }
    }
    if (hintEl) {
      if (needGraphicLead) {
        hintEl.textContent = 'บริการผลิตสื่อกราฟิกต้องกำหนดวันรับผลงานล่วงหน้าอย่างน้อย 7 วัน (เลือกได้เร็วสุดวันที่ ' + formatDateDMY(minIso) + ')';
        hintEl.classList.remove('hidden');
      } else {
        hintEl.textContent = '';
        hintEl.classList.add('hidden');
      }
    }
  }

  function isTimeOverlapLocal(s1, e1, s2, e2) {
    const a1 = timeToMinutesLocal(s1 || '09:00');
    const b1 = Math.max(a1 + 30, timeToMinutesLocal(e1 || '12:00'));
    const a2 = timeToMinutesLocal(s2 || '09:00');
    const b2 = Math.max(a2 + 30, timeToMinutesLocal(e2 || '12:00'));
    return a1 < b2 && a2 < b1;
  }

  function getCurrentRequestNeeds() {
    const svcs = appState.selectedServices || [];
    const hasStudioSvc = svcs.some(function (s) { return s.indexOf('สตูดิโอ') > -1; });
    const hasEduStudio = Boolean(document.getElementById('video-format-edu-cb')?.checked) &&
      String(document.querySelector('input[name="video-edu-location"]:checked')?.value || '').indexOf('สตูดิโอ') > -1;
    const reqNeedsStudio = hasStudioSvc || hasEduStudio;

    const studioPkg = String(document.querySelector('input[name="studio-package"]:checked')?.value || '');
    const isStudioSpaceOnly = reqNeedsStudio &&
      !svcs.some(function (s) { return s.indexOf('ถ่ายภาพนิ่ง') > -1 || s.indexOf('วิดีโอ') > -1; }) &&
      studioPkg.indexOf('Space Only') > -1;
    return {
      needsStudio: reqNeedsStudio,
      needsStaff: !isStudioSpaceOnly
    };
  }

  function countConcurrentStaffUsedLocal(overlappingSlots) {
    const uniqueAssigned = {};
    let tentativeCount = 0;
    (overlappingSlots || []).forEach(function (sl) {
      if (sl.isHoliday) return;
      const ids = Array.isArray(sl.assignedStaffIds) ? sl.assignedStaffIds : [];
      if (ids.length > 0) {
        ids.forEach(function (id) { uniqueAssigned[String(id)] = true; });
      } else {
        tentativeCount += Number(sl.staffCount || 0);
      }
    });
    return Object.keys(uniqueAssigned).length + tentativeCount;
  }

  function isSegmentBlockedForCurrentRequest(daySlots, segStart, segEnd, needs, totalStaff) {
    const segSlots = (daySlots || []).filter(function (sl) {
      const a = timeToMinutesLocal(sl.startTime || '09:00');
      const b = Math.max(a + 30, timeToMinutesLocal(sl.endTime || '12:00'));
      return segStart < b && a < segEnd;
    });
    if (!segSlots.length) return false;
    if (segSlots.some(function (sl) { return sl.isHoliday; })) return true;
    if (needs.needsStudio && segSlots.some(function (sl) { return !sl.isHoliday && sl.isStudio; })) return true;
    if (needs.needsStaff) {
      const used = countConcurrentStaffUsedLocal(segSlots);
      if (used >= totalStaff) return true;
    }
    return false;
  }

  function getDayAvailability(isoDate) {
    const empty = { status: 'available', isHoliday: false, isFullDayHoliday: false, holidayTitle: '', holidayCategory: '', blockedRanges: [], morningFree: true, afternoonFree: true };
    if (!isoDate) return empty;

    const dayHolidays = (appState.holidays || []).filter(function (h) { return h.date === isoDate; });
    const fullHoliday = dayHolidays.find(function (h) { return h.isFullDay; });
    if (fullHoliday) {
      return {
        status: 'full',
        isHoliday: true,
        isFullDayHoliday: true,
        holidayTitle: fullHoliday.title || 'วันหยุด',
        holidayCategory: fullHoliday.category || 'วันหยุดราชการ',
        blockedRanges: [{ start: '00:00', end: '23:59', label: fullHoliday.title || 'วันหยุด' }],
        morningFree: false,
        afternoonFree: false
      };
    }

    const daySlots = (appState.busySlots || []).filter(function (sl) { return sl.date === isoDate; });
    if (!daySlots.length) return empty;

    const needs = getCurrentRequestNeeds();
    const totalStaff = Math.max(1, Number(appState.totalStaffCount || 3));
    const blockedIntervals = [];

    for (let m = 510; m < 990; m += 30) {
      const segStart = m;
      const segEnd = m + 30;
      const isBlocked = isSegmentBlockedForCurrentRequest(daySlots, segStart, segEnd, needs, totalStaff);
      if (isBlocked) {
        if (blockedIntervals.length && blockedIntervals[blockedIntervals.length - 1].end === segStart) {
          blockedIntervals[blockedIntervals.length - 1].end = segEnd;
        } else {
          blockedIntervals.push({ start: segStart, end: segEnd });
        }
      }
    }

    if (!blockedIntervals.length) return empty;

    const hasFreeWindow = function (winStart, winEnd) {
      let freeStreak = 0;
      for (let m = winStart; m < winEnd; m += 30) {
        const hit = blockedIntervals.some(function (iv) { return m < iv.end && iv.start < (m + 30); });
        if (!hit) {
          freeStreak += 30;
          if (freeStreak >= 60) return true;
        } else {
          freeStreak = 0;
        }
      }
      return false;
    };

    const morningFree = hasFreeWindow(510, 720);
    const afternoonFree = hasFreeWindow(780, 990);
    const blockedRanges = blockedIntervals.map(function (iv) {
      return {
        start: minutesToTimeLocal(iv.start),
        end: minutesToTimeLocal(iv.end),
        label: minutesToTimeLocal(iv.start) + '-' + minutesToTimeLocal(iv.end) + ' น.'
      };
    });

    const partialHoliday = dayHolidays[0] || null;
    const status = (!morningFree && !afternoonFree) ? 'full' : 'partial';
    return {
      status: status,
      isHoliday: Boolean(partialHoliday),
      isFullDayHoliday: false,
      holidayTitle: partialHoliday ? partialHoliday.title : '',
      holidayCategory: partialHoliday ? partialHoliday.category : '',
      blockedRanges: blockedRanges,
      morningFree: morningFree,
      afternoonFree: afternoonFree
    };
  }

  function redrawScheduleCalendars() {
    document.querySelectorAll('.cra-schedule-date').forEach(function (inp) {
      if (inp._flatpickr) {
        inp._flatpickr.set('disable', [
          function (dateObj) {
            const iso = formatDateObjToIso(dateObj);
            return getDayAvailability(iso).status === 'full';
          }
        ]);
        inp._flatpickr.redraw();
      }
    });
  }

  function initEventSchedulesDefault() {
    appState.eventSchedules = [{ date: '', startTime: '09:00', endTime: '12:00', location: '' }];
    renderEventSchedules();
  }

  function renderEventSchedules() {
    const listEl = document.getElementById('event-schedules-list');
    if (!listEl) return;

    const clearBtn = document.getElementById('btn-clear-schedules');
    if (clearBtn) clearBtn.classList.toggle('hidden', appState.eventSchedules.length <= 1);

    const hasStudioOnly = appState.selectedServices.length > 0 && appState.selectedServices.every(function (s) {
      return s.indexOf('สตูดิโอ') > -1;
    });

    listEl.innerHTML = appState.eventSchedules.map(function (sc, idx) {
      const locPlaceholder = hasStudioOnly
        ? 'ห้องสตูดิโอ งานเทคโนโลยีการศึกษา'
        : 'เช่น หอประชุมใหญ่ อาคารสำนักงานราชวิทยาลัยจุฬาภรณ์';
      return (
        '<div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="text-sm font-bold text-blue-700 dark:text-blue-400">วันจัดกิจกรรม / ถ่ายทำที่ ' + (idx + 1) + '</span>' +
            (appState.eventSchedules.length > 1
              ? '<button type="button" data-sc-remove="' + idx + '" class="px-3 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-sm font-semibold">ลบวันนี้ออก</button>'
              : '') +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">' +
            '<div>' +
              '<label class="block text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1">วันที่ (วว/ดด/ปปปป) *</label>' +
              '<input type="text" autocomplete="off" data-sc-idx="' + idx + '" data-sc-field="date" value="' + escapeAttr(sc.date || '') + '" placeholder="วว/ดด/ปปปป" class="cra-input cra-schedule-date" />' +
            '</div>' +
            '<div>' +
              '<label class="block text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1">เวลาเริ่ม</label>' +
              '<div class="relative">' +
                '<input type="text" readonly data-sc-idx="' + idx + '" data-sc-field="startTime" value="' + escapeAttr(sc.startTime || '09:00') + '" class="cra-input cra-time-picker pr-10 cursor-pointer" />' +
                '<i data-lucide="clock" class="w-4 h-4 text-slate-500 dark:text-slate-300 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>' +
              '</div>' +
            '</div>' +
            '<div>' +
              '<label class="block text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1">เวลาสิ้นสุด</label>' +
              '<div class="relative">' +
                '<input type="text" readonly data-sc-idx="' + idx + '" data-sc-field="endTime" value="' + escapeAttr(sc.endTime || '12:00') + '" class="cra-input cra-time-picker pr-10 cursor-pointer" />' +
                '<i data-lucide="clock" class="w-4 h-4 text-slate-500 dark:text-slate-300 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div data-sc-hint-idx="' + idx + '" class="hidden"></div>' +
          '<div>' +
            '<label class="block text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1">สถานที่จัดกิจกรรม / ถ่ายทำ *</label>' +
            '<input type="text" data-sc-idx="' + idx + '" data-sc-field="location" value="' + escapeAttr(sc.location || '') + '" placeholder="' + escapeAttr(locPlaceholder) + '" class="cra-input" />' +
          '</div>' +
        '</div>'
      );
    }).join('');

    if (typeof window.flatpickr === 'function') {
      const thLocale = getThaiFlatpickrLocale();
      listEl.querySelectorAll('.cra-schedule-date').forEach(function (inp) {
        const i = Number(inp.getAttribute('data-sc-idx'));
        window.flatpickr(inp, {
          locale: thLocale,
          dateFormat: 'Y-m-d',
          altInput: true,
          altFormat: 'd/m/Y',
          altInputClass: inp.className.replace('cra-schedule-date', '').trim(),
          defaultDate: appState.eventSchedules[i]?.date || null,
          allowInput: false,
          disableMobile: true,
          disable: [
            function (dateObj) {
              const iso = formatDateObjToIso(dateObj);
              return getDayAvailability(iso).status === 'full';
            }
          ],
          onDayCreate: function (_dObj, _dStr, _fp, dayElem) {
            const iso = formatDateObjToIso(dayElem.dateObj);
            const info = getDayAvailability(iso);
            if (info.status === 'full') {
              dayElem.classList.add('cra-day-full');
              dayElem.title = info.isFullDayHoliday
                ? ((info.holidayCategory || 'วันหยุด') + ': ' + info.holidayTitle + ' (ปิดรับงานทั้งวัน)')
                : 'คิวเต็มทั้งวัน (ล็อกไม่ให้เลือก)';
            } else if (info.status === 'partial') {
              dayElem.classList.add('cra-day-partial');
              const busyText = info.blockedRanges.map(function (b) { return b.label; }).join(', ');
              const holPrefix = info.isHoliday ? ((info.holidayTitle || 'ปิดรับงานบางช่วง') + ' • ') : '';
              const freePart = info.afternoonFree && !info.morningFree
                ? 'ว่างช่วงบ่าย'
                : (info.morningFree && !info.afternoonFree ? 'ว่างช่วงเช้า' : 'มีช่วงเวลาว่างบางส่วน');
              dayElem.title = holPrefix + 'ไม่ว่างช่วง ' + busyText + ' (' + freePart + ')';
            }
          },
          onOpen: function (_selectedDates, _dateStr, fp) {
            fp.redraw();
          },
          onChange: function (_selectedDates, dateStr) {
            if (appState.eventSchedules[i]) {
              appState.eventSchedules[i].date = dateStr || '';
              inp.value = dateStr || '';
              evaluateScheduleConflicts();
            }
          }
        });
      });
    }

    listEl.querySelectorAll('[data-sc-idx]').forEach(function (el) {
      const f = el.getAttribute('data-sc-field');
      if (f === 'date' && typeof window.flatpickr === 'function') return;
      const syncField = function () {
        const i = Number(el.getAttribute('data-sc-idx'));
        if (appState.eventSchedules[i]) {
          appState.eventSchedules[i][f] = el.value;
          if (f === 'startTime' || f === 'endTime' || f === 'date') evaluateScheduleConflicts();
        }
      };
      el.addEventListener('input', syncField);
      if (el.type === 'time' || el.classList.contains('cra-time-picker')) el.addEventListener('change', syncField);
    });

    listEl.querySelectorAll('[data-sc-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.eventSchedules.splice(Number(btn.getAttribute('data-sc-remove')), 1);
        renderEventSchedules();
        evaluateScheduleConflicts();
      });
    });

    evaluateScheduleConflicts();
    refreshIcons();
  }

  function evaluateScheduleConflicts() {
    const alertBox = document.getElementById('schedule-conflict-alert');
    const nextBtn = document.getElementById('btn-wizard-next-2');
    const messages = [];
    let hasBlockingConflict = false;

    const hasOnsite = appState.selectedServices.some(function (s) {
      return s.indexOf('ถ่ายภาพนิ่ง') > -1 || s.indexOf('วิดีโอ') > -1 || s.indexOf('สตูดิโอ') > -1;
    });

    if (!hasOnsite) {
      if (alertBox) { alertBox.classList.add('hidden'); alertBox.innerHTML = ''; }
      if (nextBtn) nextBtn.disabled = false;
      return { hasBlockingConflict: false };
    }

    const needs = getCurrentRequestNeeds();
    const totalStaff = Math.max(1, Number(appState.totalStaffCount || 3));

    (appState.eventSchedules || []).forEach(function (sc, idx) {
      const hintEl = document.querySelector('[data-sc-hint-idx="' + idx + '"]');
      const iso = formatSheetsDate(sc.date);
      if (!iso) {
        if (hintEl) { hintEl.classList.add('hidden'); hintEl.innerHTML = ''; }
        return;
      }

      const st = formatSheetsTime(sc.startTime, '09:00');
      const et = formatSheetsTime(sc.endTime, '12:00');
      if (timeToMinutesLocal(et) <= timeToMinutesLocal(st)) {
        hasBlockingConflict = true;
        messages.push('วันที่ ' + (idx + 1) + ' (' + formatDateDMY(iso) + '): เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
        if (hintEl) {
          hintEl.className = 'p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 font-semibold';
          hintEl.textContent = '⚠️ เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น';
        }
        return;
      }

      const dayInfo = getDayAvailability(iso);
      const overlapping = (appState.busySlots || []).filter(function (sl) {
        return sl.date === iso && isTimeOverlapLocal(st, et, sl.startTime, sl.endTime);
      });

      const hitHoliday = overlapping.find(function (sl) { return sl.isHoliday; });
      const hitStudio = needs.needsStudio ? overlapping.find(function (sl) { return !sl.isHoliday && sl.isStudio; }) : null;

      let maxUsedStaff = 0;
      if (needs.needsStaff) {
        const a = timeToMinutesLocal(st);
        const b = Math.max(a + 30, timeToMinutesLocal(et));
        for (let m = a; m < b; m += 30) {
          const segEnd = Math.min(b, m + 30);
          const segSlots = overlapping.filter(function (sl) {
            if (sl.isHoliday) return false;
            const sa = timeToMinutesLocal(sl.startTime || '09:00');
            const sb = Math.max(sa + 30, timeToMinutesLocal(sl.endTime || '12:00'));
            return m < sb && sa < segEnd;
          });
          const used = countConcurrentStaffUsedLocal(segSlots);
          if (used > maxUsedStaff) maxUsedStaff = used;
        }
      }
      const staffFull = needs.needsStaff && maxUsedStaff >= totalStaff;

      if (hitHoliday || hitStudio || staffFull) {
        hasBlockingConflict = true;
        let reasonText = '';
        if (hitHoliday) {
          const holRange = hitHoliday.isFullDay ? 'ทั้งวัน' : ('ช่วง ' + hitHoliday.startTime + '–' + hitHoliday.endTime + ' น.');
          reasonText = 'ปิดรับงาน (' + holRange + '): ' + (hitHoliday.holidayTitle || 'วันหยุด');
        } else if (hitStudio) {
          reasonText = 'ห้องสตูดิโอถูกจองแล้วช่วง ' + hitStudio.startTime + '–' + hitStudio.endTime + ' น.';
        } else {
          reasonText = 'ทีมงานติดภารกิจครบทุกท่านแล้ว (' + maxUsedStaff + '/' + totalStaff + ' คน)';
        }
        messages.push('วันที่ ' + (idx + 1) + ' (' + formatDateDMY(iso) + ') เวลา ' + st + '–' + et + ' น. — ' + reasonText);

        if (hintEl) {
          let quickBtn = '';
          if (!dayInfo.isFullDayHoliday) {
            if (dayInfo.afternoonFree && timeToMinutesLocal(st) < 780) {
              quickBtn = ' <button type="button" data-quick-slot="' + idx + '" data-qs="13:00" data-qe="16:00" class="mt-2 sm:mt-0 sm:ml-2 px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold">เลือกช่วงบ่ายแทน (13:00–16:00 น.)</button>';
            } else if (dayInfo.morningFree && timeToMinutesLocal(st) >= 720) {
              quickBtn = ' <button type="button" data-quick-slot="' + idx + '" data-qs="09:00" data-qe="12:00" class="mt-2 sm:mt-0 sm:ml-2 px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold">เลือกช่วงเช้าแทน (09:00–12:00 น.)</button>';
            }
          }
          hintEl.className = 'p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2';
          hintEl.innerHTML = '<span>⚠️ ' + window.CRA_UI.escapeHtml(reasonText) + '</span>' + quickBtn;
          hintEl.querySelector('[data-quick-slot]')?.addEventListener('click', function (ev) {
            const b = ev.currentTarget;
            const targetIdx = Number(b.getAttribute('data-quick-slot'));
            if (appState.eventSchedules[targetIdx]) {
              appState.eventSchedules[targetIdx].startTime = b.getAttribute('data-qs');
              appState.eventSchedules[targetIdx].endTime = b.getAttribute('data-qe');
              renderEventSchedules();
            }
          });
        }
      } else if (hintEl) {
        const remainText = (needs.needsStaff && maxUsedStaff > 0)
          ? ' (เหลือทีมงานว่างอีก ' + (totalStaff - maxUsedStaff) + '/' + totalStaff + ' คน)'
          : '';
        hintEl.className = 'p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 font-semibold';
        hintEl.textContent = '✓ ช่วงเวลา ' + st + '–' + et + ' น. ว่างสามารถจองได้' + remainText;
      }
    });

    if (alertBox) {
      if (hasBlockingConflict) {
        alertBox.classList.remove('hidden');
        alertBox.innerHTML = '<div class="font-bold">ไม่สามารถจองช่วงเวลาที่เลือกได้:</div>' +
          messages.map(function (m) { return '<div>• ' + window.CRA_UI.escapeHtml(m) + '</div>'; }).join('');
      } else {
        alertBox.classList.add('hidden');
        alertBox.innerHTML = '';
      }
    }
    if (nextBtn) nextBtn.disabled = hasBlockingConflict;
    return { hasBlockingConflict: hasBlockingConflict };
  }

  function getServiceKeyByName(name) {
    const s = String(name || '');
    if (s.indexOf('ถ่ายภาพนิ่ง') > -1) return 'photo';
    if (s.indexOf('วิดีโอ') > -1) return 'video';
    if (s.indexOf('กราฟิก') > -1) return 'graphic';
    if (s.indexOf('ประชาสัมพันธ์') > -1) return 'pr';
    if (s.indexOf('สตูดิโอ') > -1) return 'studio';
    return '';
  }

  function goToWizardStep(step) {
    const target = Math.max(1, Math.min(4, Number(step || 1)));
    appState.activeWizardStep = target;

    [1, 2, 3, 4].forEach(function (n) {
      document.getElementById('wizard-panel-' + n)?.classList.toggle('hidden', n !== target);
    });

    const counterEl = document.getElementById('wizard-step-counter');
    if (counterEl) counterEl.textContent = 'ขั้นตอนที่ ' + target + ' จาก 4';

    const fillEl = document.getElementById('wizard-progress-fill');
    if (fillEl) fillEl.style.width = ((target - 1) / 3 * 100) + '%';

    document.querySelectorAll('[data-wizard-step-btn]').forEach(function (btn) {
      const n = Number(btn.getAttribute('data-wizard-step-btn'));
      btn.classList.toggle('active', n === target);
      btn.classList.toggle('completed', n < target);
    });

    if (target === 2) updateScheduleVisibility();
    if (target === 3) renderServiceTabs();
    if (target === 4) renderWizardReview();

    refreshIcons();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderServiceTabs() {
    const keys = appState.selectedServices.map(getServiceKeyByName).filter(Boolean);
    const tabsWrap = document.getElementById('wizard-service-tabs');
    if (tabsWrap) {
      tabsWrap.innerHTML = appState.selectedServices.map(function (name) {
        return '<span class="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold">' + window.CRA_UI.escapeHtml(name) + '</span>';
      }).join('');
    }
    ['photo', 'video', 'graphic', 'pr', 'studio'].forEach(function (k) {
      document.getElementById('fields-' + k)?.classList.toggle('hidden', keys.indexOf(k) === -1);
    });
  }

  const GRAPHIC_CATALOG = {
    'ภาพนิ่ง (Static Graphic)': {
      'โปสเตอร์ / ประชาสัมพันธ์ (Poster)': ['A3 แนวตั้ง (พิมพ์)', 'A4 แนวตั้ง', '1080x1350 (4:5 ออนไลน์)', 'ระบุขนาดเอง'],
      'ภาพโซเชียล (Facebook / IG)': ['1080x1350 (4:5 แนวตั้ง)', '1200x630 (แนวนอน)', '1080x1080 (1:1 จัตุรัส)', '1080x1920 (Story)'],
      'LINE OA (Rich Message / Banner)': ['1040x1040 (จัตุรัส)', '1040x1350 (แนวตั้ง)', '1200x800 (Rich Message)'],
      'สไลด์นำเสนอ (Slide / Presentation)': ['1920x1080 (16:9)', 'A4 แนวนอน'],
      'อินโฟกราฟิก (Infographic)': ['1080x1920 (แนวตั้งยาว)', '1080x1350 (4:5)', 'A3 แนวตั้ง'],
      'สื่อสิ่งพิมพ์ / ป้าย (Print / Backdrop)': ['Roll-up 80x200 ซม.', 'Backdrop เวที', 'ป้ายไวนิล / ระบุขนาดเอง']
    },
    'ภาพเคลื่อนไหว (Motion Graphic)': {
      'วิดีโอกราฟิกสั้น (Short Motion Graphic)': ['1920x1080 (16:9 แนวนอน)', '1080x1920 (9:16 แนวตั้ง Reels)', '1080x1080 (1:1 จัตุรัส)'],
      'แบนเนอร์เคลื่อนไหว (Animated Banner / GIF)': ['1080x1350 (4:5 แนวตั้ง)', '1080x1080 (1:1 จัตุรัส)', '1920x1080 (16:9 แนวนอน)'],
      'Intro / Outro วิดีโอ': ['1920x1080 (16:9 Full HD)', '3840x2160 (4K)'],
      'จอ LED เคลื่อนไหว (LED Motion)': ['1920x1080 (16:9)', 'ขนาดจอ LED หอประชุม / ระบุเอง']
    }
  };

  function initGraphicItemsDefault() {
    if (!appState.graphicItems.length) {
      appState.graphicItems = [{
        mediaType: 'ภาพนิ่ง (Static Graphic)',
        channel: 'ภาพโซเชียล (Facebook / IG)',
        size: '1080x1350 (4:5 แนวตั้ง)',
        duration: '',
        quantity: 1
      }];
    }
    renderGraphicItems();
  }

  function renderGraphicItems() {
    const listEl = document.getElementById('graphic-items-list');
    if (!listEl) return;

    const mediaTypes = Object.keys(GRAPHIC_CATALOG);

    listEl.innerHTML = appState.graphicItems.map(function (it, idx) {
      const mType = GRAPHIC_CATALOG[it.mediaType] ? it.mediaType : mediaTypes[0];
      const channelsMap = GRAPHIC_CATALOG[mType];
      const channels = Object.keys(channelsMap);
      const chVal = channelsMap[it.channel] ? it.channel : channels[0];
      const sizes = channelsMap[chVal] || ['ระบุขนาดเอง'];
      const isMotion = mType.indexOf('เคลื่อนไหว') > -1;

      return (
        '<div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-purple-200/80 dark:border-purple-800/60 space-y-3">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="text-xs sm:text-sm font-bold text-purple-700 dark:text-purple-300">ชิ้นงานกราฟิกที่ ' + (idx + 1) + '</span>' +
            (appState.graphicItems.length > 1
              ? '<button type="button" data-g-remove="' + idx + '" class="px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold">ลบชิ้นงานนี้</button>'
              : '') +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3 items-end">' +
            '<div class="md:col-span-3">' +
              '<label class="block text-[11px] font-semibold text-slate-500 mb-1">ประเภทสื่อ</label>' +
              '<select data-g-idx="' + idx + '" data-g-field="mediaType" class="cra-input !py-2 !text-xs">' +
                mediaTypes.map(function (mt) { return '<option value="' + escapeAttr(mt) + '"' + (mt === mType ? ' selected' : '') + '>' + window.CRA_UI.escapeHtml(mt) + '</option>'; }).join('') +
              '</select>' +
            '</div>' +
            '<div class="md:col-span-4">' +
              '<label class="block text-[11px] font-semibold text-slate-500 mb-1">รูปแบบ / ช่องทาง</label>' +
              '<select data-g-idx="' + idx + '" data-g-field="channel" class="cra-input !py-2 !text-xs">' +
                channels.map(function (c) { return '<option value="' + escapeAttr(c) + '"' + (c === chVal ? ' selected' : '') + '>' + window.CRA_UI.escapeHtml(c) + '</option>'; }).join('') +
              '</select>' +
            '</div>' +
            '<div class="md:col-span-3">' +
              '<label class="block text-[11px] font-semibold text-slate-500 mb-1">ขนาด (Size)</label>' +
              '<select data-g-idx="' + idx + '" data-g-field="size" class="cra-input !py-2 !text-xs">' +
                sizes.map(function (sz) { return '<option value="' + escapeAttr(sz) + '"' + (sz === it.size ? ' selected' : '') + '>' + window.CRA_UI.escapeHtml(sz) + '</option>'; }).join('') +
              '</select>' +
            '</div>' +
            '<div class="md:col-span-2">' +
              '<label class="block text-[11px] font-semibold text-slate-500 mb-1">จำนวน (ชิ้น)</label>' +
              '<input type="number" min="1" data-g-idx="' + idx + '" data-g-field="quantity" value="' + (it.quantity || 1) + '" class="cra-input !py-2 !text-xs text-center" />' +
            '</div>' +
          '</div>' +
          (isMotion
            ? '<div class="pt-1">' +
                '<input type="text" data-g-idx="' + idx + '" data-g-field="duration" value="' + escapeAttr(it.duration || '') + '" placeholder="ระบุความยาวภาพเคลื่อนไหวโดยประมาณ เช่น 15 วินาที, 30 วินาที, Loop 10 วินาที" class="cra-input !py-1.5 !text-xs" />' +
              '</div>'
            : '') +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-g-idx]').forEach(function (el) {
      const handler = function () {
        const i = Number(el.getAttribute('data-g-idx'));
        const f = el.getAttribute('data-g-field');
        const target = appState.graphicItems[i];
        if (!target) return;

        if (f === 'mediaType') {
          target.mediaType = el.value;
          const nextChs = Object.keys(GRAPHIC_CATALOG[target.mediaType] || {});
          target.channel = nextChs[0] || '';
          const nextSizes = (GRAPHIC_CATALOG[target.mediaType] && GRAPHIC_CATALOG[target.mediaType][target.channel]) || [];
          target.size = nextSizes[0] || 'ระบุขนาดเอง';
          if (target.mediaType.indexOf('เคลื่อนไหว') === -1) target.duration = '';
          renderGraphicItems();
          return;
        }
        if (f === 'channel') {
          target.channel = el.value;
          const nextSizes = (GRAPHIC_CATALOG[target.mediaType] && GRAPHIC_CATALOG[target.mediaType][target.channel]) || [];
          target.size = nextSizes[0] || 'ระบุขนาดเอง';
          renderGraphicItems();
          return;
        }
        target[f] = f === 'quantity' ? Math.max(1, Number(el.value || 1)) : el.value;
      };
      el.addEventListener('change', handler);
      el.addEventListener('input', handler);
    });

    listEl.querySelectorAll('[data-g-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.graphicItems.splice(Number(btn.getAttribute('data-g-remove')), 1);
        renderGraphicItems();
      });
    });
  }

  function formatMinutesToThaiDuration(totalMins) {
    const mins = Math.max(0, Math.round(Number(totalMins || 0)));
    if (!mins) return '0 นาที';
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hrs > 0 && rem > 0) return mins + ' นาที (' + hrs + ' ชม. ' + rem + ' นาที)';
    if (hrs > 0) return mins + ' นาที (' + hrs + ' ชั่วโมง)';
    return mins + ' นาที';
  }

  function updateVideoEduTotalDuration() {
    const lessons = Number(document.getElementById('video-edu-lessons')?.value || 0);
    const minsPerLesson = Number(document.getElementById('video-edu-mins-per-lesson')?.value || 0);
    const displayEl = document.getElementById('video-edu-total-duration-display');
    if (!displayEl) return;

    if (lessons > 0 && minsPerLesson > 0) {
      const total = lessons * minsPerLesson;
      displayEl.textContent = formatMinutesToThaiDuration(total);
    } else {
      displayEl.textContent = 'กรอกจำนวนบทและเวลาต่อบท';
    }
  }

  function renderVideoFormatSpecs() {
    const wrap = document.getElementById('video-format-specs-wrap');
    const listEl = document.getElementById('video-format-specs-list');
    if (!wrap || !listEl) return;

    // รายการ "สื่อการสอน" มีกล่องกรอกจำนวนบทเรียน + คำนวณเวลารวมแยกเฉพาะแล้ว จึงไม่แสดงซ้ำในตารางนี้
    const checkedFormats = Array.from(document.querySelectorAll('.video-format-cb:checked'))
      .map(function (cb) { return cb.value; })
      .filter(function (fmt) { return fmt.indexOf('สื่อการสอน') === -1; });

    wrap.classList.toggle('hidden', checkedFormats.length === 0);
    if (!checkedFormats.length) {
      listEl.innerHTML = '';
      return;
    }

    const getPlaceholder = function (fmt) {
      if (fmt.indexOf('คลิปสั้น') > -1) return 'เช่น 1-3 นาที / คลิป';
      if (fmt.indexOf('ฉบับเต็ม') > -1) return 'เช่น ตลอดงาน ประมาณ 2 ชม.';
      if (fmt.indexOf('สื่อการสอน') > -1) return 'เช่น ตอนละ 15-20 นาที';
      if (fmt.indexOf('ถ่ายทอดสด') > -1) return 'เช่น 09:00-12:00 น. (3 ชม.)';
      return 'เช่น 3-5 นาที';
    };

    listEl.innerHTML = checkedFormats.map(function (fmt, idx) {
      const saved = appState.videoFormatSpecs[fmt] || { quantity: 1, duration: '' };
      appState.videoFormatSpecs[fmt] = saved;
      const isLive = fmt.indexOf('ถ่ายทอดสด') > -1;
      const unitLabel = isLive ? 'รอบ/ครั้ง' : 'ชิ้น';

      return (
        '<div class="p-3.5 rounded-xl bg-white/95 dark:bg-slate-900/75 border border-orange-200 dark:border-orange-800/60 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">' +
          '<div class="sm:col-span-5 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(fmt) + '</div>' +
          '<div class="sm:col-span-3 flex items-center gap-2">' +
            '<span class="text-xs font-semibold text-slate-500 shrink-0">จำนวน:</span>' +
            '<input type="number" min="1" data-vf-idx="' + idx + '" data-vf-field="quantity" value="' + (saved.quantity || 1) + '" class="cra-input !py-1.5 !text-sm" />' +
            '<span class="text-xs text-slate-500 shrink-0">' + unitLabel + '</span>' +
          '</div>' +
          '<div class="sm:col-span-4">' +
            '<input type="text" data-vf-idx="' + idx + '" data-vf-field="duration" value="' + escapeAttr(saved.duration || '') + '" placeholder="' + escapeAttr(getPlaceholder(fmt)) + '" class="cra-input !py-1.5 !text-xs" />' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-vf-idx]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        const fmt = checkedFormats[Number(inp.getAttribute('data-vf-idx'))];
        const field = inp.getAttribute('data-vf-field');
        if (!fmt) return;
        appState.videoFormatSpecs[fmt] = appState.videoFormatSpecs[fmt] || { quantity: 1, duration: '' };
        appState.videoFormatSpecs[fmt][field] = field === 'quantity'
          ? Math.max(1, Number(inp.value || 1))
          : inp.value.trim();
      });
    });
  }

  function collectServiceDetails() {
    const details = {};
    if (appState.selectedServices.some(function (s) { return s.indexOf('ถ่ายภาพนิ่ง') > -1; })) {
      const photoStyles = Array.from(document.querySelectorAll('.photo-style-cb:checked')).map(function (cb) { return cb.value; });
      details.photo = {
        styles: photoStyles,
        style: photoStyles.join(', '),
        timeNote: document.getElementById('photo-time-note')?.value.trim() || '',
        focus: document.getElementById('photo-focus')?.value.trim() || ''
      };
    }
    if (appState.selectedServices.some(function (s) { return s.indexOf('วิดีโอ') > -1; })) {
      const formats = Array.from(document.querySelectorAll('.video-format-cb:checked')).map(function (cb) { return cb.value; });
      const hasEdu = formats.some(function (f) { return f.indexOf('สื่อการสอน') > -1; });
      const eduLessons = hasEdu ? Math.max(0, Number(document.getElementById('video-edu-lessons')?.value || 0)) : 0;
      const eduMinutesPerLesson = hasEdu ? Math.max(0, Number(document.getElementById('video-edu-mins-per-lesson')?.value || 0)) : 0;
      const eduTotalMinutes = (eduLessons > 0 && eduMinutesPerLesson > 0) ? (eduLessons * eduMinutesPerLesson) : 0;
      const eduTotalText = eduTotalMinutes > 0 ? formatMinutesToThaiDuration(eduTotalMinutes) : '';

      const formatItems = formats.map(function (fmt) {
        if (fmt.indexOf('สื่อการสอน') > -1) {
          return {
            format: fmt,
            quantity: eduLessons || 1,
            duration: eduTotalMinutes > 0
              ? ('บทละ ' + eduMinutesPerLesson + ' นาที (รวม ' + eduTotalText + ')')
              : ''
          };
        }
        const spec = appState.videoFormatSpecs[fmt] || { quantity: 1, duration: '' };
        return {
          format: fmt,
          quantity: Math.max(1, Number(spec.quantity || 1)),
          duration: String(spec.duration || '').trim()
        };
      });
      let eduLoc = '';
      if (hasEdu) {
        const chosenLoc = document.querySelector('input[name="video-edu-location"]:checked')?.value || '';
        const otherLoc = document.getElementById('video-edu-location-other')?.value.trim() || '';
        eduLoc = (chosenLoc.indexOf('ระบุสถานที่ใหม่') > -1 && otherLoc) ? ('ระบุสถานที่ใหม่: ' + otherLoc) : chosenLoc;
      }
      const editVal = document.getElementById('video-edit')?.value || '';
      const editOther = document.getElementById('video-edit-other')?.value.trim() || '';
      const isEditOther = editVal.indexOf('อื่น ๆ') > -1 || editVal.indexOf('อื่นๆ') > -1;
      details.video = {
        formats: formats,
        format: formats.join(', '),
        formatItems: formatItems,
        eduLessons: eduLessons || null,
        eduMinutesPerLesson: eduMinutesPerLesson || null,
        eduTotalMinutes: eduTotalMinutes || null,
        eduTotalText: eduTotalText,
        eduLocation: eduLoc,
        aspectRatio: document.getElementById('video-aspect')?.value || '',
        editOption: (isEditOther && editOther) ? ('อื่น ๆ: ' + editOther) : editVal,
        note: document.getElementById('video-note')?.value.trim() || ''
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
    if (appState.selectedServices.some(function (s) { return s.indexOf('สตูดิโอ') > -1; })) {
      details.studio = {
        packageType: document.querySelector('input[name="studio-package"]:checked')?.value || 'ใช้สถานที่อย่างเดียว (Space Only)',
        equipment: document.getElementById('studio-equipment')?.value.trim() || '',
        note: document.getElementById('studio-note')?.value.trim() || ''
      };
    }
    const cleanSchedules = appState.eventSchedules.filter(function (sc) { return Boolean(sc.date); });
    if (cleanSchedules.length > 0) {
      details.eventSchedules = cleanSchedules;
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
    const refLink = document.getElementById('req-reference-link')?.value.trim() || '';

    const hasOnsite = appState.selectedServices.some(function (s) {
      return s.indexOf('ถ่ายภาพนิ่ง') > -1 || s.indexOf('วิดีโอ') > -1 || s.indexOf('สตูดิโอ') > -1;
    });
    const cleanSchedules = appState.eventSchedules.filter(function (sc) { return Boolean(sc.date); });
    const schedulesSummaryHtml = (hasOnsite && cleanSchedules.length)
      ? '<div class="text-xs text-slate-500 space-y-1 pt-1">' +
          '<div class="font-semibold text-slate-600 dark:text-slate-300">วันเวลาและสถานที่ (' + cleanSchedules.length + ' วัน):</div>' +
          cleanSchedules.map(function (sc, idx) {
            const tm = (sc.startTime && sc.endTime) ? (' (' + sc.startTime + ' - ' + sc.endTime + ' น.)') : '';
            return '<div class="pl-2">• ' + (cleanSchedules.length > 1 ? ('วันที่ ' + (idx + 1) + ': ') : '') +
              '<strong class="text-slate-700 dark:text-slate-200">' + formatDateDMY(sc.date) + tm + '</strong>' +
              (sc.location ? ' — ' + window.CRA_UI.escapeHtml(sc.location) : '') + '</div>';
          }).join('') +
        '</div>'
      : '';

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
          '<div class="text-xs text-slate-500">กำหนดรับผลงาน: <strong class="text-slate-700 dark:text-slate-200">' + formatDateDMY(deadline) + '</strong></div>' +
          schedulesSummaryHtml +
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
    setDateInputValue('req-deadline', '');
    document.getElementById('video-edu-location-box')?.classList.add('hidden');
    document.getElementById('video-edu-location-other')?.classList.add('hidden');
    document.getElementById('video-edit-other')?.classList.add('hidden');
    const eduLessonsEl = document.getElementById('video-edu-lessons');
    const eduMinsEl = document.getElementById('video-edu-mins-per-lesson');
    if (eduLessonsEl) eduLessonsEl.value = '';
    if (eduMinsEl) eduMinsEl.value = '';
    updateVideoEduTotalDuration();
    appState.selectedServices = [];
    appState.activeServiceTab = '';
    appState.activeWizardStep = 1;
    appState.videoFormatSpecs = {};
    renderVideoFormatSpecs();
    initEventSchedulesDefault();
    appState.graphicItems = [{
      mediaType: 'ภาพนิ่ง (Static Graphic)',
      channel: 'ภาพโซเชียล (Facebook / IG)',
      size: '1080x1350 (4:5 แนวตั้ง)',
      duration: '',
      quantity: 1
    }];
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
      const dayHolidays = (appState.holidays || []).filter(function (h) { return h.date === dateStr; });
      const hasFullHoliday = dayHolidays.some(function (h) { return h.isFullDay; });
      const dayReqs = visibleReqs.filter(function (r) {
        const scs = (r.Service_Details && Array.isArray(r.Service_Details.eventSchedules) && r.Service_Details.eventSchedules.length)
          ? r.Service_Details.eventSchedules
          : null;
        if (scs) {
          return scs.some(function (sc) { return formatSheetsDate(sc.date) === dateStr; });
        }
        return formatSheetsDate(r.Event_Date) === dateStr || (!r.Event_Date && formatSheetsDate(r.Deadline) === dateStr);
      });

      const holidayBadgeHtml = dayHolidays.map(function (h) {
        const isFull = h.isFullDay;
        const badgeCls = isFull
          ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          : 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300';
        const timePrefix = isFull ? '🚫 ' : ('⏰ ' + (h.startTime || '') + '-' + (h.endTime || '') + ' ');
        return '<div class="px-1.5 py-0.5 rounded border ' + badgeCls + ' text-[11px] font-bold truncate" title="' + escapeAttr((h.category || 'วันหยุด') + ' (' + (isFull ? 'ทั้งวัน' : (h.startTime + '-' + h.endTime + ' น.')) + '): ' + h.title) + '">' + timePrefix + window.CRA_UI.escapeHtml(h.title) + '</div>';
      }).join('');

      const itemsHtml = dayReqs.slice(0, 3).map(function (r) {
        const dot = r.Status === 'Completed' ? 'bg-emerald-500' : (r.Status === 'In_Progress' ? 'bg-blue-600' : 'bg-amber-500');
        return '<button type="button" data-cal-req="' + escapeAttr(r.Req_ID) + '" class="w-full text-left px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] truncate flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full shrink-0 ' + dot + '"></span><span class="truncate">' + window.CRA_UI.escapeHtml(r.Project_Name) + '</span></button>';
      }).join('');

      cells.push(
        '<div class="cal-day-cell p-1.5 rounded-xl border ' + (hasFullHoliday ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50/40 dark:bg-rose-950/20' : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60') + ' space-y-1">' +
          '<div class="text-xs font-bold ' + (hasFullHoliday ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300') + '">' + day + '</div>' +
          holidayBadgeHtml +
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
      if (e.target && e.target.id === 'detail-timeline-drawer') e.target.classList.add('hidden');
    });

    document.getElementById('btn-inapp-notif')?.addEventListener('click', function (e) {
      e.stopPropagation();
      document.getElementById('inapp-notif-dropdown')?.classList.toggle('hidden');
    });
    document.addEventListener('click', function (e) {
      const wrap = document.getElementById('inapp-notif-wrap');
      const dd = document.getElementById('inapp-notif-dropdown');
      if (wrap && dd && !wrap.contains(e.target)) dd.classList.add('hidden');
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
          await loadSystemSurveyStatus();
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
      const hasOnsite = appState.selectedServices.some(function (s) {
        return s.indexOf('ถ่ายภาพนิ่ง') > -1 || s.indexOf('วิดีโอ') > -1 || s.indexOf('สตูดิโอ') > -1;
      });
      if (hasOnsite) {
        const listEl = document.getElementById('event-schedules-list');
        if (listEl && listEl.querySelectorAll('[data-sc-idx]').length > 0) {
          listEl.querySelectorAll('.cra-schedule-date').forEach(function (inp) {
            const i = Number(inp.getAttribute('data-sc-idx'));
            const fpDate = inp._flatpickr ? formatSheetsDate(inp._flatpickr.selectedDates[0] || inp.value) : formatSheetsDate(inp.value);
            if (appState.eventSchedules[i] && fpDate) {
              appState.eventSchedules[i].date = fpDate;
            }
          });
          listEl.querySelectorAll('input[data-sc-field="location"]').forEach(function (inp) {
            const i = Number(inp.getAttribute('data-sc-idx'));
            if (appState.eventSchedules[i]) {
              appState.eventSchedules[i].location = inp.value.trim();
            }
          });
        } else {
          const fallbackDate = formatSheetsDate(document.getElementById('req-event-date')?.value || '');
          const fallbackLoc = (document.getElementById('req-location')?.value || '').trim();
          const fallbackStart = document.getElementById('req-start-time')?.value || '09:00';
          const fallbackEnd = document.getElementById('req-end-time')?.value || '12:00';
          if (fallbackDate || fallbackLoc) {
            appState.eventSchedules = [{ date: fallbackDate, startTime: fallbackStart, endTime: fallbackEnd, location: fallbackLoc }];
          }
        }

        const missingDay = !appState.eventSchedules.length || appState.eventSchedules.some(function (sc) {
          return !formatSheetsDate(sc.date) || !String(sc.location || '').trim();
        });
        if (missingDay) {
          window.CRA_UI.showToast('กรุณาระบุวันที่และสถานที่จัดกิจกรรมให้ครบทุกวัน', 'warning');
          return;
        }
        const check = evaluateScheduleConflicts();
        if (check.hasBlockingConflict) {
          window.CRA_UI.showToast('ไม่สามารถดำเนินการต่อได้ เนื่องจากคิวงานในช่วงเวลาดังกล่าวเต็มหรือถูกจองแล้ว', 'error');
          return;
        }
      }
      if (hasGraphicServiceSelected()) {
        const dlEl = document.getElementById('req-deadline');
        const dlVal = dlEl && dlEl._flatpickr
          ? formatSheetsDate(dlEl._flatpickr.selectedDates[0] || dlEl.value)
          : formatSheetsDate(dlEl ? dlEl.value : '');
        const minIso = getGraphicMinDeadlineIso();
        if (!dlVal || dlVal < minIso) {
          window.CRA_UI.showToast('บริการผลิตสื่อกราฟิกต้องกำหนดวันรับผลงานล่วงหน้าอย่างน้อย 7 วัน (เร็วสุดวันที่ ' + formatDateDMY(minIso) + ')', 'warning');
          return;
        }
      }
      goToWizardStep(3);
    });
    document.getElementById('btn-add-schedule-row')?.addEventListener('click', function () {
      const firstLoc = (appState.eventSchedules[0] && appState.eventSchedules[0].location) || '';
      appState.eventSchedules.push({ date: '', startTime: '09:00', endTime: '12:00', location: firstLoc });
      renderEventSchedules();
    });
    document.getElementById('btn-toggle-range-panel')?.addEventListener('click', function () {
      const panel = document.getElementById('schedule-range-panel');
      if (!panel) return;
      const willShow = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !willShow);
      if (willShow) {
        initDatePickers();
        const locInp = document.getElementById('range-location');
        if (locInp && !locInp.value.trim()) {
          const firstLoc = (appState.eventSchedules[0] && appState.eventSchedules[0].location) || '';
          locInp.value = firstLoc;
        }
        refreshIcons();
      }
    });
    document.getElementById('btn-cancel-schedule-range')?.addEventListener('click', function () {
      document.getElementById('schedule-range-panel')?.classList.add('hidden');
    });
    document.getElementById('btn-clear-schedules')?.addEventListener('click', function () {
      initEventSchedulesDefault();
    });
    document.getElementById('btn-apply-schedule-range')?.addEventListener('click', function () {
      const sInp = document.getElementById('range-start-date');
      const eInp = document.getElementById('range-end-date');
      const startIso = sInp && sInp._flatpickr ? formatSheetsDate(sInp._flatpickr.selectedDates[0] || sInp.value) : formatSheetsDate(sInp ? sInp.value : '');
      const endIso = eInp && eInp._flatpickr ? formatSheetsDate(eInp._flatpickr.selectedDates[0] || eInp.value) : formatSheetsDate(eInp ? eInp.value : '');
      const startTime = document.getElementById('range-start-time')?.value || '09:00';
      const endTime = document.getElementById('range-end-time')?.value || '12:00';
      const location = (document.getElementById('range-location')?.value || '').trim();

      if (!startIso || !endIso) {
        window.CRA_UI.showToast('กรุณาเลือกวันที่เริ่มต้นและวันที่สิ้นสุด', 'warning');
        return;
      }
      if (endIso < startIso) {
        window.CRA_UI.showToast('วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น', 'warning');
        return;
      }
      if (timeToMinutesLocal(endTime) <= timeToMinutesLocal(startTime)) {
        window.CRA_UI.showToast('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น', 'warning');
        return;
      }

      const sp = startIso.split('-');
      const ep = endIso.split('-');
      const cur = new Date(Number(sp[0]), Number(sp[1]) - 1, Number(sp[2]));
      const end = new Date(Number(ep[0]), Number(ep[1]) - 1, Number(ep[2]));
      const diffDays = Math.round((end.getTime() - cur.getTime()) / 86400000) + 1;
      if (diffDays > 30) {
        window.CRA_UI.showToast('สามารถสร้างช่วงวันติดกันได้สูงสุดครั้งละ 30 วัน', 'warning');
        return;
      }

      const generated = [];
      const skippedDates = [];
      while (cur <= end) {
        const iso = formatDateObjToIso(cur);
        const dayInfo = getDayAvailability(iso);
        if (dayInfo.status === 'full') {
          skippedDates.push(formatDateDMY(iso));
        } else {
          generated.push({ date: iso, startTime: startTime, endTime: endTime, location: location });
        }
        cur.setDate(cur.getDate() + 1);
      }

      if (!generated.length) {
        window.CRA_UI.showToast('ทุกวันในช่วงที่เลือกเป็นวันหยุดหรือคิวเต็มทั้งหมด', 'error');
        return;
      }

      const existingFilled = appState.eventSchedules.filter(function (sc) { return Boolean(formatSheetsDate(sc.date)); });
      const merged = existingFilled.slice();
      generated.forEach(function (g) {
        const dup = merged.some(function (m) {
          return formatSheetsDate(m.date) === g.date && m.startTime === g.startTime && m.endTime === g.endTime;
        });
        if (!dup) merged.push(g);
      });
      merged.sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
      appState.eventSchedules = merged;

      document.getElementById('schedule-range-panel')?.classList.add('hidden');
      if (sInp && sInp._flatpickr) sInp._flatpickr.clear();
      if (eInp && eInp._flatpickr) eInp._flatpickr.clear();
      renderEventSchedules();

      const skipMsg = skippedDates.length ? (' (ข้ามวันหยุด/คิวเต็ม ' + skippedDates.length + ' วัน)') : '';
      window.CRA_UI.showToast('เพิ่มกำหนดการเรียบร้อย ' + generated.length + ' วัน' + skipMsg, 'success');
    });
    document.querySelectorAll('input[name="studio-package"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        redrawScheduleCalendars();
        evaluateScheduleConflicts();
      });
    });
    document.getElementById('btn-wizard-prev-3')?.addEventListener('click', function () { goToWizardStep(2); });
    document.getElementById('btn-wizard-next-3')?.addEventListener('click', function () {
      const hasVideo = appState.selectedServices.some(function (s) { return s.indexOf('วิดีโอ') > -1; });
      const eduChecked = Boolean(document.getElementById('video-format-edu-cb')?.checked);
      if (hasVideo && eduChecked) {
        const lessons = Number(document.getElementById('video-edu-lessons')?.value || 0);
        const minsPerLesson = Number(document.getElementById('video-edu-mins-per-lesson')?.value || 0);
        if (lessons < 1 || minsPerLesson < 1) {
          window.CRA_UI.showToast('กรุณาระบุจำนวนบทเรียนและความยาวต่อบทเรียน (นาที) สำหรับสื่อการสอนให้ครบถ้วน', 'warning');
          document.getElementById(lessons < 1 ? 'video-edu-lessons' : 'video-edu-mins-per-lesson')?.focus();
          return;
        }
      }
      goToWizardStep(4);
    });
    document.getElementById('btn-wizard-prev-4')?.addEventListener('click', function () { goToWizardStep(3); });
    document.getElementById('btn-add-graphic-item')?.addEventListener('click', function () {
      appState.graphicItems.push({
        mediaType: 'ภาพนิ่ง (Static Graphic)',
        channel: 'ภาพโซเชียล (Facebook / IG)',
        size: '1080x1350 (4:5 แนวตั้ง)',
        duration: '',
        quantity: 1
      });
      renderGraphicItems();
    });

    document.querySelectorAll('.video-format-cb').forEach(function (cb) {
      cb.addEventListener('change', function () {
        renderVideoFormatSpecs();
      });
    });
    document.getElementById('video-format-edu-cb')?.addEventListener('change', function (e) {
      document.getElementById('video-edu-location-box')?.classList.toggle('hidden', !e.target.checked);
      updateVideoEduTotalDuration();
    });
    document.getElementById('video-edu-lessons')?.addEventListener('input', updateVideoEduTotalDuration);
    document.getElementById('video-edu-mins-per-lesson')?.addEventListener('input', updateVideoEduTotalDuration);
    document.querySelectorAll('input[name="video-edu-location"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        const otherEl = document.getElementById('video-edu-location-other');
        if (otherEl) otherEl.classList.toggle('hidden', radio.value.indexOf('ระบุสถานที่ใหม่') === -1);
      });
    });
    document.getElementById('video-edit')?.addEventListener('change', function (e) {
      const otherEl = document.getElementById('video-edit-other');
      const val = String(e.target.value || '');
      const isOther = val.indexOf('อื่น ๆ') > -1 || val.indexOf('อื่นๆ') > -1;
      if (otherEl) otherEl.classList.toggle('hidden', !isOther);
    });

    // คลิกที่ใดก็ได้บนช่องเลือกเวลา (input[type="time"]) เพื่อเปิด Time Picker ทันที (ข้อ 9)
    document.addEventListener('click', function (e) {
      const target = e.target;
      if (target && target.tagName === 'INPUT' && target.type === 'time' && typeof target.showPicker === 'function') {
        try {
          target.showPicker();
        } catch (err) {
          // ข้ามกรณีเบราว์เซอร์ไม่รองรับการเรียก showPicker ซ้ำ
        }
      }
    });

    document.getElementById('btn-insert-reschedule-msg')?.addEventListener('click', function () {
      const sugDate = document.getElementById('more-info-suggest-deadline')?.value || '';
      const datePhrase = sugDate ? ('เป็นวันที่ ' + formatDateDMY(sugDate) + ' หรือวันอื่นที่สะดวก') : 'ออกไปเป็นวันอื่นที่สะดวก';
      const noteEl = document.getElementById('more-info-note');
      if (noteEl) {
        noteEl.value =
          'เรียนผู้ขอรับบริการ\n\nเนื่องจากวันที่กำหนดรับผลงานเดิมมีคิวส่งมอบงานอื่นของหน่วยงานอยู่แล้ว ' +
          'จึงขอความอนุเคราะห์ปรับกำหนดรับผลงาน (Deadline) ' + datePhrase +
          ' โดยสามารถกดปุ่ม "ตอบกลับข้อมูลเพิ่มเติม" เพื่อเลือกวันรับผลงานใหม่ในระบบได้ทันทีครับ';
        noteEl.focus();
      }
    });

    document.getElementById('new-request-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const check = evaluateScheduleConflicts();
      if (check.hasBlockingConflict) {
        window.CRA_UI.showToast('ไม่สามารถส่งคำขอได้ เนื่องจากคิวห้องสตูดิโอหรือเจ้าหน้าที่เต็มในช่วงเวลาที่เลือก', 'error');
        goToWizardStep(2);
        return;
      }
      if (hasGraphicServiceSelected()) {
        const dlEl = document.getElementById('req-deadline');
        const dlVal = dlEl && dlEl._flatpickr
          ? formatSheetsDate(dlEl._flatpickr.selectedDates[0] || dlEl.value)
          : formatSheetsDate(dlEl ? dlEl.value : '');
        const minIso = getGraphicMinDeadlineIso();
        if (!dlVal || dlVal < minIso) {
          window.CRA_UI.showToast('บริการผลิตสื่อกราฟิกต้องกำหนดวันรับผลงานล่วงหน้าอย่างน้อย 7 วัน (เร็วสุดวันที่ ' + formatDateDMY(minIso) + ')', 'warning');
          goToWizardStep(2);
          return;
        }
      }
      const btn = document.getElementById('btn-submit-new-req');
      if (btn) btn.disabled = true;
      try {
        const cleanSchedules = appState.eventSchedules.filter(function (sc) { return Boolean(sc.date); });
        const firstSc = cleanSchedules[0] || { date: '', startTime: '', endTime: '', location: '' };
        const res = await window.CRA_API.createRequest({
          services: appState.selectedServices.slice(),
          projectName: document.getElementById('req-project-name')?.value.trim(),
          priority: document.getElementById('req-priority')?.value || 'ปกติ',
          objective: document.getElementById('req-objective')?.value.trim(),
          eventDate: firstSc.date,
          startTime: firstSc.date ? (firstSc.startTime || '09:00') : '',
          endTime: firstSc.date ? (firstSc.endTime || '12:00') : '',
          location: firstSc.location || '',
          eventSchedules: cleanSchedules,
          deadline: document.getElementById('req-deadline')?.value || firstSc.date || '',
          referenceLink: document.getElementById('req-reference-link')?.value.trim() || '',
          serviceDetails: collectServiceDetails()
        });
        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'ส่งคำขอไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message || 'ส่งคำขอเรียบร้อยแล้ว', 'success');
        resetWizardForm();
        await reloadAll();
        switchView('requests');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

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

      // แจ้งเตือนแบบ Soft Warning หากหัวหน้างานเลือกเจ้าหน้าที่ที่ติดงานอื่นในช่วงเวลาเดียวกัน
      if (appState.assignTargetReq) {
        const conflictsMap = getStaffConflictsForRequest(appState.assignTargetReq);
        const busyPicked = [];
        (appState.assignSubtasksDraft || []).forEach(function (sub) {
          (sub.assignees || []).forEach(function (a) {
            const hits = conflictsMap['id:' + String(a.userId || '')] || conflictsMap['em:' + String(a.email || '').trim().toLowerCase()] || [];
            if (hits.length > 0 && !busyPicked.some(function (x) { return x.name === a.name; })) {
              busyPicked.push({ name: a.name || a.email, hit: hits[0] });
            }
          });
        });
        if (busyPicked.length > 0) {
          const detailText = busyPicked.map(function (b) {
            return '• ' + b.name + ' (ติดงาน ' + b.hit.reqId + ' วันที่ ' + formatDateDMY(b.hit.date) + ' เวลา ' + b.hit.startTime + '–' + b.hit.endTime + ' น.)';
          }).join('\n');
          const ok = await window.CRA_UI.showConfirm({
            title: 'พบเจ้าหน้าที่ติดงานอื่นในช่วงเวลาเดียวกัน',
            message: 'เจ้าหน้าที่ต่อไปนี้มีงานอื่นซ้อนเวลาอยู่:\n' + detailText + '\n\nยืนยันมอบหมายงานตามนี้ใช่หรือไม่?',
            confirmText: 'ยืนยันมอบหมายงาน',
            variant: 'warning'
          });
          if (!ok) return;
        }
      }

      const res = await window.CRA_API.assignSubtasks(reqId, appState.assignSubtasksDraft, note);
      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'มอบหมายงานไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      closeModal('assign-modal');
      await reloadAll();
    });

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

    document.getElementById('resubmit-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const res = await window.CRA_API.updateRequestUser({
        reqId: document.getElementById('resubmit-req-id').value,
        deadline: document.getElementById('resubmit-deadline')?.value || '',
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

    // Event Listeners สำหรับแบบประเมินการใช้งานระบบช่วงเปิดตัว
    document.getElementById('btn-open-system-survey')?.addEventListener('click', function () {
      closeMobileDrawer();
      openSystemSurveyModal();
    });
    document.getElementById('btn-banner-open-sys-survey')?.addEventListener('click', openSystemSurveyModal);
    document.getElementById('btn-banner-dismiss-sys-survey')?.addEventListener('click', function () {
      try {
        window.sessionStorage.setItem('cra_sys_survey_dismissed_' + appState.systemSurvey.phase, '1');
      } catch (e) {}
      document.getElementById('system-survey-banner')?.classList.add('hidden');
    });
    document.getElementById('system-survey-form')?.addEventListener('submit', handleSystemSurveySubmit);
  }

  // ==========================================================================
  // 10.5 System Evaluation Survey (แบบประเมินการใช้งานระบบช่วงเปิดตัว - PDPA Safe)
  // ==========================================================================
  const SYS_SURVEY_CORE_QUESTIONS = [
    { key: 'qEase', title: '1. ความง่ายในการใช้งาน (Ease of Use)', desc: 'หน้าตาเมนูและการจัดวางข้อมูลเข้าใจง่าย สามารถเรียนรู้และใช้งานได้ด้วยตนเอง' },
    { key: 'qAuth', title: '2. ความสะดวกของการเข้าสู่ระบบ (Authentication)', desc: 'ขั้นตอนการเข้าสู่ระบบ (เช่น การรับรหัส OTP ผ่านอีเมลองค์กร) สะดวก รวดเร็ว และน่าเชื่อถือ' },
    { key: 'qUI', title: '3. ความสวยงามและความสบายตา (UI & Readability)', desc: 'รูปแบบการแสดงผล ขนาดตัวอักษร สีสัน (รวมถึงโหมดสว่าง/มืด) อ่านง่ายและเป็นมืออาชีพ' },
    { key: 'qSpeed', title: '4. ความรวดเร็วและเสถียรภาพ (Performance)', desc: 'ความเร็วในการโหลดหน้าเว็บ การบันทึกข้อมูล และความเสถียรโดยรวมของระบบ' },
    { key: 'qNotif', title: '5. การแจ้งเตือนและการติดตามงาน (Notifications)', desc: 'อีเมลแจ้งเตือนและการแจ้งเตือนในระบบมีความชัดเจน ตรงเวลา และช่วยลดการตกหล่น' },
    { key: 'qImpact', title: '6. ความคุ้มค่าเมื่อเทียบกับวิธีเดิม (Work Impact)', desc: 'ระบบช่วยลดขั้นตอนและประหยัดเวลาในการประสานงานได้ดีกว่าวิธีเดิม (กระดาษ/LINE/อีเมลทั่วไป)' }
  ];

  const SYS_SURVEY_ROLE_QUESTIONS = {
    user: [
      { key: 'u_form', label: 'ขั้นตอนการยื่นคำขอและกติกาเงื่อนไข', desc: 'ฟอร์มยื่นคำขอ 4 ขั้นตอนเข้าใจง่าย ระบุเงื่อนไขชัดเจน (เช่น ระยะเวลาล่วงหน้างานกราฟิก) และครอบคลุมความต้องการ' },
      { key: 'u_cal', label: 'ปฏิทินตรวจสอบคิวว่างและวันหยุด', desc: 'การแสดงสีวันว่าง/วันเต็มช่วยในการวางแผนเลือกวันจัดกิจกรรมและกำหนดส่งได้สะดวกขึ้น' },
      { key: 'u_track', label: 'การติดตามสถานะและรับผลงาน', desc: 'การตรวจสอบความคืบหน้า การตอบกลับข้อมูลเพิ่มเติม และการรับลิงก์ผลงานใช้งานสะดวก' }
    ],
    supervisor: [
      { key: 'm_assign', label: 'การคัดกรองและมอบหมายงานย่อย', desc: 'การตรวจสอบรายละเอียดคำขอ การขอข้อมูลเพิ่ม และการกระจายงานย่อยให้ทีมงานทำได้คล่องตัว' },
      { key: 'm_queue', label: 'การควบคุมคิวและกำหนดส่ง', desc: 'การแจ้งเตือนงานใกล้ครบกำหนด/คิวชน และการจัดการวันหยุดช่วยลดปัญหาคิวซ้อนได้จริง' },
      { key: 'm_dash', label: 'Executive Dashboard และรายงาน', desc: 'ข้อมูลสรุป KPI, ภาระงานทีม และรายงานแบบประเมิน (PDPA Safe) นำไปใช้วางแผนและรายงานผู้บริหารได้จริง' }
    ],
    staff: [
      { key: 's_clarity', label: 'การมองเห็นงานที่ได้รับมอบหมาย', desc: 'รายการงานย่อย ขอบเขตงาน และรายละเอียดจากผู้ขอมีความชัดเจนครบถ้วน ลดการต้องทักถามซ้ำ' },
      { key: 's_deliver', label: 'การอัปเดตสถานะและส่งมอบผลงาน', desc: 'ขั้นตอนการอัปเดตสถานะงานย่อยและการส่งมอบผลงานพร้อมแบบประเมินทำได้รวดเร็ว' },
      { key: 's_cal', label: 'ปฏิทินทีมและการซิงก์ Outlook', desc: 'ปฏิทินตารางงานและการแจ้งเตือนช่วยจัดลำดับความสำคัญของงานในแต่ละวันได้ดีขึ้น' }
    ]
  };

  const SYS_SURVEY_ISSUE_TAGS = [
    'ไม่พบปัญหา ใช้งานได้ราบรื่น',
    'อีเมล OTP / อีเมลแจ้งเตือนเข้าช้า (เกิน 2 นาที) หรือลง Junk Mail',
    'โหลดหน้าเว็บหรือบันทึกข้อมูลช้า',
    'ใช้งานบนมือถือยังไม่สะดวก',
    'ขั้นตอนกรอกข้อมูลมีรายละเอียดเยอะเกินไป',
    'ปฏิทินเลือกวัน–เวลายังใช้งานยาก',
    'ไม่เข้าใจขั้นตอน / ต้องการคู่มือการใช้งานสั้น ๆ',
    'พบหน้าจอค้าง / กดปุ่มไม่ติด / ข้อมูลไม่ขึ้น'
  ];

  function getSystemSurveyRoleGroup() {
    const r = getRole();
    if (r === 'admin' || r === 'supervisor') return 'supervisor';
    if (r === 'staff') return 'staff';
    return 'user';
  }

  function getDemoSystemSurveyStorageKey() {
    const uid = (appState.user && appState.user.User_ID) || 'demo';
    return 'cra_demo_sys_survey_rated_' + appState.systemSurvey.phase + '_' + uid;
  }

  async function loadSystemSurveyStatus() {
    try {
      if (window.CRA_API && typeof window.CRA_API.isDemoMode === 'function' && window.CRA_API.isDemoMode()) {
        appState.systemSurvey.active = true;
        appState.systemSurvey.phase = 'Launch-2570';
        appState.systemSurvey.hasRated = window.localStorage.getItem(getDemoSystemSurveyStorageKey()) === '1';
        appState.systemSurvey.loaded = true;
      } else if (window.CRA_API && typeof window.CRA_API.request === 'function') {
        const res = await window.CRA_API.request('getSystemSurveyStatus', {}, true);
        if (res && res.success) {
          appState.systemSurvey.active = Boolean(res.active);
          appState.systemSurvey.phase = String(res.phase || 'Launch-2570');
          appState.systemSurvey.hasRated = Boolean(res.hasRated);
          appState.systemSurvey.loaded = true;
        }
      }
    } catch (e) {
      console.error('loadSystemSurveyStatus error:', e);
    }
    syncSystemSurveyEntryPoints();
  }

  function syncSystemSurveyEntryPoints() {
    const ss = appState.systemSurvey;
    const sidebarBtn = document.getElementById('btn-open-system-survey');
    const sidebarLabel = document.getElementById('sidebar-sys-survey-label');
    const bannerEl = document.getElementById('system-survey-banner');

    if (sidebarBtn) {
      sidebarBtn.classList.toggle('hidden', !ss.active);
    }
    if (sidebarLabel) {
      sidebarLabel.textContent = ss.hasRated ? 'แจ้งปัญหา / เสนอแนะระบบ' : 'ประเมินการใช้งานระบบ';
    }

    if (bannerEl) {
      let dismissed = false;
      try {
        dismissed = window.sessionStorage.getItem('cra_sys_survey_dismissed_' + ss.phase) === '1';
      } catch (e) {}
      const showBanner = Boolean(ss.active && !ss.hasRated && !dismissed);
      bannerEl.classList.toggle('hidden', !showBanner);
    }
    refreshIcons();
  }

  async function initSystemSurvey() {
    await loadSystemSurveyStatus();

    // รองรับ Deep Link: app.html?open=system-survey
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('open') === 'system-survey' && appState.systemSurvey.active) {
        openSystemSurveyModal();
        params.delete('open');
        const nextUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch (e) {}
  }

  function renderScaleRowHtml(groupName, itemKey, title, desc, selectedVal) {
    const btns = [1, 2, 3, 4, 5].map(function (n) {
      const isSelected = Number(selectedVal) === n;
      const cls = isSelected
        ? 'bg-blue-700 border-blue-700 text-white shadow-sm'
        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400';
      return '<button type="button" data-sys-scale="' + groupName + '" data-sys-key="' + escapeAttr(itemKey) + '" data-sys-val="' + n + '" class="w-9 h-9 rounded-xl border text-xs font-bold transition ' + cls + '">' + n + '</button>';
    }).join('');

    return (
      '<div class="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
        '<div class="space-y-0.5 min-w-0 flex-1">' +
          '<div class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(title) + '</div>' +
          '<div class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">' + window.CRA_UI.escapeHtml(desc) + '</div>' +
        '</div>' +
        '<div class="flex items-center gap-1.5 shrink-0">' + btns + '</div>' +
      '</div>'
    );
  }

  function renderSystemSurveyStars() {
    const wrap = document.getElementById('sys-survey-overall-stars');
    if (!wrap) return;
    const cur = Number(appState.systemSurvey.overallScore || 0);
    wrap.innerHTML = [1, 2, 3, 4, 5].map(function (n) {
      const active = n <= cur;
      return '<button type="button" data-sys-star="' + n + '" class="text-2xl leading-none transition transform hover:scale-110 ' + (active ? 'text-amber-400' : 'text-slate-300 dark:text-slate-600') + '" aria-label="' + n + ' ดาว">★</button>';
    }).join('') +
      '<span class="ml-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 min-w-[44px]">' + (cur > 0 ? (cur + ' / 5') : 'เลือกดาว') + '</span>';

    wrap.querySelectorAll('[data-sys-star]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.systemSurvey.overallScore = Number(btn.getAttribute('data-sys-star'));
        renderSystemSurveyStars();
      });
    });
  }

  function renderSystemSurveyIssueTags() {
    const wrap = document.getElementById('sys-survey-issue-tags');
    if (!wrap) return;
    const selected = appState.systemSurvey.selectedTags || [];

    wrap.innerHTML = SYS_SURVEY_ISSUE_TAGS.map(function (tag) {
      const isOn = selected.indexOf(tag) > -1;
      const isNoIssue = tag.indexOf('ไม่พบปัญหา') === 0;
      const cls = isOn
        ? (isNoIssue
            ? 'bg-emerald-600 border-emerald-600 text-white'
            : 'bg-orange-600 border-orange-600 text-white')
        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400';
      return '<button type="button" data-sys-tag="' + escapeAttr(tag) + '" class="px-3 py-1.5 rounded-xl border text-xs font-semibold transition text-left ' + cls + '">' +
        (isOn ? '✓ ' : '+ ') + window.CRA_UI.escapeHtml(tag) +
      '</button>';
    }).join('');

    wrap.querySelectorAll('[data-sys-tag]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const tag = btn.getAttribute('data-sys-tag');
        const list = appState.systemSurvey.selectedTags;
        const idx = list.indexOf(tag);
        if (idx > -1) {
          list.splice(idx, 1);
        } else {
          if (tag.indexOf('ไม่พบปัญหา') === 0) {
            appState.systemSurvey.selectedTags = [tag];
          } else {
            appState.systemSurvey.selectedTags = list.filter(function (t) { return t.indexOf('ไม่พบปัญหา') !== 0; });
            appState.systemSurvey.selectedTags.push(tag);
          }
        }
        renderSystemSurveyIssueTags();
      });
    });
  }

  function bindSystemSurveyScaleButtons(container) {
    if (!container) return;
    container.querySelectorAll('[data-sys-scale]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const group = btn.getAttribute('data-sys-scale');
        const key = btn.getAttribute('data-sys-key');
        const val = Number(btn.getAttribute('data-sys-val'));
        if (group === 'core') appState.systemSurvey.coreScores[key] = val;
        else appState.systemSurvey.roleScores[key] = val;

        container.querySelectorAll('[data-sys-scale="' + group + '"][data-sys-key="' + key + '"]').forEach(function (b) {
          const isSel = Number(b.getAttribute('data-sys-val')) === val;
          b.className = 'w-9 h-9 rounded-xl border text-xs font-bold transition ' + (isSel
            ? 'bg-blue-700 border-blue-700 text-white shadow-sm'
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400');
        });
      });
    });
  }

  function openSystemSurveyModal() {
    const ss = appState.systemSurvey;
    if (!ss.active) {
      window.CRA_UI.showToast('ขณะนี้ปิดรับแบบประเมินการใช้งานระบบชั่วคราว', 'info');
      return;
    }

    // รีเซ็ตค่าฟอร์มเริ่มต้นทุกครั้งที่เปิด
    ss.overallScore = 0;
    ss.coreScores = {};
    ss.roleScores = {};
    ss.selectedTags = [];
    document.getElementById('system-survey-form')?.reset();

    const roleGroup = getSystemSurveyRoleGroup();
    const roleLabelMap = {
      admin: 'ผู้ดูแลระบบ (Admin)',
      supervisor: 'หัวหน้างาน (Supervisor)',
      staff: 'เจ้าหน้าที่ทีมงาน (Staff)',
      user: 'ผู้ขอรับบริการ (User)'
    };
    const rawDept = String((appState.user && appState.user.Program_Department) || '').trim();
    const mainDept = rawDept ? rawDept.split(' - ')[0].trim() : 'ไม่ระบุสังกัด';

    const phaseBadge = document.getElementById('sys-survey-phase-badge');
    if (phaseBadge) phaseBadge.textContent = '• รอบ ' + ss.phase;

    const roleDisp = document.getElementById('sys-survey-role-display');
    const deptDisp = document.getElementById('sys-survey-dept-display');
    if (roleDisp) roleDisp.textContent = roleLabelMap[getRole()] || 'ผู้ขอรับบริการ';
    if (deptDisp) deptDisp.textContent = mainDept;

    // ปรับ UI ระหว่างโหมดประเมินเต็มรูปแบบ (Rating) กับโหมดแจ้งปัญหาเพิ่มเติม (Issue_Followup)
    const isFollowup = Boolean(ss.hasRated);
    const titleEl = document.getElementById('sys-survey-modal-title');
    const subEl = document.getElementById('sys-survey-modal-subtitle');
    const submitTextEl = document.getElementById('btn-submit-sys-survey-text');

    if (titleEl) titleEl.textContent = isFollowup ? 'แจ้งปัญหา / เสนอแนะการใช้งานระบบเพิ่มเติม' : 'แบบประเมินการใช้งานระบบ CRA EdTech Hub';
    if (subEl) subEl.textContent = isFollowup ? 'ส่งรายงานปัญหาหรือข้อเสนอแนะเพิ่มเติมได้ตลอดเวลา (ไม่นับคะแนนสถิติซ้ำ)' : 'ใช้เวลาประมาณ 1 นาที • ความคิดเห็นของท่านมีส่วนสำคัญในการพัฒนาระบบ';
    if (submitTextEl) submitTextEl.textContent = isFollowup ? 'ส่งข้อเสนอแนะเพิ่มเติม' : 'ส่งแบบประเมินระบบ';

    document.getElementById('sys-survey-already-rated-box')?.classList.toggle('hidden', !isFollowup);
    document.getElementById('sys-survey-rating-sections')?.classList.toggle('hidden', isFollowup);
    document.getElementById('sys-survey-fav-wrap')?.classList.toggle('hidden', isFollowup);

    if (!isFollowup) {
      const coreEl = document.getElementById('sys-survey-core-questions');
      if (coreEl) {
        coreEl.innerHTML = SYS_SURVEY_CORE_QUESTIONS.map(function (q) {
          return renderScaleRowHtml('core', q.key, q.title, q.desc, 0);
        }).join('');
        bindSystemSurveyScaleButtons(coreEl);
      }

      const roleTitleEl = document.getElementById('sys-survey-role-section-title');
      const roleTitleMap = {
        user: 'ส่วนที่ 3: การใช้งานสำหรับผู้ขอรับบริการ *',
        supervisor: 'ส่วนที่ 3: การใช้งานสำหรับหัวหน้างาน / ผู้ดูแลระบบ *',
        staff: 'ส่วนที่ 3: การใช้งานสำหรับเจ้าหน้าที่ทีมงาน *'
      };
      if (roleTitleEl) roleTitleEl.textContent = roleTitleMap[roleGroup] || 'ส่วนที่ 3: การใช้งานตามบทบาทของท่าน *';

      const roleQs = SYS_SURVEY_ROLE_QUESTIONS[roleGroup] || SYS_SURVEY_ROLE_QUESTIONS.user;
      const roleEl = document.getElementById('sys-survey-role-questions');
      if (roleEl) {
        roleEl.innerHTML = roleQs.map(function (q, idx) {
          return renderScaleRowHtml('role', q.key, (idx + 1) + '. ' + q.label, q.desc, 0);
        }).join('');
        bindSystemSurveyScaleButtons(roleEl);
      }

      renderSystemSurveyStars();
    }

    renderSystemSurveyIssueTags();
    document.getElementById('system-survey-modal')?.classList.remove('hidden');
    refreshIcons();
  }

  async function handleSystemSurveySubmit(e) {
    e.preventDefault();
    const ss = appState.systemSurvey;
    const isFollowup = Boolean(ss.hasRated);
    const roleGroup = getSystemSurveyRoleGroup();
    const roleQs = SYS_SURVEY_ROLE_QUESTIONS[roleGroup] || SYS_SURVEY_ROLE_QUESTIONS.user;

    const favoriteFeature = (document.getElementById('sys-survey-favorite')?.value || '').trim();
    const suggestion = (document.getElementById('sys-survey-suggestion')?.value || '').trim();
    const issueTags = (ss.selectedTags || []).slice();

    let payload = {
      feedbackType: isFollowup ? 'Issue_Followup' : 'Rating',
      issueTags: issueTags,
      favoriteFeature: favoriteFeature,
      suggestion: suggestion
    };

    if (!isFollowup) {
      const missingCore = SYS_SURVEY_CORE_QUESTIONS.some(function (q) { return !ss.coreScores[q.key]; });
      if (missingCore) {
        window.CRA_UI.showToast('กรุณาให้คะแนนส่วนที่ 2 (ภาพรวม 6 ด้าน) ให้ครบทุกข้อ', 'warning');
        return;
      }
      const missingRole = roleQs.some(function (q) { return !ss.roleScores[q.key]; });
      if (missingRole) {
        window.CRA_UI.showToast('กรุณาให้คะแนนส่วนที่ 3 (การใช้งานตามบทบาท) ให้ครบทั้ง 3 ข้อ', 'warning');
        return;
      }
      if (!ss.overallScore) {
        window.CRA_UI.showToast('กรุณาให้คะแนนดาวความพึงพอใจโดยรวมในส่วนที่ 4', 'warning');
        return;
      }

      payload.deviceType = document.querySelector('input[name="sys-device"]:checked')?.value || 'คอมพิวเตอร์ / โน้ตบุ๊ก';
      payload.usageFrequency = document.querySelector('input[name="sys-freq"]:checked')?.value || 'เพิ่งทดลองใช้ครั้งแรก';
      payload.qEase = ss.coreScores.qEase;
      payload.qAuth = ss.coreScores.qAuth;
      payload.qUI = ss.coreScores.qUI;
      payload.qSpeed = ss.coreScores.qSpeed;
      payload.qNotif = ss.coreScores.qNotif;
      payload.qImpact = ss.coreScores.qImpact;
      payload.roleScores = roleQs.map(function (q) {
        return { key: q.key, label: q.label, score: ss.roleScores[q.key] };
      });
      payload.overallScore = ss.overallScore;
      payload.readinessLevel = document.querySelector('input[name="sys-readiness"]:checked')?.value || 'พร้อมใช้งานจริงได้ทันที';
    } else {
      if (issueTags.length === 0 && !suggestion) {
        window.CRA_UI.showToast('กรุณาเลือกแท็กปัญหาหรือพิมพ์ข้อเสนอแนะอย่างน้อย 1 รายการ', 'warning');
        return;
      }
    }

    const submitBtn = document.getElementById('btn-submit-system-survey');
    if (submitBtn) submitBtn.disabled = true;

    try {
      let res;
      if (window.CRA_API && typeof window.CRA_API.isDemoMode === 'function' && window.CRA_API.isDemoMode()) {
        if (!isFollowup) {
          window.localStorage.setItem(getDemoSystemSurveyStorageKey(), '1');
        }
        res = {
          success: true,
          hasRated: true,
          message: isFollowup
            ? 'บันทึกปัญหาและข้อเสนอแนะเพิ่มเติมเรียบร้อยแล้ว (Demo Mode)'
            : 'ขอบพระคุณสำหรับผลประเมินการใช้งานระบบครับ (Demo Mode)'
        };
      } else {
        res = await window.CRA_API.request('submitSystemFeedback', payload, true);
      }

      if (!res || !res.success) {
        if (res && res.alreadyRated) {
          ss.hasRated = true;
          syncSystemSurveyEntryPoints();
        }
        window.CRA_UI.showToast((res && res.error) || 'บันทึกแบบประเมินไม่สำเร็จ', 'error');
        return;
      }

      if (res.hasRated !== undefined) ss.hasRated = Boolean(res.hasRated);
      else if (!isFollowup) ss.hasRated = true;

      syncSystemSurveyEntryPoints();
      closeModal('system-survey-modal');
      window.CRA_UI.showToast(res.message || 'ขอบพระคุณสำหรับความคิดเห็นครับ', 'success');
    } catch (err) {
      window.CRA_UI.showToast('เกิดข้อผิดพลาดในการส่งแบบประเมิน กรุณาลองใหม่อีกครั้ง', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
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
    refreshBusySlots: loadBusySlots,
    renderRequestsList: renderRequestsList,
    openSystemSurveyModal: openSystemSurveyModal,
    getState: function () { return appState; }
  };
})(window);
