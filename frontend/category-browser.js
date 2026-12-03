(() => {
  const views = {
    '#by-discipline': {dimension: 'discipline', title: '按学科看', description: '按赛事涉及的学科归类，跨学科赛事会出现在多个分组。'},
    '#by-difficulty': {dimension: 'difficulty', title: '按难度看', description: '每一档按完成参赛任务所需的知识与技能划分。'},
    '#by-duration': {dimension: 'duration', title: '按持续时间看', description: '时长参考代表赛项的一轮比赛或作品周期。'},
    '#by-team': {dimension: 'team', title: '按参赛人数看', description: '按允许的学生人数归类，同一赛事可以出现在多个分组。'},
  };

  function renderGroups(container, contests, dimension) {
    const groups = [];
    for (const {value, label} of ContestClassifications.options(dimension)) {
      const members = contests.filter(contest => ContestClassifications.matches(contest, {[dimension]: value}));
      if (!members.length) continue;
      const entries = members.map(contest => {
        const tags = ContestClassifications.tags(contest);
        const detail = dimension === 'team' || dimension === 'duration'
          ? tags.find(tag => tag.dimension === dimension).label
          : contest.fit_reason || tags.find(tag => tag.dimension === 'discipline').label;
        return `<li><a href="/competitions/${encodeURIComponent(contest.id)}#contest-info">
          <strong>${esc(contest.name)}</strong><small>${esc(detail)}</small>
          <span class="category-arrow" aria-hidden="true">→</span></a></li>`;
      }).join('');
      groups.push(`<section class="category-group" data-category-value="${esc(value)}">
        <header><h2>${esc(label)}</h2><span class="category-count">${members.length} 项赛事</span></header>
        <ul class="category-entries">${entries}</ul></section>`);
    }
    container.innerHTML = groups.join('') || '<p class="quiet">暂时没有可展示的赛事。</p>';
  }

  window.CategoryBrowser = {viewFor: hash => views[hash] || null, renderGroups};
})();
