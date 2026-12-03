(function(root){
 const sidebar=document.querySelector('#app-sidebar');if(!sidebar)return;
 const languageSwitch = document.querySelector('#app-sidebar #language-switch');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const detail=location.pathname.startsWith('/competitions/'),current=detail?decodeURIComponent(location.pathname.split('/').filter(Boolean).pop()):null;
 const knowledge = location.pathname === '/knowledge';
 let catalog = [], coach = false, mobileMenuOpen = false;
 let wasContributing = false;
 let joinedCount = root.ContestLibrary?.participating?.().length || 0;
 let joinedMarkup;
 const groupState = {};
 const groupKey = 'jingxu-nav-groups';
 function homeView(hash){if(['#plan-calendar'].includes(hash))return 'calendar';if(hash==='#participating')return 'participating';if(hash==='#profile')return 'profile';if(hash==='#growth-memory')return 'daily';if(hash==='#growth-summary')return 'summary';return 'discover';}
 function hasPreparation() {
   return root.ContestLibrary?.isParticipating(current) || root.ContestLibrary?.archived().includes(current);
 }
 function detailView(hash){if(hash==='#materials')return 'materials';if(hash==='#contest-info'||!hasPreparation())return 'info';if(hash==='#plan-calendar')return 'calendar';if(hash==='#submission-panel')return 'review';if(['#resources','#timeline'].includes(hash))return 'resources';if(hash==='#growth-memory')return 'daily';return 'plan';}
 function readGroupState() {
   try { Object.assign(groupState, JSON.parse(sessionStorage.getItem(groupKey))); }
   catch { /* The open groups still work in this page if storage is unavailable. */ }
 }
 function rememberGroup(name, open) {
   groupState[name] = open;
   try { sessionStorage.setItem(groupKey, JSON.stringify(groupState)); } catch {}
 }
 function setMobileMenu(open) {
   mobileMenuOpen = open;
   sidebar.classList.toggle('menu-open', open);
   const button = document.getElementById('app-menu-toggle');
   if (button) {
     button.setAttribute('aria-expanded', String(open));
     button.textContent = open ? '收起目录' : '目录';
   }
 }
 function mountSidebar() {
   sidebar.innerHTML = `<a class="brand" href="/">竞<span>序</span><small>备赛，有迹可循</small></a>
     <button type="button" class="app-menu-toggle" id="app-menu-toggle" aria-controls="app-main-nav" aria-expanded="false">目录</button>
     <nav class="app-nav" id="app-main-nav" aria-label="主导航">
       <a class="app-nav-main" data-nav-section="discover" href="/">发现适合你的竞赛</a>
       <details class="app-nav-group" data-nav-group="preparation">
         <summary data-nav-section="preparation">我的备赛</summary>
         <div class="app-nav-sub">
           <a href="/#plan-calendar" data-nav-page="calendar">总日历</a>
           <a href="/#participating" data-nav-page="participating">正在参加比赛</a>
           <div id="nav-joined" class="joined-contests"></div>
           <a id="nav-contribute" href="/knowledge?view=contribute" data-nav-page="contribute">共建知识库</a>
         </div>
       </details>
       <details class="app-nav-group" data-nav-group="growth">
         <summary data-nav-section="growth">我的成长</summary>
         <div class="app-nav-sub">
           <a href="/#profile" data-nav-page="profile">我的画像</a>
           <a href="/#growth-memory" data-nav-page="daily">每日记录</a>
           <a href="/#growth-summary" data-nav-page="summary">成长总结</a>
         </div>
       </details>
     </nav>
     <p class="sidebar-caption">从选择比赛，到记录成长。</p>`;
   if (languageSwitch && sidebar.append) sidebar.append(languageSwitch);
   document.getElementById('app-menu-toggle')?.addEventListener('click', () => setMobileMenu(!mobileMenuOpen));
   document.querySelectorAll('[data-nav-group]').forEach(group => {
     group.querySelector('summary').addEventListener('click', () => {
       rememberGroup(group.dataset.navGroup, !group.open);
     });
   });
 }
 function highlight(link, selected) {
   link.classList.toggle('active', selected);
   if (selected && link.tagName === 'A') link.setAttribute('aria-current', 'page');
   else link.removeAttribute('aria-current');
 }
 function renderSidebar() {
   const view = homeView(location.hash);
   const params = knowledge ? new URLSearchParams(location.search) : null;
   const contributing = params?.get('view') === 'contribute';
   const contest = current || params?.get('contest');
   const contributeLink = document.getElementById('nav-contribute');
   if (contributeLink) {
     contributeLink.href = '/knowledge?view=contribute' + (contest ? '&contest=' + encodeURIComponent(contest) : '');
   }
   let section = 'discover', page = '';
   if (contributing) {
     section = 'preparation';
     page = 'contribute';
     if (!wasContributing) rememberGroup(section, true);
   } else if (detail) {
     if (!['info', 'materials'].includes(detailView(location.hash))) {
       section = 'preparation';
       page = 'contest-' + current;
     }
   } else if (!knowledge && view !== 'discover') {
     section = ['calendar', 'participating'].includes(view) ? 'preparation' : 'growth';
     page = view;
   }
   wasContributing = contributing;
   const joined = catalog.filter(contest => root.ContestLibrary?.isParticipating(contest.id));
   const markup = joined.map(contest =>
     `<a href="/competitions/${encodeURIComponent(contest.id)}" data-nav-page="contest-${esc(contest.id)}">${esc(contest.short)}</a>`
   ).join('') || '<span class="quiet nav-empty">选择参加比赛后显示子目录</span>';
   if (markup !== joinedMarkup) {
     const list = document.getElementById('nav-joined');
     if (list) list.innerHTML = markup;
     joinedMarkup = markup;
   }
   const count = root.ContestLibrary?.participating?.().length || 0;
   const newlyJoined = count > joinedCount;
   joinedCount = count;
   document.querySelectorAll('[data-nav-group]').forEach(group => {
     const name = group.dataset.navGroup;
     if (typeof groupState[name] !== 'boolean' && (name === section || (name === 'preparation' && newlyJoined))) {
       rememberGroup(name, true);
     }
     group.open = groupState[name] === true;
   });
   document.querySelectorAll('[data-nav-section]').forEach(link => highlight(link, link.dataset.navSection === section));
   document.querySelectorAll('[data-nav-page]').forEach(link => highlight(link, link.dataset.navPage === page));
 }
 function setVisible(id,visible){const el=document.getElementById(id);if(el)el.hidden=!visible;}
 function sync(){
  renderSidebar();
  if(knowledge)return;
  if(detail){
   const view=detailView(location.hash);
   const browsing = view === 'info';
   setVisible('competition-information', browsing);
   setVisible('enter-preparation', browsing && hasPreparation());
   const preparing = !browsing && view !== 'materials';
   setVisible('back-to-information', view === 'materials');
   setVisible('preparation-tabs', preparing);
   setVisible('preparation-panels', preparing);
   setVisible('detail-panels', !browsing);
   if (!preparing) coach = false;
   for(const [id,views] of Object.entries({'week-focus':['plan'],'plan':['plan'],'plan-calendar':['calendar'],'submission-panel':['review'],'growth-memory':['daily'],'resources':['materials','resources'],'contest-scope':['resources'],'official-schedule':['resources']}))setVisible(id,views.includes(view));
   document.querySelectorAll('[data-workspace-tab]').forEach(link=>{const active=link.dataset.workspaceTab===view;link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
   const panel=document.querySelector('.chat-panel');if(panel)panel.hidden=!coach;
   const toggle=document.querySelector('#coach-toggle');if(toggle)toggle.setAttribute('aria-expanded',String(coach));
  }else{
   const view=homeView(location.hash);
   const category = root.CategoryBrowser?.viewFor(location.hash);
   const discovery = category ? 'category-browser' : ['#annual-timeline','#recommendations','#my-contests'].includes(location.hash) ? location.hash.slice(1) : 'all-contests';
   setVisible('discovery-knowledge-link',view==='discover');
   setVisible('discovery-tabs',view==='discover'&&!category);
   setVisible('discovery-filters',view==='discover'&&discovery==='annual-timeline');
   setVisible('category-directory',view==='discover'&&discovery==='all-contests');
   setVisible('category-browser',Boolean(category));
   document.querySelectorAll('.category-switcher a').forEach(link => {
     if (link.hash === location.hash) link.setAttribute('aria-current', 'page');
     else link.removeAttribute('aria-current');
   });
   for(const [id,views] of Object.entries({'all-contests':['discover'],'annual-timeline':['discover'],'recommendations':['discover'],'my-contests':['discover'],'plan-calendar':['calendar'],'participating':['participating'],'profile':['profile'],'growth-memory':['daily'],'growth-summary':['summary']}))setVisible(id,views.includes(view)&&(!['all-contests','annual-timeline','recommendations','my-contests'].includes(id)||id===discovery));
   document.querySelectorAll('[data-discovery-tab]').forEach(link=>{const selected=link.dataset.discoveryTab===discovery;link.classList.toggle('active',selected);if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
   const headings={discover:['发现适合你的竞赛','浏览赛事、查看推荐，选择想参加的比赛。'],calendar:['我的备赛','查看正在参加比赛的训练安排。'],participating:['我的备赛','每个比赛都有独立的计划与验收记录。'],profile:['我的成长','记录基础能力，为所有竞赛提供参考。'],daily:['我的成长','记录实际投入、成果和卡点。'],summary:['我的成长','回看跨竞赛积累，了解下一阶段的训练依据。']};
   document.title = headings[view][0] + ' · 竞序';
   const title=document.querySelector('#page-title'),description=document.querySelector('#page-description');if(title)title.textContent=category?.title || headings[view][0];if(description)description.textContent=category?.description || headings[view][1];
  }
 }
 root.AppNavigation={sync,homeView,detailView};
 root.addEventListener('hashchange',()=>{setMobileMenu(false);sync();root.scrollTo?.({top:0,behavior:detail?'instant':'smooth'});});
 root.addEventListener('contest-library-change',sync);
 if (knowledge) root.addEventListener('jingxu-knowledge-view-change', () => { setMobileMenu(false); renderSidebar(); });
 document.querySelector('#coach-toggle')?.addEventListener('click',()=>{coach=!coach;sync();});
 document.querySelector('#coach-close')?.addEventListener('click',()=>{coach=false;sync();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&coach){coach=false;sync();document.querySelector('#coach-toggle')?.focus();}});
 readGroupState();
 mountSidebar();
 sync();
 root.addEventListener('pageshow', event => {
   if (event.persisted) { readGroupState(); setMobileMenu(false); sync(); }
 });
 fetch('/api/contests').then(response=>{if(!response.ok)throw new Error('无法加载竞赛');return response.json();}).then(data=>{catalog=data.contests;root.ContestLibrary?.setCatalog(catalog);renderSidebar();}).catch(()=>{const note=document.querySelector('.sidebar-caption');if(note)note.textContent='竞赛列表暂时无法加载，请刷新重试。';});
})(window);
