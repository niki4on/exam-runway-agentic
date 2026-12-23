// Exam Runway: turns an exam date and a topic list into a day-by-day study plan.
// Pure functions, no DOM, so they run in the browser and in Node tests.

  export const Planner = (function () {
  var REVIEW_GAPS = [1, 3, 7]; // days after the first study of a topic

  function parseDay(s) { var p = s.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]) / 864e5; }
  function fmtDay(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }

  function parseTopics(text) {
    return text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var m = l.match(/^(.*?)(?:\s*[|;]\s*(\d+(?:\.\d+)?)\s*h?)?$/);
      var hours = m[2] ? Math.max(0.25, Number(m[2])) : 1;
      return { name: m[1].trim(), hours: hours };
    }).filter(function (t) { return t.name; });
  }

  // opts: {today:'YYYY-MM-DD', exam:'YYYY-MM-DD', topics:[{name,hours}], daysPerWeek:1..7, minutesPerDay}
  function buildPlan(o) {
    var today = parseDay(o.today), exam = parseDay(o.exam);
    if (!(exam > today)) return { error: 'The exam date must be after today.' };
    var perWeek = Math.min(7, Math.max(1, o.daysPerWeek || 5));
    var budget = Math.max(15, o.minutesPerDay || 60);
    // study days: skip rest days spread evenly across the week, never the last 2 days before the exam
    var days = [];
    for (var d = today; d < exam; d++) {
      var wd = (d - today) % 7;
      var rest = 7 - perWeek, isRest = false;
      if (rest > 0) { for (var r = 0; r < rest; r++) { if (wd === 6 - r * Math.floor(7 / rest) % 7 && d < exam - 2) isRest = true; } }
      if (!isRest) days.push(d);
    }
    var topics = o.topics;
    if (!topics.length) return { error: 'Add at least one topic.' };
    if (!days.length) return { error: 'No study days left.' };
    // last 2 days before the exam: review only. First-pass window is the days before that.
    var firstWindow = days.filter(function (d) { return d < exam - 2; });
    if (!firstWindow.length) firstWindow = days.slice(0, 1);
    var load = {}; // day -> minutes used
    var sessions = [];
    function add(day, t, kind, minutes) {
      load[day] = (load[day] || 0) + minutes;
      sessions.push({ date: fmtDay(day), topic: t.name, kind: kind, minutes: minutes });
    }
    // first pass: topics in order, each placed on the least loaded day of a rolling window so hard ones come early
    var totalFirst = topics.reduce(function (a, t) { return a + t.hours * 60; }, 0);
    var cap = firstWindow.length * budget;
    var reviewShare = 0.35; // keep space for reviews
    var overloaded = totalFirst > cap * (1 - reviewShare);
    var loadAll = 0;
    var di = 0;
    topics.slice().sort(function (a, b) { return b.hours - a.hours; }).forEach(function (t) {
      var left = Math.round(t.hours * 60), firstDay = null;
      while (left > 0) {
        var day = firstWindow[Math.min(di, firstWindow.length - 1)];
        var free = Math.max(0, budget * (1 - reviewShare) - (load[day] || 0));
        if (free <= 0 && di < firstWindow.length - 1) { di++; continue; }
        var chunk = Math.min(left, free > 0 ? free : left);
        if (left - chunk < 10) chunk = left; // no tiny leftovers
        add(day, t, 'learn', Math.round(chunk));
        if (firstDay === null) firstDay = day;
        left -= chunk;
        if (free - chunk <= 0 && di < firstWindow.length - 1) di++;
      }
      t._first = firstDay;
    });
    // reviews: +1, +3, +7 days after the first study, on the next study day, 15 minutes per 1h of topic (min 10)
    topics.forEach(function (t) {
      var rm = Math.max(10, Math.min(30, Math.round(t.hours * 10)));
      REVIEW_GAPS.forEach(function (g, i) {
        var target = t._first + g;
        var pool = days.filter(function (d) { return d >= target && d < exam; }).slice(0, 3);
        if (!pool.length) pool = [days[days.length - 1]];
        var cand = pool.reduce(function (b, d) { return (load[d] || 0) < (load[b] || 0) ? d : b; }, pool[0]);
        add(cand, t, 'review ' + (i + 1), rm);
      });
    });
    // final run: every topic once in the last two study days
    var last = days.slice(-2);
    topics.forEach(function (t, i) { add(last[i % last.length], t, 'final check', Math.max(10, Math.round(t.hours * 10))); });
    sessions.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind < b.kind ? -1 : 1; });
    var byDay = {};
    sessions.forEach(function (s) { (byDay[s.date] = byDay[s.date] || []).push(s); });
    var out = Object.keys(byDay).sort().map(function (k) {
      return { date: k, minutes: byDay[k].reduce(function (a, s) { return a + s.minutes; }, 0), sessions: byDay[k] };
    });
    var total = out.reduce(function (a, d) { return a + d.minutes; }, 0);
    return { days: out, overloaded: overloaded || total > days.length * budget * 1.1, budget: budget };
  }

  function toICS(plan, title) {
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Exam Runway//EN'];
    plan.days.forEach(function (d) {
      var ymd = d.date.replace(/-/g, '');
      var end = fmtDay(parseDay(d.date) + 1).replace(/-/g, '');
      L.push('BEGIN:VEVENT', 'UID:' + ymd + '-' + title.replace(/\W/g, '') + '@examrunway',
        'DTSTAMP:' + ymd + 'T000000Z', 'DTSTART;VALUE=DATE:' + ymd, 'DTEND;VALUE=DATE:' + end,
        'SUMMARY:' + title + ' (' + d.minutes + ' min)',
        'DESCRIPTION:' + d.sessions.map(function (s) { return s.topic + ' - ' + s.kind + ' ' + s.minutes + ' min'; }).join('\\n'),
        'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n');
  }

  return { parseTopics: parseTopics, buildPlan: buildPlan, toICS: toICS, parseDay: parseDay, fmtDay: fmtDay };
})();
