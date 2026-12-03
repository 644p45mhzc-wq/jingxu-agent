// Disciplines come from the live catalog. The other facets describe the
// representative track on the card. Difficulty is Jingxu's assessment of the
// skills needed for an initial submission, not an organizer's award ranking.
(function (root) {
  const dimensions = ['discipline', 'difficulty', 'duration', 'team'];
  const labels = {
    discipline: {
      文: ['人文社科', 'Humanities & social sciences'],
      理: ['理学', 'Science'],
      医: ['医学', 'Medicine'],
      工: ['工学', 'Engineering'],
      跨专业: ['跨专业', 'Interdisciplinary'],
      unknown: ['学科待分类', 'Discipline pending'],
    },
    difficulty: {
      foundation: ['基础入门', 'Foundational'],
      applied: ['进阶应用', 'Intermediate'],
      advanced: ['高阶综合', 'Advanced'],
      unknown: ['难度待评估', 'Difficulty pending'],
    },
    duration: {
      day: ['1 天以内', 'Up to 1 day'],
      multiday: ['2–7 天', '2–7 days'],
      months: ['跨月分阶段提交', 'Submissions across months'],
      project: ['按作品进度', 'Project-dependent'],
      unknown: ['时长待核实', 'Duration unconfirmed'],
    },
    team: {
      solo: ['1 人', '1 person'],
      small: ['2–3 人', '2–3 people'],
      medium: ['4–5 人', '4–5 people'],
      large: ['6 人及以上', '6+ people'],
      unknown: ['人数待核实', 'Team size unconfirmed'],
    },
  };

  // Team size counts entrants, excluding mentors. For several competitions
  // only a maximum is published: retain that wording and do not assume solo
  // entry is allowed unless the rules explicitly support it.
  const profiles = {
    // 2026 national notice, sections 1 and 2:
    // https://www.mcm.edu.cn/upload_cn/node/779/D3txF20S95f4041e22b41b4a1f9e0e22ac8a1389.pdf
    cumcm: {
      difficulty: 'advanced', duration: 'multiday', team: ['solo', 'small'],
      durationLabel: ['限时 74 小时', '74-hour round'], teamLabel: ['1–3 人', '1–3 people'],
    },
    // https://cy.ncss.cn/gjsdrequirement
    innovation: {
      difficulty: 'applied', duration: 'project', team: ['small', 'medium', 'large'],
      teamLabel: ['高教主赛道 3–15 人', 'Higher education track: 3–15'],
    },
    // Trial charter art. 18: individual submissions allow up to two co-authors.
    // Collective submissions are a separate category with local requirements.
    // https://www.cupk.edu.cn/smxy/upload/resources/file/2025/03/04/98717.pdf
    'challenge-academic': {
      difficulty: 'advanced', duration: 'project', team: ['solo', 'small', 'medium', 'large'],
      teamLabel: ['个人作品 1–3 人，也可集体申报', '1–3 on individual entries; group entries allowed'],
    },
    // https://www.guet.edu.cn/jjxy/2026/0428/c45a152089/pagem.htm
    'challenge-business': {
      difficulty: 'applied', duration: 'project', team: ['small', 'medium', 'large'],
      teamLabel: ['团队原则上不超过 15 人', 'Teams generally capped at 15'],
    },
    // 17th edition software track, provincial programming round.
    // https://xxxy.shou.edu.cn/2025/1103/c17512a347803/page.psp
    lanqiao: {
      difficulty: 'foundation', duration: 'day', team: ['solo'],
      durationLabel: ['编程省赛 4 小时', 'Provincial programming round: 4 hours'],
      teamLabel: ['软件类 1 人', 'Software events: solo'],
    },
    // https://www.dxsjs.sdu.edu.cn/info/1003/2085.htm
    electronics: {
      difficulty: 'advanced', duration: 'multiday', team: ['small'],
      durationLabel: ['山东赛区 84 小时', 'Shandong round: 84 hours'],
      teamLabel: ['山东赛区 3 人', 'Shandong round: 3'],
    },
    // https://jsjds.blcu.edu.cn/info/1048/1709.htm
    'computer-design': {
      difficulty: 'applied', duration: 'project', team: ['small', 'medium', 'large'],
      teamLabel: ['软件应用类 2–9 人', 'Software track: 2–9'],
    },
    // https://ucc.fltrp.com/c/2026-04-15/517934.shtml
    // Project-based short video track, rather than the timed translation exam.
    fltrp: {
      difficulty: 'applied', duration: 'project', team: ['solo', 'small', 'medium'],
      durationLabel: ['短视频按作品进度', 'Short video: project-dependent'],
      teamLabel: ['短视频 1–5 人', 'Short video: 1–5'],
    },
    // https://www.sun-ada.net/home/about_intrs.html
    advertising: {
      difficulty: 'foundation', duration: 'project', team: ['solo', 'small', 'medium'],
      teamLabel: ['每组上限 2–5 人（按类别）', 'Up to 2–5 per team, by category'],
    },
    // https://www.whhxit.edu.cn/xxgc/info/1026/151617.htm
    mathematics: {
      difficulty: 'applied', duration: 'day', team: ['solo'],
      durationLabel: ['初赛 150 分钟', 'Preliminary round: 150 minutes'],
    },
    // https://lab.xujc.com/_t2076/2026/0323/c2476a168766/page.psp
    'physics-experiment': {
      difficulty: 'advanced', duration: 'project', team: ['small', 'medium'],
      teamLabel: ['实验类最多 5 人', 'Experiment entries: up to 5'],
    },
    // https://jwc.tiangong.edu.cn/2026/0316/c1328a113150/page.htm
    'mechanical-design': {
      difficulty: 'advanced', duration: 'project', team: ['solo', 'small', 'medium'],
      teamLabel: ['1–5 人', '1–5 people'],
    },
    // https://cxcy.njupt.edu.cn/_upload/article/files/42/c0/d0de048b4d64868e75683e0ba1e3/fc9e8679-e0b1-46f2-ab2b-d37700db7827.pdf
    'biomedical-design': {
      difficulty: 'advanced', duration: 'project', team: ['small', 'medium'],
      teamLabel: ['团队最多 5 人', 'Teams of up to 5'],
    },
    // Research design and experiment records are submitted in separate periods.
    // https://xkjszx.nwafu.edu.cn/sstz/3cb80d6df5e24648a54cec73dd83becc.htm
    'life-science': {
      difficulty: 'advanced', duration: 'months', team: ['small', 'medium'],
      teamLabel: ['团队最多 5 人', 'Teams of up to 5'],
    },
    // https://www.qmu.edu.cn/_upload/article/files/24/61/4e65c018495c90e501136fd79d05/05ad23cb-6d24-459c-82eb-b40e50dcceb1.pdf
    'medical-innovation': {
      difficulty: 'advanced', duration: 'project', team: ['small', 'medium'],
      teamLabel: ['3–5 人', '3–5 people'],
    },
  };

  function facets(contest) {
    const profile = Object.hasOwn(profiles, contest.id) ? profiles[contest.id] : {};
    const discipline = (contest.disciplines || []).filter(value =>
      Object.hasOwn(labels.discipline, value) && value !== '跨专业' && value !== 'unknown');
    if (discipline.length > 1) discipline.push('跨专业');
    return {
      discipline: discipline.length ? discipline : ['unknown'],
      difficulty: [profile.difficulty || 'unknown'],
      duration: [profile.duration || 'unknown'],
      team: profile.team || ['unknown'],
    };
  }

  function localized(pair, lang) {
    return pair[lang === 'en' ? 1 : 0];
  }

  function options(dimension, lang = 'zh-CN') {
    return Object.entries(labels[dimension]).map(([value, names]) => ({value, label: localized(names, lang)}));
  }

  function matches(contest, selections = {}) {
    const values = facets(contest);
    return dimensions.every(dimension => !selections[dimension] || values[dimension].includes(selections[dimension]));
  }

  function tags(contest, lang = 'zh-CN') {
    const profile = Object.hasOwn(profiles, contest.id) ? profiles[contest.id] : {};
    const values = facets(contest);
    return dimensions.map(dimension => {
      const custom = profile[dimension + 'Label'];
      const label = custom ? localized(custom, lang) : values[dimension]
        .filter(value => value !== '跨专业')
        .map(value => localized(labels[dimension][value], lang)).join(' / ');
      return {dimension, label};
    });
  }

  // The site's language switch converts Chinese source text at render time.
  const translations = new Map();
  for (const group of Object.values(labels)) {
    for (const [zh, en] of Object.values(group)) translations.set(zh, en);
  }
  for (const profile of Object.values(profiles)) {
    for (const custom of [profile.durationLabel, profile.teamLabel]) {
      if (custom) translations.set(custom[0], custom[1]);
    }
  }

  function translate(label) {
    if (translations.has(label)) return translations.get(label);
    const parts = label.split(' / ');
    if (parts.length > 1 && parts.every(part => translations.has(part))) {
      return parts.map(part => translations.get(part)).join(' / ');
    }
    return undefined;
  }

  const api = {dimensions, options, tags, matches, translate};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ContestClassifications = api;
})(typeof window !== 'undefined' ? window : this);
