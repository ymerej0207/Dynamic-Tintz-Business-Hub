/* Dynamic Tintz OS Sales HQ v7.23.0 — isolated module.
   Uses ONLY sales_hq_* tables, public.profiles owner read, and read-only lead picks for managers.
   No writes to existing leads, quotes, jobs, Square, inventory, or Reports.
*/
export function initSalesHQ({sb,notify,getUser,getProfile}){
  const state={section:'dashboard',search:'',kind:'all',resourceId:null,rewardId:null,backSection:'dashboard',data:{},loading:false,initialized:false};
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>Number(n||0).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
  const num=n=>Number(n||0).toLocaleString('en-US');
  const date=v=>v?new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—';
  const manager=()=>['owner','manager'].includes(getProfile()?.role);
  const user=()=>getUser()?.id;
  const own=o=>manager()||o?.rep_id===user();
  const el=()=>document.querySelector('#sales_hq #salesHqRoot');
  const safePhone=v=>String(v||'').replace(/[^+0-9]/g,'');
  const displayName=p=>p?.full_name||p?.email||'Sales Representative';
  const rows=name=>state.data[name]||[];
  const selectedRep=()=>manager()?($('shRepSelect')?.value||user()):user();
  async function fetchAll(){
    const req={
      content:()=>sb.from('sales_hq_content').select('*').order('sort_order').limit(500),
      hot:()=>manager()?sb.rpc('sales_hq_list_hot_leads'):sb.rpc('sales_hq_list_hot_leads'),
      prospects:()=>sb.from('sales_hq_prospects').select('*').order('created_at',{ascending:false}).limit(500),
      activities:()=>sb.from('sales_hq_activities').select('*').order('created_at',{ascending:false}).limit(250),
      opportunities:()=>sb.from('sales_hq_opportunities').select('*').order('created_at',{ascending:false}).limit(500),
      plans:()=>sb.from('sales_hq_plans').select('*').limit(100),
      reviews:()=>sb.from('sales_hq_monthly_reviews').select('*').limit(200),
      rewards:()=>sb.from('sales_hq_rewards').select('*').order('created_at',{ascending:false}).limit(100),
    };
    if(manager()){
      req.team=()=>sb.from('profiles').select('id,full_name,email,role,active').eq('role','sales').limit(100);
      req.pool=()=>sb.from('sales_hq_hot_pool').select('lead_id,enabled,claimed_by').limit(500);
      req.leadChoices=()=>sb.from('leads').select('id,first_name,last_name,status,source,received_at,assigned_to').order('received_at',{ascending:false}).limit(250);
    }
    req.leaderboard=()=>sb.rpc('sales_hq_leaderboard');
    const keys=Object.keys(req),responses=await Promise.all(keys.map(async k=>{try{return await req[k]()}catch(e){return {error:e}}}));
    const problems=[];
    keys.forEach((k,i)=>{const r=responses[i];if(r.error){if(k==='leaderboard'){state.data[k]=[];console.info('Sales HQ leaderboard requires optional SQL upgrade.');}else problems.push(`${k}: ${r.error.message}`)}else state.data[k]=r.data||[];});
    if(problems.length){
      console.warn('Sales HQ read:',problems);
      const msg=$('shMessage');
      if(msg)msg.textContent='Sales HQ setup / permissions: '+problems.join(' • ')+'. Run SALES-HQ-SETUP.sql in your Supabase project.';
      return false;
    }
    return true;
  }
  function hello(){let hour=new Date().getHours();return hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';}
  function styleIcon(t){return ({dashboard:'◈',leads:'◉',knowledge:'▤',earnings:'◆',rewards:'✧',management:'⚙'})[t]||'◆';}
  function navigation(){const tabs=[['dashboard','Command Center'],['leads','Leads'],['knowledge','Knowledge Vault'],['earnings','Earnings'],['rewards','Rewards']];if(manager())tabs.push(['management','Management']);return tabs.map(([id,title])=>`<button type="button" data-sh-tab="${id}" class="${(state.section===id||(state.section==='resource'&&id==='knowledge')||(state.section==='reward_detail'&&id==='rewards'))?'active':''}"><span>${styleIcon(id)}</span>${title}</button>`).join('');}
  function root(){return `<div class="sh-shell">
    <aside class="sh-sidebar"><div class="sh-brand"><img src="dynamic-tintz-mark.png" alt="Dynamic Tintz"><div><b>DYNAMIC TINTZ</b><small>SALES HQ</small></div></div><div class="sh-side-label">SALES OPERATIONS</div><nav class="sh-navigation">${navigation()}</nav><div class="sh-side-foot">SALES HQ · ${manager()?'MANAGEMENT':'REP WORKSPACE'}<small>Knowledge • Leads • Earnings</small></div></aside>
    <div class="sh-main"><header class="sh-top"><div><span class="sh-eyebrow">DYNAMIC TINTZ / SALES HQ</span><h2>${manager()?'Sales Operations Center':'My Sales Command Center'}</h2><p>${hello()}, ${esc(displayName(getProfile()).split(' ')[0])}. ${manager()?'Lead the team. Grow the culture.':'Your pipeline. Your progress. Your potential.'}</p></div><button type="button" class="sh-outline" data-sh-action="refresh">↻ Refresh</button></header>
      <div class="sh-mobile-tabs">${navigation()}</div>
      <div id="shMessage" class="sh-alert" role="status" aria-live="polite"></div>
      <div id="shContent">${section()}</div>
    </div></div>`}
  function rate(o,plan){return Number(o.commission_rate??(o.job_type==='commercial'?plan?.commercial_rate:plan?.small_rate)??10)}
  function repId(){return manager()?(state.repFilter||rows('team')[0]?.id||user()):user()}
  function metrics(rid){
    const plan=rows('plans').find(p=>p.rep_id===rid)||{small_rate:10,commercial_rate:10,monthly_target:7500,base_status:'commission',weekly_base:0};
    const opportunities=rows('opportunities').filter(o=>o.rep_id===rid);
    const sum=(s,weighted=false)=>opportunities.filter(o=>o.stage===s).reduce((v,o)=>v+Number(o.estimated_revenue||0)*rate(o,plan)/100*(weighted?Number(o.probability||0)/100:1),0);
    return {plan,opportunities,potential:sum('pipeline',true),pending:sum('pending'),earned:sum('earned'),paid:sum('paid'),leadCount:rows('hot').filter(l=>l.claimed_by===rid).length,prospectCount:rows('prospects').filter(p=>p.rep_id===rid&&p.stage!=='lost').length,followups:rows('prospects').filter(p=>p.rep_id===rid&&p.follow_up_at&&new Date(p.follow_up_at)<=new Date()&&p.stage!=='lost').length};
  }
  function tile(label,value,desc,icon='◈'){return `<div class="sh-stat"><span class="sh-stat-icon">${icon}</span><small>${esc(label)}</small><strong>${esc(value)}</strong><em>${esc(desc)}</em></div>`}
  function progress(n,d){let pct=d>0?Math.min(100,Math.max(0,100*n/d)):0;return `<div class="sh-progress"><span style="width:${pct.toFixed(1)}%"></span></div>`}
  // Sales HQ home uses actual Sales HQ records only. It never invents revenue or rep performance.
  function dashboard(){
    const rid=repId(),m=metrics(rid),ownOpp=m.opportunities;
    const publicContent=rows('content').filter(c=>manager()||c.published);
    const objections=publicContent.filter(c=>c.kind==='objection').slice(0,5);
    const scripts=publicContent.filter(c=>c.kind==='script').slice(0,6);
    const lessonCount=publicContent.filter(c=>['academy','product','playbook'].includes(c.kind)).length;
    const appts=rows('activities').filter(a=>a.rep_id===rid&&a.activity_type==='appointment').length;
    const confirmed=ownOpp.filter(o=>['earned','paid'].includes(o.stage));
    const done=confirmed.length, all=ownOpp.filter(o=>o.stage!=='lost').length;
    const closeRate=all?Math.round(100*done/all):0;
    const year=new Date().getFullYear(), month=new Date().getMonth();
    const monthOpp=ownOpp.filter(o=>{const d=new Date(o.created_at);return d.getFullYear()===year&&d.getMonth()===month;});
    const actualSales=monthOpp.filter(o=>['pending','earned','paid'].includes(o.stage)).reduce((a,o)=>a+Number(o.estimated_revenue||0),0);
    const goal=Number(m.plan.monthly_target||0);
    const weekly=[0,0,0,0];
    for(const o of monthOpp){const w=Math.min(3,Math.floor((new Date(o.created_at).getDate()-1)/7));const weighted=o.stage==='pipeline'?Number(o.probability||0)/100:o.stage==='lost'?0:1;weekly[w]+=Number(o.estimated_revenue||0)*Number(o.commission_rate||0)/100*weighted;}
    const maxBar=Math.max(1,...weekly);
    const leaderboard=rows('leaderboard').slice(0,5);
    const monthlyConfirmed=monthOpp.filter(o=>['earned','paid'].includes(o.stage)).reduce((v,o)=>v+Number(o.estimated_revenue||0)*Number(o.commission_rate||0)/100,0);
    const trip=rows('rewards').find(r=>/cancun/i.test(r.title||''));
    const training=[['◈','Foundation','academy'],['◉','Lead Handling','playbook'],['▤','Film Knowledge','product'],['⬡','Rebuttals','objection'],['✧','Sales Scripts','script'],['↗','Closing & Follow-Up','academy']];
    const resourceRow=(c)=>`<button class="sh-resource-line" type="button" data-sh-resource="${esc(c.id)}"><span>${esc(c.title)}</span><small>${esc(c.category||c.kind)}</small><b aria-hidden="true">›</b></button>`;
    return `${manager()?`<div class="sh-rep-switch"><label for="shPreviewRep">Viewing sales rep</label><select id="shPreviewRep"><option value="${esc(user())}" ${rid===user()?'selected':''}>Team overview / no rep</option>${rows('team').map(t=>`<option value="${esc(t.id)}" ${t.id===rid?'selected':''}>${esc(displayName(t))}</option>`).join('')}</select></div>`:''}
      <div class="sh-grid sh-kpis sh-home-metrics">
        ${tile('Projected Commission',money(m.potential),'Probability-weighted pipeline','↗')}
        ${tile('Recorded Appointments',num(appts),'Sales activity log','▣')}
        ${tile('Opportunity Close Rate',closeRate+'%','Confirmed / active opportunities','◎')}
        ${tile('My Hot Leads',num(m.leadCount),'Assigned to this rep','♙')}
      </div>
      <div class="sh-grid sh-home-top">
        <section class="sh-panel sh-training"><div class="sh-panel-head"><div><h3>Training Modules</h3><p>Learn the products, build confidence, close professionally.</p></div><span class="sh-label">${lessonCount} GUIDES</span></div>
          <div class="sh-path">${training.map(([icon,name,kind],i)=>`<button class="sh-path-card" type="button" data-sh-open-kind="${kind}"><span class="sh-path-number">0${i+1}</span><span class="sh-path-icon">${icon}</span><b>${name}</b></button>`).join('')}</div>
          <button type="button" class="sh-link" data-sh-open-kind="all">Browse all written training →</button></section>
        <section class="sh-panel sh-vault"><div class="sh-panel-head"><div><h3>Objection Handling / Rebuttals</h3><p>Practical, approved ways to handle customer concerns.</p></div></div><div class="sh-resource-lines">${objections.map(resourceRow).join('')||'<p>No published rebuttals yet. Load the Sales HQ starter library in Supabase.</p>'}</div><button class="sh-link" data-sh-open-kind="objection">All rebuttals →</button></section>
        <section class="sh-panel sh-vault"><div class="sh-panel-head"><div><h3>Script Library</h3><p>Approved wording for calls, outreach and follow-ups.</p></div></div><div class="sh-resource-lines">${scripts.map(resourceRow).join('')||'<p>No published scripts yet. Load the Sales HQ starter library in Supabase.</p>'}</div><button class="sh-link" data-sh-open-kind="script">Full script library →</button></section>
      </div>
      <div class="sh-grid sh-home-middle">
        <section class="sh-panel sh-forecast"><div class="sh-panel-head"><div><h3>Commission Snapshot</h3><p>Current pipeline projections and confirmed commissions.</p></div><span class="sh-label">LIVE DATA</span></div>
          <div class="sh-forecast-body"><div class="sh-forecast-values"><small>Potential, weighted</small><strong>${money(m.potential)}</strong><small>Confirmed earned (all time)</small><b>${money(m.earned)}</b><small>Confirmed this month</small><b>${money(monthlyConfirmed)}</b></div>
          <div class="sh-forecast-bars" aria-label="Commission opportunities entered this month by week">${weekly.map((v,i)=>`<div class="sh-bar-col"><div class="sh-bar-track"><span style="height:${Math.max(v?7:2,Math.round(v/maxBar*100))}%"></span></div><small>Week ${i+1}</small></div>`).join('')}</div>
          <div class="sh-forecast-goal"><small>Monthly sales target</small><strong>${money(goal)}</strong>${progress(actualSales,goal)}<b>${goal?Math.min(100,Math.round(actualSales/goal*100))+'% of goal':'Not configured'}</b><small>${money(Math.max(0,goal-actualSales))} remaining</small></div></div>
          <button type="button" class="sh-link" data-sh-tab="earnings">Open earnings and pipeline →</button></section>
        <section class="sh-panel sh-board"><div class="sh-panel-head"><div><h3>Leaderboard · Confirmed Sales</h3><p>Manager-confirmed opportunity results, not hypothetical income.</p></div></div><div class="sh-board-rows">${leaderboard.length?leaderboard.map((r,i)=>`<div class="sh-board-row"><span class="sh-rank">${i+1}</span><b>${esc(r.display_name||'Sales rep')}</b><small>${num(r.completed_deals||0)} deals</small><strong>${money(r.closed_revenue)}</strong></div>`).join(''):'<p>Leaderboard activates after the included SQL upgrade. Until then, personal earnings remain available.</p>'}</div></section>
      </div>
      <div class="sh-grid sh-home-bottom">
        <section class="sh-panel sh-goal-panel"><div class="sh-panel-head"><div><h3>Goals & Daily Focus</h3><p>Turn the next action into your next opportunity.</p></div></div>
          <button type="button" class="sh-goal-row" data-sh-tab="leads"><span class="sh-goal-check">✓</span><span>Review ${num(m.followups)} overdue prospect follow-up${m.followups===1?'':'s'}</span><b>›</b></button>
          <button type="button" class="sh-goal-row" data-sh-tab="leads"><span class="sh-goal-check">↗</span><span>Work ${num(m.leadCount)} assigned hot lead${m.leadCount===1?'':'s'}</span><b>›</b></button>
          <button type="button" class="sh-goal-row" data-sh-tab="earnings"><span class="sh-goal-check">◎</span><span>${num(m.opportunities.filter(o=>o.stage==='pipeline').length)} open opportunity${m.opportunities.filter(o=>o.stage==='pipeline').length===1?'':'ies'} to progress</span><b>›</b></button>
          <button type="button" class="sh-link" data-sh-open-kind="playbook">Open the sales playbook →</button></section>
        <section class="sh-panel sh-rewards-home"><div class="sh-panel-head"><div><h3>Motivation & Rewards</h3><p>Consistent performance builds real opportunities.</p></div></div>
          <div class="sh-reward-tiles"><button type="button" data-sh-tab="rewards" class="sh-reward-mini"><span>♧</span><b>Paid Lunch Meetings</b><small>Team recognition</small></button><button type="button" data-sh-tab="rewards" class="sh-reward-mini"><span>✧</span><b>Performance Perks</b><small>Manager-announced rewards</small></button><button type="button" data-sh-reward="${esc(trip?.id||'cancun')}" class="sh-reward-mini sh-cancun-mini"><span>✈</span><b>Cancun Experience</b><small>See the team goal</small></button></div>
          <p class="sh-microcopy">Rewards are subject to published terms and management approval, not automatically earned by a dashboard metric.</p></section>
      </div>
      <p class="sh-disclaimer">Projected commissions are not earned wages. Sales HQ records do not change existing Dynamic Tintz customer records, Square invoices, or your primary Reports dashboard.</p>`;
  }
  function leads(){const hot=rows('hot'),mine=hot.filter(h=>h.claimed_by===user()),available=hot.filter(h=>!h.claimed_by),cold=rows('prospects').filter(p=>manager()||p.rep_id===user());
    const hotcard=(l,canClaim)=>`<article class="sh-lead"><div><div class="sh-lead-title">${esc(((l.first_name||'')+' '+(l.last_name||'')).trim()||'New opportunity')}</div><small>${esc(l.service_requested||'Window Film')} · ${esc(l.city||'DFW')} · ${esc(l.status||'new')}</small></div><div class="sh-actions">${l.phone?`<a class="sh-outline" href="tel:${esc(safePhone(l.phone))}">Call</a>`:''}${canClaim?`<button class="sh-solid" data-sh-claim="${esc(l.lead_id)}">Claim Lead</button>`:`<span class="sh-label good">Claimed</span>`}</div></article>`;
    return `<div class="sh-grid sh-kpis">${tile('Available Hot Leads',available.length,'Approved by management','◉')}${tile('My Hot Leads',mine.length,'Claimed to your workspace','↗')}${tile('Cold Prospects',cold.filter(x=>x.stage!=='lost').length,'Manually entered','◇')}${tile('Follow-up Tasks',cold.filter(x=>x.follow_up_at&&new Date(x.follow_up_at)<new Date()).length,'Cold outreach','◷')}</div>
    <div class="sh-grid sh-two"><section class="sh-panel"><div class="sh-panel-head"><h3>Available Hot Leads</h3><span class="sh-label">MANAGER RELEASED</span></div><p>New inbound leads appear here only after management releases them. Claiming a lead cannot take it away from another rep.</p><div class="sh-stack">${available.map(l=>hotcard(l,!manager())).join('')||'<p>No unclaimed leads are currently available.</p>'}</div></section>
    <section class="sh-panel"><div class="sh-panel-head"><h3>My Hot Leads</h3><span class="sh-label">OWNED</span></div><div class="sh-stack">${(manager()?hot.filter(l=>l.claimed_by):mine).map(l=>hotcard(l,false)).join('')||'<p>No claimed leads yet.</p>'}</div></section></div>
    <div class="sh-grid sh-two"><section class="sh-panel"><h3>Add Cold Prospect</h3><p>Build your own pipeline without changing the main Dynamic Tintz lead database.</p><form id="shProspectForm" class="sh-form"><label>Contact name<input name="contact_name" required maxlength="120" placeholder="Contact name"></label><label>Business (optional)<input name="business_name" maxlength="120" placeholder="Company or property"></label><div class="sh-form-row"><label>Phone<input name="phone" placeholder="Phone"></label><label>Email<input name="email" type="email" placeholder="Email"></label></div><div class="sh-form-row"><label>City<input name="city" placeholder="City"></label><label>Next follow-up<input name="follow_up_at" type="datetime-local"></label></div><label>Notes<textarea name="notes" rows="2" placeholder="What problem can we help them solve?"></textarea></label><button class="sh-solid" type="submit">+ Add Prospect</button></form></section>
    <section class="sh-panel"><div class="sh-panel-head"><h3>Cold Prospect List</h3><span class="sh-label">${cold.length} RECORDS</span></div><div class="sh-stack">${cold.slice(0,100).map(p=>`<article class="sh-lead"><div><b>${esc(p.contact_name||p.business_name||'Prospect')}</b><small>${esc(p.city||'')} · ${esc(p.stage||'prospecting')} · Next: ${esc(date(p.follow_up_at))}</small></div><div class="sh-actions">${p.phone?`<a class="sh-outline" href="tel:${esc(safePhone(p.phone))}">Call</a>`:''}<select class="sh-stage-picker" data-sh-prospect-stage="${esc(p.id)}" aria-label="Update prospect stage">${['prospecting','contacted','interested','quote_requested','lost'].map(t=>`<option value="${t}" ${p.stage===t?'selected':''}>${t.replaceAll('_',' ')}</option>`).join('')}</select></div></article>`).join('')||'<p>No cold prospects entered yet.</p>'}</div></section></div>
    <section class="sh-panel"><h3>Log a Sales Activity</h3><p>Activities are stored in Sales HQ without changing customer status or invoice records in the existing OS.</p><form id="shActivityForm" class="sh-form"><label>Lead or prospect<select name="target" required><option value="">Choose your contact</option>${mine.map(l=>`<option value="hot:${esc(l.lead_id)}">Hot: ${esc((l.first_name||'')+' '+(l.last_name||''))}</option>`).join('')}${rows('prospects').filter(p=>p.rep_id===user()).map(p=>`<option value="cold:${esc(p.id)}">Cold: ${esc(p.contact_name||p.business_name)}</option>`).join('')}</select></label><div class="sh-form-row"><label>Activity<select name="activity_type"><option value="call">Called</option><option value="text">Text sent</option><option value="email">Email sent</option><option value="follow_up">Follow-up</option><option value="appointment">Appointment conversation</option><option value="note">Other note</option></select></label><label>Next follow-up<input name="follow_up_at" type="datetime-local"></label></div><label>Notes<textarea name="notes" required rows="2"></textarea></label><button type="submit" class="sh-solid">Save Activity</button></form></section>`;
  }
  function knowledge(){
    const all=rows('content').filter(c=>manager()||c.published),needle=state.search.toLowerCase().trim(),kind=state.kind||'all';
    const found=all.filter(c=>(kind==='all'||c.kind===kind)&&(!needle||`${c.title} ${c.summary} ${c.category} ${c.body}`.toLowerCase().includes(needle)));
    const kinds=[['all','All Resources'],['academy','Training'],['objection','Rebuttals'],['script','Scripts'],['product','Products'],['playbook','Sales Playbook'],['resource','Documents']];
    return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="dashboard">← Back to Sales HQ</button><span>Sales Resources / ${esc(kinds.find(x=>x[0]===kind)?.[1]||'Library')}</span></div>
      <section class="sh-panel sh-library"><div class="sh-panel-head"><div><h3>Training, Rebuttals & Resources</h3><p>Practical written sales training, official talking points and scripts. No videos required.</p></div><span class="sh-label">${all.length} PUBLISHED & MANAGER ITEMS</span></div>
        <div class="sh-search"><input id="shSearch" aria-label="Search knowledge library" value="${esc(state.search)}" placeholder="Search price objections, ceramic, HOA, follow-ups…" autocomplete="off"/></div>
        <div class="sh-chips">${kinds.map(([v,n])=>`<button type="button" data-sh-kind="${v}" class="${kind===v?'active':''}">${n} (${v==='all'?all.length:all.filter(c=>c.kind===v).length})</button>`).join('')}</div>
        <div id="shKnowledgeList" class="sh-knowledge-grid">${found.map(c=>`<article class="sh-resource"><span class="sh-eyebrow">${esc(c.category||c.kind)} · ${esc(c.kind)}</span><h4>${esc(c.title)}</h4><p>${esc(c.summary||'Approved team reference')}</p><button class="sh-outline" data-sh-resource="${esc(c.id)}">Read Resource →</button>${manager()&&!c.published?'<span class="sh-label">DRAFT</span>':''}</article>`).join('')||'<p>No results. Clear the search or choose another resource category.</p>'}</div>
        ${!all.length?'<p class="sh-microcopy">The original Sales HQ starter SQL contains 19 written resources. If you have not run it, see INSTALL-FIRST.md in the upgrade ZIP.</p>':''}
      </section>`;
  }
  function resourceDetail(){const c=rows('content').find(r=>r.id===state.resourceId&&(manager()||r.published));
    if(!c)return `<div class="sh-crumb"><button data-sh-back="knowledge" class="sh-outline">← Back to Resources</button></div><section class="sh-panel"><h3>Resource unavailable</h3><p>It may have been unpublished or removed.</p></section>`;
    return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="knowledge">← Back to Resources</button><button type="button" class="sh-outline" data-sh-back="dashboard">Sales HQ Home</button></div>
       <article class="sh-panel sh-reading"><span class="sh-eyebrow">${esc(c.kind)} · ${esc(c.category)}</span><h2>${esc(c.title)}</h2><p>${esc(c.summary)}</p><div class="sh-body-text">${esc(c.body)}</div><div class="sh-reading-actions"><button class="sh-solid" type="button" data-sh-copy="${esc(c.id)}">Copy Approved Text</button><button class="sh-outline" data-sh-back="knowledge">← Resource Library</button></div></article>`;
  }
  function earnings(){let m=metrics(repId());let opportunities=manager()?rows('opportunities'):m.opportunities;return `<div class="sh-grid sh-kpis">${tile('Potential',money(m.potential),'Expected pipeline estimate','↗')}${tile('Pending',money(m.pending),'Manager review needed','◷')}${tile('Earned',money(m.earned),'Manager-confirmed','✓')}${tile('Paid',money(m.paid),'Manager-recorded','◆')}</div>
  <div class="sh-grid sh-two"><section class="sh-panel"><h3>New Potential Opportunity</h3><p>Add a possible sale to your earnings pipeline. This does not create a customer quote or an invoice.</p><form id="shOpportunityForm" class="sh-form">${manager()?`<label>Sales representative<select name="rep_id" required>${rows('team').map(t=>`<option value="${esc(t.id)}">${esc(displayName(t))}</option>`).join('')}</select></label>`:''}<label>Opportunity name<input name="name" required maxlength="150" placeholder="Jones residence or office project"></label><div class="sh-form-row"><label>Project type<select name="job_type"><option value="small">Small / residential</option><option value="commercial">Commercial</option></select></label><label>Estimated project value ($)<input name="estimated_revenue" type="number" step="0.01" min="0" required placeholder="250"></label></div><label>Estimated likelihood<select name="probability"><option value="25">25% · Early</option><option value="50" selected>50% · In conversation</option><option value="75">75% · Strong interest</option><option value="90">90% · Nearly confirmed</option></select></label><label>Notes<textarea name="notes" rows="2"></textarea></label><button type="submit" class="sh-solid">Add to Potential Earnings</button></form></section>
  <section class="sh-panel"><div class="sh-panel-head"><h3>Earnings Simulator</h3><span class="sh-label">EXAMPLE ONLY</span></div><p>Adjust daily sales to understand potential commission. The percentage shown is your currently configured small-job rate or the default illustrative 10%.</p><div class="sh-form"><label>Small jobs per day <input id="shSimCount" type="range" min="0" max="20" value="10"/></label><label>Average small job ($)<input id="shSimValue" type="number" min="0" step="25" value="250"></label><label>Commission rate (%)<input id="shSimRate" type="number" min="0" max="100" step="0.5" value="${Number(m.plan.small_rate||10)}" readonly></label><div class="sh-sim-result"><small>Illustrative potential per day</small><strong id="shSimOutput">${money(10*250*Number(m.plan.small_rate||10)/100)}</strong><em>Not guaranteed or payroll verified</em></div></div></section></div>
  <section class="sh-panel"><div class="sh-panel-head"><h3>Opportunity Register</h3><span class="sh-label">${opportunities.length} ITEMS</span></div><div class="sh-table-wrap"><table class="sh-table"><thead><tr><th>Opportunity</th><th>Estimated Value</th><th>Rate</th><th>Status</th><th>Commission</th>${manager()?'<th>Manager Action</th>':''}</tr></thead><tbody>${opportunities.map(o=>`<tr><td><strong>${esc(o.name)}</strong><small>${esc(o.job_type)} · ${esc(date(o.created_at))}</small></td><td>${money(o.estimated_revenue)}</td><td>${num(o.commission_rate)}%</td><td><span class="sh-label ${o.stage==='earned'||o.stage==='paid'?'good':''}">${esc(o.stage)}</span></td><td>${money(Number(o.estimated_revenue)*Number(o.commission_rate)/100)}</td>${manager()?`<td><select data-sh-stage="${esc(o.id)}"><option value="pipeline" ${o.stage==='pipeline'?'selected':''}>Pipeline</option><option value="pending" ${o.stage==='pending'?'selected':''}>Pending</option><option value="earned" ${o.stage==='earned'?'selected':''}>Earned</option><option value="paid" ${o.stage==='paid'?'selected':''}>Paid</option><option value="lost" ${o.stage==='lost'?'selected':''}>Lost</option></select></td>`:''}</tr>`).join('')||`<tr><td colspan="6">No opportunities entered.</td></tr>`}</tbody></table></div><p>Manager-confirmed statuses do not send payments or change any Square invoices. Potential amounts are estimates only.</p></section>`}
  function rewards(){const rewards=rows('rewards').filter(r=>manager()||r.published),trip=rewards.find(r=>/cancun/i.test(r.title||''));return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="dashboard">← Back to Sales HQ</button></div>
    <div class="sh-cancun-feature"><div class="sh-cancun-copy"><span class="sh-eyebrow">YOUR NEXT TEAM EXPERIENCE</span><h2>Cancun Experience</h2><p>Picture the destination. Build the team. Earn rewards through consistent performance.</p><button type="button" class="sh-solid" data-sh-reward="${esc(trip?.id||'cancun')}">Explore Cancun Experience →</button></div></div>
    <section class="sh-panel"><div class="sh-panel-head"><div><h3>Team Incentives & Recognition</h3><p>Published announcements, performance incentives and upcoming meetings.</p></div></div><div class="sh-reward-cards">${rewards.map(r=>`<button type="button" class="sh-reward-entry" data-sh-reward="${esc(r.id)}"><span class="sh-eyebrow">${esc(r.reward_type)}</span><h3>${esc(r.title)}</h3><p>${esc(r.description||'More information from management coming soon.')}</p>${Number(r.target)>0?`${progress(Number(r.progress),Number(r.target))}<small>${money(r.progress)} of ${money(r.target)}</small>`:'<small>Eligibility details set by management</small>'}<span class="sh-reward-open">Read details ›</span></button>`).join('')||'<p>No rewards have been published yet. Management can add them in Sales HQ → Management.</p>'}</div></section>
    <p class="sh-disclaimer">Trips, bonuses, lunches and base pay depend on published eligibility terms and manager approval. Sales HQ does not guarantee a reward or process payroll.</p>`}
  function rewardDetail(){const r=rows('rewards').find(r=>r.id===state.rewardId&&(manager()||r.published));const isCancun=(state.rewardId==='cancun'||/cancun/i.test(r?.title||''));
    const title=r?.title||(isCancun?'Cancun Experience':'Team Reward');
    return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="rewards">← Back to Rewards</button><button type="button" class="sh-outline" data-sh-back="dashboard">Sales HQ Home</button></div>
      ${isCancun?`<section class="sh-cancun-hero" aria-label="Cancun Experience destination photograph"><div class="sh-cancun-hero-text"><span class="sh-eyebrow">TEAM PERFORMANCE • BIG EXPERIENCES</span><h2>Cancun Experience</h2><p>Put in the work. Build something great together.</p></div></section>`:''}
      <div class="sh-grid sh-two"><section class="sh-panel"><div class="sh-panel-head"><h3>${esc(title)}</h3><span class="sh-label">${esc(r?.reward_type||'TEAM EXPERIENCE')}</span></div><p>${esc(r?.description||'A future team incentive that management will define and approve. No trip eligibility requirements have been published yet.')}</p>
        ${r&&Number(r.target)>0?`<div class="sh-progress-label">Official team progress: ${money(r.progress)} / ${money(r.target)}</div>${progress(Number(r.progress),Number(r.target))}`:`<div class="sh-reward-notice"><b>Qualification details pending</b><p>Management will publish the official sales milestones, qualifying period, award coverage, guest policy and approval terms before the reward can be earned.</p></div>`}
        ${r?.event_date?`<p>Announced date: ${esc(date(r.event_date))}</p>`:''}</section>
        <section class="sh-panel"><h3>Keep Your Momentum</h3><div class="sh-incentive-ladder"><div><span>01</span><b>Stay consistent</b><small>Document activity and follow through on customer commitments.</small></div><div><span>02</span><b>Close quality work</b><small>Build a healthy pipeline of real, correctly quoted opportunities.</small></div><div><span>03</span><b>Lift the team</b><small>Help your teammates improve and deliver a great customer experience.</small></div><div><span>04</span><b>Earn recognition</b><small>Qualify under management's written award terms when published.</small></div></div></section></div>
        <div class="sh-grid sh-two"><section class="sh-panel"><h3>Why We Celebrate</h3><p>Great performance is more than a single big sale. It's consistency, accountability, shared standards, and teamwork. Dynamic Tintz wants meaningful rewards to recognize that effort.</p><button type="button" class="sh-link" data-sh-tab="earnings">Check your commission progress →</button></section><section class="sh-panel sh-motivation"><h3>Eyes on the Goal</h3><blockquote>Build the pipeline. Help the team. Create opportunities worth celebrating.</blockquote><button type="button" class="sh-link" data-sh-back="dashboard">← Return to Sales HQ</button></section></div>
      <p class="sh-disclaimer">This page is a motivational preview of a potential reward, not an offer of travel or an agreement to pay expenses. Only management-published eligibility, dates, and coverage terms apply.</p>`;
  }
  function management(){if(!manager())return '<section class="sh-panel">Access restricted.</section>';
    const team=rows('team'),pool=rows('pool'),candidates=rows('leadChoices').filter(l=>['new','contacted','follow_up','followup','attempted','no_answer','no_response','estimate_requested','estimate_scheduled'].includes(String(l.status||'').toLowerCase())&&!pool.some(p=>p.lead_id===l.id&&p.enabled));
    let opts=(list,selected='')=>list.map(x=>`<option value="${esc(x.id)}" ${x.id===selected?'selected':''}>${esc(displayName(x))}</option>`).join('');
    return `<div class="sh-grid sh-two"><section class="sh-panel"><h3>Sales Representatives & Compensation</h3><p>Accounts are created under Account → Employees. Choose the Sales role. Rates, qualification and base pay are controlled by management.</p><form id="shPlanForm" class="sh-form"><label>Sales rep<select name="rep_id" id="shPlanRep">${opts(team,team[0]?.id)}</select></label><div class="sh-form-row"><label>Small-job commission (%)<input name="small_rate" type="number" min="0" max="100" step="0.5" value="10"></label><label>Commercial commission (%)<input name="commercial_rate" type="number" min="0" max="100" step="0.5" value="10"></label></div><div class="sh-form-row"><label>Monthly sales target ($)<input name="monthly_target" type="number" min="0" step="100" value="7500"></label><label>Weekly base ($)<input name="weekly_base" type="number" min="0" step="25" value="0"></label></div><label>Base status<select name="base_status"><option value="commission">Commission only</option><option value="eligible">Eligible pending approval</option><option value="active">Base active</option><option value="paused">Base paused (prospective)</option></select></label><button class="sh-solid" type="submit" ${team.length?'':'disabled'}>Save Compensation Plan</button></form><hr class="sh-line"><h4>Monthly Qualification Review</h4><form id="shReviewForm" class="sh-form"><label>Review month<input name="review_month" type="month" value="${new Date().toISOString().slice(0,7)}" required></label><label>Decision<select name="qualified"><option value="true">Qualified</option><option value="false">Did not qualify</option></select></label><button class="sh-outline" ${team.length?'':'disabled'}>Record Review for Selected Rep</button></form><p>Two consecutive qualifying months inform eligibility; turning on base pay always requires a separate management decision.</p></section>
    <section class="sh-panel"><h3>Release Hot Leads</h3><p>Only leads you explicitly publish appear in reps' pool. The existing Leads page stays untouched.</p><form id="shReleaseForm" class="sh-form"><label>Inbound lead<select name="lead_id" required><option value="">Select an eligible lead</option>${candidates.map(l=>`<option value="${esc(l.id)}">${esc(((l.first_name||'')+' '+(l.last_name||'')).trim()||l.id)} · ${esc(l.source||'')} · ${esc(l.status)}</option>`).join('')}</select></label><button type="submit" class="sh-solid">Release Lead to Sales HQ</button></form><hr class="sh-line"><h4>Lead Pool</h4><div class="sh-stack">${pool.filter(p=>p.enabled).map(p=>{let l=rows('hot').find(h=>h.lead_id===p.lead_id);return `<div class="sh-list-row"><div><b>${esc(l?((l.first_name||'')+' '+(l.last_name||'')).trim():p.lead_id)}</b><small>${p.claimed_by?'Claimed':'Available'}</small></div><button class="sh-outline" data-sh-disable="${esc(p.lead_id)}">Remove</button></div>`}).join('')||'<p>Pool is empty.</p>'}</div></section></div>
    <div class="sh-grid sh-two"><section class="sh-panel"><h3>Manage Knowledge Library</h3><p>Create and publish written lessons, scripts, objection responses and resources. No videos.</p><form id="shContentForm" class="sh-form"><label>Existing resource (optional)<select name="id"><option value="">New resource</option>${rows('content').map(c=>`<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('')}</select></label><div class="sh-form-row"><label>Type<select name="kind"><option value="academy">Academy</option><option value="objection">Objection</option><option value="script">Script</option><option value="product">Product</option><option value="playbook">Playbook</option><option value="resource">Resource</option></select></label><label>Category<input name="category" value="General"></label></div><label>Title<input name="title" required></label><label>Short description<input name="summary"></label><label>Knowledge / approved script<textarea name="body" rows="5" required></textarea></label><label class="sh-check"><input name="published" type="checkbox" checked> Publish for sales reps</label><button type="submit" class="sh-solid">Save Resource</button></form></section>
    <section class="sh-panel"><h3>Team Rewards & Meetings</h3><p>Publish clear, attainable goals and rewards. Trips and bonuses must be separately authorized.</p><form id="shRewardForm" class="sh-form"><label>Existing reward (optional)<select name="id"><option value="">New reward</option>${rows('rewards').map(r=>`<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('')}</select></label><label>Reward name<input name="title" required placeholder="Team lunch or Cancun goal"></label><label>Type<select name="reward_type"><option value="team">Team challenge</option><option value="individual">Individual recognition</option><option value="meeting">Paid team meeting</option><option value="recognition">Recognition</option></select></label><label>Description / eligibility<textarea name="description" rows="3" required></textarea></label><div class="sh-form-row"><label>Team goal ($, optional)<input name="target" type="number" min="0" step="100" value="0"></label><label>Current progress ($)<input name="progress" type="number" min="0" step="100" value="0"></label></div><label>Date (optional)<input name="event_date" type="date"></label><label class="sh-check"><input name="published" type="checkbox" checked> Publish for reps</label><button type="submit" class="sh-solid">Publish Reward</button></form></section></div>
    <div class="sh-panel"><h3>Admin Note</h3><p>The manager confirms opportunities in the Earnings tab. This module does not automatically alter existing lead statuses, send invoices, calculate payroll, or grant employment benefits. Keep compensation terms and 1099 classification reviewed outside the application.</p></div>`}
  function section(){return ({dashboard,leads,knowledge,resource:resourceDetail,earnings,rewards,reward_detail:rewardDetail,management})[state.section]?.()||dashboard()}
  function refreshSection(){if(!el())return;const box=$('shContent');if(!box)return;box.innerHTML=section();el().querySelectorAll('[data-sh-tab]').forEach(b=>b.classList.toggle('active',b.dataset.shTab===state.section||(state.section==='resource'&&b.dataset.shTab==='knowledge')||(state.section==='reward_detail'&&b.dataset.shTab==='rewards')));}
  async function load(){
    if(!el())return;
    state.loading=true;
    if(!state.initialized){el().innerHTML=root();el().addEventListener('click',click);el().addEventListener('submit',submit);el().addEventListener('change',change);el().addEventListener('input',input);state.initialized=true;}
    const msg=$('shMessage');msg.textContent='Loading Sales HQ…';
    const okay=await fetchAll();state.loading=false;
    if(okay)msg.textContent='';
    refreshSection();
  }
  async function guarded(promise,success){try{const{error}=await promise;if(error)throw error;notify(success);await load()}catch(e){showError(e)}}
  function showError(e){console.error('Sales HQ:',e);const m=$('shMessage');if(m)m.textContent='Sales HQ: '+(e?.message||String(e));notify('Could not save Sales HQ change. See message at top.');}
  function click(event){const b=event.target.closest('button');if(!b)return;
    if(b.dataset.shTab){if(b.dataset.shTab==='management'&&!manager())return;state.section=b.dataset.shTab;state.resourceId=null;state.rewardId=null;refreshSection();return;}
    if(b.dataset.shBack){state.section=b.dataset.shBack;refreshSection();return;}
    if(b.dataset.shOpenKind){state.kind=b.dataset.shOpenKind;state.search='';state.section='knowledge';refreshSection();return;}
    if(b.dataset.shReward){state.rewardId=b.dataset.shReward;state.section='reward_detail';refreshSection();return;}
    if(b.dataset.shKind){state.kind=b.dataset.shKind;refreshSection();return;}
    if(b.dataset.shAction==='refresh'){load();return;}
    if(b.dataset.shClaim){const id=b.dataset.shClaim;b.disabled=true;sb.rpc('sales_hq_claim_hot_lead',{p_lead_id:id}).then(async r=>{if(r.error)throw r.error;if(!r.data)throw new Error('Lead is already claimed or no longer eligible.');notify('Hot lead claimed.');await load()}).catch(showError);return;}
    if(b.dataset.shResource){const c=rows('content').find(c=>c.id===b.dataset.shResource);if(!c)return;state.resourceId=c.id;state.section='resource';refreshSection();return;}
    if(b.hasAttribute('data-sh-close-resource')){state.section='knowledge';refreshSection();return;}
    if(b.dataset.shCopy){const c=rows('content').find(c=>c.id===b.dataset.shCopy);if(c)navigator.clipboard?.writeText(c.body).then(()=>notify('Copied text.')).catch(()=>notify('Copy unavailable on this device.'));return;}
    if(b.dataset.shDisable&&manager()){if(!window.confirm('Remove this hot lead from the Sales HQ pool? The original lead will not be deleted.'))return;guarded(sb.from('sales_hq_hot_pool').update({enabled:false}).eq('lead_id',b.dataset.shDisable),'Removed from Sales HQ pool.');return;}
  }
  async function submit(e){if(!e.target.id?.startsWith('sh'))return;e.preventDefault();const form=e.target,id=form.id;const data=Object.fromEntries(new FormData(form).entries());
    const trim=x=>String(x??'').trim();const ts=x=>x?new Date(x).toISOString():null;
    if(id==='shProspectForm'){
      if(!trim(data.contact_name)&&!trim(data.business_name))return notify('Enter a contact name or company name.');
      await guarded(sb.from('sales_hq_prospects').insert({rep_id:user(),contact_name:trim(data.contact_name),business_name:trim(data.business_name),phone:trim(data.phone),email:trim(data.email),city:trim(data.city),notes:trim(data.notes),follow_up_at:ts(data.follow_up_at)}),'Cold prospect added.');return;
    }
    if(id==='shActivityForm'){
      let [kind,target]=trim(data.target).split(':');if(!target)return notify('Select a lead or prospect.');
      await guarded(sb.from('sales_hq_activities').insert({rep_id:user(),hot_lead_id:kind==='hot'?target:null,prospect_id:kind==='cold'?target:null,activity_type:data.activity_type,notes:trim(data.notes),follow_up_at:ts(data.follow_up_at)}),'Activity saved.');return;
    }
    if(id==='shOpportunityForm'){
      let value=Number(data.estimated_revenue),prob=Number(data.probability),type=data.job_type;
      if(!Number.isFinite(value)||value<0)return notify('Enter a valid projected value.');
      let targetRep=manager()?(data.rep_id||user()):user(),plan=metrics(targetRep).plan,commission_rate=Number(type==='commercial'?plan.commercial_rate:plan.small_rate)||10;
      await guarded(sb.from('sales_hq_opportunities').insert({rep_id:targetRep,name:trim(data.name),estimated_revenue:value,job_type:type,probability:prob,commission_rate,notes:trim(data.notes),stage:'pipeline'}),'Opportunity added to your pipeline.');return;
    }
    if(!manager())return notify('Manager access required.');
    if(id==='shPlanForm'){
      if(!data.rep_id)return notify('Choose a sales representative.');
      const values={rep_id:data.rep_id,small_rate:Number(data.small_rate),commercial_rate:Number(data.commercial_rate),monthly_target:Number(data.monthly_target),weekly_base:Number(data.weekly_base),base_status:data.base_status,updated_at:new Date().toISOString()};
      await guarded(sb.from('sales_hq_plans').upsert(values,{onConflict:'rep_id'}),'Compensation plan saved.');return;
    }
    if(id==='shReviewForm'){
      const idRep=$('shPlanRep')?.value;if(!idRep)return notify('Select rep first.');
      await guarded(sb.from('sales_hq_monthly_reviews').upsert({rep_id:idRep,review_month:data.review_month+'-01',qualified:data.qualified==='true',reviewed_by:user(),reviewed_at:new Date().toISOString()},{onConflict:'rep_id,review_month'}),'Qualification review saved.');return;
    }
    if(id==='shReleaseForm'){
      if(!data.lead_id)return notify('Choose a lead.');
      await guarded(sb.from('sales_hq_hot_pool').upsert({lead_id:data.lead_id,enabled:true,claimed_by:null,claimed_at:null},{onConflict:'lead_id'}),'Lead added to Sales HQ pool.');return;
    }
    if(id==='shContentForm'){
      const p={kind:data.kind,category:trim(data.category)||'General',title:trim(data.title),summary:trim(data.summary),body:trim(data.body),published:form.elements.published.checked,updated_at:new Date().toISOString()};
      if(data.id){await guarded(sb.from('sales_hq_content').update(p).eq('id',data.id),'Resource updated.');}
      else{p.slug='team-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);await guarded(sb.from('sales_hq_content').insert(p),'Resource created.');}
      return;
    }
    if(id==='shRewardForm'){
      const payload={title:trim(data.title),description:trim(data.description),reward_type:data.reward_type,target:Number(data.target||0),progress:Number(data.progress||0),event_date:data.event_date?data.event_date+'T12:00:00Z':null,published:form.elements.published.checked};
      if(data.id)await guarded(sb.from('sales_hq_rewards').update(payload).eq('id',data.id),'Reward updated.');
      else await guarded(sb.from('sales_hq_rewards').insert(payload),'Team reward created.');
      return;
    }
  }
  function change(event){const field=event.target;
    if(field.id==='shPreviewRep'&&manager()){state.repFilter=field.value;refreshSection();return;}
    if(field.dataset.shProspectStage){guarded(sb.from('sales_hq_prospects').update({stage:field.value,updated_at:new Date().toISOString()}).eq('id',field.dataset.shProspectStage),'Prospect updated.');return;}
    if(field.dataset.shStage&&manager()){
      if(!window.confirm(`Change opportunity status to ${field.value}? Only confirm earned or paid with the appropriate documentation.`)){refreshSection();return;}
      guarded(sb.from('sales_hq_opportunities').update({stage:field.value,updated_at:new Date().toISOString()}).eq('id',field.dataset.shStage),'Opportunity status updated.');return;
    }
    if(field.id==='shPlanRep'&&manager()){
      const plan=rows('plans').find(p=>p.rep_id===field.value),form=$('shPlanForm');if(!form)return;
      for(let key of ['small_rate','commercial_rate','monthly_target','weekly_base','base_status']){
        if(form.elements[key])form.elements[key].value=plan?.[key]??({small_rate:10,commercial_rate:10,monthly_target:7500,weekly_base:0,base_status:'commission'})[key];
      }
    }
    if(field.closest('#shRewardForm')&&field.name==='id'&&manager()){
      const r=rows('rewards').find(x=>x.id===field.value),f=$('shRewardForm');if(!f)return;
      for(let k of ['title','description','reward_type','target','progress'])if(f.elements[k])f.elements[k].value=r?.[k]??({reward_type:'team',target:0,progress:0})[k]??'';
      f.elements.event_date.value=r?.event_date?.slice(0,10)||'';f.elements.published.checked=r?r.published:true;return;
    }
    if(field.closest('#shContentForm')&&field.name==='id'&&manager()){
      const c=rows('content').find(x=>x.id===field.value),f=$('shContentForm');if(!f)return;
      for(let k of ['kind','category','title','summary','body'])if(f.elements[k])f.elements[k].value=c?.[k]||({kind:'academy',category:'General'})[k]||'';
      f.elements.published.checked=c?c.published:true;
    }
  }
  function input(event){const e=event.target;if(e.id==='shSearch'){state.search=e.value;const list=$('shKnowledgeList');if(list){const keep=state.search;const tmp=knowledge();const doc=new DOMParser().parseFromString(tmp,'text/html');list.innerHTML=doc.querySelector('#shKnowledgeList')?.innerHTML||'';state.search=keep;}return;}
    if(['shSimCount','shSimValue'].includes(e.id)){const count=Number($('shSimCount')?.value||0),v=Number($('shSimValue')?.value||0),r=Number($('shSimRate')?.value||0);if($('shSimOutput'))$('shSimOutput').textContent=money(count*v*r/100);}
  }
  function setSection(section){if(section==='management'&&!manager())return;state.section=section;state.resourceId=null;state.rewardId=null;refreshSection()}
  return {load,setSection};
}
