/**
 * ============================================================================
 * CRA EdTech — โมดูลสำหรับหัวหน้างาน / ผู้ดูแลระบบ (admin.js v2623)
 * 1. Executive Dashboard (KPI, Alerts, Team Workload Chart & Matrix, Chart.js, Anonymous Survey, CSV Export)
 * 2. User Management & Approval Queue (รองรับ 4 บทบาท: admin, supervisor, staff, user)
 * 3. Email Template Editor (6 รูปแบบ + ตัวแปรแทรกอัตโนมัติ)
 * 4. Holidays & Blocked Dates Management (Admin Only)
 * 5. System Evaluation Report (PDPA Safe — x̄, SD, Top Issues & CSV)
 * ============================================================================
 */

(function (window) {
  'use strict';

  const adminState = {
    analytics: null,
    systemFeedback: null,
    users: [],
    templates: [],
    holidays: [],
    lastFilteredRequests: [],
    monthlyChartMode: 'work',
    serviceChart: null,
    monthlyChart: null,
    activeTemplateTextarea: null
  };

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function isMeaningfulText(val) {
    const s = String(val || '').trim();
    if (!s) return false;
    return !/^[-–—._/]+$/.test(s);
  }

  // ==========================================================================
  // 1. EXECUTIVE ANALYTICS DASHBOARD
  // ==========================================================================
  function getBangkokYearMonth(dateStr) {
    if (!dateStr) return null;
    const s = String(dateStr).trim();
    const pureDate = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (pureDate) {
      return { year: Number(pureDate[1]), month: Number(pureDate[2]) };
    }
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit'
      }).formatToParts(d);
      const y = Number((parts.find(function (p) { return p.type === 'year'; }) || {}).value || 0);
      const m = Number((parts.find(function (p) { return p.type === 'month'; }) || {}).value || 0);
      if (y && m) return { year: y, month: m };
    }
    const fallback = s.match(/^(\d{4})-(\d{2})/);
    return fallback ? { year: Number(fallback[1]), month: Number(fallback[2]) } : null;
  }

  function getFiscalYearFromDate(dateStr) {
    const ym = getBangkokYearMonth(dateStr);
    if (!ym) return null;
    // ปีงบประมาณราชการไทย: ต.ค. (10) - ธ.ค. (12) นับเป็นปีงบประมาณถัดไป
    const fyCE = ym.month >= 10 ? (ym.year + 1) : ym.year;
    return fyCE + 543;
  }

  function getCurrentFiscalYearBE() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit'
    }).formatToParts(now);
    const y = Number((parts.find(function (p) { return p.type === 'year'; }) || {}).value || now.getFullYear());
    const m = Number((parts.find(function (p) { return p.type === 'month'; }) || {}).value || (now.getMonth() + 1));
    return (m >= 10 ? (y + 1) : y) + 543;
  }

  function matchesFiscalPeriod(dateStr, fyFilter, periodFilter) {
    if (fyFilter === 'ALL' && periodFilter === 'ALL') return true;
    const ym = getBangkokYearMonth(dateStr);
    if (!ym) return false;
    const fyBE = (ym.month >= 10 ? (ym.year + 1) : ym.year) + 543;

    if (fyFilter !== 'ALL' && String(fyBE) !== String(fyFilter)) return false;
    if (periodFilter === 'ALL') return true;
    // ไตรมาสปีงบประมาณราชการ: Q1(ต.ค.-ธ.ค.), Q2(ม.ค.-มี.ค.), Q3(เม.ย.-มิ.ย.), Q4(ก.ค.-ก.ย.)
    if (periodFilter === 'Q1') return ym.month >= 10 && ym.month <= 12;
    if (periodFilter === 'Q2') return ym.month >= 1 && ym.month <= 3;
    if (periodFilter === 'Q3') return ym.month >= 4 && ym.month <= 6;
    if (periodFilter === 'Q4') return ym.month >= 7 && ym.month <= 9;
    if (periodFilter.indexOf('M') === 0) {
      return ym.month === Number(periodFilter.slice(1));
    }
    return true;
  }

  function formatFiscalYearLabel(yearBE) {
    return 'ปีงบประมาณ ' + yearBE;
  }

  function buildAvailableFiscalYears(yearsSet) {
    const sortedDataYears = Array.from(yearsSet)
      .filter(function (y) { return Number.isFinite(y) && y > 2500; })
      .sort(function (a, b) { return b - a; });

    if (!sortedDataYears.length) {
      return [getCurrentFiscalYearBE()];
    }
    // แสดงเฉพาะปีงบประมาณที่มีข้อมูลจริง และจำกัดย้อนหลังได้สูงสุด 3 ปีจากปีล่าสุดที่มีข้อมูล
    const maxFY = sortedDataYears[0];
    return sortedDataYears.filter(function (y) { return y >= (maxFY - 3); });
  }

  function matchesServiceFilter(servicesStr, svcFilter) {
    if (!svcFilter || svcFilter === 'ALL') return true;
    const text = String(servicesStr || '').toLowerCase();
    const f = String(svcFilter || '').toLowerCase();
    if (f.indexOf('ถ่ายภาพ') > -1) return text.indexOf('ถ่ายภาพ') > -1 || text.indexOf('ภาพนิ่ง') > -1;
    if (f.indexOf('วิดีโอ') > -1) return text.indexOf('วิดีโอ') > -1 || text.indexOf('ตัดต่อ') > -1;
    if (f.indexOf('กราฟิก') > -1) return text.indexOf('กราฟิก') > -1;
    if (f.indexOf('ประชาสัมพันธ์') > -1) return text.indexOf('ประชาสัมพันธ์') > -1 || text.indexOf('ข่าว') > -1;
    if (f.indexOf('สตูดิโอ') > -1) return text.indexOf('สตูดิโอ') > -1 || text.indexOf('studio') > -1;
    return text.indexOf(f) > -1;
  }

  /**
   * ตรวจว่าคะแนนประเมินของเจ้าหน้าที่คนนั้นตรงกับบริการระดับงานย่อยที่กรองอยู่จริงหรือไม่
   */
  function matchesStaffRatingService(sr, surveyServices, svcFilter) {
    if (!svcFilter || svcFilter === 'ALL') return true;
    if (!sr || sr.notContacted) return false;

    const staffServices = [];
    if (Array.isArray(sr.services)) {
      sr.services.forEach(function (v) {
        const s = String(v || '').trim();
        if (s && staffServices.indexOf(s) === -1) staffServices.push(s);
      });
    }
    if (Array.isArray(sr.subtasks)) {
      sr.subtasks.forEach(function (v) {
        const s = String(v || '').trim();
        if (s && staffServices.indexOf(s) === -1) staffServices.push(s);
      });
    }

    // หากมีข้อมูลการจับคู่งานย่อยจากเซิร์ฟเวอร์ ให้กรองอย่างเข้มงวดเฉพาะงานย่อยที่รับผิดชอบจริง
    if (staffServices.length > 0 || sr.subtaskMatched === true) {
      return staffServices.length > 0 && matchesServiceFilter(staffServices.join(' , '), svcFilter);
    }

    // กรณีแบบประเมินเก่าที่ไม่มีข้อมูลงานย่อยใน Requests ให้ Fallback เทียบกับบริการรวมของใบคำขอ
    return matchesServiceFilter(surveyServices, svcFilter);
  }

  function isMultiServiceSurvey(servicesStr) {
    return String(servicesStr || '')
      .split(',')
      .map(function (s) { return s.trim(); })
      .filter(Boolean).length > 1;
  }

  function getMatchedStaffNamesForSurvey(r, svcFilter, stFilter) {
    const ratings = Array.isArray(r && r.staffRatings) ? r.staffRatings : [];
    const matched = [];
    ratings.forEach(function (sr) {
      if (!sr || sr.notContacted) return;
      const name = String(sr.staffName || '').trim();
      if (!name) return;
      if (stFilter && stFilter !== 'ALL' && name !== stFilter) return;
      if (!matchesStaffRatingService(sr, r.services, svcFilter)) return;
      if (matched.indexOf(name) === -1) matched.push(name);
    });
    if (matched.length > 0) return matched;

    if (ratings.length === 0) {
      return String((r && r.assignedStaff) || '')
        .split(',')
        .map(function (s) { return s.trim(); })
        .filter(function (name) {
          return name && (!stFilter || stFilter === 'ALL' || name === stFilter);
        });
    }
    return [];
  }

  function getRequestWorkDate(r) {
    if (!r) return '';
    if (r.Event_Date && String(r.Event_Date).trim()) return r.Event_Date;
    const scs = r.Service_Details && Array.isArray(r.Service_Details.eventSchedules)
      ? r.Service_Details.eventSchedules
      : [];
    if (scs.length && scs[0] && scs[0].date) return scs[0].date;
    if (r.Deadline && String(r.Deadline).trim()) return r.Deadline;
    return r.Created_At || '';
  }

  function populateDashboardFilters() {
    const fySel = document.getElementById('analytics-filter-fy');
    if (!fySel) return;
    const prevVal = fySel.value || 'ALL';
    const years = new Set();

    const allReqs = ((window.CRA_APP && window.CRA_APP.getState().requests) || []).filter(function (r) {
      return r.Status !== 'Cancelled';
    });
    allReqs.forEach(function (r) {
      const y1 = getFiscalYearFromDate(getRequestWorkDate(r));
      if (y1) years.add(y1);
    });

    const sorted = buildAvailableFiscalYears(years);
    fySel.innerHTML = '<option value="ALL">ทุกปีงบประมาณ</option>' + sorted.map(function (y) {
      return '<option value="' + y + '">' + formatFiscalYearLabel(y) + '</option>';
    }).join('');

    if (prevVal === 'ALL' || sorted.indexOf(Number(prevVal)) > -1) {
      fySel.value = prevVal;
    } else {
      fySel.value = 'ALL';
    }
  }

  function computeDashboardViewModel() {
    const base = adminState.analytics;
    const fyF = document.getElementById('analytics-filter-fy')?.value || 'ALL';
    const periodF = document.getElementById('analytics-filter-period')?.value || 'ALL';
    const svcF = document.getElementById('analytics-filter-service')?.value || 'ALL';
    const isFiltered = fyF !== 'ALL' || periodF !== 'ALL' || svcF !== 'ALL';

    const resetBtn = document.getElementById('btn-reset-analytics-filter');
    if (resetBtn) resetBtn.classList.toggle('hidden', !isFiltered);

    const allReqs = ((window.CRA_APP && window.CRA_APP.getState().requests) || []).filter(function (r) {
      return r.Status !== 'Cancelled';
    });

    const userDeptById = {};
    const userDeptByEmail = {};
    (adminState.users || []).forEach(function (u) {
      const dep = String(u.Program_Department || '').trim();
      if (!dep) return;
      if (u.User_ID) userDeptById[String(u.User_ID).trim()] = dep;
      if (u.Email) userDeptByEmail[String(u.Email).trim().toLowerCase()] = dep;
    });

    const filteredReqs = allReqs.filter(function (r) {
      if (!matchesFiscalPeriod(getRequestWorkDate(r), fyF, periodF)) return false;
      if (!matchesServiceFilter(r.Services_List, svcF)) return false;
      return true;
    });
    adminState.lastFilteredRequests = filteredReqs.slice();

    const summaryEl = document.getElementById('analytics-filter-summary');
    if (summaryEl) {
      summaryEl.textContent = isFiltered
        ? 'กำลังแสดง ' + filteredReqs.length + ' จาก ' + allReqs.length + ' คำขอ'
        : 'ข้อมูลทั้งหมด ' + allReqs.length + ' คำขอ';
    }

    const pipeline = { Pending_Review: 0, Need_More_Info: 0, In_Progress: 0, Completed: 0 };
    // จัดกลุ่มจำนวนคำขอตามสังกัดหลัก และเก็บยอดย่อยแยกตามฝ่าย/งาน/หลักสูตร
    const deptGroups = {};
    const serviceBreakdown = {};
    let completedCount = 0, onTimeCount = 0, totalDays = 0, urgentOrOverdue = 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const threeDays = new Date(today.getTime() + 3 * 86400000);

    const workloadMap = {};
    const workloadByEmail = {};
    (base.teamWorkload || []).forEach(function (st) {
      const entry = {
        userId: st.userId, name: st.name, email: st.email,
        activeSubtasks: 0, completedSubtasks: 0, totalAssigned: 0
      };
      workloadMap[String(st.userId)] = entry;
      if (st.email) workloadByEmail[String(st.email).trim().toLowerCase()] = entry;
    });

    filteredReqs.forEach(function (r) {
      if (pipeline[r.Status] !== undefined) pipeline[r.Status]++;
      let dept = String(r.Requester_Dept || 'ไม่ระบุสังกัด').trim();
      if (dept.indexOf(' - ') === -1) {
        const latestUserDept = userDeptById[String(r.Requester_ID || '').trim()] ||
          userDeptByEmail[String(r.Requester_Email || '').trim().toLowerCase()] || '';
        if (latestUserDept && latestUserDept.indexOf(' - ') > -1) {
          dept = latestUserDept;
        }
      }
      // แยกชื่อสังกัดหลักและฝ่าย/งาน/หลักสูตร พร้อมยุบช่องว่างซ้ำเพื่อลดการแตกแถวซ้ำซ้อน
      const deptParts = dept.split(' - ');
      const mainDept = (deptParts[0] || 'ไม่ระบุสังกัด').replace(/\s+/g, ' ').trim();
      const rawSubDept = deptParts.length > 1 ? deptParts.slice(1).join(' - ') : '';
      const subDept = rawSubDept.replace(/\s+/g, ' ').trim();
      const subKey = subDept || '__UNSPECIFIED__';

      if (!deptGroups[mainDept]) {
        deptGroups[mainDept] = { dept: mainDept, count: 0, subMap: {} };
      }
      deptGroups[mainDept].count++;

      if (!deptGroups[mainDept].subMap[subKey]) {
        deptGroups[mainDept].subMap[subKey] = {
          name: subDept || 'ยังไม่ระบุฝ่าย/งาน/หลักสูตร',
          isUnspecified: !subDept,
          count: 0
        };
      }
      deptGroups[mainDept].subMap[subKey].count++;

      if (r.Status !== 'Completed' && r.Deadline) {
        const dlStr = String(r.Deadline).slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(dlStr)) {
          const dp = dlStr.split('-');
          const due = new Date(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]));
          if (due <= threeDays) urgentOrOverdue++;
        }
      }
      if (r.Status === 'Completed') {
        completedCount++;
        const diff = Math.max(0.5, (new Date(r.Updated_At) - new Date(r.Created_At)) / 86400000);
        if (!isNaN(diff)) totalDays += diff;
        if (!r.Deadline || new Date(r.Updated_At) <= new Date(String(r.Deadline).slice(0, 10) + 'T23:59:59')) {
          onTimeCount++;
        }
      }

      String(r.Services_List || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (s) {
        if (svcF !== 'ALL' && !matchesServiceFilter(s, svcF)) return;
        serviceBreakdown[s] = (serviceBreakdown[s] || 0) + 1;
      });

      (r.Subtasks || []).forEach(function (sub) {
        if (svcF !== 'ALL' && !matchesServiceFilter(sub.service || sub.title, svcF)) return;
        (sub.assignees || []).forEach(function (a) {
          const target = workloadMap[String(a.userId || '')] ||
            (a.email ? workloadByEmail[String(a.email).trim().toLowerCase()] : null);
          if (target) {
            target.totalAssigned++;
            if (sub.status === 'Completed' || r.Status === 'Completed') target.completedSubtasks++;
            else target.activeSubtasks++;
          }
        });
      });
    });

    const filteredAlerts = {
      pendingReview: pipeline.Pending_Review,
      needMoreInfo: pipeline.Need_More_Info,
      urgentOrOverdue: urgentOrOverdue
    };

    // เรียงอันดับ Top 5 ตามยอดรวมของสังกัดหลัก และแตกยอดย่อยเรียงจากมากไปน้อย (ให้ยังไม่ระบุอยู่ล่างสุด)
    const topDepts = Object.keys(deptGroups)
      .map(function (mainName) {
        const grp = deptGroups[mainName];
        const subDepts = Object.keys(grp.subMap)
          .map(function (k) { return grp.subMap[k]; })
          .sort(function (a, b) {
            if (a.isUnspecified !== b.isUnspecified) return a.isUnspecified ? 1 : -1;
            if (b.count !== a.count) return b.count - a.count;
            return String(a.name || '').localeCompare(String(b.name || ''), 'th');
          });
        return {
          dept: grp.dept,
          count: grp.count,
          subDepts: subDepts
        };
      })
      .sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        return String(a.dept || '').localeCompare(String(b.dept || ''), 'th');
      })
      .slice(0, 5);

    const allSurveys = Array.isArray(base.surveyRecords) ? base.surveyRecords : [];
    const filteredSurveys = isFiltered
      ? allSurveys.filter(function (sv) {
          if (!matchesFiscalPeriod(sv.submittedAt, fyF, periodF)) return false;
          if (!matchesServiceFilter(sv.services, svcF)) return false;
          return true;
        })
      : allSurveys;

    let sSpeed = 0, sQual = 0, sServ = 0, sOver = 0;
    let npsSum = 0, npsCount = 0;
    const staffSurveyMap = {};
    const futureNeeds = [];

    filteredSurveys.forEach(function (sv) {
      sSpeed += Number(sv.scoreSpeed || 0);
      sQual += Number(sv.scoreQuality || 0);
      sServ += Number(sv.scoreService || 0);
      sOver += Number(sv.scoreOverall || 0);

      if (sv.npsScore !== null && sv.npsScore !== undefined && sv.npsScore !== '' && !isNaN(Number(sv.npsScore))) {
        npsSum += Number(sv.npsScore);
        npsCount++;
      }
      if (isMeaningfulText(sv.futureNeed)) {
        futureNeeds.push(String(sv.futureNeed).trim());
      }

      (Array.isArray(sv.staffRatings) ? sv.staffRatings : []).forEach(function (sr) {
        if (!sr || sr.notContacted) return;
        // กรองรายชื่อและคะแนนเจ้าหน้าที่หน้า Dashboard ให้ตรงระดับงานย่อยตามบริการที่เลือก
        if (!matchesStaffRatingService(sr, sv.services, svcF)) return;
        const name = String(sr.staffName || '').trim();
        if (!name) return;
        if (!staffSurveyMap[name]) {
          staffSurveyMap[name] = { staffName: name, count: 0, totalAvg: 0, tags: {} };
        }
        if (Number(sr.avgScore || 0) > 0) {
          staffSurveyMap[name].count++;
          staffSurveyMap[name].totalAvg += Number(sr.avgScore);
        }
        (Array.isArray(sr.tags) ? sr.tags : []).forEach(function (t) {
          staffSurveyMap[name].tags[t] = (staffSurveyMap[name].tags[t] || 0) + 1;
        });
      });
    });

    const sc = filteredSurveys.length;
    const staffSatisfaction = Object.keys(staffSurveyMap).map(function (k) {
      const it = staffSurveyMap[k];
      const topTags = Object.keys(it.tags)
        .sort(function (a, b) { return it.tags[b] - it.tags[a]; })
        .slice(0, 3);
      return {
        staffName: it.staffName,
        ratingCount: it.count,
        avgScore: it.count > 0 ? Number((it.totalAvg / it.count).toFixed(2)) : 0,
        topTags: topTags
      };
    });

    const kpi = {
      totalRequests: filteredReqs.length,
      completedRequests: completedCount,
      onTimeRate: completedCount > 0 ? Math.round((onTimeCount / completedCount) * 100) : 100,
      avgTurnaroundDays: completedCount > 0 ? Number((totalDays / completedCount).toFixed(1)) : 0,
      surveyCount: sc,
      avgSatisfaction: sc > 0 ? Number((sOver / sc).toFixed(2)) : 0,
      avgNps: npsCount > 0 ? Number((npsSum / npsCount).toFixed(1)) : null,
      satisfactionBreakdown: {
        speed: sc > 0 ? Number((sSpeed / sc).toFixed(2)) : 0,
        quality: sc > 0 ? Number((sQual / sc).toFixed(2)) : 0,
        service: sc > 0 ? Number((sServ / sc).toFixed(2)) : 0,
        overall: sc > 0 ? Number((sOver / sc).toFixed(2)) : 0
      }
    };

    const recentAnonymousComments = filteredSurveys.slice(0, 10).map(function (sv) {
      return {
        services: sv.services,
        scoreOverall: sv.scoreOverall,
        npsScore: sv.npsScore,
        comment: sv.comment,
        strengthNote: sv.strengthNote,
        submittedAt: sv.submittedAt
      };
    });

    return {
      alerts: filteredAlerts,
      kpi: kpi,
      pipeline: pipeline,
      totalActive: filteredReqs.length,
      topDepts: topDepts,
      teamWorkload: Object.keys(workloadMap).map(function (k) { return workloadMap[k]; }),
      serviceBreakdown: serviceBreakdown,
      staffSatisfaction: staffSatisfaction,
      recentAnonymousComments: recentAnonymousComments,
      futureNeeds: futureNeeds.slice(0, 5)
    };
  }

  function renderSmartInsights(vm) {
    const el = document.getElementById('analytics-smart-insights');
    if (!el || !vm) return;

    const fySel = document.getElementById('analytics-filter-fy');
    const periodSel = document.getElementById('analytics-filter-period');
    const fyLabel = fySel && fySel.selectedIndex >= 0 ? fySel.options[fySel.selectedIndex].text : 'ทุกปีงบประมาณ';
    const periodLabel = periodSel && periodSel.selectedIndex >= 0 ? periodSel.options[periodSel.selectedIndex].text : 'ทั้งปีงบประมาณ';

    // 1. สถานะคิวและงานเร่งด่วน
    const pendingCnt = Number((vm.alerts && vm.alerts.pendingReview) || 0);
    const urgentCnt = Number((vm.alerts && vm.alerts.urgentOrOverdue) || 0);
    const queueInsight = (pendingCnt > 0 || urgentCnt > 0)
      ? 'มีงานรอคัดกรอง ' + pendingCnt + ' งาน และใกล้ครบกำหนด/เกินกำหนด ' + urgentCnt + ' งาน'
      : 'คิวงานคล่องตัว ไม่มีงานรอคัดกรองหรือใกล้เกินกำหนด';

    // 2. บริการที่มีคำขอสูงสุด
    const svcEntries = Object.keys(vm.serviceBreakdown || {}).map(function (k) {
      return { name: k, count: Number(vm.serviceBreakdown[k] || 0) };
    }).sort(function (a, b) { return b.count - a.count; });
    const totalSvc = svcEntries.reduce(function (acc, it) { return acc + it.count; }, 0);
    const topSvcInsight = svcEntries.length && totalSvc > 0
      ? svcEntries[0].name + ' (' + svcEntries[0].count + ' งาน • ' + Math.round((svcEntries[0].count / totalSvc) * 100) + '%)'
      : 'ยังไม่มีข้อมูลบริการในช่วงที่เลือก';

    // 3. สมดุลภาระงานทีม
    const activeTeam = (vm.teamWorkload || []).slice().sort(function (a, b) {
      return Number(b.activeSubtasks || 0) - Number(a.activeSubtasks || 0);
    });
    let workloadInsight = 'ยังไม่มีงานย่อยที่กำลังดำเนินการ';
    if (activeTeam.length) {
      const maxActive = Number(activeTeam[0].activeSubtasks || 0);
      const minActive = Number(activeTeam[activeTeam.length - 1].activeSubtasks || 0);

      if (maxActive > 0) {
        const formatNames = function (list) {
          if (list.length === 1) return list[0].name;
          if (list.length === 2) return list[0].name + ' และ ' + list[1].name;
          return list[0].name + ' และอีก ' + (list.length - 1) + ' คน';
        };
        const busiestList = activeTeam.filter(function (s) { return Number(s.activeSubtasks || 0) === maxActive; });
        const lightestList = activeTeam.filter(function (s) { return Number(s.activeSubtasks || 0) === minActive; });

        if (activeTeam.length === 1) {
          workloadInsight = 'กำลังทำอยู่: ' + activeTeam[0].name + ' (' + maxActive + ' งานย่อย)';
        } else if (maxActive === minActive) {
          workloadInsight = 'ภาระงานสมดุลเท่ากัน (คนละ ' + maxActive + ' งานย่อย)';
        } else if ((maxActive - minActive) <= 1) {
          workloadInsight = 'ภาระงานค่อนข้างสมดุล (' + minActive + '–' + maxActive + ' งาน/คน) • สูงสุด: ' + formatNames(busiestList);
        } else {
          const minLabel = minActive === 0
            ? 'ว่างพร้อมรับงาน: ' + formatNames(lightestList)
            : 'น้อยสุด: ' + formatNames(lightestList) + ' (คนละ ' + minActive + ' งาน)';
          workloadInsight = 'กำลังทำสูงสุด: ' + formatNames(busiestList) + ' (' + maxActive + ' งานย่อย) • ' + minLabel;
        }
      }
    }

    // 4. ประสิทธิภาพและคุณภาพ
    const kpi = vm.kpi || {};
    const onTime = Number(kpi.onTimeRate || 0);
    const sat = Number(kpi.avgSatisfaction || 0);
    const qualityInsight = 'ส่งมอบตรงเวลา ' + onTime + '%' +
      (Number(kpi.surveyCount || 0) > 0 ? ' • พึงพอใจเฉลี่ย ' + sat + '/5 (' + kpi.surveyCount + ' ประเมิน)' : ' • รอผลประเมินเพิ่มเติม');

    const cards = [
      { icon: 'radar', label: 'โฟกัสเร่งด่วน', text: queueInsight, accent: (pendingCnt > 0 || urgentCnt > 0) ? 'text-amber-300' : 'text-emerald-300' },
      { icon: 'trending-up', label: 'บริการยอดนิยมอันดับ 1', text: topSvcInsight, accent: 'text-sky-300' },
      { icon: 'users-round', label: 'สมดุลภาระงานทีม', text: workloadInsight, accent: 'text-orange-300' },
      { icon: 'award', label: 'ประสิทธิภาพการส่งมอบ', text: qualityInsight, accent: onTime >= 90 ? 'text-emerald-300' : 'text-rose-300' }
    ];

    el.innerHTML =
      '<div class="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-white/10">' +
        '<div class="flex items-center gap-2 min-w-0">' +
          '<span class="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-blue-500/25 text-blue-200 shrink-0"><i data-lucide="sparkles" class="w-4 h-4"></i></span>' +
          '<span class="text-sm font-bold tracking-wide text-white truncate">Smart Executive Summary</span>' +
        '</div>' +
        '<span class="px-3 py-1 rounded-full bg-white/10 text-xs font-medium text-blue-100">' +
          window.CRA_UI.escapeHtml(fyLabel + ' • ' + periodLabel) +
        '</span>' +
      '</div>' +
      // บนโน้ตบุ๊กจอเล็ก (lg) จัดเรียง 2×2 แล้วค่อยขยายเป็น 4 ช่องที่ xl เพื่อไม่ให้ข้อความเบียดกัน
      '<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">' +
        cards.map(function (c) {
          return (
            '<div class="p-3.5 rounded-xl bg-white/8 border border-white/10 space-y-1 min-w-0">' +
              '<div class="flex items-center gap-1.5 text-xs font-semibold ' + c.accent + '">' +
                '<i data-lucide="' + c.icon + '" class="w-3.5 h-3.5 shrink-0"></i>' +
                '<span>' + c.label + '</span>' +
              '</div>' +
              '<div class="text-xs sm:text-[13px] text-slate-100 leading-relaxed break-words">' + window.CRA_UI.escapeHtml(c.text) + '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>';
  }

  function renderDashboardAll() {
    if (!adminState.analytics) return;
    const vm = computeDashboardViewModel();
    renderSmartInsights(vm);
    renderAnalyticsAlerts(vm.alerts);
    renderAnalyticsKpis(vm.kpi);
    renderPipelineCard(vm.pipeline, vm.totalActive);
    renderTopDepartmentsCard(vm.topDepts, vm.totalActive);
    renderWorkloadMatrix(vm.teamWorkload, vm.staffSatisfaction);
    renderSatisfactionPanel(vm.kpi, vm.recentAnonymousComments, vm.staffSatisfaction, vm.futureNeeds);
    renderAnalyticsCharts(vm);
    refreshIcons();
  }

  async function loadAnalyticsView() {
    const res = await window.CRA_API.getAnalytics();
    if (!res.success || !res.analytics) {
      window.CRA_UI.showToast(res.error || 'โหลดข้อมูลแดชบอร์ดไม่สำเร็จ', 'error');
      return;
    }

    adminState.analytics = res.analytics;
    populateDashboardFilters();
    renderDashboardAll();
  }

  function renderAnalyticsAlerts(alerts) {
    const el = document.getElementById('analytics-alerts-row');
    if (!el) return;

    const allReqs = (window.CRA_APP && window.CRA_APP.getState().requests) || [];
    const needMoreInfoCount = (alerts && alerts.needMoreInfo !== undefined)
      ? alerts.needMoreInfo
      : allReqs.filter(function (r) { return r.Status === 'Need_More_Info'; }).length;

    el.innerHTML =
      '<div class="bento-card p-4 border-l-4 border-l-amber-500 flex items-center justify-between gap-3 cursor-pointer" id="alert-go-review">' +
        '<div class="min-w-0">' +
          '<div class="text-xs font-semibold text-amber-600 dark:text-amber-400">คำขอใหม่รอคัดกรอง</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">' + (alerts.pendingReview || 0) + ' <span class="text-xs font-normal text-slate-500">รายการ</span></div>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center shrink-0"><i data-lucide="clipboard-check" class="w-5 h-5"></i></div>' +
      '</div>' +

      '<div class="bento-card p-4 border-l-4 border-l-rose-500 flex items-center justify-between gap-3 cursor-pointer" id="alert-go-more-info">' +
        '<div class="min-w-0">' +
          '<div class="text-xs font-semibold text-rose-600 dark:text-rose-400">รอผู้รับบริการส่งข้อมูลเพิ่ม</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">' + needMoreInfoCount + ' <span class="text-xs font-normal text-slate-500">รายการ</span></div>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center shrink-0"><i data-lucide="message-square-warning" class="w-5 h-5"></i></div>' +
      '</div>' +

      '<div class="bento-card p-4 border-l-4 border-l-orange-500 flex items-center justify-between gap-3 cursor-pointer" id="alert-go-urgent">' +
        '<div class="min-w-0">' +
          '<div class="text-xs font-semibold text-orange-600 dark:text-orange-400">ใกล้ครบกำหนด (&le; 3 วัน) / เกินกำหนด</div>' +
          '<div class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">' + (alerts.urgentOrOverdue || 0) + ' <span class="text-xs font-normal text-slate-500">งาน</span></div>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 flex items-center justify-center shrink-0"><i data-lucide="flame" class="w-5 h-5"></i></div>' +
      '</div>';

    document.getElementById('alert-go-review')?.addEventListener('click', function () {
      const sel = document.getElementById('filter-status');
      if (sel) sel.value = 'Pending_Review';
      window.CRA_APP.switchView('requests');
      if (window.CRA_APP && window.CRA_APP.renderRequestsList) window.CRA_APP.renderRequestsList();
    });
    document.getElementById('alert-go-more-info')?.addEventListener('click', function () {
      const sel = document.getElementById('filter-status');
      if (sel) sel.value = 'Need_More_Info';
      window.CRA_APP.switchView('requests');
      if (window.CRA_APP && window.CRA_APP.renderRequestsList) window.CRA_APP.renderRequestsList();
    });
    document.getElementById('alert-go-urgent')?.addEventListener('click', function () {
      const sel = document.getElementById('filter-status');
      if (sel) sel.value = 'URGENT_DUE';
      window.CRA_APP.switchView('requests');
      if (window.CRA_APP && window.CRA_APP.renderRequestsList) window.CRA_APP.renderRequestsList();
    });
  }

  function renderAnalyticsKpis(kpi) {
    const el = document.getElementById('analytics-kpi-row');
    if (!el) return;

    const total = Number(kpi.totalRequests || 0);
    const done = Number(kpi.completedRequests || 0);
    const donePct = total > 0 ? Math.round((done / total) * 100) : 0;
    const onTime = Number(kpi.onTimeRate || 0);
    const sat = Number(kpi.avgSatisfaction || 0);

    const cards = [
      {
        label: 'ปริมาณงานทั้งหมด',
        val: total,
        sub: 'เสร็จสมบูรณ์ ' + done + ' งาน (' + donePct + '%)',
        icon: 'briefcase',
        iconBg: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400',
        barColor: 'from-blue-600 to-indigo-500',
        barPct: donePct
      },
      {
        label: 'อัตราการส่งมอบตรงเวลา',
        val: onTime + '%',
        sub: onTime >= 90 ? 'ผ่านเป้าหมายองค์กร (>= 90%)' : 'ต่ำกว่าเป้าหมาย (>= 90%)',
        icon: 'target',
        iconBg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400',
        barColor: onTime >= 90 ? 'from-emerald-500 to-teal-500' : 'from-amber-500 to-rose-500',
        barPct: Math.min(100, onTime)
      },
      {
        label: 'ระยะเวลาดำเนินการเฉลี่ย',
        val: (kpi.avgTurnaroundDays || 0) + ' วัน',
        sub: 'นับจากยื่นคำขอถึงส่งมอบ',
        icon: 'timer',
        iconBg: 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400',
        barColor: 'from-orange-500 to-amber-400',
        barPct: Math.min(100, Math.max(15, 100 - Math.round((kpi.avgTurnaroundDays || 0) * 10)))
      },
      {
        label: 'คะแนนความพึงพอใจเฉลี่ย',
        val: sat + ' / 5',
        sub: 'จากผู้ประเมิน ' + (kpi.surveyCount || 0) + ' รายการ' + (kpi.avgNps !== null && kpi.avgNps !== undefined ? ' • NPS ' + kpi.avgNps : ''),
        icon: 'star',
        iconBg: 'bg-amber-50 dark:bg-amber-950/50 text-amber-500',
        barColor: 'from-amber-400 to-orange-500',
        barPct: Math.round((sat / 5) * 100)
      }
    ];

    el.innerHTML = cards.map(function (c) {
      return (
        '<div class="bento-card p-4 sm:p-5 flex flex-col justify-between gap-3">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="space-y-1 min-w-0">' +
              '<div class="text-xs font-semibold text-slate-500 dark:text-slate-400">' + c.label + '</div>' +
              '<div class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">' + c.val + '</div>' +
            '</div>' +
            '<div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ' + c.iconBg + '"><i data-lucide="' + c.icon + '" class="w-5 h-5"></i></div>' +
          '</div>' +
          '<div class="space-y-1.5">' +
            '<div class="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r ' + c.barColor + '" style="width:' + c.barPct + '%"></div></div>' +
            '<div class="text-[11px] text-slate-500 dark:text-slate-400">' + c.sub + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderPipelineCard(pipeline, total) {
    const totalEl = document.getElementById('analytics-pipeline-total');
    const barEl = document.getElementById('analytics-pipeline-bar');
    const legEl = document.getElementById('analytics-pipeline-legend');
    if (totalEl) totalEl.textContent = total + ' งาน';

    const items = [
      { key: 'Pending_Review', label: 'รอคัดกรอง', color: 'bg-amber-500', soft: 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300' },
      { key: 'Need_More_Info', label: 'ขอข้อมูลเพิ่ม', color: 'bg-rose-500', soft: 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300' },
      { key: 'In_Progress', label: 'กำลังดำเนินการ', color: 'bg-blue-600', soft: 'bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300' },
      { key: 'Completed', label: 'ส่งมอบแล้ว', color: 'bg-emerald-500', soft: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300' }
    ];

    if (barEl) {
      if (!total) {
        barEl.innerHTML = '<div class="w-full h-full bg-slate-200 dark:bg-slate-800"></div>';
      } else {
        barEl.innerHTML = items.map(function (it) {
          const pct = Math.round(((pipeline[it.key] || 0) / total) * 100);
          return pct > 0 ? '<div class="h-full ' + it.color + '" style="width:' + pct + '%" title="' + it.label + ': ' + (pipeline[it.key] || 0) + '"></div>' : '';
        }).join('');
      }
    }

    if (legEl) {
      legEl.innerHTML = items.map(function (it) {
        const cnt = pipeline[it.key] || 0;
        const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
        return (
          '<div class="p-3 rounded-xl ' + it.soft + ' flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              '<span class="w-2.5 h-2.5 rounded-full shrink-0 ' + it.color + '"></span>' +
              '<span class="text-xs font-semibold truncate">' + it.label + '</span>' +
            '</div>' +
            '<div class="text-right shrink-0 whitespace-nowrap">' +
              '<span class="text-sm font-bold">' + cnt + '</span>' +
              '<span class="text-[10px] opacity-75 ml-1">(' + pct + '%)</span>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }
  }

  function renderTopDepartmentsCard(topDepts, total) {
    const el = document.getElementById('analytics-top-depts');
    if (!el) return;
    if (!topDepts || !topDepts.length) {
      el.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อมูลหน่วยงานในช่วงเวลาที่เลือก</p>';
      return;
    }

    const maxCnt = Math.max(1, topDepts[0].count);
    el.innerHTML = topDepts.map(function (item, idx) {
      // สัดส่วนของสังกัดหลักเทียบกับคำขอทั้งหมด
      const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
      const widthPct = Math.round((item.count / maxCnt) * 100);
      const subDepts = Array.isArray(item.subDepts) ? item.subDepts : [];

      // แสดงรายการฝ่าย/งาน/หลักสูตรย่อยใต้สังกัดหลัก พร้อมแถบสัดส่วนเทียบกับยอดรวมของสังกัดนั้น
      const subListHtml = subDepts.length
        ? '<div class="mt-2 ml-3 sm:ml-7 pl-3 border-l-2 border-slate-200 dark:border-slate-700 space-y-1.5">' +
            subDepts.map(function (sub) {
              const subPct = item.count > 0 ? Math.round((sub.count / item.count) * 100) : 0;
              const subBarWidth = Math.max(4, Math.round((sub.count / item.count) * 100));
              const nameTone = sub.isUnspecified
                ? 'text-slate-400 dark:text-slate-500 italic'
                : 'text-slate-700 dark:text-slate-300 font-medium';
              const barTone = sub.isUnspecified
                ? 'bg-slate-300 dark:bg-slate-600'
                : 'bg-sky-500 dark:bg-sky-400';

              return (
                '<div class="space-y-1">' +
                  '<div class="flex items-center justify-between gap-2 text-[11px]">' +
                    '<span class="min-w-0 truncate ' + nameTone + '" title="' + window.CRA_UI.escapeHtml(sub.name) + '">↳ ' + window.CRA_UI.escapeHtml(sub.name) + '</span>' +
                    '<span class="shrink-0 whitespace-nowrap font-semibold text-slate-600 dark:text-slate-300">' +
                      sub.count + ' งาน <span class="text-[10px] font-normal text-slate-400">(' + subPct + '%)</span>' +
                    '</span>' +
                  '</div>' +
                  '<div class="w-full h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">' +
                    '<div class="h-full rounded-full ' + barTone + '" style="width:' + subBarWidth + '%"></div>' +
                  '</div>' +
                '</div>'
              );
            }).join('') +
          '</div>'
        : '';

      return (
        '<div class="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 space-y-2">' +
          '<div class="flex items-start justify-between gap-2 text-xs">' +
            '<div class="flex items-start gap-2 min-w-0">' +
              '<span class="w-5 h-5 mt-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] flex items-center justify-center shrink-0">' + (idx + 1) + '</span>' +
              '<div class="font-bold text-slate-900 dark:text-white leading-snug break-words">' + window.CRA_UI.escapeHtml(item.dept) + '</div>' +
            '</div>' +
            '<span class="font-bold text-blue-700 dark:text-blue-400 shrink-0 whitespace-nowrap">รวม ' + item.count + ' งาน <span class="text-[10px] font-normal text-slate-400">(' + pct + '%)</span></span>' +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/70 overflow-hidden">' +
            '<div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400" style="width:' + widthPct + '%"></div>' +
          '</div>' +
          subListHtml +
        '</div>'
      );
    }).join('');
  }

  function renderWorkloadMatrix(teamWorkload, staffSatisfaction) {
    const el = document.getElementById('analytics-workload-list');
    if (!el) return;
    if (!Array.isArray(teamWorkload) || !teamWorkload.length) {
      el.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อมูลภาระงานทีม</p>';
      return;
    }

    const satByName = {};
    (staffSatisfaction || []).forEach(function (s) {
      if (s && s.staffName) satByName[s.staffName] = s;
    });

    el.innerHTML = teamWorkload.map(function (st) {
      const total = Math.max(1, Number(st.totalAssigned || 0));
      const active = Number(st.activeSubtasks || 0);
      const done = Number(st.completedSubtasks || 0);
      const donePct = Math.round((done / total) * 100);
      const activePct = Math.round((active / total) * 100);
      const satInfo = satByName[st.name];
      const statusBadge = active >= 4
        ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 whitespace-nowrap">งานแน่น</span>'
        : '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 whitespace-nowrap">สมดุล</span>';
      const starBadge = satInfo && satInfo.avgScore > 0
        ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 whitespace-nowrap">★ ' + satInfo.avgScore + '</span>'
        : '';

      return (
        '<div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="min-w-0 flex-1">' +
              '<div class="text-sm font-bold text-slate-900 dark:text-white truncate">' + window.CRA_UI.escapeHtml(st.name || '-') + '</div>' +
              '<div class="text-[11px] text-slate-500 truncate">' + window.CRA_UI.escapeHtml(st.email || '') + '</div>' +
            '</div>' +
            '<div class="flex items-center gap-1.5 shrink-0">' + starBadge + statusBadge + '</div>' +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">' +
            '<div class="h-full bg-orange-500" style="width:' + activePct + '%"></div>' +
            '<div class="h-full bg-emerald-500" style="width:' + donePct + '%"></div>' +
          '</div>' +
          '<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500">' +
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
            '<div class="flex justify-between gap-2 text-xs">' +
              '<span class="text-slate-600 dark:text-slate-300">' + it.label + '</span>' +
              '<span class="font-bold text-amber-600 dark:text-amber-400 shrink-0 whitespace-nowrap">' + (it.score || 0) + ' / 5.0</span>' +
            '</div>' +
            '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
              '<div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style="width:' + pct + '%"></div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      if (kpi && kpi.avgNps !== null && kpi.avgNps !== undefined) {
        html +=
          '<div class="mt-3 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/60 flex items-center justify-between gap-2">' +
            '<span class="text-xs font-semibold text-blue-800 dark:text-blue-200">คะแนนแนะนำต่อ (NPS เฉลี่ย)</span>' +
            '<span class="text-sm font-bold text-blue-700 dark:text-blue-300 shrink-0 whitespace-nowrap">' + kpi.avgNps + ' / 10</span>' +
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
                  '<div class="space-y-1 min-w-0">' +
                    '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(st.staffName) + '</div>' +
                    (tagsHtml ? '<div class="flex flex-wrap gap-1">' + tagsHtml + '</div>' : '') +
                  '</div>' +
                  '<div class="text-right shrink-0 whitespace-nowrap">' +
                    '<div class="font-bold text-amber-600 dark:text-amber-400">★ ' + st.avgScore + ' / 5</div>' +
                    '<div class="text-[10px] text-slate-400">(' + st.ratingCount + ' ประเมิน)</div>' +
                  '</div>' +
                '</div>'
              );
            }).join('') +
          '</div>';
      }
      const cleanFutureNeeds = (Array.isArray(futureNeeds) ? futureNeeds : []).filter(isMeaningfulText);
      if (cleanFutureNeeds.length) {
        html +=
          '<div class="pt-2 text-xs text-slate-600 dark:text-slate-300 break-words">' +
            '<span class="font-bold text-slate-500">บริการที่ผู้รับบริการอยากให้เพิ่ม: </span>' +
            window.CRA_UI.escapeHtml(cleanFutureNeeds.join(', ')) +
          '</div>';
      }

      barsEl.innerHTML = html;
    }

    if (commentsEl) {
      const meaningful = (comments || []).filter(function (c) {
        return isMeaningfulText(c.comment) || isMeaningfulText(c.strengthNote);
      });
      if (!meaningful.length) {
        commentsEl.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อความข้อเสนอแนะเพิ่มเติมจากผู้ประเมิน</p>';
      } else {
        commentsEl.innerHTML = meaningful.map(function (c) {
          const text = isMeaningfulText(c.comment) ? String(c.comment).trim() : String(c.strengthNote).trim();
          return (
            '<div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs space-y-1">' +
              '<div class="flex flex-wrap items-center justify-between gap-2">' +
                '<span class="font-semibold text-blue-700 dark:text-blue-400 truncate">' + window.CRA_UI.escapeHtml(c.services || 'บริการสื่อดิจิทัล') + '</span>' +
                '<span class="font-bold text-amber-500 shrink-0 whitespace-nowrap">★ ' + c.scoreOverall + '/5' + (c.npsScore !== '' && c.npsScore !== undefined ? ' • NPS ' + c.npsScore : '') + '</span>' +
              '</div>' +
              '<p class="text-slate-700 dark:text-slate-200 leading-relaxed break-words">"' + window.CRA_UI.escapeHtml(text) + '"</p>' +
              '<div class="text-[11px] text-slate-400">ไม่ระบุตัวตน • ' + window.CRA_UI.formatThaiDate(c.submittedAt) + '</div>' +
            '</div>'
          );
        }).join('');
      }
    }
  }

  function renderAnalyticsCharts(analytics) {
    if (!window.Chart) return;
    const chartFontFamily = "'ChulabhornLikitText', 'Sarabun', -apple-system, BlinkMacSystemFont, sans-serif";
    window.Chart.defaults.font.family = chartFontFamily;

    const isDark = window.CRA_UI.isDarkMode();
    const textColor = isDark ? '#CBD5E1' : '#334155';
    const gridColor = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(148,163,184,0.25)';
    const palette = ['#1D4ED8', '#EA580C', '#7C3AED', '#059669', '#0EA5E9'];

    const svcCanvas = document.getElementById('chart-service-breakdown');
    const svcLegEl = document.getElementById('analytics-service-legend');
    const labels = Object.keys(analytics.serviceBreakdown || {});
    const values = labels.map(function (k) { return analytics.serviceBreakdown[k]; });
    const totalSvc = values.reduce(function (a, b) { return a + b; }, 0);

    if (svcCanvas) {
      if (adminState.serviceChart) adminState.serviceChart.destroy();
      adminState.serviceChart = new window.Chart(svcCanvas, {
        type: 'doughnut',
        data: {
          labels: labels.length ? labels : ['ยังไม่มีข้อมูล'],
          datasets: [{
            data: values.length ? values : [1],
            backgroundColor: palette,
            borderWidth: 2,
            borderColor: isDark ? '#111827' : '#FFFFFF',
            hoverOffset: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: { display: false },
            tooltip: {
              titleFont: { family: chartFontFamily, size: 13, weight: '700' },
              bodyFont: { family: chartFontFamily, size: 13 }
            }
          }
        }
      });
    }

    if (svcLegEl) {
      if (!labels.length) {
        svcLegEl.innerHTML = '<p class="text-xs text-slate-400 text-center">ยังไม่มีข้อมูลบริการในช่วงที่เลือก</p>';
      } else {
        svcLegEl.innerHTML = labels.map(function (lb, idx) {
          const val = values[idx] || 0;
          const pct = totalSvc > 0 ? Math.round((val / totalSvc) * 100) : 0;
          const color = palette[idx % palette.length];
          return (
            '<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">' +
              '<div class="flex items-center gap-2 min-w-0">' +
                '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color:' + color + '"></span>' +
                '<span class="font-medium text-slate-700 dark:text-slate-200 truncate">' + window.CRA_UI.escapeHtml(lb) + '</span>' +
              '</div>' +
              '<div class="shrink-0 whitespace-nowrap font-bold text-slate-900 dark:text-white">' + val + ' <span class="font-normal text-slate-400">(' + pct + '%)</span></div>' +
            '</div>'
          );
        }).join('');
      }
    }

    const monthlyCanvas = document.getElementById('chart-monthly-trends');
    if (monthlyCanvas) {
      if (adminState.monthlyChart) adminState.monthlyChart.destroy();

      const sortedTeam = (analytics.teamWorkload || []).slice().sort(function (a, b) {
        const totA = Number(a.activeSubtasks || 0) + Number(a.completedSubtasks || 0);
        const totB = Number(b.activeSubtasks || 0) + Number(b.completedSubtasks || 0);
        return totB - totA;
      });

      const staffLabels = sortedTeam.length ? sortedTeam.map(function (s) { return s.name || '-'; }) : ['ยังไม่มีข้อมูล'];
      const activeData = sortedTeam.length ? sortedTeam.map(function (s) { return Number(s.activeSubtasks || 0); }) : [0];
      const doneData = sortedTeam.length ? sortedTeam.map(function (s) { return Number(s.completedSubtasks || 0); }) : [0];

      adminState.monthlyChart = new window.Chart(monthlyCanvas, {
        type: 'bar',
        data: {
          labels: staffLabels,
          datasets: [
            {
              label: 'กำลังทำ (งานย่อย)',
              data: activeData,
              backgroundColor: '#F97316',
              borderRadius: 6,
              maxBarThickness: 24
            },
            {
              label: 'เสร็จแล้ว (งานย่อย)',
              data: doneData,
              backgroundColor: '#10B981',
              borderRadius: 6,
              maxBarThickness: 24
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              stacked: true,
              beginAtZero: true,
              ticks: { precision: 0, color: textColor, font: { family: chartFontFamily, size: 12 } },
              grid: { color: gridColor }
            },
            y: {
              stacked: true,
              ticks: { color: textColor, font: { family: chartFontFamily, size: 13, weight: '600' } },
              grid: { display: false }
            }
          },
          plugins: {
            legend: {
              display: true,
              position: 'top',
              align: 'end',
              labels: {
                color: textColor,
                usePointStyle: true,
                boxWidth: 10,
                font: { family: chartFontFamily, size: 12 }
              }
            },
            tooltip: {
              mode: 'index',
              intersect: false,
              titleFont: { family: chartFontFamily, size: 13, weight: '700' },
              bodyFont: { family: chartFontFamily, size: 13 },
              footerFont: { family: chartFontFamily, size: 12, weight: '600' },
              callbacks: {
                footer: function (items) {
                  const sum = items.reduce(function (acc, it) { return acc + Number(it.parsed.x || 0); }, 0);
                  return 'รวมงานที่ได้รับมอบหมาย: ' + sum + ' งานย่อย';
                }
              }
            }
          }
        }
      });
    }
  }

  function exportRequestsCsv() {
    const requests = (adminState.lastFilteredRequests && adminState.lastFilteredRequests.length)
      ? adminState.lastFilteredRequests
      : (window.CRA_APP ? window.CRA_APP.getState().requests : []);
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
    a.download = 'CRA-EdTech-Hub-Report-' + new Date().toISOString().slice(0, 10) + '.csv';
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
    const fyFilter = document.getElementById('filter-survey-fy')?.value || 'ALL';
    const periodFilter = document.getElementById('filter-survey-period')?.value || 'ALL';
    const sFilter = document.getElementById('filter-survey-service')?.value || 'ALL';
    const stFilter = document.getElementById('filter-survey-staff')?.value || 'ALL';

    return records.filter(function (r) {
      if (!matchesFiscalPeriod(r.submittedAt, fyFilter, periodFilter)) return false;
      if (!matchesServiceFilter(r.services, sFilter)) return false;
      if (stFilter !== 'ALL') {
        const ratings = Array.isArray(r.staffRatings) ? r.staffRatings : [];
        if (ratings.length > 0) {
          const matched = ratings.some(function (sr) {
            return sr && !sr.notContacted &&
              String(sr.staffName || '').trim() === stFilter &&
              matchesStaffRatingService(sr, r.services, sFilter);
          });
          if (!matched) return false;
        } else {
          const inList = String(r.assignedStaff || '')
            .split(',')
            .map(function (s) { return s.trim(); })
            .indexOf(stFilter) > -1;
          if (!inList) return false;
        }
      }
      return true;
    });
  }

  /**
   * อัปเดตรายชื่อเจ้าหน้าที่ใน Dropdown ให้แสดงเฉพาะคนที่รับผิดชอบงานย่อยตรงกับช่วงเวลาและบริการที่เลือก
   */
  function syncSurveyStaffFilterOptions(preserveSelection) {
    const staffSel = document.getElementById('filter-survey-staff');
    if (!staffSel) return;

    const records = (adminState.analytics && Array.isArray(adminState.analytics.surveyRecords))
      ? adminState.analytics.surveyRecords
      : [];
    const fyFilter = document.getElementById('filter-survey-fy')?.value || 'ALL';
    const periodFilter = document.getElementById('filter-survey-period')?.value || 'ALL';
    const sFilter = document.getElementById('filter-survey-service')?.value || 'ALL';
    const prevStaff = preserveSelection ? (staffSel.value || 'ALL') : 'ALL';

    const staffNames = new Set();
    records.forEach(function (r) {
      if (!matchesFiscalPeriod(r.submittedAt, fyFilter, periodFilter)) return;
      if (!matchesServiceFilter(r.services, sFilter)) return;
      getMatchedStaffNamesForSurvey(r, sFilter, 'ALL').forEach(function (n) {
        staffNames.add(n);
      });
    });

    const sortedNames = Array.from(staffNames).sort(function (a, b) {
      return String(a).localeCompare(String(b), 'th');
    });
    staffSel.innerHTML = '<option value="ALL">เจ้าหน้าที่ทุกคน</option>' + sortedNames.map(function (n) {
      return '<option value="' + window.CRA_UI.escapeHtml(n) + '">' + window.CRA_UI.escapeHtml(n) + '</option>';
    }).join('');

    staffSel.value = (prevStaff !== 'ALL' && sortedNames.indexOf(prevStaff) > -1) ? prevStaff : 'ALL';
  }

  function populateSurveyReportFilters() {
    const records = (adminState.analytics && Array.isArray(adminState.analytics.surveyRecords))
      ? adminState.analytics.surveyRecords
      : [];
    const fySel = document.getElementById('filter-survey-fy');
    const periodSel = document.getElementById('filter-survey-period');
    const svcSel = document.getElementById('filter-survey-service');

    if (fySel) {
      const years = new Set();
      records.forEach(function (r) {
        const y = getFiscalYearFromDate(r.submittedAt);
        if (y) years.add(y);
      });
      const sorted = buildAvailableFiscalYears(years);
      fySel.innerHTML = '<option value="ALL">ทุกปีงบประมาณ</option>' + sorted.map(function (y) {
        return '<option value="' + y + '">' + formatFiscalYearLabel(y) + '</option>';
      }).join('');
      const dashFy = document.getElementById('analytics-filter-fy')?.value || 'ALL';
      fySel.value = (dashFy === 'ALL' || sorted.indexOf(Number(dashFy)) > -1) ? dashFy : 'ALL';
    }

    if (periodSel) {
      periodSel.value = document.getElementById('analytics-filter-period')?.value || 'ALL';
    }
    if (svcSel) {
      svcSel.value = document.getElementById('analytics-filter-service')?.value || 'ALL';
    }
    syncSurveyStaffFilterOptions(false);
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
    const sFilter = document.getElementById('filter-survey-service')?.value || 'ALL';
    const stFilter = document.getElementById('filter-survey-staff')?.value || 'ALL';
    const n = rows.length;

    let sumSp = 0, sumQ = 0, sumSv = 0, sumOv = 0;
    let npsCount = 0, npsSum = 0, promoters = 0, passives = 0, detractors = 0;
    let legacyFallbackCount = 0;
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

      if (sFilter !== 'ALL' && isMultiServiceSurvey(r.services)) {
        const hasUnmapped = (r.staffRatings || []).some(function (sr) {
          return sr && !sr.notContacted &&
            (!Array.isArray(sr.services) || sr.services.length === 0) &&
            sr.subtaskMatched !== true;
        });
        if (hasUnmapped) legacyFallbackCount++;
      }

      (r.staffRatings || []).forEach(function (sr) {
        if (!sr || sr.notContacted) return;
        // แสดงเฉพาะเจ้าหน้าที่ที่มีงานย่อยรับผิดชอบตรงกับบริการที่กรอง
        if (!matchesStaffRatingService(sr, r.services, sFilter)) return;
        const name = String(sr.staffName || '').trim();
        if (!name) return;
        if (stFilter !== 'ALL' && name !== stFilter) return;
        if (!staffMap[name]) {
          staffMap[name] = { name: name, count: 0, comm: 0, punc: 0, qual: 0, avgSum: 0, tags: {}, services: {} };
        }
        if (Array.isArray(sr.services)) {
          sr.services.forEach(function (svcName) {
            const cleanSvc = String(svcName || '').trim();
            if (cleanSvc) staffMap[name].services[cleanSvc] = true;
          });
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

    const avg = function (sum, cnt) {
      return cnt > 0 ? Number((sum / cnt).toFixed(2)) : 0;
    };

    const hintEl = document.getElementById('survey-report-filter-hint');
    if (hintEl) {
      if (sFilter === 'ALL') {
        hintEl.classList.add('hidden');
        hintEl.textContent = '';
      } else if (legacyFallbackCount > 0) {
        hintEl.className = 'text-xs px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200';
        hintEl.textContent = 'มีแบบประเมินหลายบริการ ' + legacyFallbackCount + ' รายการที่ยังไม่มีข้อมูลจับคู่งานย่อย จึงแสดงรายชื่ออ้างอิงจากใบคำขอเดิม (แนะนำ Deploy backend/Code.gs เวอร์ชันล่าสุด)';
      } else {
        hintEl.className = 'text-xs px-3 py-2 rounded-xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200/70 dark:border-blue-800/60 text-blue-800 dark:text-blue-200';
        hintEl.textContent = 'กรองรายชื่อเจ้าหน้าที่ระดับงานย่อยแล้ว: แสดงเฉพาะผู้ที่รับผิดชอบงานบริการนี้จริง (คะแนนภาพรวม/NPS ยังอ้างอิงจากใบประเมินที่มีบริการนี้)';
      }
    }

    const promoPct = npsCount > 0 ? Math.round((promoters / npsCount) * 100) : 0;
    const passPct = npsCount > 0 ? Math.round((passives / npsCount) * 100) : 0;
    const detPct = npsCount > 0 ? Math.round((detractors / npsCount) * 100) : 0;
    const netPromoterScore = npsCount > 0 ? Math.round(((promoters - detractors) / npsCount) * 100) : null;

    const kpiRowEl = document.getElementById('survey-report-kpi-row');
    if (kpiRowEl) {
      kpiRowEl.innerHTML =
        '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">' +
          '<div class="text-xs text-slate-500">จำนวนแบบประเมิน</div>' +
          '<div class="text-xl font-bold text-blue-700 dark:text-blue-400 mt-1">' + n + ' รายการ</div>' +
        '</div>' +
        '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">' +
          '<div class="text-xs text-slate-500">คะแนนภาพรวมเฉลี่ย</div>' +
          '<div class="text-xl font-bold text-amber-500 mt-1">' + avg(sumOv, n) + ' / 5.0</div>' +
        '</div>' +
        '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">' +
          '<div class="text-xs text-slate-500">คะแนน NPS เฉลี่ย</div>' +
          '<div class="text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">' + (npsCount > 0 ? avg(npsSum, npsCount) + ' / 10' : '-') + '</div>' +
        '</div>' +
        '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">' +
          '<div class="text-xs text-slate-500">Net Promoter Score</div>' +
          '<div class="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">' + (netPromoterScore !== null ? netPromoterScore + '%' : '-') + '</div>' +
        '</div>';
    }

    const dimsEl = document.getElementById('survey-report-4dims');
    if (dimsEl) {
      const dims = [
        { label: 'ความรวดเร็วและตรงต่อเวลา', score: avg(sumSp, n) },
        { label: 'คุณภาพและความสวยงามของผลงาน', score: avg(sumQ, n) },
        { label: 'การประสานงานและการให้บริการ', score: avg(sumSv, n) },
        { label: 'ความพึงพอใจในภาพรวม', score: avg(sumOv, n) }
      ];
      dimsEl.innerHTML = dims.map(function (d) {
        const pct = Math.round((Number(d.score || 0) / 5) * 100);
        return (
          '<div class="space-y-1">' +
            '<div class="flex justify-between gap-2 text-xs">' +
              '<span class="text-slate-600 dark:text-slate-300">' + d.label + '</span>' +
              '<span class="font-bold text-amber-600 dark:text-amber-400 shrink-0 whitespace-nowrap">' + d.score + ' / 5.0</span>' +
            '</div>' +
            '<div class="w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">' +
              '<div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style="width:' + pct + '%"></div>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    const npsBoxEl = document.getElementById('survey-report-nps-box');
    if (npsBoxEl) {
      npsBoxEl.innerHTML =
        '<div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">' +
          (promoPct > 0 ? '<div class="h-full bg-emerald-500" style="width:' + promoPct + '%"></div>' : '') +
          (passPct > 0 ? '<div class="h-full bg-amber-400" style="width:' + passPct + '%"></div>' : '') +
          (detPct > 0 ? '<div class="h-full bg-rose-500" style="width:' + detPct + '%"></div>' : '') +
        '</div>' +
        '<div class="grid grid-cols-3 gap-2 text-center text-xs">' +
          '<div class="p-2.5 sm:p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">' +
            '<div class="font-bold text-sm">' + promoPct + '%</div>' +
            '<div class="mt-0.5 text-[11px] leading-tight">พร้อมแนะนำ (9-10)</div>' +
          '</div>' +
          '<div class="p-2.5 sm:p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">' +
            '<div class="font-bold text-sm">' + passPct + '%</div>' +
            '<div class="mt-0.5 text-[11px] leading-tight">ปานกลาง (7-8)</div>' +
          '</div>' +
          '<div class="p-2.5 sm:p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">' +
            '<div class="font-bold text-sm">' + detPct + '%</div>' +
            '<div class="mt-0.5 text-[11px] leading-tight">ควรปรับปรุง (0-6)</div>' +
          '</div>' +
        '</div>';
    }

    const staffEl = document.getElementById('survey-report-staff-table');
    if (staffEl) {
      const staffArr = Object.keys(staffMap).map(function (k) { return staffMap[k]; }).sort(function (a, b) {
        return avg(b.avgSum, b.count) - avg(a.avgSum, a.count);
      });
      if (!staffArr.length) {
        // ใช้ md:col-span-2 เพื่อไม่ให้บังคับเกิดคอลัมน์ที่ 2 บนหน้าจอมือถือ
        staffEl.innerHTML = '<p class="text-xs text-slate-400 md:col-span-2">ยังไม่มีคะแนนประเมินเจ้าหน้าที่ที่รับผิดชอบบริการนี้ในช่วงที่เลือก</p>';
      } else {
        staffEl.innerHTML = staffArr.map(function (st) {
          const topTags = Object.keys(st.tags).sort(function (a, b) { return st.tags[b] - st.tags[a]; }).slice(0, 5);
          const matchedSvcNames = Object.keys(st.services || {});
          const svcBadgesHtml = matchedSvcNames.length
            ? '<div class="flex flex-wrap gap-1">' + matchedSvcNames.map(function (svName) {
                return '<span class="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60 text-[10px] font-semibold">' + window.CRA_UI.escapeHtml(svName) + '</span>';
              }).join('') + '</div>'
            : '';
          return (
            '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5">' +
              '<div class="flex flex-wrap items-start justify-between gap-2">' +
                '<div class="space-y-1 min-w-0">' +
                  '<div class="font-bold text-sm text-slate-900 dark:text-white break-words">' + window.CRA_UI.escapeHtml(st.name) + '</div>' +
                  svcBadgesHtml +
                '</div>' +
                '<span class="text-xs font-bold text-amber-600 shrink-0 whitespace-nowrap">★ ' + avg(st.avgSum, st.count) + ' / 5 (' + st.count + ' ประเมิน)</span>' +
              '</div>' +
              '<div class="grid grid-cols-3 gap-2 text-[11px] text-center">' +
                '<div class="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"><div class="text-slate-400">สื่อสาร</div><div class="font-bold text-slate-800 dark:text-slate-100">' + avg(st.comm, st.count) + '</div></div>' +
                '<div class="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"><div class="text-slate-400">ตรงเวลา</div><div class="font-bold text-slate-800 dark:text-slate-100">' + avg(st.punc, st.count) + '</div></div>' +
                '<div class="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"><div class="text-slate-400">คุณภาพงาน</div><div class="font-bold text-slate-800 dark:text-slate-100">' + avg(st.qual, st.count) + '</div></div>' +
              '</div>' +
              (topTags.length
                ? '<div class="flex flex-wrap gap-1">' + topTags.map(function (t) {
                    const isImprove = String(t || '').indexOf('ควร') === 0;
                    const tagCls = isImprove
                      ? 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300';
                    return '<span class="px-2 py-0.5 rounded-full ' + tagCls + ' text-[10px] font-medium">' + window.CRA_UI.escapeHtml(t + ' (' + st.tags[t] + ')') + '</span>';
                  }).join('') + '</div>'
                : '') +
            '</div>'
          );
        }).join('');
      }
    }

    const fbEl = document.getElementById('survey-report-feedback-list');
    if (fbEl) {
      const feedbackRows = rows.filter(function (r) {
        return isMeaningfulText(r.strengthNote) || isMeaningfulText(r.comment) || isMeaningfulText(r.futureNeed);
      });
      if (!feedbackRows.length) {
        fbEl.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อความข้อเสนอแนะเพิ่มเติมในช่วงที่เลือก</p>';
      } else {
        fbEl.innerHTML = feedbackRows.map(function (r) {
          return (
            '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1.5">' +
              '<div class="flex flex-wrap items-center justify-between gap-2">' +
                '<span class="font-bold text-blue-700 dark:text-blue-400">' + window.CRA_UI.escapeHtml(r.services || 'บริการสื่อดิจิทัล') + '</span>' +
                '<span class="font-bold text-amber-500 shrink-0 whitespace-nowrap">★ ' + r.scoreOverall + '/5' + (r.npsScore !== null ? ' • NPS ' + r.npsScore : '') + '</span>' +
              '</div>' +
              (isMeaningfulText(r.strengthNote) ? '<div class="break-words"><strong class="text-emerald-700 dark:text-emerald-400">ประทับใจ:</strong> ' + window.CRA_UI.escapeHtml(String(r.strengthNote).trim()) + '</div>' : '') +
              (isMeaningfulText(r.comment) ? '<div class="break-words"><strong class="text-slate-700 dark:text-slate-300">ข้อเสนอแนะ:</strong> ' + window.CRA_UI.escapeHtml(String(r.comment).trim()) + '</div>' : '') +
              (isMeaningfulText(r.futureNeed) ? '<div class="break-words"><strong class="text-blue-700 dark:text-blue-300">อยากให้เพิ่มบริการ:</strong> ' + window.CRA_UI.escapeHtml(String(r.futureNeed).trim()) + '</div>' : '') +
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
    const sFilter = document.getElementById('filter-survey-service')?.value || 'ALL';
    const stFilter = document.getElementById('filter-survey-staff')?.value || 'ALL';
    const headers = ['รหัสประเมิน', 'ประเภทบริการ', 'เจ้าหน้าที่ที่เกี่ยวข้อง', 'ความรวดเร็ว', 'คุณภาพผลงาน', 'การให้บริการ', 'ภาพรวม', 'NPS', 'สิ่งที่ประทับใจ', 'ข้อเสนอแนะ', 'บริการที่อยากให้เพิ่ม', 'วันที่ส่ง'];
    const csvCell = function (v) {
      const s = String(v === null || v === undefined ? '' : v).replace(/"/g, '""');
      return '"' + s + '"';
    };
    const lines = rows.map(function (r) {
      const filteredStaffNames = getMatchedStaffNamesForSurvey(r, sFilter, stFilter).join(', ');
      return [
        r.surveyId, r.services, filteredStaffNames, r.scoreSpeed, r.scoreQuality,
        r.scoreService, r.scoreOverall, r.npsScore !== null ? r.npsScore : '',
        r.strengthNote, r.comment, r.futureNeed, r.submittedAt
      ].map(csvCell).join(',');
    });
    const csvContent = '\uFEFF' + headers.map(csvCell).join(',') + '\r\n' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CRA-EdTech-Hub-Surveys-PDPA-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    window.CRA_UI.showToast('ส่งออกรายงานแบบประเมิน (PDPA Safe) เรียบร้อยแล้ว', 'success');
  }

  // ==========================================================================
  // 1.6 SYSTEM EVALUATION REPORT MODAL (PDPA Safe — x̄, SD, Top Issues & CSV)
  // ==========================================================================
  const SYSFB_CORE_DIMS = [
    { key: 'qEase', label: '1. ความง่ายในการใช้งาน (Ease of Use)' },
    { key: 'qAuth', label: '2. ความสะดวกของการเข้าสู่ระบบ (Authentication)' },
    { key: 'qUI', label: '3. ความสวยงามและความสบายตา (UI & Readability)' },
    { key: 'qSpeed', label: '4. ความรวดเร็วและเสถียรภาพ (Performance)' },
    { key: 'qNotif', label: '5. การแจ้งเตือนและการติดตามงาน (Notifications)' },
    { key: 'qImpact', label: '6. ความคุ้มค่าเมื่อเทียบกับวิธีเดิม (Work Impact)' }
  ];

  function calcMeanAndSD(values) {
    const nums = (values || [])
      .map(function (v) { return Number(v); })
      .filter(function (v) { return !isNaN(v) && v > 0; });
    const n = nums.length;
    if (!n) return { n: 0, mean: 0, sd: 0 };
    const mean = nums.reduce(function (a, b) { return a + b; }, 0) / n;
    let sd = 0;
    if (n > 1) {
      const variance = nums.reduce(function (acc, x) {
        return acc + Math.pow(x - mean, 2);
      }, 0) / (n - 1);
      sd = Math.sqrt(variance);
    }
    return {
      n: n,
      mean: Number(mean.toFixed(2)),
      sd: Number(sd.toFixed(2))
    };
  }

  function interpretScore5Level(mean) {
    const m = Number(mean || 0);
    if (!m) return { label: '-', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' };
    if (m >= 4.50) return { label: 'มากที่สุด', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' };
    if (m >= 3.50) return { label: 'มาก', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' };
    if (m >= 2.50) return { label: 'ปานกลาง', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' };
    if (m >= 1.50) return { label: 'น้อย', cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' };
    return { label: 'น้อยที่สุด', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
  }

  function getSysFbRoleLabel(role) {
    const map = {
      admin: 'ผู้ดูแลระบบ',
      supervisor: 'หัวหน้างาน',
      staff: 'เจ้าหน้าที่ทีมงาน',
      user: 'ผู้ขอรับบริการ'
    };
    return map[role] || role || 'ผู้ใช้งาน';
  }

  function getDemoSystemFeedbackRecords() {
    const nowIso = new Date().toISOString();
    return [
      {
        feedbackId: 'SYS-0001', phase: 'Launch-2570', feedbackType: 'Rating',
        userRole: 'user', mainDept: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
        deviceType: 'คอมพิวเตอร์ / โน้ตบุ๊ก', usageFrequency: 'ใช้ 2–5 ครั้ง',
        qEase: 5, qAuth: 5, qUI: 5, qSpeed: 4, qNotif: 5, qImpact: 5,
        roleScores: [
          { key: 'u_form', label: 'ขั้นตอนการยื่นคำขอและกติกาเงื่อนไข', score: 5 },
          { key: 'u_cal', label: 'ปฏิทินตรวจสอบคิวว่างและวันหยุด', score: 5 },
          { key: 'u_track', label: 'การติดตามสถานะและรับผลงาน', score: 5 }
        ],
        overallScore: 5, readinessLevel: 'พร้อมใช้งานจริงได้ทันที',
        issueTags: ['ไม่พบปัญหา ใช้งานได้ราบรื่น'],
        favoriteFeature: 'ปฏิทินเช็กวันว่างชัดเจน ไม่ต้องทักถามซ้ำ',
        suggestion: 'อยากให้มีคู่มือสั้น ๆ หน้าแรกสำหรับผู้ใช้ใหม่',
        submittedAt: nowIso
      },
      {
        feedbackId: 'SYS-0002', phase: 'Launch-2570', feedbackType: 'Rating',
        userRole: 'staff', mainDept: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
        deviceType: 'ใช้งานทั้งสองแบบ', usageFrequency: 'ใช้งานเป็นประจำ',
        qEase: 5, qAuth: 4, qUI: 5, qSpeed: 4, qNotif: 4, qImpact: 5,
        roleScores: [
          { key: 's_clarity', label: 'การมองเห็นงานที่ได้รับมอบหมาย', score: 5 },
          { key: 's_deliver', label: 'การอัปเดตสถานะและส่งมอบผลงาน', score: 5 },
          { key: 's_cal', label: 'ปฏิทินทีมและการซิงก์ Outlook', score: 4 }
        ],
        overallScore: 5, readinessLevel: 'พร้อมใช้งานจริงได้ทันที',
        issueTags: ['อีเมล OTP / อีเมลแจ้งเตือนเข้าช้า (เกิน 2 นาที) หรือลง Junk Mail'],
        favoriteFeature: 'เห็นบรีฟงานย่อยและกำหนดส่งครบในหน้าเดียว',
        suggestion: '',
        submittedAt: nowIso
      },
      {
        feedbackId: 'SYS-0003', phase: 'Launch-2570', feedbackType: 'Rating',
        userRole: 'supervisor', mainDept: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
        deviceType: 'คอมพิวเตอร์ / โน้ตบุ๊ก', usageFrequency: 'ใช้งานเป็นประจำ',
        qEase: 5, qAuth: 5, qUI: 5, qSpeed: 5, qNotif: 5, qImpact: 5,
        roleScores: [
          { key: 'm_assign', label: 'การคัดกรองและมอบหมายงานย่อย', score: 5 },
          { key: 'm_queue', label: 'การควบคุมคิวและกำหนดส่ง', score: 5 },
          { key: 'm_dash', label: 'Executive Dashboard และรายงาน', score: 5 }
        ],
        overallScore: 5, readinessLevel: 'พร้อมใช้งานจริงได้ทันที',
        issueTags: ['ไม่พบปัญหา ใช้งานได้ราบรื่น'],
        favoriteFeature: 'Executive Dashboard และรายงานแบบประเมิน PDPA Safe',
        suggestion: '',
        submittedAt: nowIso
      }
    ];
  }

  async function loadSystemFeedbackReport(forceReload) {
    if (!forceReload && adminState.systemFeedback) {
      populateSystemFeedbackFilters();
      renderSystemFeedbackReport();
      return;
    }

    const kpiEl = document.getElementById('sysfb-report-kpi-row');
    if (kpiEl) {
      kpiEl.innerHTML = '<div class="col-span-full p-6 text-center text-xs text-slate-400">กำลังโหลดข้อมูลผลประเมินการใช้งานระบบ...</div>';
    }

    try {
      let res;
      if (window.CRA_API && typeof window.CRA_API.isDemoMode === 'function' && window.CRA_API.isDemoMode()) {
        res = {
          success: true,
          active: true,
          currentPhase: 'Launch-2570',
          records: getDemoSystemFeedbackRecords()
        };
      } else {
        res = await window.CRA_API.request('getSystemFeedbackReport', {}, true);
      }

      if (!res || !res.success) {
        window.CRA_UI.showToast((res && res.error) || 'โหลดรายงานผลประเมินระบบไม่สำเร็จ', 'error');
        return;
      }

      adminState.systemFeedback = {
        active: Boolean(res.active),
        currentPhase: String(res.currentPhase || 'Launch-2570'),
        records: Array.isArray(res.records) ? res.records : []
      };

      const statusBadge = document.getElementById('sysfb-report-status-badge');
      if (statusBadge) {
        statusBadge.textContent = adminState.systemFeedback.active
          ? 'เปิดรับผลประเมิน (' + adminState.systemFeedback.currentPhase + ')'
          : 'ปิดรับผลประเมินชั่วคราว';
        statusBadge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold ' + (
          adminState.systemFeedback.active
            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
        );
      }

      populateSystemFeedbackFilters();
      renderSystemFeedbackReport();
    } catch (err) {
      window.CRA_UI.showToast('เกิดข้อผิดพลาดในการโหลดรายงานผลประเมินระบบ', 'error');
    }
  }

  function populateSystemFeedbackFilters() {
    const sf = adminState.systemFeedback;
    const phaseSel = document.getElementById('filter-sysfb-phase');
    if (!sf || !phaseSel) return;

    const prev = phaseSel.value || 'ALL';
    const phases = new Set();
    if (sf.currentPhase) phases.add(sf.currentPhase);
    (sf.records || []).forEach(function (r) {
      if (r.phase) phases.add(String(r.phase).trim());
    });

    const sortedPhases = Array.from(phases);
    phaseSel.innerHTML = '<option value="ALL">ทุกรอบการประเมิน (Phase)</option>' + sortedPhases.map(function (p) {
      return '<option value="' + window.CRA_UI.escapeHtml(p) + '">รอบ ' + window.CRA_UI.escapeHtml(p) + '</option>';
    }).join('');

    if (prev !== 'ALL' && sortedPhases.indexOf(prev) > -1) {
      phaseSel.value = prev;
    } else {
      phaseSel.value = 'ALL';
    }
  }

  function getFilteredSystemFeedbackRecords() {
    const all = (adminState.systemFeedback && Array.isArray(adminState.systemFeedback.records))
      ? adminState.systemFeedback.records
      : [];
    const phaseF = document.getElementById('filter-sysfb-phase')?.value || 'ALL';
    const roleF = document.getElementById('filter-sysfb-role')?.value || 'ALL';
    const typeF = document.getElementById('filter-sysfb-type')?.value || 'ALL';

    return all.filter(function (r) {
      if (phaseF !== 'ALL' && String(r.phase || '') !== phaseF) return false;
      if (roleF === 'user' && r.userRole !== 'user') return false;
      if (roleF === 'staff' && r.userRole !== 'staff') return false;
      if (roleF === 'supervisor_admin' && r.userRole !== 'supervisor' && r.userRole !== 'admin') return false;
      if (typeF !== 'ALL' && String(r.feedbackType || 'Rating') !== typeF) return false;
      return true;
    });
  }

  function openSystemFeedbackReportModal() {
    document.getElementById('system-feedback-report-modal')?.classList.remove('hidden');
    loadSystemFeedbackReport(true);
    refreshIcons();
  }

  function renderSystemFeedbackReport() {
    const records = getFilteredSystemFeedbackRecords();
    const ratingRows = records.filter(function (r) { return String(r.feedbackType || 'Rating') === 'Rating'; });
    const followupRows = records.filter(function (r) { return String(r.feedbackType || '') === 'Issue_Followup'; });

    const sumEl = document.getElementById('sysfb-report-filter-summary');
    if (sumEl) {
      sumEl.textContent = 'ทั้งหมด ' + records.length + ' รายการ (ประเมินคะแนน ' + ratingRows.length + ' • แจ้งปัญหาเพิ่ม ' + followupRows.length + ')';
    }

    // 1. KPI Cards
    const roleCounts = { user: 0, staff: 0, manager: 0 };
    ratingRows.forEach(function (r) {
      if (r.userRole === 'staff') roleCounts.staff++;
      else if (r.userRole === 'supervisor' || r.userRole === 'admin') roleCounts.manager++;
      else roleCounts.user++;
    });

    const overallStats = calcMeanAndSD(ratingRows.map(function (r) { return r.overallScore; }));
    const overallLevel = interpretScore5Level(overallStats.mean);

    const allCoreValues = [];
    ratingRows.forEach(function (r) {
      SYSFB_CORE_DIMS.forEach(function (d) {
        if (Number(r[d.key] || 0) > 0) allCoreValues.push(Number(r[d.key]));
      });
    });
    const coreAllStats = calcMeanAndSD(allCoreValues);
    const coreAllLevel = interpretScore5Level(coreAllStats.mean);

    const readyNow = ratingRows.filter(function (r) { return String(r.readinessLevel || '').indexOf('พร้อมใช้งานจริง') > -1; }).length;
    const readyMinor = ratingRows.filter(function (r) { return String(r.readinessLevel || '').indexOf('ควรปรับปรุงบางจุด') > -1; }).length;
    const readyNot = ratingRows.filter(function (r) { return String(r.readinessLevel || '').indexOf('ยังไม่พร้อม') > -1; }).length;
    const readyNowPct = ratingRows.length > 0 ? Math.round((readyNow / ratingRows.length) * 100) : 0;

    const kpiEl = document.getElementById('sysfb-report-kpi-row');
    if (kpiEl) {
      kpiEl.innerHTML =
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">' +
          '<div class="text-xs text-slate-500">ผู้ร่วมประเมินระบบ (n)</div>' +
          '<div class="text-2xl font-bold text-blue-700 dark:text-blue-400">' + ratingRows.length + ' <span class="text-xs font-normal text-slate-500">คน</span></div>' +
          '<div class="text-[11px] text-slate-500">ผู้รับบริการ ' + roleCounts.user + ' • จนท. ' + roleCounts.staff + ' • หัวหน้า ' + roleCounts.manager + '</div>' +
        '</div>' +
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">' +
          '<div class="flex items-center justify-between gap-1">' +
            '<span class="text-xs text-slate-500">ความพึงพอใจโดยรวม</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ' + overallLevel.cls + '">' + overallLevel.label + '</span>' +
          '</div>' +
          '<div class="text-2xl font-bold text-amber-500">' + (overallStats.n ? overallStats.mean.toFixed(2) : '-') + ' <span class="text-xs font-normal text-slate-500">/ 5.00</span></div>' +
          '<div class="text-[11px] text-slate-500">SD = ' + (overallStats.n ? overallStats.sd.toFixed(2) : '-') + '</div>' +
        '</div>' +
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">' +
          '<div class="flex items-center justify-between gap-1">' +
            '<span class="text-xs text-slate-500">ค่าเฉลี่ยรวม 6 มิติ</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ' + coreAllLevel.cls + '">' + coreAllLevel.label + '</span>' +
          '</div>' +
          '<div class="text-2xl font-bold text-indigo-600 dark:text-indigo-400">' + (coreAllStats.n ? coreAllStats.mean.toFixed(2) : '-') + ' <span class="text-xs font-normal text-slate-500">/ 5.00</span></div>' +
          '<div class="text-[11px] text-slate-500">SD = ' + (coreAllStats.n ? coreAllStats.sd.toFixed(2) : '-') + '</div>' +
        '</div>' +
        '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">' +
          '<div class="text-xs text-slate-500">ความพร้อมใช้งานจริงทันที</div>' +
          '<div class="text-2xl font-bold text-emerald-600 dark:text-emerald-400">' + (ratingRows.length ? readyNowPct + '%' : '-') + '</div>' +
          '<div class="text-[11px] text-slate-500">แจ้งปัญหาเพิ่มเติม ' + followupRows.length + ' รายการ</div>' +
        '</div>';
    }

    // 2. ตารางสถิติ 6 มิติหลัก
    const coreEl = document.getElementById('sysfb-report-core-table');
    if (coreEl) {
      if (!ratingRows.length) {
        coreEl.innerHTML = '<p class="text-xs text-slate-400 py-2">ยังไม่มีข้อมูลคะแนนประเมินระบบในช่วงที่เลือก</p>';
      } else {
        coreEl.innerHTML = SYSFB_CORE_DIMS.map(function (d) {
          const st = calcMeanAndSD(ratingRows.map(function (r) { return r[d.key]; }));
          const lv = interpretScore5Level(st.mean);
          const pct = Math.round((st.mean / 5) * 100);
          return (
            '<div class="p-3 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">' +
              '<div class="flex flex-wrap items-center justify-between gap-2 text-xs">' +
                '<span class="font-semibold text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(d.label) + '</span>' +
                '<div class="flex flex-wrap items-center gap-2 shrink-0">' +
                  '<span class="font-bold text-blue-700 dark:text-blue-300 whitespace-nowrap">x̄ = ' + st.mean.toFixed(2) + '</span>' +
                  '<span class="text-slate-400 whitespace-nowrap">SD = ' + st.sd.toFixed(2) + '</span>' +
                  '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ' + lv.cls + '">' + lv.label + '</span>' +
                '</div>' +
              '</div>' +
              '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">' +
                '<div class="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400" style="width:' + pct + '%"></div>' +
              '</div>' +
            '</div>'
          );
        }).join('');
      }
    }

    // 3. คะแนนเฉพาะบทบาท (Role-Specific)
    const roleEl = document.getElementById('sysfb-report-role-scores');
    if (roleEl) {
      const grouped = { user: {}, staff: {}, manager: {} };
      ratingRows.forEach(function (r) {
        const gKey = r.userRole === 'staff'
          ? 'staff'
          : ((r.userRole === 'supervisor' || r.userRole === 'admin') ? 'manager' : 'user');
        (Array.isArray(r.roleScores) ? r.roleScores : []).forEach(function (rs) {
          if (!rs || !rs.label || !Number(rs.score)) return;
          const qKey = rs.key || rs.label;
          if (!grouped[gKey][qKey]) {
            grouped[gKey][qKey] = { label: rs.label, scores: [] };
          }
          grouped[gKey][qKey].scores.push(Number(rs.score));
        });
      });

      const groupMeta = [
        { key: 'user', title: 'ผู้ขอรับบริการ (User)', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
        { key: 'staff', title: 'เจ้าหน้าที่ทีมงาน (Staff)', badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
        { key: 'manager', title: 'หัวหน้างาน / ผู้ดูแลระบบ', badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' }
      ];

      const blocks = groupMeta.map(function (gm) {
        const qList = Object.keys(grouped[gm.key]).map(function (k) { return grouped[gm.key][k]; });
        if (!qList.length) return '';
        return (
          '<div class="p-3 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 space-y-2">' +
            '<span class="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ' + gm.badge + '">' + gm.title + '</span>' +
            '<div class="space-y-1.5">' +
              qList.map(function (q) {
                const st = calcMeanAndSD(q.scores);
                const lv = interpretScore5Level(st.mean);
                return (
                  '<div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-700/60 first:border-t-0 first:pt-0">' +
                    '<span class="text-slate-700 dark:text-slate-200 min-w-0 break-words">' + window.CRA_UI.escapeHtml(q.label) + '</span>' +
                    '<span class="shrink-0 whitespace-nowrap font-bold text-slate-900 dark:text-white">' +
                      st.mean.toFixed(2) + ' <span class="text-[11px] font-normal text-slate-400">(SD ' + st.sd.toFixed(2) + ' • ' + lv.label + ')</span>' +
                    '</span>' +
                  '</div>'
                );
              }).join('') +
            '</div>' +
          '</div>'
        );
      }).filter(Boolean);

      roleEl.innerHTML = blocks.length
        ? blocks.join('')
        : '<p class="text-xs text-slate-400">ยังไม่มีคะแนนคำถามเฉพาะบทบาทในช่วงที่เลือก</p>';
    }

    // 4. ความพร้อมใช้งาน & อุปกรณ์
    const readyBox = document.getElementById('sysfb-report-readiness-box');
    if (readyBox) {
      if (!ratingRows.length) {
        readyBox.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อมูล</p>';
      } else {
        const deviceMap = {};
        ratingRows.forEach(function (r) {
          const dv = String(r.deviceType || 'ไม่ระบุ').trim();
          deviceMap[dv] = (deviceMap[dv] || 0) + 1;
        });
        const readyItems = [
          { label: 'พร้อมใช้งานจริงได้ทันที', count: readyNow, cls: 'bg-emerald-500' },
          { label: 'ใช้งานได้ แต่ควรปรับปรุงบางจุด', count: readyMinor, cls: 'bg-amber-400' },
          { label: 'ยังไม่พร้อม ต้องปรับแก้หลายจุด', count: readyNot, cls: 'bg-rose-500' }
        ];
        readyBox.innerHTML =
          readyItems.map(function (it) {
            const pct = Math.round((it.count / ratingRows.length) * 100);
            return (
              '<div class="space-y-1 text-xs">' +
                '<div class="flex justify-between gap-2">' +
                  '<span class="text-slate-700 dark:text-slate-200">' + it.label + '</span>' +
                  '<span class="font-bold text-slate-900 dark:text-white shrink-0 whitespace-nowrap">' + it.count + ' คน (' + pct + '%)</span>' +
                '</div>' +
                '<div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">' +
                  '<div class="h-full rounded-full ' + it.cls + '" style="width:' + pct + '%"></div>' +
                '</div>' +
              '</div>'
            );
          }).join('') +
          '<div class="flex flex-wrap gap-1.5 pt-2">' +
            Object.keys(deviceMap).map(function (dv) {
              return '<span class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300">' +
                window.CRA_UI.escapeHtml(dv) + ': <strong>' + deviceMap[dv] + '</strong>' +
              '</span>';
            }).join('') +
          '</div>';
      }
    }

    // 5. Top ปัญหาที่พบ (นับจากทั้ง Rating และ Issue_Followup)
    const issuesBox = document.getElementById('sysfb-report-issues-box');
    if (issuesBox) {
      const tagMap = {};
      records.forEach(function (r) {
        (Array.isArray(r.issueTags) ? r.issueTags : []).forEach(function (t) {
          const clean = String(t || '').trim();
          if (clean) tagMap[clean] = (tagMap[clean] || 0) + 1;
        });
      });
      const sortedTags = Object.keys(tagMap).sort(function (a, b) { return tagMap[b] - tagMap[a]; });
      if (!sortedTags.length) {
        issuesBox.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีการเลือกแท็กปัญหา</p>';
      } else {
        issuesBox.innerHTML = sortedTags.map(function (tag) {
          const isOk = tag.indexOf('ไม่พบปัญหา') === 0;
          const badgeCls = isOk
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
            : 'bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800 text-orange-800 dark:text-orange-200';
          return (
            '<div class="px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ' + badgeCls + '">' +
              '<span class="font-medium min-w-0 flex-1 break-words">' + window.CRA_UI.escapeHtml(tag) + '</span>' +
              '<span class="font-bold shrink-0 whitespace-nowrap">' + tagMap[tag] + ' ครั้ง</span>' +
            '</div>'
          );
        }).join('');
      }
    }

    // 6. รายการข้อเสนอแนะแบบไม่ระบุตัวตน
    const commentsEl = document.getElementById('sysfb-report-comments-list');
    if (commentsEl) {
      const textRows = records.filter(function (r) {
        const hasIssueTag = (r.issueTags || []).some(function (t) { return String(t).indexOf('ไม่พบปัญหา') !== 0; });
        return isMeaningfulText(r.favoriteFeature) || isMeaningfulText(r.suggestion) || (r.feedbackType === 'Issue_Followup' && hasIssueTag);
      });

      if (!textRows.length) {
        commentsEl.innerHTML = '<p class="text-xs text-slate-400">ยังไม่มีข้อความข้อเสนอแนะหรือการแจ้งปัญหาเพิ่มเติมในช่วงที่เลือก</p>';
      } else {
        commentsEl.innerHTML = textRows.map(function (r) {
          const isFollowup = r.feedbackType === 'Issue_Followup';
          const typeBadge = isFollowup
            ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">แจ้งปัญหาเพิ่มเติม</span>'
            : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">ประเมินระบบ ★ ' + (r.overallScore || '-') + '/5</span>';
          const tagsLine = (r.issueTags || []).filter(function (t) { return String(t).indexOf('ไม่พบปัญหา') !== 0; });

          return (
            '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1.5">' +
              '<div class="flex flex-wrap items-center justify-between gap-2">' +
                '<div class="flex flex-wrap items-center gap-1.5">' +
                  typeBadge +
                  '<span class="font-bold text-slate-800 dark:text-slate-100">' + window.CRA_UI.escapeHtml(getSysFbRoleLabel(r.userRole)) + '</span>' +
                  '<span class="text-slate-400">• ' + window.CRA_UI.escapeHtml(r.mainDept || 'ไม่ระบุสังกัด') + '</span>' +
                '</div>' +
                '<span class="text-[11px] text-slate-400 whitespace-nowrap">' + window.CRA_UI.formatThaiDate(r.submittedAt) + '</span>' +
              '</div>' +
              (tagsLine.length
                ? '<div class="flex flex-wrap gap-1">' + tagsLine.map(function (t) {
                    return '<span class="px-2 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-[10px] font-medium">' + window.CRA_UI.escapeHtml(t) + '</span>';
                  }).join('') + '</div>'
                : '') +
              (isMeaningfulText(r.favoriteFeature)
                ? '<div class="break-words"><strong class="text-emerald-700 dark:text-emerald-400">สิ่งที่ชื่นชอบ:</strong> ' + window.CRA_UI.escapeHtml(r.favoriteFeature) + '</div>'
                : '') +
              (isMeaningfulText(r.suggestion)
                ? '<div class="whitespace-pre-line break-words"><strong class="text-slate-700 dark:text-slate-200">ข้อเสนอแนะ / ปัญหาที่พบ:</strong> ' + window.CRA_UI.escapeHtml(r.suggestion) + '</div>'
                : '') +
            '</div>'
          );
        }).join('');
      }
    }
  }

  function exportSystemFeedbackCsv() {
    const records = getFilteredSystemFeedbackRecords();
    if (!records.length) {
      window.CRA_UI.showToast('ไม่มีข้อมูลผลประเมินระบบสำหรับส่งออก', 'warning');
      return;
    }
    const headers = [
      'รหัสประเมิน', 'รอบประเมิน (Phase)', 'ประเภท', 'บทบาท', 'สังกัดหลัก',
      'อุปกรณ์ที่ใช้', 'ความถี่การใช้งาน',
      '1.ความง่าย', '2.การเข้าสู่ระบบ', '3.UI/ความสบายตา', '4.ความเร็ว/เสถียรภาพ', '5.การแจ้งเตือน', '6.ความคุ้มค่า',
      'คะแนนรวม (ดาว)', 'ความพร้อมใช้งานจริง', 'คะแนนเฉพาะบทบาท', 'แท็กปัญหาที่พบ',
      'สิ่งที่ชื่นชอบ', 'ข้อเสนอแนะ/ปัญหาเพิ่มเติม', 'วันที่ส่ง'
    ];
    const csvCell = function (v) {
      const s = String(v === null || v === undefined ? '' : v).replace(/"/g, '""');
      return '"' + s + '"';
    };
    const lines = records.map(function (r) {
      const roleScoreStr = (Array.isArray(r.roleScores) ? r.roleScores : [])
        .map(function (rs) { return (rs.label || rs.key) + '=' + rs.score; })
        .join(' | ');
      return [
        r.feedbackId, r.phase, r.feedbackType, getSysFbRoleLabel(r.userRole), r.mainDept,
        r.deviceType, r.usageFrequency,
        r.qEase || '', r.qAuth || '', r.qUI || '', r.qSpeed || '', r.qNotif || '', r.qImpact || '',
        r.overallScore || '', r.readinessLevel, roleScoreStr,
        (r.issueTags || []).join('; '),
        r.favoriteFeature, r.suggestion, r.submittedAt
      ].map(csvCell).join(',');
    });
    const csvContent = '\uFEFF' + headers.map(csvCell).join(',') + '\r\n' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CRA-EdTech-Hub-System-Feedback-PDPA-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    window.CRA_UI.showToast('ส่งออกรายงานผลประเมินระบบ (CSV) เรียบร้อยแล้ว', 'success');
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
      Approved: '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">อนุมัติแล้ว</span>',
      Pending: '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">รออนุมัติ</span>',
      Rejected: '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">ไม่อนุมัติ</span>'
    };

    const roleBadges = {
      admin: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">แอดมิน</span>',
      supervisor: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">หัวหน้างาน</span>',
      staff: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">เจ้าหน้าที่</span>',
      user: '<span class="px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">ผู้รับบริการ</span>'
    };

    tbody.innerHTML = filtered.map(function (u) {
      const approveBtns = u.Account_Status === 'Pending'
        ? '<button type="button" data-quick-approve="' + window.CRA_UI.escapeHtml(u.User_ID) + '" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap">อนุมัติ</button>' +
          '<button type="button" data-quick-reject="' + window.CRA_UI.escapeHtml(u.User_ID) + '" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap">ปฏิเสธ</button>'
        : '';

      return (
        '<tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">' +
          '<td class="py-3.5 px-4 whitespace-nowrap">' +
            '<div class="font-bold text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(u.FirstName + ' ' + u.LastName) + '</div>' +
            '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(u.Email) + '</div>' +
          '</td>' +
          '<td class="py-3.5 px-4 min-w-[200px]">' +
            '<div class="text-xs font-semibold text-slate-700 dark:text-slate-300">' + window.CRA_UI.escapeHtml(u.User_Type || '-') + '</div>' +
            '<div class="text-xs text-slate-500">' + window.CRA_UI.escapeHtml(u.Program_Department || '-') + '</div>' +
          '</td>' +
          '<td class="py-3.5 px-4 whitespace-nowrap">' + (roleBadges[u.System_Role] || u.System_Role) + '</td>' +
          '<td class="py-3.5 px-4 whitespace-nowrap">' + (statusBadges[u.Account_Status] || u.Account_Status) + '</td>' +
          '<td class="py-3.5 px-4 text-right whitespace-nowrap">' +
            '<div class="inline-flex items-center gap-1.5">' +
              approveBtns +
              '<button type="button" data-edit-user="' + window.CRA_UI.escapeHtml(u.User_ID) + '" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap">แก้ไข</button>' +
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

    const deptParts = String(u.Program_Department || '').split(' - ');
    const mainDept = (deptParts[0] || '').trim();
    const subDept = deptParts.length > 1 ? deptParts.slice(1).join(' - ').trim() : '';

    const deptSel = document.getElementById('edit-user-dept');
    const depts = window.CRA_CONFIG.STAFF_DEPARTMENTS.slice();
    if (mainDept && depts.indexOf(mainDept) === -1) {
      depts.unshift(mainDept);
    }
    deptSel.innerHTML = depts.map(function (d) {
      return '<option value="' + window.CRA_UI.escapeHtml(d) + '"' + (d === mainDept ? ' selected' : '') + '>' + window.CRA_UI.escapeHtml(d) + '</option>';
    }).join('');

    const subDeptInput = document.getElementById('edit-user-subdept');
    if (subDeptInput) {
      subDeptInput.value = subDept;
      subDeptInput.required = true;
      subDeptInput.placeholder = u.User_Type === 'นักศึกษา'
        ? 'หลักสูตร / สาขาวิชา *'
        : 'ฝ่าย / งาน / หน่วยงานย่อย *';
    }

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
        '<div class="bento-card p-4 sm:p-5 space-y-3" data-tpl-card="' + window.CRA_UI.escapeHtml(tpl.Template_Key) + '">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="min-w-0">' +
              '<div class="font-bold text-sm text-slate-900 dark:text-white">' + window.CRA_UI.escapeHtml(tpl.Template_Name) + '</div>' +
              '<div class="text-[11px] font-mono text-slate-400 break-all">' + window.CRA_UI.escapeHtml(tpl.Template_Key) + '</div>' +
            '</div>' +
            '<span class="text-[11px] text-slate-400 whitespace-nowrap">อัปเดต: ' + window.CRA_UI.formatThaiDate(tpl.Updated_At) + '</span>' +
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
            '<button type="button" data-save-tpl="' + window.CRA_UI.escapeHtml(tpl.Template_Key) + '" class="btn-cra-primary px-4 py-2 text-xs font-semibold whitespace-nowrap">บันทึกแพทเทิร์นนี้</button>' +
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
  // 3.5 HOLIDAYS & BLOCKED DATES MANAGEMENT (Admin Only)
  // ==========================================================================
  function formatHolidayDateThai(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
    const p = iso.split('-');
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    const days = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
    return days[d.getDay()] + ' ' + Number(p[2]) + ' ' + months[Number(p[1]) - 1] + ' ' + (Number(p[0]) + 543);
  }

  async function loadHolidaysView() {
    const tbody = document.getElementById('holidays-table-body');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">กำลังโหลดรายการวันหยุด...</td></tr>';
    }
    const res = await window.CRA_API.request('getHolidays', {}, true);
    if (!res || !res.success) {
      window.CRA_UI.showToast((res && res.error) || 'โหลดรายการวันหยุดไม่สำเร็จ', 'error');
      return;
    }
    adminState.holidays = res.holidays || [];
    populateHolidayYearFilter();
    renderHolidaysTable();
    refreshIcons();
  }

  function populateHolidayYearFilter() {
    const sel = document.getElementById('filter-holiday-year');
    if (!sel) return;
    const prev = sel.value || 'ALL';
    const years = new Set();
    adminState.holidays.forEach(function (h) {
      const m = String(h.Date_ISO || '').match(/^(\d{4})-/);
      if (m) years.add(Number(m[1]) + 543);
    });
    const sorted = Array.from(years).sort(function (a, b) { return b - a; });
    sel.innerHTML = '<option value="ALL">ทุกปี พ.ศ.</option>' + sorted.map(function (y) {
      return '<option value="' + y + '">พ.ศ. ' + y + '</option>';
    }).join('');
    sel.value = (prev === 'ALL' || sorted.indexOf(Number(prev)) > -1) ? prev : 'ALL';
  }

  function renderHolidaysTable() {
    const tbody = document.getElementById('holidays-table-body');
    const countEl = document.getElementById('holidays-count-text');
    if (!tbody) return;

    const yearF = document.getElementById('filter-holiday-year')?.value || 'ALL';
    const filtered = adminState.holidays.filter(function (h) {
      if (yearF === 'ALL') return true;
      const m = String(h.Date_ISO || '').match(/^(\d{4})-/);
      return m && String(Number(m[1]) + 543) === String(yearF);
    });

    if (countEl) countEl.textContent = filtered.length;

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">ยังไม่มีรายการวันหยุดหรือวันปิดรับงาน (กดปุ่ม "นำเข้าวันหยุดราชการ" ด้านบนเพื่อเริ่มต้นได้ทันที)</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (h) {
      const isOfficial = String(h.Category || '').indexOf('ราชการ') > -1;
      const catBadge = isOfficial
        ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">วันหยุดราชการ</span>'
        : '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">ปิดรับงานเฉพาะกิจ</span>';

      const isFullDay = h.Is_Full_Day !== false && (!h.Start_Time || (h.Start_Time === '00:00' && h.End_Time === '23:59'));
      const timeBadge = isFullDay
        ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">ทั้งวัน</span>'
        : '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">' +
            window.CRA_UI.escapeHtml((h.Start_Time || '08:00') + '–' + (h.End_Time || '12:00') + ' น.') +
          '</span>';

      return (
        '<tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">' +
          '<td class="py-3 px-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">' + window.CRA_UI.escapeHtml(formatHolidayDateThai(h.Date_ISO)) + '</td>' +
          '<td class="py-3 px-4 whitespace-nowrap">' + timeBadge + '</td>' +
          '<td class="py-3 px-4 font-medium text-slate-800 dark:text-slate-200 min-w-[180px]">' + window.CRA_UI.escapeHtml(h.Title || '-') + '</td>' +
          '<td class="py-3 px-4 whitespace-nowrap">' + catBadge + '</td>' +
          '<td class="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">' + window.CRA_UI.escapeHtml(h.Created_By || '-') + '</td>' +
          '<td class="py-3 px-4 text-right whitespace-nowrap">' +
            '<button type="button" data-delete-holiday="' + window.CRA_UI.escapeHtml(h.Holiday_ID) + '" class="px-3 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold whitespace-nowrap">ลบ</button>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    tbody.querySelectorAll('[data-delete-holiday]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const hid = btn.getAttribute('data-delete-holiday');
        const ok = await window.CRA_UI.showConfirm({
          title: 'ลบวันหยุด / วันปิดรับงาน',
          message: 'ยืนยันการลบวันหยุดรายการนี้ใช่หรือไม่? (ผู้ขอรับบริการจะสามารถเลือกจองวันนี้ได้ตามปกติ)',
          confirmText: 'ลบรายการ',
          variant: 'danger'
        });
        if (!ok) return;
        btn.disabled = true;
        const res = await window.CRA_API.request('deleteHoliday', { holidayId: hid }, true);
        if (!res || !res.success) {
          window.CRA_UI.showToast((res && res.error) || 'ลบไม่สำเร็จ', 'error');
          btn.disabled = false;
          return;
        }
        window.CRA_UI.showToast(res.message || 'ลบวันหยุดเรียบร้อยแล้ว', 'success');
        await loadHolidaysView();
        if (window.CRA_APP && window.CRA_APP.refreshBusySlots) window.CRA_APP.refreshBusySlots();
      });
    });
  }

  // ==========================================================================
  // 4. ผูก Event Listeners ของโมดูล Admin
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('btn-export-csv')?.addEventListener('click', exportRequestsCsv);
    document.getElementById('btn-print-report')?.addEventListener('click', function () { window.print(); });
    document.getElementById('btn-open-survey-report')?.addEventListener('click', openSurveyReportModal);
    document.getElementById('btn-open-survey-report-top')?.addEventListener('click', openSurveyReportModal);
    document.getElementById('btn-export-survey-csv')?.addEventListener('click', exportSurveysCsv);
    document.getElementById('btn-open-sysfb-report-top')?.addEventListener('click', openSystemFeedbackReportModal);
    document.getElementById('btn-refresh-sysfb-report')?.addEventListener('click', function () {
      loadSystemFeedbackReport(true);
    });
    document.getElementById('btn-export-sysfb-csv')?.addEventListener('click', exportSystemFeedbackCsv);
    ['filter-sysfb-phase', 'filter-sysfb-role', 'filter-sysfb-type'].forEach(function (id) {
      document.getElementById(id)?.addEventListener('change', renderSystemFeedbackReport);
    });
    ['filter-survey-fy', 'filter-survey-period', 'filter-survey-service'].forEach(function (id) {
      document.getElementById(id)?.addEventListener('change', function () {
        syncSurveyStaffFilterOptions(true);
        renderDetailedSurveyReport();
      });
    });
    document.getElementById('filter-survey-staff')?.addEventListener('change', renderDetailedSurveyReport);
    document.getElementById('filter-user-status')?.addEventListener('change', renderUsersTable);
    document.getElementById('filter-holiday-year')?.addEventListener('change', renderHolidaysTable);
    document.getElementById('holiday-time-mode')?.addEventListener('change', function (e) {
      document.getElementById('holiday-custom-time-wrap')?.classList.toggle('hidden', e.target.value !== 'custom');
    });

    document.getElementById('btn-import-thai-holidays')?.addEventListener('click', async function () {
      const yearBE = Number(document.getElementById('holiday-import-year')?.value || 2570);
      const btn = document.getElementById('btn-import-thai-holidays');
      if (btn) btn.disabled = true;
      const res = await window.CRA_API.request('importThaiHolidays', { yearBE: yearBE }, true);
      if (btn) btn.disabled = false;
      if (!res || !res.success) {
        window.CRA_UI.showToast((res && res.error) || 'นำเข้าวันหยุดไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      await loadHolidaysView();
      if (window.CRA_APP && window.CRA_APP.refreshBusySlots) window.CRA_APP.refreshBusySlots();
    });

    document.getElementById('add-holiday-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const startDate = document.getElementById('holiday-start-date')?.value || '';
      const endDate = document.getElementById('holiday-end-date')?.value || startDate;
      const category = document.getElementById('holiday-category')?.value || 'ปิดรับงานเฉพาะกิจ';
      const title = (document.getElementById('holiday-title')?.value || '').trim();
      const timeMode = document.getElementById('holiday-time-mode')?.value || 'full';

      let startTime = '00:00';
      let endTime = '23:59';
      if (timeMode === 'morning') {
        startTime = '08:00';
        endTime = '12:00';
      } else if (timeMode === 'afternoon') {
        startTime = '13:00';
        endTime = '16:00';
      } else if (timeMode === 'custom') {
        startTime = document.getElementById('holiday-start-time')?.value || '08:30';
        endTime = document.getElementById('holiday-end-time')?.value || '12:00';
        if (endTime <= startTime) {
          window.CRA_UI.showToast('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น', 'warning');
          return;
        }
      }

      if (!startDate || !title) {
        window.CRA_UI.showToast('กรุณาระบุวันที่และชื่อวันหยุด/เหตุผลให้ครบถ้วน', 'warning');
        return;
      }

      const btn = document.getElementById('btn-save-holiday');
      if (btn) btn.disabled = true;
      const res = await window.CRA_API.request('saveHoliday', {
        startDate: startDate,
        endDate: endDate || startDate,
        startTime: startTime,
        endTime: endTime,
        category: category,
        title: title
      }, true);
      if (btn) btn.disabled = false;

      if (!res || !res.success) {
        window.CRA_UI.showToast((res && res.error) || 'บันทึกวันหยุดไม่สำเร็จ', 'error');
        return;
      }
      window.CRA_UI.showToast(res.message, 'success');
      document.getElementById('add-holiday-form')?.reset();
      document.getElementById('holiday-custom-time-wrap')?.classList.add('hidden');
      const sInp = document.getElementById('holiday-start-date');
      const eInp = document.getElementById('holiday-end-date');
      if (sInp && sInp._flatpickr) sInp._flatpickr.clear();
      if (eInp && eInp._flatpickr) eInp._flatpickr.clear();
      await loadHolidaysView();
      if (window.CRA_APP && window.CRA_APP.refreshBusySlots) window.CRA_APP.refreshBusySlots();
    });
    ['analytics-filter-fy', 'analytics-filter-period', 'analytics-filter-service'].forEach(function (id) {
      document.getElementById(id)?.addEventListener('change', renderDashboardAll);
    });
    document.getElementById('btn-reset-analytics-filter')?.addEventListener('click', function () {
      const fy = document.getElementById('analytics-filter-fy');
      const p = document.getElementById('analytics-filter-period');
      const s = document.getElementById('analytics-filter-service');
      if (fy) fy.value = 'ALL';
      if (p) p.value = 'ALL';
      if (s) s.value = 'ALL';
      renderDashboardAll();
    });

    document.getElementById('edit-user-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const baseDept = document.getElementById('edit-user-dept').value.trim();
      const subDept = (document.getElementById('edit-user-subdept')?.value || '').trim();
      if (!subDept) {
        window.CRA_UI.showToast('กรุณาระบุฝ่าย / งาน หรือหลักสูตรให้ครบถ้วน', 'warning');
        document.getElementById('edit-user-subdept')?.focus();
        return;
      }
      const btn = document.getElementById('btn-confirm-edit-user');
      if (btn) btn.disabled = true;
      const combinedDept = baseDept ? (baseDept + ' - ' + subDept) : subDept;

      const res = await window.CRA_API.updateUserStatus({
        userId: document.getElementById('edit-user-id').value,
        firstName: document.getElementById('edit-user-firstname')?.value.trim(),
        lastName: document.getElementById('edit-user-lastname')?.value.trim(),
        email: document.getElementById('edit-user-email').value.trim(),
        department: combinedDept,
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

    window.addEventListener('cra-theme-changed', function () {
      if (adminState.analytics) {
        renderDashboardAll();
      }
    });
  });

  window.CRA_ADMIN = {
    loadAnalyticsView: loadAnalyticsView,
    loadUsersView: loadUsersView,
    loadTemplatesView: loadTemplatesView,
    loadHolidaysView: loadHolidaysView,
    openSystemFeedbackReportModal: openSystemFeedbackReportModal,
    refreshPendingUsersBadge: refreshPendingUsersBadge
  };
})(window);
