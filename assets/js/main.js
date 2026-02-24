(function () {
  "use strict";

  // =========================
  // CONFIG: ضع رابط CSV هنا
  // =========================
  const CONFIG = {
    CSV_URL: "https://docs.google.com/spreadsheets/d/e/2PACX-1vSNFHuQ2sy9ZhlyRopgYVh-y6dISOIhfUIk43ei6Mdasm2WiKgTXleVULvF5OceGw/pub?gid=0&single=true&output=csv",
    AUTO_REFRESH_MS: 0
  };

  // ---------- Helpers ----------
  function qs(name) {
    const u = new URL(location.href);
    return u.searchParams.get(name);
  }
  function cacheBust(url) {
    const sep = url.includes("?") ? "&" : "?";
    return url + sep + "t=" + Date.now();
  }
  async function fetchCSV(url) {
    // Some Google Sheets publish URLs may work only with gid/single params depending on the sheet/tab.
    const candidates = [];
    if (url) candidates.push(url);

    // If URL doesn't contain gid, try gid=0&single=true as a fallback
    if (url && !/\bgid=\d+/.test(url)) {
      const joiner = url.includes("?") ? "&" : "?";
      candidates.push(url + joiner + "gid=0&single=true");
    }

    // If URL contains /pub? but missing single=true, try adding it
    if (url && url.includes("/pub") && !/\bsingle=true\b/.test(url)) {
      const joiner = url.includes("?") ? "&" : "?";
      candidates.push(url + joiner + "single=true");
    }

    let lastErr = null;
    for (const u of candidates) {
      try {
        const res = await fetch(cacheBust(u), { cache: "no-store" });
        if (!res.ok) throw new Error("CSV fetch failed: " + res.status);
        return await res.text();
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("CSV fetch failed");
  }
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const next = text[i + 1];

      if (c === '"' && inQuotes && next === '"') { cell += '"'; i++; continue; }
      if (c === '"') { inQuotes = !inQuotes; continue; }

      if (c === "," && !inQuotes) { row.push(cell.trim()); cell = ""; continue; }

      if ((c === "\n" || c === "\r") && !inQuotes) {
        if (c === "\r" && next === "\n") i++;
        row.push(cell.trim());
        if (row.some(v => v !== "")) rows.push(row);
        row = [];
        cell = "";
        continue;
      }
      cell += c;
    }
    row.push(cell.trim());
    if (row.some(v => v !== "")) rows.push(row);

    const header = rows.shift() || [];
    return rows.map(r => {
      const o = {};
      header.forEach((h, idx) => { o[String(h || "").trim()] = (r[idx] ?? ""); });
      return o;
    });
  }
  function pick(r, keys) {
    for (const k of keys) {
      if (k && r[k] != null && String(r[k]).trim() !== "") return r[k];
    }
    return "";
  }
  function toInt(x) {
    const n = parseInt(String(x).trim(), 10);
    return Number.isFinite(n) ? n : null;
  }

  // Google Sheet headers (your sheet screenshot)
  function normalizeMatchRow(r) {
    const code = pick(r, ["match_code","code","الكود"]);
    const group = pick(r, ["group","المجموعة"]);
    const round = pick(r, ["round","الدور","stage"]);
    const date = pick(r, ["date","التاريخ","MatchDate"]);
    const time = pick(r, ["time","الوقت","MatchTime"]);
    const team1 = pick(r, ["team1","الفريق1","الفريق 1","Home","home"]);
    const team2 = pick(r, ["team2","الفريق2","الفريق 2","Away","away"]);
    const s1 = toInt(pick(r, ["score1","homeScore","HomeScore","نتيجة_أ","نتيجة أ"]));
    const s2 = toInt(pick(r, ["score2","awayScore","AwayScore","نتيجة_ب","نتيجة ب"]));
    const scorers1 = pick(r, ["scorers_team1","scorers1","ScorersHome"]);
    const scorers2 = pick(r, ["scorers_team2","scorers2","ScorersAway"]);
    const referee1 = pick(r, ["referee1","الحكم1","ref1"]);
    const referee2 = pick(r, ["referee2","الحكم2","ref2"]);
    const commentator = pick(r, ["commentator","المعلق"]);
    const pom = pick(r, ["player_of_match","playerOfMatch","رجل_المباراة","رجل المباراة"]);

    return {
      match_code: String(code).trim(),
      group: String(group).trim(),
      round: String(round).trim(),
      date: String(date).trim(),
      time: String(time).trim(),
      team1: String(team1).trim(),
      team2: String(team2).trim(),
      score1: s1,
      score2: s2,
      scorers_team1: String(scorers1).trim(),
      scorers_team2: String(scorers2).trim(),
      referee1: String(referee1).trim(),
      referee2: String(referee2).trim(),
      commentator: String(commentator).trim(),
      player_of_match: String(pom).trim()
    };
  }

  function isPlayed(m) {
    return m.score1 != null && m.score2 != null;
  }

  // Convert Arabic date like "2026,19 فبراير" to sortable string
  function toSortableDate(d) {
    const s = String(d || "").trim();
    // if looks like 2026-02-19 or 2026/02/19
    let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;

    // pattern: "2026,19 فبراير" or "2026, 19 فبراير"
    m = s.match(/^(\d{4})\s*[,،]\s*(\d{1,2})\s+([^\s]+)$/);
    if (m) {
      const year = m[1], day = m[2].padStart(2,"0"), mon = m[3];
      const map = {
        "يناير":"01","فبراير":"02","مارس":"03","أبريل":"04","ابريل":"04",
        "مايو":"05","يونيو":"06","يوليو":"07","أغسطس":"08","اغسطس":"08",
        "سبتمبر":"09","أكتوبر":"10","اكتوبر":"10","نوفمبر":"11","ديسمبر":"12"
      };
      const mm = map[mon] || "01";
      return `${year}-${mm}-${day}`;
    }
    return s;
  }

  function toSortableTime(t) {
    const s = String(t || "").trim();
    const m = s.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return s;
    return `${m[1].padStart(2,"0")}:${m[2]}`;
  }

  // ---------- Rendering ----------
  function el(id) { return document.getElementById(id); }

  function setText(id, v) {
    const x = el(id);
    if (x) x.textContent = v;
  }

  function escapeHTML(s) {
    return String(s ?? "")
      .replace(/&/g,"&amp;")
      .replace(/</g,"&lt;")
      .replace(/>/g,"&gt;")
      .replace(/"/g,"&quot;")
      .replace(/'/g,"&#39;");
  }

  function scoreCell(m) {
    if (!isPlayed(m)) return `<span class="badge">—</span>`;
    return `<span class="score">${m.score1} - ${m.score2}</span>`;
  }

  function detailsCell(m) {
    const bits = [];
    if (m.referee1 || m.referee2) bits.push(`الحكام: ${escapeHTML([m.referee1,m.referee2].filter(Boolean).join(" / "))}`);
    if (m.commentator) bits.push(`المعلّق: ${escapeHTML(m.commentator)}`);
    if (m.player_of_match) bits.push(`رجل المباراة: ${escapeHTML(m.player_of_match)}`);
    if (m.scorers_team1 || m.scorers_team2) {
      const s1 = m.scorers_team1 ? `هدافو 1: ${escapeHTML(m.scorers_team1)}` : "";
      const s2 = m.scorers_team2 ? `هدافو 2: ${escapeHTML(m.scorers_team2)}` : "";
      bits.push([s1,s2].filter(Boolean).join(" | "));
    }
    return `<span class="small">${bits.join(" • ")}</span>`;
  }

  function renderLatest(matches) {
    const body = el("latestBody");
    if (!body) return;

    const sorted = matches.slice().sort((a,b)=>{
      const da = toSortableDate(a.date), db = toSortableDate(b.date);
      if (da !== db) return db.localeCompare(da);
      const ta = toSortableTime(a.time), tb = toSortableTime(b.time);
      return tb.localeCompare(ta);
    });

    const rows = sorted.slice(0, 10).map(m => `
      <tr>
        <td>${escapeHTML(m.match_code)}</td>
        <td>${escapeHTML(m.group)}</td>
        <td>${escapeHTML(m.date)}</td>
        <td>${escapeHTML(m.time)}</td>
        <td>${escapeHTML(m.team1)}</td>
        <td>${scoreCell(m)}</td>
        <td>${escapeHTML(m.team2)}</td>
        <td>${detailsCell(m)}</td>
      </tr>
    `).join("");

    body.innerHTML = rows || `<tr><td colspan="8" class="small">لا توجد بيانات بعد.</td></tr>`;
    setText("latestCount", String(sorted.length || 0));
  }

  function computeStandings(groupMatches) {
    const teams = new Map();
    function ensure(name){
      if(!teams.has(name)) teams.set(name,{
        team:name, p:0, w:0, d:0, l:0, gf:0, ga:0, gd:0, pts:0
      });
      return teams.get(name);
    }
    groupMatches.filter(isPlayed).forEach(m=>{
      const a=ensure(m.team1), b=ensure(m.team2);
      a.p++; b.p++;
      a.gf+=m.score1; a.ga+=m.score2;
      b.gf+=m.score2; b.ga+=m.score1;
      if(m.score1>m.score2){a.w++;b.l++;a.pts+=3;}
      else if(m.score1<m.score2){b.w++;a.l++;b.pts+=3;}
      else {a.d++;b.d++;a.pts+=1;b.pts+=1;}
    });
    teams.forEach(t=>{t.gd=t.gf-t.ga;});
    return Array.from(teams.values()).sort((x,y)=>{
      if(y.pts!==x.pts) return y.pts-x.pts;
      if(y.gd!==x.gd) return y.gd-x.gd;
      if(y.gf!==x.gf) return y.gf-x.gf;
      return x.team.localeCompare(y.team, "ar");
    });
  }

  function renderGroupPage(matches) {
    const g = (qs("g") || "").toUpperCase();
    if (!g) return;
    setText("groupTitle", `المجموعة ${g}`);

    const gm = matches.filter(m => String(m.group || "").toUpperCase() === g);
    // Standings
    const stBody = el("standingsBody");
    if (stBody) {
      const st = computeStandings(gm);
      stBody.innerHTML = st.map((t, idx)=>`
        <tr>
          <td>${idx+1}</td>
          <td style="text-align:right">${escapeHTML(t.team)}</td>
          <td>${t.p}</td>
          <td>${t.w}</td>
          <td>${t.d}</td>
          <td>${t.l}</td>
          <td>${t.gf}</td>
          <td>${t.ga}</td>
          <td>${t.gd}</td>
          <td>${t.pts}</td>
        </tr>
      `).join("") || `<tr><td colspan="10" class="small">لا توجد نتائج للمجموعة بعد.</td></tr>`;
    }

    // Matches list
    const mBody = el("groupMatchesBody");
    if (mBody) {
      const sorted = gm.slice().sort((a,b)=>{
        const da = toSortableDate(a.date), db = toSortableDate(b.date);
        if (da !== db) return da.localeCompare(db);
        const ta = toSortableTime(a.time), tb = toSortableTime(b.time);
        return ta.localeCompare(tb);
      });
      mBody.innerHTML = sorted.map(m=>`
        <tr>
          <td>${escapeHTML(m.match_code)}</td>
          <td>${escapeHTML(m.round)}</td>
          <td>${escapeHTML(m.date)}</td>
          <td>${escapeHTML(m.time)}</td>
          <td>${escapeHTML(m.team1)}</td>
          <td>${scoreCell(m)}</td>
          <td>${escapeHTML(m.team2)}</td>
          <td>${detailsCell(m)}</td>
        </tr>
      `).join("") || `<tr><td colspan="8" class="small">لا توجد مباريات للمجموعة.</td></tr>`;
    }
  }

  function showError(msg) {
    const box = el("loadError");
    if (box) {
      box.textContent = msg;
      box.classList.remove("hidden");
    }
  }

  // ---------- Entry ----------
  async function loadAndRender() {
    if (!CONFIG.CSV_URL || CONFIG.CSV_URL.includes("PUT_YOUR")) {
      showError("رجاءً ضع رابط CSV (Publish to web) داخل assets/js/main.js في CONFIG.CSV_URL.");
      return;
    }
    const csv = await fetchCSV(CONFIG.CSV_URL);
    const raw = parseCSV(csv);
    const matches = raw.map(normalizeMatchRow).filter(m => m.team1 || m.team2 || m.group || m.match_code);

    // Global (debug)
    window.MBZ_DATA = { matches };

    // Render pages
    renderLatest(matches);
    renderGroupPage(matches);
  }

  function start() {
    loadAndRender().catch(err => {
      console.error(err);
      showError("فشل تحميل البيانات من Google Sheets CSV. تأكد أن الرابط منشور (Publish to web) وأنه output=csv.");
    });

    if (CONFIG.AUTO_REFRESH_MS && CONFIG.AUTO_REFRESH_MS > 0) {
      setInterval(() => loadAndRender().catch(()=>{}), CONFIG.AUTO_REFRESH_MS);
    }
  }

  document.addEventListener("DOMContentLoaded", start);
})();
