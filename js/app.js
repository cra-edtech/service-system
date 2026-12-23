// ... existing code ...
      const col1Html =
        '<section class="lg:col-span-6 lg:pr-8 space-y-6 min-w-0">' +
          '<div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">' +
            '<h3 class="text-base font-bold text-slate-900 dark:text-white">1. ข้อมูลที่ลูกค้าส่งมา</h3>' +
            '<span class="text-xs text-slate-400">ต้นฉบับจากฟอร์ม</span>' +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-slate-50/80 dark:bg-slate-900/50 rounded-2xl p-4">' +
// ... existing code ...
          (req.Objective ? '<div class="space-y-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800"><div class="text-xs font-bold uppercase tracking-wide text-slate-400">วัตถุประสงค์ / รายละเอียด</div><div class="text-base text-slate-800 dark:text-slate-100 whitespace-pre-line break-words leading-relaxed">' + window.CRA_UI.escapeHtml(req.Objective) + '</div></div>' : '') +
        '</section>';

      const col2Html =
        '<section class="lg:col-span-3 lg:px-7 space-y-5 min-w-0">' +
          '<div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">' +
            '<h3 class="text-base font-bold text-slate-900 dark:text-white">2. สิ่งที่ต้องทำ</h3>' +
            '<span class="text-xs text-slate-400">' + (req.Subtasks || []).length + ' งานย่อย</span>' +
          '</div>' +
          subtasksHtml +
// ... existing code ...
        '</section>';

      const col3Html =
        '<section class="lg:col-span-3 lg:pl-7 space-y-4 min-w-0">' +
          '<div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">' +
            '<h3 class="text-base font-bold text-slate-900 dark:text-white">3. ประวัติการดำเนินงาน</h3>' +
            '<span class="text-xs text-slate-400">Timeline</span>' +
          '</div>' +
          timelineHtml +
        '</section>';
// ... existing code ...
