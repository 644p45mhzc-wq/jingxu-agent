(() => {
  'use strict';
  const el = id => document.getElementById('kb-' + id);
  const client = window.KnowledgeClient;
  const draftKey = 'jingxu-contest-knowledge-draft-v1';
  const pageSize = 20;
  const text = (zh, en) => document.documentElement.lang === 'en' ? en : zh;
  const kindName = kind => kind === 'pitfall' ? text('踩坑区', 'Pitfalls') : text('资料区', 'Resources');
  const topicNames = {
    experience: ['比赛经验', 'Competition experience'],
    story: ['踩坑小故事', 'Pitfall stories'],
    other: ['其他', 'Other'],
  };
  const legacyTopic = kind => kind === 'pitfall' ? 'story' : 'other';
  const suggestedTopic = kind => kind === 'pitfall' ? 'story' : 'experience';
  const safeLink = value => {
    if (!value) return '';
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  };
  function readView() {
    const params = new URLSearchParams(location.search);
    const scope = ['mine','contribute'].includes(params.get('view')) ? params.get('view') : 'peers';
    const contestId = scope === 'mine' ? '' : params.get('contest') || '';
    const kind = ['resource', 'pitfall'].includes(params.get('kind')) ? params.get('kind') : '';
    const topic = Object.hasOwn(topicNames, params.get('topic')) ? params.get('topic') : '';
    let mode = 'all';
    if (scope === 'peers' && (contestId || params.get('browse') === 'contest')) mode = 'contest';
    else if (scope === 'peers' && (kind || topic || params.get('browse') === 'content')) mode = 'content';
    return {scope, mode, contestId, kind:mode === 'content' ? kind : '', topic:mode === 'content' ? topic : ''};
  }
  function viewURL({scope, mode, contestId, kind, topic}) {
    const params = new URLSearchParams();
    if (scope === 'mine' || scope === 'contribute') {
      params.set('view', scope);
      if (scope === 'contribute' && contestId) params.set('contest', contestId);
    } else if (mode === 'contest' && contestId) params.set('contest', contestId);
    else if (mode && mode !== 'all') {
      params.set('browse', mode);
      if (kind) params.set('kind', kind);
      if (topic) params.set('topic', topic);
    }
    return '/knowledge' + (params.size ? '?' + params : '');
  }
  let view = readView(), lastPeerURL = '/knowledge';
  let contests = [], entries = [], hasMore = false;
  let user = null, phase = 'loading', feedPhase = 'loading', feedError = '', request = 0;
  let publishing = false, withdrawal = null;
  let draft = {};
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) draft = saved;
  } catch {}
  function contestName(id) {
    const contest = contests.find(item => item.id === id);
    return text(contest?.name, window.ContestTranslations?.byId[id]?.name || contest?.name) || id;
  }
  function notice(message) { el('action-status').textContent = message; }
  function errorText(error) { return error?.message || text('操作失败，请重新尝试。', 'The request failed. Try again.'); }
  function fillContests() {
    const editing = el('share-contest').value || draft.contestId || (view.scope === 'contribute' ? view.contestId : '');
    el('share-contest').replaceChildren(new Option(text('请选择比赛', 'Choose a competition'), ''),
      ...contests.map(contest => new Option(contestName(contest.id), contest.id)));
    el('share-contest').value = editing;
    el('directory').replaceChildren(...contests.map(contest => {
      const link = node('a', contestName(contest.id));
      link.href = viewURL({mode:'contest', contestId:contest.id});
      return link;
    }));
  }
  function markCurrent(link, current) {
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  function renderView() {
    const contribute = view.scope === 'contribute';
    const heading = contribute ? text('共建知识库', 'Contribute to the Knowledge Base')
      : text('赛事知识库', 'Competition Knowledge Base');
    document.title = heading + text(' · 竞序', ' · Jingxu');
    el('page-heading').textContent = heading;
    el('page-description').textContent = contribute
      ? text('选一场比赛，分享你的备赛资料、比赛经验或踩坑故事。', 'Choose a competition and share your resources, experience or lessons learned.')
      : text('按比赛找资料，看看复旦同学分享的参赛经验和踩坑故事。', 'Explore resources and first-hand competition experience shared by Fudan students.');
    el('composer').hidden = el('manage-link').hidden = !contribute;
    el('library').hidden = contribute;
    if (contribute) return;
    const mine = view.scope === 'mine';
    const content = view.mode === 'content';
    if (!mine) lastPeerURL = viewURL(view);
    el('peers-link').href = lastPeerURL;
    markCurrent(el('peers-link'), !mine);
    markCurrent(el('mine-link'), mine);
    el('library').setAttribute('aria-labelledby', mine ? 'kb-mine-link' : 'kb-peers-link');
    el('peer-tools').hidden = mine;
    el('mine-note').hidden = !mine;
    for (const link of el('modes').querySelectorAll('a')) markCurrent(link, view.mode === link.dataset.mode);
    el('directory').hidden = view.mode !== 'contest' || !!view.contestId;
    el('selected-contest').hidden = !view.contestId;
    if (view.contestId) {
      el('contest-name').textContent = contestName(view.contestId);
      el('contest-link').href = '/competitions/' + encodeURIComponent(view.contestId) + '#contest-info';
    }
    el('areas').hidden = el('topic-filter').hidden = !content;
    for (const link of el('topic-filter').querySelectorAll('a')) {
      link.href = viewURL({...view, mode:'content', topic:link.dataset.topic});
      markCurrent(link, link.dataset.topic === view.topic);
    }
    for (const link of el('areas').querySelectorAll('a')) {
      const active = link.dataset.area === view.kind;
      link.href = viewURL({...view, mode:'content', kind:active ? '' : link.dataset.area});
      markCurrent(link, active);
    }
  }
  async function syncView() {
    const wasContributing = view.scope === 'contribute';
    view = readView();
    if (contests.length && view.contestId && !contests.some(c => c.id === view.contestId)) {
      view.contestId = '';
      history.replaceState(null, '', viewURL(view));
      notice(text('未找到指定赛事，请从目录选择。', 'Competition not found. Choose one from the directory.'));
    }
    if (view.scope === 'contribute' && !draft.contestId && view.contestId) {
      el('share-contest').value = view.contestId;
    }
    renderView();
    if (wasContributing !== (view.scope === 'contribute')) el('page-heading').focus();
    window.dispatchEvent(new CustomEvent('jingxu-knowledge-view-change', {detail:{scope:view.scope}}));
    await loadFeed();
  }
  function navigate(address) {
    const target = new URL(address, location.href);
    if (target.href === location.href) return;
    history.pushState(null, '', target);
    return syncView();
  }
  function refreshBodyLabel() {
    el('body-label').textContent = el('share-kind').value === 'pitfall'
      ? text('遇到了什么？后来怎样解决？', 'What happened and what helped?')
      : text('资料说明与使用建议', 'Describe the resource and how to use it');
  }
  function rememberDraft() {
    draft = {id: draft.id || crypto.randomUUID(), attempt: draft.attempt, contestId: el('share-contest').value,
      kind: el('share-kind').value, topic: el('share-topic').value, customTopic, title: el('title').value, body: el('body').value,
      url: el('url').value, fileName: el('file').files[0]?.name || draft.fileName || ''};
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
      el('draft-status').textContent = text('文字草稿已保存在本浏览器。', 'Text draft saved in this browser.');
    } catch {
      el('draft-status').textContent = text('浏览器未能保存草稿，离开前请复制正文。', 'Your browser could not save the draft. Copy your text before leaving.');
    }
    if (draft.fileName && !el('file').files[0]) {
      el('draft-status').textContent += text(' 附件需重新选择：', ' Reselect the attachment: ') + draft.fileName;
    }
  }
  function renderComposer() {
    el('publish').disabled = phase !== 'ready' || publishing || !contests.length;
    el('draft-fields').disabled = publishing;
    el('compose-retry').hidden = phase !== 'error';
    el('publish-note').textContent = publishing ? text('正在发布…', 'Publishing…')
      : phase === 'unconfigured' ? text('知识库尚未连接，当前可保存草稿。', 'The library is not connected yet. You can save a draft.')
      : phase === 'error' ? text('连接失败，重新加载后可发布。', 'Connection failed. Retry to publish.') : '';
  }
  function node(tag, value, cssClass) {
    const item = document.createElement(tag);
    item.textContent = value;
    if (cssClass) item.className = cssClass;
    return item;
  }
  function entryCard(entry) {
    const row = document.createElement('article');
    const date = new Date(entry.created_at);
    const stamp = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(text('zh-CN','en'));
    const meta = node('p', '', 'kb-meta');
    const topic = topicNames[entry.topic] || topicNames[legacyTopic(entry.kind)];
    meta.append(node('span', kindName(entry.kind), 'kb-kind ' + (entry.kind === 'pitfall' ? 'kb-pitfall' : 'kb-resource')),
      node('span', text(...topic), 'kb-topic-label'), node('span', contestName(entry.contest_id)));
    if (stamp) meta.append(node('time', stamp));
    row.append(meta, node('h3', entry.title), node('p', entry.body, 'kb-body'));
    const actions = document.createElement('div');
    actions.className = 'kb-entry-actions';
    if (safeLink(entry.url)) {
      const link = node('a', text('打开相关链接 ↗', 'Open related link ↗'));
      link.href = safeLink(entry.url); link.target = '_blank'; link.rel = 'noopener noreferrer';
      actions.append(link);
    }
    if (entry.file_name) {
      const file = node('button', text('查看 PDF · ', 'View PDF · ') + entry.file_name);
      file.type = 'button';
      file.addEventListener('click', async () => {
        file.disabled = true;
        try {
          const link = safeLink(await client.fileUrl(entry));
          if (!link) throw new Error(text('附件地址无效。', 'Invalid attachment URL.'));
          location.assign(link);
        } catch (error) { notice(errorText(error)); }
        finally { file.disabled = false; }
      });
      actions.append(file);
    }
    if (user && user.id === entry.author_id) {
      const remove = node('button', text('撤回我的分享', 'Withdraw my contribution'));
      remove.type = 'button'; remove.disabled = withdrawal === entry.id;
      remove.addEventListener('click', async () => {
        if (withdrawal || !confirm(text('撤回这条公开分享及其附件？', 'Withdraw this public contribution and its attachment?'))) return;
        withdrawal = entry.id; remove.disabled = true;
        try { await client.withdraw(entry.id); notice(text('分享已撤回。', 'Contribution withdrawn.')); await loadFeed(); }
        catch (error) { notice(errorText(error)); }
        finally { withdrawal = null; remove.disabled = false; }
      });
      actions.append(remove);
    }
    row.append(actions);
    return row;
  }
  function renderFeed() {
    el('feed').replaceChildren(...entries.map(entryCard));
    el('more').hidden = !hasMore || feedPhase !== 'ready';
    el('retry').hidden = phase !== 'error' && feedPhase !== 'error';
    const directory = view.mode === 'contest' && !view.contestId;
    el('feed').hidden = directory;
    el('feed-status').hidden = directory && phase === 'ready';
    let message = '';
    if (phase === 'loading' || feedPhase === 'loading' && phase === 'ready') message = text('正在读取分享…', 'Loading contributions…');
    else if (phase === 'unconfigured') message = text('线上知识库尚未连接。', 'The online library is not connected yet.');
    else if (phase === 'error' || feedPhase === 'error') message = text('暂时无法读取知识库。', 'Could not load the library. ') + feedError;
    else if (!entries.length && view.scope === 'mine') message = text('你还没有发布分享。', 'You haven’t published a contribution yet.');
    else if (!entries.length) message = text('这里还没有同学分享。', 'No classmates’ contributions here yet.');
    el('feed-status').textContent = message;
  }
  async function loadFeed(more = false) {
    const ticket = ++request;
    if (view.scope === 'contribute') return;
    if (!more) { entries = []; hasMore = false; }
    feedPhase = 'loading'; renderFeed();
    if (phase !== 'ready' || (view.mode === 'contest' && !view.contestId)) return;
    try {
      const page = await client.list({scope:view.scope, contestId:view.contestId, kind:view.kind, topic:view.topic,
        offset:more ? entries.length : 0, limit:pageSize});
      if (ticket !== request) return;
      entries = more ? [...entries, ...page] : page;
      hasMore = page.length === pageSize; feedPhase = 'ready';
    } catch (error) {
      if (ticket !== request) return;
      feedPhase = 'error'; feedError = errorText(error);
    }
    renderFeed();
  }
  async function start() {
    phase = 'loading'; feedPhase = 'loading'; renderFeed(); renderComposer();
    try {
      const response = await fetch('/api/contests');
      if (!response.ok) throw new Error(text('赛事目录加载失败。', 'Could not load competitions.'));
      const catalog = await response.json();
      contests = catalog.contests;
      fillContests();
      const state = await client.init();
      user = state.user; phase = state.configured ? 'ready' : 'unconfigured';
    } catch (error) { phase = 'error'; feedError = errorText(error); }
    renderComposer(); await syncView();
  }
  function translatePage() {
    document.querySelectorAll('.kb-main [data-en]').forEach(item => {
      if (!item.dataset.zh) item.dataset.zh = item.textContent;
      item.textContent = text(item.dataset.zh, item.dataset.en);
    });
    el('scope').setAttribute('aria-label', text('分享区域', 'Contribution feeds'));
    el('modes').setAttribute('aria-label', text('浏览方式', 'Browse by'));
    el('areas').setAttribute('aria-label', text('内容分区', 'Content sections'));
    el('topic-filter').setAttribute('aria-label', text('分享主题', 'Topics'));
    refreshBodyLabel(); fillContests(); renderView(); renderComposer(); renderFeed();
  }

  el('title').value = draft.title || ''; el('body').value = draft.body || ''; el('url').value = draft.url || '';
  el('share-kind').value = draft.kind === 'pitfall' ? 'pitfall' : 'resource';
  let customTopic = Boolean(draft.customTopic);
  el('share-topic').value = Object.hasOwn(topicNames, draft.topic) ? draft.topic
    : draft.kind ? legacyTopic(draft.kind) : suggestedTopic('resource');
  if (draft.fileName) el('draft-status').textContent = text('请重新选择上次的附件：', 'Reselect the previous attachment: ') + draft.fileName;
  el('share-form').addEventListener('input', event => {
    if (event.target === el('share-topic')) customTopic = true;
    if (event.target === el('share-kind') && !customTopic) el('share-topic').value = suggestedTopic(event.target.value);
    refreshBodyLabel(); rememberDraft();
  });
  el('file').addEventListener('change', () => {
    draft.fileName = el('file').files[0]?.name || '';
    rememberDraft();
  });
  document.querySelector('.kb-main').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.origin !== location.origin || link.pathname !== '/knowledge' || link.target) return;
    event.preventDefault(); navigate(link.href);
  });
  window.addEventListener('popstate', syncView);
  el('more').addEventListener('click', () => loadFeed(true));
  el('retry').addEventListener('click', () => phase === 'error' ? start() : loadFeed());
  el('compose-retry').addEventListener('click', start);
  window.addEventListener('knowledge-auth-change', event => {
    const changed = user?.id !== event.detail?.id;
    user = event.detail;
    if (changed && phase === 'ready') loadFeed();
  });
  el('share-form').addEventListener('submit', async event => {
    event.preventDefault(); if (publishing || phase !== 'ready') return;
    rememberDraft();
    const url = draft.url.trim(), file = el('file').files[0] || null;
    if (url && !safeLink(url)) { notice(text('请填写有效的 http 或 https 链接。', 'Enter a valid HTTP or HTTPS link.')); return; }
    if (file && (!/\.pdf$/i.test(file.name) || file.size > 5 * 1024 * 1024 || file.size === 0 || file.name.length > 160)) {
      notice(text('请选择非空 PDF，大小不超过 5 MiB，文件名不超过 160 字。', 'Choose a nonempty PDF up to 5 MiB with a filename of at most 160 characters.')); return;
    }
    if (draft.fileName && !file) {
      if (!confirm(text('上次的附件尚未重新选择。要只发布当前文字和链接吗？', 'The previous PDF has not been reselected. Publish without it?'))) return;
    }
    if (!draft.title.trim() || !draft.body.trim()) {
      notice(text('请填写标题和正文。', 'Enter a title and description.')); return;
    }
    // Retrying the same submission reuses its id. Editing after a failed write
    // creates a new immutable submission rather than conflicting with its snapshot.
    const fields = [draft.contestId, draft.kind, draft.title.trim(), draft.body.trim(), url,
      file ? [file.name, file.size, file.lastModified] : null];
    // Pre-topic drafts used the same fingerprint, without the topic. A lost
    // response can safely be retried after an upgrade using the original id.
    const matchesDraft = author => {
      if (draft.attempt === JSON.stringify([...fields, draft.topic, author])) return true;
      return draft.topic === legacyTopic(draft.kind) && draft.attempt === JSON.stringify([...fields, author]);
    };
    if (draft.attempt && !matchesDraft(user?.id || null) && !matchesDraft(null)) draft.id = crypto.randomUUID();
    draft.attempt = JSON.stringify([...fields, draft.topic, user?.id || null]);
    rememberDraft();
    const payload = {...draft, url, file};
    publishing = true; renderComposer(); notice('');
    try {
      await client.publish(payload);
      el('share-form').reset(); draft = {}; customTopic = false;
      try { localStorage.removeItem(draftKey); } catch {}
      el('draft-status').textContent = ''; refreshBodyLabel();
      notice(text('分享已发布。', 'Contribution published.'));
      if (view.scope === 'mine') await loadFeed();
      else await navigate(viewURL({scope:'mine'}));
    } catch (error) { notice(errorText(error)); }
    finally { publishing = false; renderComposer(); }
  });
  new MutationObserver(translatePage).observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
  translatePage(); start();
})();
