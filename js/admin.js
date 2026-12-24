/**
 * ============================================================================
 * CRA EdTech — โมดูลสำหรับหัวหน้างาน / ผู้ดูแลระบบ (admin.js)
 * 1. Executive Dashboard (KPI, Alerts, Team Workload, Chart.js, Anonymous Survey, CSV Export)
 * 2. User Management & Approval Queue (รองรับ 4 บทบาท: admin, supervisor, staff, user)
 * 3. Email Template Editor (6 รูปแบบ + ตัวแปรแทรกอัตโนมัติ)
 * ============================================================================
 */

(function (window) {
  'use strict';

  const adminState = {
    analytics: null,
    users: [],
    templates: [],
    serviceChart: null,
    monthlyChart: null,
    activeTemplateTextarea: null
  };

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  // ==========================================================================
  // 1. EXECUTIVE ANALYTICS DASHBOARD
  // ==========================================================================
  async function loadAnalyticsView() {
    const res = await window.CRA_API.getAnalytics();
    if (!res.success || !res.analytics) {
      window.CRA_UI.showToast(res.error || 'โหลดข้อมูลแดชบอร์ดไม่สำเร็จ', 'error');
      return;
    }

    adminState.analytics = res.analytics;
    renderAnalyticsAlerts(res.analytics.alerts);
    renderAnalyticsKpis(res.analytics.kpi);
    renderWorkloadMatrix(res.analytics.teamWorkload || []);
    renderSatisfactionPanel(
      res.analytics.kpi,
      res.analytics.recentAnonymousComments || [],
      res.analytics.staffSatisfaction || [],
      res.analytics.futureNeeds || []
    );
    renderAnalyticsCharts(res.analytics);
    refreshIcons();
  }

  function renderAnalyticsAlerts(alerts) {
    const el = document.getElementById('analytics-alerts-row');
    if (!el) return;

    el.innerHTML =
      '<div class="bento-card p-4 border-l-4 border-l-rose-500 flex items-center justify-between gap-3 cursor-pointer" id="alert-go-users">' +
        '<div>' +
          '<div class="text-xs font-semibold text-rose-600 dark:text-rose-400">บัญชีผู้ใช้รออนุมัติ</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">' + (alerts.pendingUsers || 0) + ' <span class="text-xs font-normal text-slate-500">บัญชี</span></div>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center"><i data-lucide="user-check" class="w-5 h-5"></i></div>' +
      '</div>' +

      '<div class="bento-card p-4 border-l-4 border-l-amber-500 flex items-center justify-between gap-3 cursor-pointer" id="alert-go-review">' +
        '<div>' +
          '<div class="text-xs font-semibold text-amber-600 dark:text-amber-400">คำขอใหม่รอคัดกรอง</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">' + (alerts.pendingReview || 0) + ' <span class="text-xs font-normal text-slate-500">รายการ</span></div>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center"><i data-lucide="clipboard-check" class="w-5 h-5"></i></div>' +
      '</div>' +

      '<div class="bento-card p-4 border-l-4 border-l-orange-500 flex items-center justify-between gap-3 cursor-pointer" id="alert-go-urgent">' +
        '<div>' +
          '<div class="text-xs font-semibold text-orange-600 dark:text-orange-400">ใกล้ครบกำหนด (&le; 3 วัน) / เกินกำหนด</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">' + (alerts.urgentOrOverdue || 0) + ' <span class="text-xs font-normal text-slate-500">งาน</span></div>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 flex items-center justify-center"><i data-lucide="flame" class="w-5 h-5"></i></div>' +
      '</div>';

    document.getElementById('alert-go-users')?.addEventListener('click', function () {
      window.CRA_APP.switchView('users');
    });
    document.getElementById('alert-go-review')?.addEventListener('click', function () {
      const sel = document.getElementById('filter-status');
      if (sel) sel.value = 'Pending_Review';
      window.CRA_APP.switchView('requests');
    });
    document.getElementById('alert-go-urgent')?.addEventListener('click', function () {
      const sel = document.getElementById('filter-status');
      if (sel) sel.value = 'In_Progress';
      window.CRA_APP.switchView('requests');
    });
  }

  function renderAnalyticsKpis(kpi) {
    const el = document.getElementById('analytics-kpi-row');
    if (!el) return;

    const cards = [
      { label: 'ปริมาณงานทั้งหมด', val: kpi.totalRequests || 0, sub: 'เสร็จสมบูรณ์ ' + (kpi.completedRequests || 0) + ' งาน', icon: 'briefcase', color: 'text-blue-700 dark:text-blue-400' },
      { label: 'อัตราการส่งมอบตรงเวลา', val: (kpi.onTimeRate || 0) + '%', sub: 'เป้าหมายองค์กร >= 90%', icon: 'target', color: 'text-emerald-600 dark:text-emerald-400' },
      { label: 'ระยะเวลาดำเนินการเฉลี่ย', val: (kpi.avgTurnaroundDays || 0) + ' วัน', sub: 'นับจากยื่นคำขอถึงส่งมอบ', icon: 'timer', color: 'text-orange-600 dark:text-orange-400' },
      { label: 'คะแนนความพึงพอใจเฉลี่ย', val: (kpi.avgSatisfaction || 0) + ' / 5', sub: 'จากผู้ประเมิน ' + (kpi.surveyCount || 0) + ' รายการ', icon: 'star', color: 'text-amber-500' }
    ];

    el.innerHTML = cards.map(function (c) {
      return (
        '<div class="bento-card p-4 space-y-1.5">' +
          '<div class="flex items-center justify-between">' +
            '<span class="text-xs font-semibold text-slate-500 dark:text-slate-400">' + c.label + '</span>' +
            '<i data-lucide="' + c.icon + '" class="w-4 h-4 ' + c.color + '"></i>' +
          '</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white">' + c.val + '</div>' +
          '<div class="text-xs text-slate-500 dark:text-slate-400">' + c.sub + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderWorkloadMatrix(teamWorkload) {
    const el = document.getElementById('analytics-workload-list');
    if (!el) return;
    if (!Array.isArray(teamWorkload) || !teamWorkload.length) {
      el.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อมูลภาระงานทีม</p>';
      return;
    }

    el.innerHTML = teamWorkload.map(function (st) {
      const total = Math.max(1, Number(st.totalAssigned || 0));
      const active = Number(st.activeSubtasks || 0);
      const done = Number(st.completedSubtasks || 0);
      const donePct = Math.round((done / total) * 100);
      const activePct = Math.round((active / total) * 100);
      const statusBadge = active >= 4
        ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">งานแน่น</span>'
        : '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">สมดุล</span>';

      return (
        '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="min-w-0">' +
              '<div class="text-sm font-bold text-slate-900 dark:text-white truncate">' + window.CRA_UI.escapeHtml(st.name || '-') + '</div>' +
              '<div class="text-[11px] text-slate-500 truncate">' + window.CRA_UI.escapeHtml(st.email || '') + '</div>' +
            '</div>' +
            statusBadge +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">' +
            '<div class="h-full bg-orange-500" style="width:' + activePct + '%"></div>' +
            '<div class="h-full bg-emerald-500" style="width:' + donePct + '%"></div>' +
          '</div>' +
          '<div class="flex items-center justify-between text-[11px] text-slate-500">' +
            '<span>กำลังทำ: <strong class="text-orange-600 dark:text-orange-400">' + active + ' งานย่อย</strong></span>' +
            '<span>เสร็จแล้ว: <strong class="text-emerald-600 dark:text-emerald-400">' + done + '</strong> (รวม ' + (st.totalAssigned || 0) + ')</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderSatisfactionPanel(kpi, comments, staffSatisfaction, futureNeeds) {
    const barsEl = document.getElementById('analytics-satisfaction-bars');
    const commentsEl = document.getElementById('analytics-comments-list');
    const b = (kpi && kpi.satisfactionBreakdown) ? kpi.satisfactionBreakdown : { speed: 0, quality: 0, service: 0, overall: 0 };

    if (barsEl) {
      const items = [
        { label: 'ความรวดเร็วและตรงต่อเวลา', score: b.speed },
        { label: 'คุณภาพและความสวยงามของผลงาน', score: b.quality },
        { label: 'การประสานงานและการให้บริการ', score: b.service },
        { label: 'ความพึงพอใจในภาพรวม', score: b.overall }
      ];
      let html = items.map(function (it) {
        const pct = Math.round((Number(it.score || 0) / 5) * 100);
        return (
          '<div class="space-y-1">' +
            '<div class="flex justify-between text-xs">' +
              '<span class="text-slate-600 dark:text-slate-300">' + it.label + '</span>' +
              '<span class="font-bold text-amber-600 dark:text-amber-400">' + (it.score || 0) + ' / 5.0</span>' +
            '</div>' +
            '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
              '<div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style="width:' + pct + '%"></div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      if (kpi && kpi.avgNps !== null && kpi.avgNps !== undefined) {
        html +=
          '<div class="mt-3 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/60 flex items-center justify-between">' +
            '<span class="text-xs font-semibold text-blue-800 dark:text-blue-200">คะแนนแนะนำต่อ (NPS เฉลี่ย)</span>' +
            '<span class="text-sm font-bold text-blue-700 dark:text-blue-300">' + kpi.avgNps + ' / 10</span>' +
          '</div>';
      }

      if (Array.isArray(staffSatisfaction) && staffSatisfaction.length) {
        html +=
          '<div class="pt-3 mt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">' +
            '<div class="text-xs font-bold text-slate-600 dark:text-slate-300">คะแนนเฉลี่ยเจ้าหน้าที่รายบุคคล (PDPA Safe)</div>' +
            staffSatisfaction.map(function (st) {
              const tagsHtml = (st.topTags || []).map(function (t) {
                return '<span class="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">' + window.CRA_UI.escapeHtml(t) + '</span>';
              }).join('');
              return (
                '<div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">' +
                  '<div class="space-y-1">' +
                    '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(st.staffName) + '</div>' +
                    (tagsHtml ? '<div class="flex flex-wrap gap-1">' + tagsHtml + '</div>' : '') +
                  '</div>' +
                  '<div class="text-right shrink-0">' +
                    '<div class="font-bold text-amber-600 dark:text-amber-400">★ ' + st.avgScore + ' / 5</div>' +
                    '<div class="text-[10px] text-slate-400">(' + st.ratingCount + ' ประเมิน)</div>' +
                  '</div>' +
                '</div>'
              );
            }).join('') +
          '</div>';
      }

      if (Array.isArray(futureNeeds) && futureNeeds.length) {
        html +=
          '<div class="pt-2 text-xs text-slate-600 dark:text-slate-300">' +
            '<span class="font-bold text-slate-500">บริการที่ผู้รับบริการอยากให้เพิ่ม: </span>' +
            window.CRA_UI.escapeHtml(futureNeeds.join(', ')) +
          '</div>';
      }

      barsEl.innerHTML = html;
    }

    if (commentsEl) {
      if (!comments.length) {
        commentsEl.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อเสนอแนะจากแบบประเมิน</p>';
      } else {
        commentsEl.innerHTML = comments.map(function (c) {
          const text = c.comment || c.strengthNote || '-';
          return (
            '<div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs space-y-1">' +
              '<div class="flex items-center justify-between gap-2">' +
                '<span class="font-semibold text-blue-700 dark:text-blue-400 truncate">' + window.CRA_UI.escapeHtml(c.services || 'บริการสื่อดิจิทัล') + '</span>' +
                '<span class="font-bold text-amber-500 shrink-0">★ ' + c.scoreOverall + '/5' + (c.npsScore !== '' && c.npsScore !== undefined ? ' • NPS ' + c.npsScore : '') + '</span>' +
              '</div>' +
              '<p class="text-slate-700 dark:text-slate-200 leading-relaxed">"' + window.CRA_UI.escapeHtml(text) + '"</p>' +
              '<div class="text-[11px] text-slate-400">ไม่ระบุตัวตน • ' + window.CRA_UI.formatThaiDate(c.submittedAt) + '</div>' +
            '</div>'
          );
        }).join('');
      }
    }
  }

  function renderAnalyticsCharts(analytics) {
    if (!window.Chart) return;
    const isDark = window.CRA_UI.isDarkMode();
    const textColor = isDark ? '#CBD5E1' : '#334155';
    const gridColor = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(148,163,184,0.25)';

    // 1. กราฟสัดส่วนประเภทบริการ (Doughnut)
    const svcCanvas = document.getElementById('chart-service-breakdown');
    if (svcCanvas) {
      if (adminState.serviceChart) adminState.serviceChart.destroy();
      const labels = Object.keys(analytics.serviceBreakdown || {});
      const values = labels.map(function (k) { return analytics.serviceBreakdown[k]; });

      adminState.serviceChart = new window.Chart(svcCanvas, {
        type: 'doughnut',
        data: {
          labels: labels.length ? labels : ['ยังไม่มีข้อมูล'],
          datasets: [{
            data: values.length ? values : [1],
            backgroundColor: ['#1D4ED8', '#EA580C', '#7C3AED', '#059669', '#0EA5E9'],
            borderWidth: 2,
            borderColor: isDark ? '#111827' : '#FFFFFF'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { color: textColor, font: { family: 'Sarabun', size: 12 } } }
          }
        }
      });
    }

    // 2. กราฟปริมาณงานรายเดือน (Bar)
    const monthCanvas = document.getElementById('chart-monthly-trends');
    if (monthCanvas) {
      if (adminState.monthlyChart) adminState.monthlyChart.destroy();
      const sortedMonths = Object.keys(analytics.monthlyTrends || {}).sort();
      const mValues = sortedMonths.map(function (k) { return analytics.monthlyTrends[k]; });

      adminState.monthlyChart = new window.Chart(monthCanvas, {
        type: 'bar',
        data: {
          labels: sortedMonths.length ? sortedMonths : ['-'],
          datasets: [{
            label: 'จำนวนคำขอ (รายการ)',
            data: mValues.length ? mValues : [0],
            backgroundColor: '#1D4ED8',
            borderRadius: 8,
            maxBarThickness: 42
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { stepSize: 1, color: textColor }, grid: { color: gridColor } }
          },
          plugins: {
            legend: { labels: { color: textColor, font: { family: 'Sarabun', size: 12 } } }
          }
        }
      });
    }
  }

  /**
   * ส่งออกข้อมูลคำขอทั้งหมดเป็นไฟล์ CSV (UTF-8 BOM เปิดใน Excel ภาษาไทยไม่เพี้ยน)
   */
  function exportRequestsCsv() {
    const requests = window.CRA_APP ? window.CRA_APP.getState().requests : [];
    if (!requests.length) {
      window.CRA_UI.showToast('ไม่มีข้อมูลคำขอสำหรับส่งออก', 'warning');
      return;
    }

    const headers = ['รหัสคำขอ', 'ชื่องาน/โครงการ', 'บริการที่ขอ', 'ความเร่งด่วน', 'สถานะ', 'วันจัดกิจกรรม', 'กำหนดส่งมอบ', 'ผู้ขอรับบริการ', 'สังกัด', 'อีเมล', 'ลิงก์ส่งมอบงาน'];
    const csvCell = function (v) {
      const s = String(v === null || v === undefined ? '' : v).replace(/"/g, '""');
      return '"' + s + '"';
    };

    const rows = requests.map(function (r) {
      return [
        r.Req_ID, r.Project_Name, r.Services_List, r.Priority, r.Status,
        r.Event_Date, r.Deadline, r.Requester_Name, r.Requester_Dept,
        r.Requester_Email, r.Deliverable_Link
      ].map(csvCell).join(',');
    });

    const csvContent = '\uFEFF' + headers.map(csvCell).join(',') + '\r\n' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CRA-EdTech-Report-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    window.CRA_UI.showToast('ส่งออกรายงาน CSV เรียบร้อยแล้ว', 'success');
  }

  // ==========================================================================
  // 1.5 DETAILED SURVEY REPORT MODAL (PDPA Safe)
  // ==========================================================================
  function getFilteredSurveyRecords() {
    const records = (adminState.analytics && Array.isArray(adminState.analytics.surveyRecords))
      ? adminState.analytics.surveyRecords
      : [];
    const mFilter = document.getElementById('filter-survey-month')?.value || 'ALL';
    const sFilter = document.getElementById('filter-survey-service')?.value || 'ALL';
    const stFilter = document.getElementById('filter-survey-staff')?.value || 'ALL';

    return records.filter(function (r) {
      if (mFilter !== 'ALL' && String(r.submittedAt || '').slice(0, 7) !== mFilter) return false;
      if (sFilter !== 'ALL' && String(r.services || '').indexOf(sFilter) === -1) return false;
      if (stFilter !== 'ALL') {
        const inList = String(r.assignedStaff || '').indexOf(stFilter) > -1;
        const inRatings = (r.staffRatings || []).some(function (sr) { return sr.staffName === stFilter; });
        if (!inList && !inRatings) return false;
      }
      return true;
    });
  }

  function populateSurveyReportFilters() {
    const records = (adminState.analytics && Array.isArray(adminState.analytics.surveyRecords))
      ? adminState.analytics.surveyRecords
      : [];
    const monthSel = document.getElementById('filter-survey-month');
    const staffSel = document.getElementById('filter-survey-staff');

    if (monthSel) {
      const months = Array.from(new Set(records.map(function (r) { return String(r.submittedAt || '').slice(0, 7); }).filter(Boolean))).sort().reverse();
      monthSel.innerHTML = '<option value="ALL">ทุกเดือน</option>' + months.map(function (m) {
        return '<option value="' + window.CRA_UI.escapeHtml(m) + '">' + window.CRA_UI.escapeHtml(m) + '</option>';
      }).join('');
    }

    if (staffSel) {
      const staffSet = new Set();
      records.forEach(function (r) {
        (r.staffRatings || []).forEach(function (sr) {
          if (sr.staffName) staffSet.add(sr.staffName);
        });
      });
      staffSel.innerHTML = '<option value="ALL">เจ้าหน้าที่ทุกคน</option>' + Array.from(staffSet).sort().map(function (name) {
        return '<option value="' + window.CRA_UI.escapeHtml(name) + '">' + window.CRA_UI.escapeHtml(name) + '</option>';
      }).join('');
    }
  }

  function openSurveyReportModal() {
    if (!adminState.analytics) {
      window.CRA_UI.showToast('กำลังโหลดข้อมูลแดชบอร์ด กรุณารอสักครู่', 'info');
      return;
    }
    populateSurveyReportFilters();
    renderDetailedSurveyReport();
    document.getElementById('survey-report-modal')?.classList.remove('hidden');
    refreshIcons();
  }

  function renderDetailedSurveyReport() {
    const rows = getFilteredSurveyRecords();
    const n = rows.length;

    let sumSp = 0, sumQ = 0, sumSv = 0, sumOv = 0;
    let npsCount = 0, npsSum = 0, promoters = 0, passives = 0, detractors = 0;
    const staffMap = {};

    rows.forEach(function (r) {
      sumSp += Number(r.scoreSpeed || 0);
      sumQ += Number(r.scoreQuality || 0);
      sumSv += Number(r.scoreService || 0);
      sumOv += Number(r.scoreOverall || 0);

      if (r.npsScore !== null && r.npsScore !== undefined && !isNaN(Number(r.npsScore))) {
        const v = Number(r.npsScore);
        npsCount++;
        npsSum += v;
        if (v >= 9) promoters++;
        else if (v >= 7) passives++;
        else detractors++;
      }

      (r.staffRatings || []).forEach(function (sr) {
        const name = String(sr.staffName || '').trim();
        if (!name) return;
        if (!staffMap[name]) {
          staffMap[name] = { name: name, count: 0, comm: 0, punc: 0, qual: 0, avgSum: 0, tags: {} };
        }
        const sc = sr.scores || {};
        if (Number(sr.avgScore || 0) > 0) {
          staffMap[name].count++;
          staffMap[name].comm += Number(sc.communication || 0);
          staffMap[name].punc += Number(sc.punctuality || 0);
          staffMap[name].qual += Number(sc.quality || 0);
          staffMap[name].avgSum += Number(sr.avgScore || 0);
        }
        (sr.tags || []).forEach(function (t) {
          staffMap[name].tags[t] = (staffMap[name].tags[t] || 0) + 1;
        });
      });
    });

    const avg = function (sum, cnt) { return cnt > 0 ? Number((sum / cnt).toFixed(2)) : 0; };
    const netNps = npsCount > 0 ? Math.round(((promoters - detractors) / npsCount) * 100) : null;

    // 1. KPI Row
    const kpiEl = document.getElementById('survey-report-kpi-row');
    if (kpiEl) {
      kpiEl.innerHTML = [
        { label: 'จำนวนแบบประเมิน', val: n + ' รายการ', color: 'text-blue-700 dark:text-blue-400' },
        { label: 'คะแนนภาพรวมเฉลี่ย', val: avg(sumOv, n) + ' / 5.0', color: 'text-amber-500' },
        { label: 'คะแนน NPS เฉลี่ย', val: npsCount > 0 ? (avg(npsSum, npsCount) + ' / 10') : '-', color: 'text-indigo-600 dark:text-indigo-400' },
        { label: 'Net Promoter Score', val: netNps !== null ? (netNps + '%') : '-', color: 'text-emerald-600 dark:text-emerald-400' }
      ].map(function (c) {
        return (
          '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">' +
            '<div class="text-xs font-semibold text-slate-500">' + c.label + '</div>' +
            '<div class="text-xl font-bold mt-1 ' + c.color + '">' + c.val + '</div>' +
          '</div>'
        );
      }).join('');
    }

    // 2. 4 Dimensions
    const dimsEl = document.getElementById('survey-report-4dims');
    if (dimsEl) {
      const dims = [
        { label: 'ความรวดเร็วและตรงต่อเวลา', val: avg(sumSp, n) },
        { label: 'คุณภาพและความสวยงามของผลงาน', val: avg(sumQ, n) },
        { label: 'การประสานงานและการให้บริการ', val: avg(sumSv, n) },
        { label: 'ความพึงพอใจในภาพรวม', val: avg(sumOv, n) }
      ];
      dimsEl.innerHTML = dims.map(function (d) {
        const pct = Math.round((d.val / 5) * 100);
        return (
          '<div class="space-y-1">' +
            '<div class="flex justify-between text-xs"><span class="text-slate-600 dark:text-slate-300">' + d.label + '</span><span class="font-bold text-amber-600">' + d.val + ' / 5.0</span></div>' +
            '<div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div class="h-full bg-gradient-to-r from-amber-400 to-orange-500" style="width:' + pct + '%"></div></div>' +
          '</div>'
        );
      }).join('');
    }

    // 3. NPS Breakdown
    const npsEl = document.getElementById('survey-report-nps-box');
    if (npsEl) {
      if (!npsCount) {
        npsEl.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อมูลคะแนน NPS ในช่วงที่เลือก</p>';
      } else {
        const pPct = Math.round((promoters / npsCount) * 100);
        const paPct = Math.round((passives / npsCount) * 100);
        const dPct = Math.round((detractors / npsCount) * 100);
        npsEl.innerHTML =
          '<div class="w-full h-3 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">' +
            '<div class="bg-emerald-500 h-full" style="width:' + pPct + '%"></div>' +
            '<div class="bg-amber-400 h-full" style="width:' + paPct + '%"></div>' +
            '<div class="bg-rose-500 h-full" style="width:' + dPct + '%"></div>' +
          '</div>' +
          '<div class="grid grid-cols-3 gap-2 text-center text-xs">' +
            '<div class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"><div class="font-bold">' + pPct + '%</div><div>พร้อมแนะนำ (9-10)</div></div>' +
            '<div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"><div class="font-bold">' + paPct + '%</div><div>ปานกลาง (7-8)</div></div>' +
            '<div class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"><div class="font-bold">' + dPct + '%</div><div>ควรปรับปรุง (0-6)</div></div>' +
          '</div>';
      }
    }

    // 4. Per-Staff 3 Dimensions
    const staffEl = document.getElementById('survey-report-staff-table');
    if (staffEl) {
      const staffArr = Object.keys(staffMap).map(function (k) { return staffMap[k]; }).sort(function (a, b) {
        return avg(b.avgSum, b.count) - avg(a.avgSum, a.count);
      });
      if (!staffArr.length) {
        staffEl.innerHTML = '<p class="text-xs text-slate-400 col-span-2">ยังไม่มีคะแนนประเมินเจ้าหน้าที่รายบุคคลในช่วงที่เลือก</p>';
      } else {
        staffEl.innerHTML = staffArr.map(function (st) {
          const topTags = Object.keys(st.tags).sort(function (a, b) { return st.tags[b] - st.tags[a]; }).slice(0, 5);
          return (
            '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5">' +
              '<div class="flex items-center justify-between gap-2">' +
                '<div class="font-bold text-sm text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(st.name) + '</div>' +
                '<span class="text-xs font-bold text-amber-600">★ ' + avg(st.avgSum, st.count) + ' / 5 (' + st.count + ' ประเมิน)</span>' +
              '</div>' +
              '<div class="grid grid-cols-3 gap-2 text-[11px] text-center">' +
                '<div class="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"><div class="text-slate-400">สื่อสาร</div><div class="font-bold text-slate-800 dark:text-slate-100">' + avg(st.comm, st.count) + '</div></div>' +
                '<div class="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"><div class="text-slate-400">ตรงเวลา</div><div class="font-bold text-slate-800 dark:text-slate-100">' + avg(st.punc, st.count) + '</div></div>' +
                '<div class="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"><div class="text-slate-400">คุณภาพงาน</div><div class="font-bold text-slate-800 dark:text-slate-100">' + avg(st.qual, st.count) + '</div></div>' +
              '</div>' +
              (topTags.length
                ? '<div class="flex flex-wrap gap-1">' + topTags.map(function (t) {
                    return '<span class="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">' + window.CRA_UI.escapeHtml(t + ' (' + st.tags[t] + ')') + '</span>';
                  }).join('') + '</div>'
                : '') +
            '</div>'
          );
        }).join('');
      }
    }

    // 5. Anonymous Feedback List
    const fbEl = document.getElementById('survey-report-feedback-list');
    if (fbEl) {
      if (!rows.length) {
        fbEl.innerHTML = '<p class="text-xs text-slate-400">ไม่พบรายการแบบประเมินในช่วงที่เลือก</p>';
      } else {
        fbEl.innerHTML = rows.map(function (r) {
          return (
            '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1.5">' +
              '<div class="flex flex-wrap items-center justify-between gap-2">' +
                '<span class="font-bold text-blue-700 dark:text-blue-400">' + window.CRA_UI.escapeHtml(r.services || 'บริการสื่อดิจิทัล') + '</span>' +
                '<span class="font-bold text-amber-500">★ ' + r.scoreOverall + '/5' + (r.npsScore !== null ? ' • NPS ' + r.npsScore : '') + '</span>' +
              '</div>' +
              (r.strengthNote ? '<div><strong class="text-emerald-700 dark:text-emerald-400">ประทับใจ:</strong> ' + window.CRA_UI.escapeHtml(r.strengthNote) + '</div>' : '') +
              (r.comment ? '<div><strong class="text-slate-700 dark:text-slate-300">ข้อเสนอแนะ:</strong> ' + window.CRA_UI.escapeHtml(r.comment) + '</div>' : '') +
              (r.futureNeed ? '<div><strong class="text-blue-700 dark:text-blue-300">อยากให้เพิ่มบริการ:</strong> ' + window.CRA_UI.escapeHtml(r.futureNeed) + '</div>' : '') +
              '<div class="text-[11px] text-slate-400">ไม่ระบุตัวตน (PDPA) • ' + window.CRA_UI.formatThaiDate(r.submittedAt) + '</div>' +
            '</div>'
          );
        }).join('');
      }
    }
  }

  function exportSurveysCsv() {
    const rows = getFilteredSurveyRecords();
    if (!rows.length) {
      window.CRA_UI.showToast('ไม่มีข้อมูลแบบประเมินสำหรับส่งออก', 'warning');
      return;
    }
    const headers = ['รหัสประเมิน', 'ประเภทบริการ', 'เจ้าหน้าที่ที่เกี่ยวข้อง', 'ความรวดเร็ว', 'คุณภาพผลงาน', 'การให้บริการ', 'ภาพรวม', 'NPS', 'สิ่งที่ประทับใจ', 'ข้อเสนอแนะ', 'บริการที่อยากให้เพิ่ม', 'วันที่ส่ง'];
    const csvCell = function (v) {
      const s = String(v === null || v === undefined ? '' : v).replace(/"/g, '""');
      return '"' + s + '"';
    };
    const lines = rows.map(function (r) {
      return [
        r.surveyId, r.services, r.assignedStaff, r.scoreSpeed, r.scoreQuality,
        r.scoreService, r.scoreOverall, r.npsScore !== null ? r.npsScore : '',
        r.strengthNote, r.comment, r.futureNeed, r.submittedAt
      ].map(csvCell).join(',');
    });
    const csvContent = '\uFEFF' + headers.map(csvCell).join(',') + '\r\n' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CRA-EdTech-Surveys-PDPA-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    window.CRA_UI.showToast('ส่งออกรายงานแบบประเมิน (PDPA Safe) เรียบร้อยแล้ว', 'success');
  }

  // ==========================================================================
  // 2. USER MANAGEMENT & PENDING APPROVALS
  // ==========================================================================
  async function refreshPendingUsersBadge() {
    const res = await window.CRA_API.getUsers();
    if (!res.success) return;
    adminState.users = res.users || [];
    const pendingCount = adminState.users.filter(function (u) { return u.Account_Status === 'Pending'; }).length;
    const badge = document.getElementById('badge-pending-users');
    if (badge) {
      badge.textContent = pendingCount;
      badge.classList.toggle('hidden', pendingCount === 0);
    }
  }

  async function loadUsersView() {
    const res = await window.CRA_API.getUsers();
    if (!res.success) {
      window.CRA_UI.showToast(res.error || 'โหลดรายชื่อสมาชิกไม่สำเร็จ', 'error');
      return;
    }
    adminState.users = res.users || [];
    renderUsersTable();
  }

  function renderUsersTable() {
    const tbody = document.getElementById('users-table-body');
    if (!tbody) return;

    const statusFilter = document.getElementById('filter-user-status')?.value || 'ALL';
    const filtered = adminState.users.filter(function (u) {
      return statusFilter === 'ALL' || u.Account_Status === statusFilter;
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">ไม่พบผู้ใช้งานในกลุ่มนี้</td></tr>';
      return;
    }

    const statusBadges = {
      Approved: '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">อนุมัติแล้ว</span>',
      Pending: '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">รออนุมัติ</span>',
      Rejected: '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">ไม่อนุมัติ</span>'
    };

    const roleBadges = {
      admin: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">แอดมิน</span>',
      supervisor: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">หัวหน้างาน</span>',
      staff: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">เจ้าหน้าที่</span>',
      user: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">ผู้รับบริการ</span>'
    };

    tbody.innerHTML = filtered.map(function (u) {
      const approveBtns = u.Account_Status === 'Pending'
        ? '<button type="button" data-quick-approve="' + window.CRA_UI.escapeHtml(u.User_ID) + '" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">อนุมัติ</button>' +
          '<button type="button" data-quick-reject="' + window.CRA_UI.escapeHtml(u.User_ID) + '" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">ปฏิเสธ</button>'
        : '';

      return (
        '<tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">' +
          '<td class="py-3.5 px-4">' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(u.FirstName + ' ' + u.LastName) + '</div>' +
            '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(u.Email) + '</div>' +
          '</td>' +
          '<td class="py-3.5 px-4">' +
            '<div class="text-xs font-semibold text-slate-700 dark:text-slate-300">' + window.CRA_UI.escapeHtml(u.User_Type || '-') + '</div>' +
            '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(u.Program_Department || '-') + '</div>' +
          '</td>' +
          '<td class="py-3.5 px-4">' + (roleBadges[u.System_Role] || u.System_Role) + '</td>' +
          '<td class="py-3.5 px-4">' + (statusBadges[u.Account_Status] || u.Account_Status) + '</td>' +
          '<td class="py-3.5 px-4 text-right">' +
            '<div class="inline-flex items-center gap-1.5">' +
              approveBtns +
              '<button type="button" data-edit-user="' + window.CRA_UI.escapeHtml(u.User_ID) + '" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold">แก้ไข</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    tbody.querySelectorAll('[data-quick-approve]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const uid = btn.getAttribute('data-quick-approve');
        btn.disabled = true;
        const res = await window.CRA_API.updateUserStatus({ userId: uid, accountStatus: 'Approved' });
        if (!res.success) window.CRA_UI.showToast(res.error || 'อนุมัติไม่สำเร็จ', 'error');
        else window.CRA_UI.showToast('อนุมัติบัญชีผู้ใช้งานเรียบร้อยแล้ว', 'success');
        await refreshPendingUsersBadge();
        await loadUsersView();
      });
    });

    tbody.querySelectorAll('[data-quick-reject]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const uid = btn.getAttribute('data-quick-reject');
        const ok = await window.CRA_UI.showConfirm({
          title: 'ปฏิเสธบัญชีผู้ใช้งาน',
          message: 'ยืนยันการปฏิเสธบัญชีผู้ใช้งานรหัส ' + uid + ' ใช่หรือไม่?',
          confirmText: 'ปฏิเสธบัญชี',
          variant: 'danger'
        });
        if (!ok) return;
        const res = await window.CRA_API.updateUserStatus({ userId: uid, accountStatus: 'Rejected' });
        if (!res.success) window.CRA_UI.showToast(res.error || 'ดำเนินการไม่สำเร็จ', 'error');
        else window.CRA_UI.showToast('ปฏิเสธบัญชีเรียบร้อยแล้ว', 'info');
        await refreshPendingUsersBadge();
        await loadUsersView();
      });
    });

    tbody.querySelectorAll('[data-edit-user]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const u = adminState.users.find(function (item) { return item.User_ID === btn.getAttribute('data-edit-user'); });
        if (!u) return;
        openEditUserModal(u);
      });
    });
  }

  function openEditUserModal(u) {
    document.getElementById('edit-user-id').value = u.User_ID;
    document.getElementById('edit-user-name-display').textContent = u.FirstName + ' ' + u.LastName + ' (' + u.User_ID + ')';
    const firstInput = document.getElementById('edit-user-firstname');
    const lastInput = document.getElementById('edit-user-lastname');
    if (firstInput) firstInput.value = u.FirstName || '';
    if (lastInput) lastInput.value = u.LastName || '';
    document.getElementById('edit-user-email').value = u.Email || '';
    document.getElementById('edit-user-role').value = u.System_Role || 'user';
    document.getElementById('edit-user-status').value = u.Account_Status || 'Approved';

    const deptSel = document.getElementById('edit-user-dept');
    const depts = window.CRA_CONFIG.STAFF_DEPARTMENTS.slice();
    if (u.Program_Department && depts.indexOf(u.Program_Department) === -1) {
      depts.unshift(u.Program_Department);
    }
    deptSel.innerHTML = depts.map(function (d) {
      return '<option value="' + window.CRA_UI.escapeHtml(d) + '"' + (d === u.Program_Department ? ' selected' : '') + '>' + window.CRA_UI.escapeHtml(d) + '</option>';
    }).join('');

    document.getElementById('edit-user-modal').classList.remove('hidden');
  }

  // ==========================================================================
  // 3. EMAIL TEMPLATE EDITOR (6 รูปแบบ)
  // ==========================================================================
  async function loadTemplatesView() {
    const res = await window.CRA_API.getEmailTemplates();
    if (!res.success) {
      window.CRA_UI.showToast(res.error || 'โหลดแพทเทิร์นอีเมลไม่สำเร็จ', 'error');
      return;
    }
    adminState.templates = res.templates || [];
    renderTemplatesView();
  }

  function renderTemplatesView() {
    const chipsEl = document.getElementById('template-placeholder-chips');
    const listEl = document.getElementById('email-templates-container');
    if (!listEl) return;

    if (chipsEl) {
      chipsEl.innerHTML = window.CRA_CONFIG.TEMPLATE_PLACEHOLDERS.map(function (ph) {
        return '<button type="button" data-insert-ph="' + ph + '" class="px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 text-blue-700 dark:text-blue-300 text-[11px] font-mono font-semibold border border-blue-200/80 dark:border-blue-800 transition">' + ph + '</button>';
      }).join('');

      chipsEl.querySelectorAll('[data-insert-ph]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const ph = btn.getAttribute('data-insert-ph');
          const ta = adminState.activeTemplateTextarea;
          if (!ta) {
            window.CRA_UI.copyToClipboard(ph, 'คัดลอกตัวแปร ' + ph + ' แล้ว');
            return;
          }
          const start = ta.selectionStart || 0;
          const end = ta.selectionEnd || 0;
          ta.value = ta.value.slice(0, start) + ph + ta.value.slice(end);
          ta.focus();
          ta.setSelectionRange(start + ph.length, start + ph.length);
        });
      });
    }

    listEl.innerHTML = adminState.templates.map(function (tpl) {
      return (
        '<div class="bento-card p-5 space-y-3" data-tpl-card="' + window.CRA_UI.escapeHtml(tpl.Template_Key) + '">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div>' +
              '<div class="font-bold text-sm text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(tpl.Template_Name) + '</div>' +
              '<div class="text-[11px] font-mono text-slate-400">' + window.CRA_UI.escapeHtml(tpl.Template_Key) + '</div>' +
            '</div>' +
            '<span class="text-[11px] text-slate-400">อัปเดต: ' + window.CRA_UI.formatThaiDate(tpl.Updated_At) + '</span>' +
          '</div>' +
          '<div>' +
            '<label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">หัวข้ออีเมล (Subject)</label>' +
            '<input type="text" class="tpl-subject cra-input !text-sm" value="' + window.CRA_UI.escapeHtml(tpl.Subject) + '" />' +
          '</div>' +
          '<div>' +
            '<label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">เนื้อหาอีเมล (Body)</label>' +
            '<textarea rows="6" class="tpl-body cra-input !text-xs font-mono leading-relaxed">' + window.CRA_UI.escapeHtml(tpl.Body) + '</textarea>' +
          '</div>' +
          '<div class="flex justify-end">' +
            '<button type="button" data-save-tpl="' + window.CRA_UI.escapeHtml(tpl.Template_Key) + '" class="btn-cra-primary px-4 py-2 text-xs font-semibold">บันทึกแพทเทิร์นนี้</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('.tpl-body').forEach(function (ta) {
      ta.addEventListener('focus', function () {
        adminState.activeTemplateTextarea = ta;
      });
    });

    listEl.querySelectorAll('[data-save-tpl]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const key = btn.getAttribute('data-save-tpl');
        const card = listEl.querySelector('[data-tpl-card="' + key + '"]');
        const subject = card.querySelector('.tpl-subject').value.trim();
        const body = card.querySelector('.tpl-body').value.trim();

        btn.disabled = true;
        btn.textContent = 'กำลังบันทึก...';
        const res = await window.CRA_API.updateEmailTemplate(key, subject, body);
        btn.disabled = false;
        btn.textContent = 'บันทึกแพทเทิร์นนี้';

        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
          return;
        }
        window.CRA_UI.showToast(res.message, 'success');
      });
    });
  }

  // ==========================================================================
  // 4. ผูก Event Listeners ของโมดูล Admin
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('btn-export-csv')?.addEventListener('click', exportRequestsCsv);
    document.getElementById('btn-print-report')?.addEventListener('click', function () { window.print(); });
    document.getElementById('filter-user-status')?.addEventListener('change', renderUsersTable);

    document.getElementById('btn-open-survey-report')?.addEventListener('click', openSurveyReportModal);
    document.getElementById('btn-export-survey-csv')?.addEventListener('click', exportSurveysCsv);
    ['filter-survey-month', 'filter-survey-service', 'filter-survey-staff'].forEach(function (id) {
      document.getElementById(id)?.addEventListener('change', renderDetailedSurveyReport);
    });

    document.getElementById('edit-user-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('btn-confirm-edit-user');
      if (btn) btn.disabled = true;
      const res = await window.CRA_API.updateUserStatus({
        userId: document.getElementById('edit-user-id').value,
        firstName: document.getElementById('edit-user-firstname')?.value.trim(),
        lastName: document.getElementById('edit-user-lastname')?.value.trim(),
        email: document.getElementById('edit-user-email').value.trim(),
        department: document.getElementById('edit-user-dept').value,
        systemRole: document.getElementById('edit-user-role').value,
        accountStatus: document.getElementById('edit-user-status').value
      });
      if (btn) btn.disabled = false;

      if (!res.success) {
        window.CRA_UI.showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      if (window.CRA_APP) window.CRA_APP.closeModal('edit-user-modal');
      await refreshPendingUsersBadge();
      await loadUsersView();
      if (window.CRA_APP) await window.CRA_APP.reloadAll();
    });

    // อัปเดตสีกราฟ Chart.js ทันทีเมื่อผู้ใช้สลับ Light/Dark Mode
    window.addEventListener('cra-theme-changed', function () {
      if (adminState.analytics) {
        renderAnalyticsCharts(adminState.analytics);
      }
    });
  });

  window.CRA_ADMIN = {
    loadAnalyticsView: loadAnalyticsView,
    loadUsersView: loadUsersView,
    loadTemplatesView: loadTemplatesView,
    refreshPendingUsersBadge: refreshPendingUsersBadge
  };
})(window);
