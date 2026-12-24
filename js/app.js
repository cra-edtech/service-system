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
