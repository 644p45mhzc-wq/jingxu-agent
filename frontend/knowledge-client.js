/* Public Supabase key + the current reader's Auth token. SQL policies authorize every mutation. */
(() => {
  const bucket = 'contest-knowledge';
  const fields = 'id,contest_id,kind,topic,title,body,url,file_name,created_at,author_id';
  let config;
  let configKey;
  let session = null;
  let localQueue = Promise.resolve();

  function currentUser() {
    return session ? {id: session.user.id} : null;
  }

  function readSession() {
    // Previous versions kept the author's session in sessionStorage.
    for (const store of ['localStorage', 'sessionStorage']) {
      try {
        const saved = JSON.parse(window[store].getItem(configKey));
        if (saved?.refresh_token && saved.access_token && saved.user?.id) return saved;
      } catch { /* Storage can be disabled. */ }
    }
    return null;
  }

  function setSession(value) {
    session = value;
    try {
      if (value) localStorage.setItem(configKey, JSON.stringify(value));
      else localStorage.removeItem(configKey);
      sessionStorage.removeItem(configKey);
    } catch {
      try {
        if (value) sessionStorage.setItem(configKey, JSON.stringify(value));
        else sessionStorage.removeItem(configKey);
      } catch { /* This tab can still use an in-memory session. */ }
    }
    window.dispatchEvent(new CustomEvent('knowledge-auth-change', {detail: currentUser()}));
    return session;
  }

  function acceptSession(value) {
    if (!value?.access_token || !value.refresh_token || !value.user?.id) {
      throw new Error('暂时无法保存发布身份，请稍后重试。');
    }
    return setSession({
      access_token: value.access_token, refresh_token: value.refresh_token,
      expires_at: value.expires_at || Math.floor(Date.now() / 1000) + value.expires_in,
      user: {id: value.user.id},
    });
  }

  window.addEventListener('storage', event => {
    if (configKey && (event.key === configKey || event.key === null)) {
      session = readSession();
      window.dispatchEvent(new CustomEvent('knowledge-auth-change', {detail: currentUser()}));
    }
  });

  async function send(path, {method = 'GET', json, file, token} = {}) {
    if (!config?.url) throw new Error('知识库尚未连接 Supabase。');
    const headers = {apikey: config.publishable_key};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    if (file) headers['Content-Type'] = 'application/pdf';
    const response = await fetch(config.url + path, {
      method, headers, body: file || (json !== undefined ? JSON.stringify(json) : undefined),
      credentials: 'omit', cache: 'no-store',
    });
    const text = await response.text();
    let payload;
    try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
    if (response.ok) return payload;
    if (response.status === 401 && token) {
      // An older response can arrive after a different tab refreshed the session.
      const saved = readSession() || session;
      if (saved?.access_token === token) setSession({...saved, expires_at: 0});
    }
    const code = payload?.error_code || payload?.code || payload?.error || '';
    const message = payload?.message || payload?.msg || '';
    const messages = {
      anonymous_provider_disabled: '知识库尚未启用匿名发布，请联系站点维护者。',
      signup_disabled: '知识库的匿名发布尚未开放，请联系站点维护者。',
      fudan_email_required: '知识库尚未启用匿名发布，请联系站点维护者。',
      draft_conflict: '这份草稿已有另一个版本，请新建一条分享。',
      attachment_missing: 'PDF 尚未上传完成，请重试发布。',
    };
    const error = new Error(messages[message] || messages[code] || (
      response.status === 429 ? '请求过于频繁，请稍后再试。' :
      response.status === 401 || response.status === 403 ? '当前发布身份无法完成操作，请刷新后重试。' :
      '知识库请求失败，请稍后重试。'
    ));
    error.status = response.status;
    error.code = code;
    error.upstreamMessage = message;
    throw error;
  }

  async function authorSession(create = false) {
    async function acquire() {
      session = readSession() || session;
      if (!session) {
        if (!create) throw new Error('当前浏览器没有这条分享的发布身份。');
        return acceptSession(await send('/auth/v1/signup', {method: 'POST', json: {data: {}}}));
      }
      if (session.expires_at > Date.now() / 1000 + 60) return session;
      try {
        return acceptSession(await send('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', json: {refresh_token: session.refresh_token},
        }));
      } catch (error) {
        if ([400, 401, 403].includes(error.status)) setSession(null);
        throw error;
      }
    }

    // A project has one browser identity. Serialize first use and rotating refresh tokens across tabs.
    if (window.navigator?.locks) return window.navigator.locks.request(configKey, acquire);
    const pending = localQueue.then(acquire);
    localQueue = pending.catch(() => {});
    return pending;
  }

  async function init() {
    const response = await fetch('/api/knowledge/config', {cache: 'no-store'});
    if (!response.ok) throw new Error('无法读取知识库配置。');
    const value = await response.json();
    if (!value?.url || !value.publishable_key) return {configured: false, user: null};
    config = {url: value.url.replace(/\/+$/, ''), publishable_key: value.publishable_key};
    configKey = 'jingxu-knowledge-session:' + config.url;
    session = readSession();
    if (session) {
      // Only legacy sessions need promotion from tab storage and removal of the email field.
      if (session.user.email) setSession({...session, user: {id: session.user.id}});
      retryWithdrawals().catch(() => {});
    }
    return {configured: true, user: currentUser()};
  }

  async function list({scope = 'all', contestId = '', kind = '', topic = '', offset = 0, limit = 20} = {}) {
    const authorId = currentUser()?.id;
    if (scope === 'mine' && !authorId) return [];
    const query = new URLSearchParams({
      select: fields, state: 'eq.published', order: 'created_at.desc,id.desc',
      offset: String(Math.max(0, Math.floor(offset))), limit: String(Math.max(1, Math.min(50, Math.floor(limit)))),
    });
    if (contestId) query.set('contest_id', 'eq.' + contestId);
    if (kind) query.set('kind', 'eq.' + kind);
    if (topic) query.set('topic', 'eq.' + topic);
    if (scope === 'mine') query.set('author_id', 'eq.' + authorId);
    if (scope === 'peers' && authorId) query.set('author_id', 'neq.' + authorId);
    // Readers do not depend on the lifetime of a writer's login.
    return send('/rest/v1/knowledge_entries?' + query);
  }

  const rpc = (name, json, token) => send('/rest/v1/rpc/knowledge_' + name, {method: 'POST', json, token});
  const filePath = (userId, id) => encodeURIComponent(userId) + '/' + encodeURIComponent(id) + '.pdf';

  async function pdfHash(file) {
    if (file.size > 5242880 || !file.size || !/\.pdf$/i.test(file.name) || file.name.length > 160) {
      throw new Error('请选择不超过 5 MiB 的 PDF，文件名最多 160 个字符。');
    }
    const data = await file.arrayBuffer();
    if (new TextDecoder().decode(data.slice(0, 5)) !== '%PDF-') throw new Error('文件内容不是 PDF。');
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function publish({id, contestId, kind, topic, title, body, url = '', file = null}) {
    const hash = file ? await pdfHash(file) : null;
    const author = await authorSession(true);
    const token = author.access_token;
    const userId = author.user.id;
    const state = await rpc('begin', {
      p_id: id, p_contest_id: contestId, p_kind: kind, p_title: title.trim(), p_body: body.trim(),
      p_topic: topic ?? (kind === 'pitfall' ? 'story' : 'other'),
      p_url: url.trim() || null, p_file_name: file?.name || null, p_file_hash: hash,
    }, token);
    if (state === 'published') return id;
    if (file) {
      try {
        await send('/storage/v1/object/' + bucket + '/' + filePath(userId, id), {method: 'POST', file, token});
      } catch (error) {
        // Supabase returns 400/Duplicate or 409/ResourceAlreadyExists when retrying the same immutable draft.
        const duplicate = [400, 409].includes(error.status) &&
          /duplicate|already exists|alreadyexists/i.test(error.code + ' ' + error.upstreamMessage);
        if (!duplicate) throw error;
      }
    }
    await rpc('publish', {p_id: id}, token);
    return id;
  }

  async function fileUrl(entry) {
    if (!entry.file_name) throw new Error('这条分享没有附件。');
    const object = filePath(entry.author_id, entry.id);
    const value = await send('/storage/v1/object/sign/' + bucket + '/' + object, {
      method: 'POST', json: {expiresIn: 60},
    });
    const uri = new URL(config.url + '/storage/v1' + value.signedURL);
    uri.searchParams.set('download', entry.file_name);
    return uri.href;
  }

  async function removeWithdrawn(entry, token) {
    if (entry.file_name) {
      await send('/storage/v1/object/' + bucket, {
        method: 'DELETE', json: {prefixes: [filePath(entry.author_id, entry.id)]}, token,
      });
    }
    await rpc('finish_withdraw', {p_id: entry.id}, token);
  }

  async function retryWithdrawals() {
    const author = await authorSession();
    const token = author.access_token;
    const userId = author.user.id;
    const filters = new URLSearchParams({
      select: 'id,author_id,file_name', author_id: 'eq.' + userId, state: 'eq.withdrawn', limit: '20',
    });
    const pending = await send('/rest/v1/knowledge_entries?' + filters, {token});
    for (const entry of pending) await removeWithdrawn(entry, token);
  }

  async function withdraw(id) {
    const {access_token: token} = await authorSession();
    await rpc('withdraw', {p_id: id}, token);
    // Once withdrawn, neither the feed nor new attachment links expose the entry.
    // Interrupted physical cleanup is retried on the next authenticated visit.
    await retryWithdrawals().catch(() => {});
  }

  window.KnowledgeClient = {init, list, publish, withdraw, fileUrl};
})();
