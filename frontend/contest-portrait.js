(() => {
  const section = document.getElementById('contest-portrait');
  if (!section) return;
  const cloud = document.getElementById('portrait-cloud');
  const word = document.getElementById('portrait-word');
  const meaning = document.getElementById('portrait-meaning');
  const sourceKind = document.getElementById('portrait-source-kind');
  const sourceLink = document.getElementById('portrait-source-link');
  const copy = {
    zh: {
      title: '赛事画像', hint: '点选关键词，查看 AI 解读与出处',
      sources: {
        official: ['依据 · 主办方或高校原文', '查看官方原文 ↗'],
        interview: ['依据 · 公开选手访谈', '阅读访谈原文 ↗'],
        catalog: ['依据 · 竞序整理资料', '查看关联资料 ↗'],
      },
    },
    en: {
      title: 'Competition portrait', hint: 'Select a keyword for the AI analysis and its source.',
      sources: {
        official: ['Evidence · Organizer or university publication', 'Read the original publication ↗'],
        interview: ['Evidence · Published contestant interview', 'Read the interview ↗'],
        catalog: ['Evidence · Jingxu catalog', 'Open related material ↗'],
      },
    },
  };
  let portrait;
  let selected = 0;

  function english() {
    return document.documentElement.lang === 'en';
  }

  function setLocalized(element, source, field) {
    const translated = english() && source[field + '_en'];
    element.lang = translated ? 'en' : 'zh-CN';
    element.textContent = translated || source[field] || '';
  }

  function showTerm(index) {
    selected = index;
    const term = portrait.terms[selected];
    const labels = english() ? copy.en : copy.zh;
    Array.from(cloud.children).forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === selected));
    });
    setLocalized(word, term, 'label');
    setLocalized(meaning, term, 'meaning');
    const source = Object.hasOwn(labels.sources, term.source_kind) ? labels.sources[term.source_kind] : labels.sources.catalog;
    sourceKind.textContent = source[0];
    document.getElementById('portrait-quote').textContent = term.quote;
    document.getElementById('portrait-source-title').textContent = term.source_title;
    // Only absolute web references can leave the workspace.
    if (/^https?:\/\//i.test(term.source_url || '')) {
      sourceLink.href = term.source_url;
      sourceLink.textContent = source[1];
      sourceLink.hidden = false;
    } else {
      sourceLink.hidden = true;
      sourceLink.removeAttribute('href');
    }
  }

  function display() {
    if (!portrait || !portrait.terms.length) return;
    const labels = english() ? copy.en : copy.zh;
    document.getElementById('portrait-title').textContent = labels.title;
    document.getElementById('portrait-hint').textContent = labels.hint;
    setLocalized(document.getElementById('portrait-summary'), portrait, 'summary');
    cloud.replaceChildren(...portrait.terms.map((term, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'portrait-token';
      button.setAttribute('aria-controls', 'portrait-reading');
      setLocalized(button, term, 'label');
      button.addEventListener('click', () => showTerm(index));
      return button;
    }));
    showTerm(selected);
    section.hidden = false;
  }

  window.ContestPortrait = {
    render(data) {
      const terms = Array.isArray(data?.terms) ? data.terms.filter(term =>
        term?.label && term.meaning && term.quote && term.source_title) : [];
      selected = 0;
      portrait = terms.length ? {...data, terms} : null;
      section.hidden = !portrait;
      display();
    },
  };
  new MutationObserver(display).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
})();
