/* Dynamic Tintz OS Sales HQ v7.25.0 — secured sales operations module.
   Uses ONLY sales_hq_* tables, public.profiles owner read, and read-only lead picks for managers.
   No writes to existing leads, quotes, jobs, Square, inventory, or Reports.
*/
export function initSalesHQ({sb,notify,getUser,getProfile}){
  const state={section:'dashboard',search:'',kind:'all',resourceId:null,resourceBack:'knowledge',rewardId:null,backSection:'dashboard',data:{},loading:false,initialized:false,film:'45',quizSlug:null,quizData:null,quizResult:null,quizLoading:false,eliteInstalled:true,previewRepId:'',repFilter:'',operationsInstalled:true,lastNudgeDate:'',lastHotIds:null,lastPollAt:0,lastLoadError:''};
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>Number(n||0).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
  const num=n=>Number(n||0).toLocaleString('en-US');
  const date=v=>v?new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—';
  const actualManager=()=>['owner','manager'].includes(getProfile()?.role);
  const owner=()=>getProfile()?.role==='owner';
  // Preview changes presentation only; the authenticated identity and server RLS never change.
  const manager=()=>actualManager()&&!state.previewRepId;
  const preview=()=>Boolean(state.previewRepId)&&owner();
  const user=()=>getUser()?.id;
  const own=o=>manager()||o?.rep_id===user();
  const el=()=>document.querySelector('#sales_hq #salesHqRoot');
  const safePhone=v=>String(v||'').replace(/[^+0-9]/g,'');
  const displayName=p=>p?.full_name||p?.email||'Sales Representative';
  const rows=name=>state.data[name]||[];
  const selectedRep=()=>state.previewRepId||(manager()?($('shRepSelect')?.value||user()):user());
  const homeSection=()=>manager()?'leadership':'dashboard';
  const operationalData=()=>state.data.reporting&&state.data.reporting.authoritative?state.data.reporting:null;
  const eligibleTeam=()=>rows('team').filter(t=>t.active!==false);
  function pendingTasks(rid){
    const completed=new Set(rows('completedTasks').filter(c=>c.rep_id===rid).map(c=>`${c.task_type}|${c.task_id}|${c.due_at}`));
    const source=[...rows('prospects').filter(p=>p.rep_id===rid&&p.stage!=='lost'&&p.follow_up_at).map(p=>({type:'prospect',id:p.id,rep_id:p.rep_id,at:p.follow_up_at,title:p.contact_name||p.business_name||'Prospect',context:p.stage||'prospecting'})),
      ...rows('activities').filter(a=>a.rep_id===rid&&a.follow_up_at).map(a=>({type:'activity',id:a.id,rep_id:a.rep_id,at:a.follow_up_at,title:a.notes?.slice(0,100)||'Follow-up activity',context:a.activity_type||'activity'}))];
    return source.filter(t=>!completed.has(`${t.type}|${t.id}|${t.at}`)).sort((a,b)=>new Date(a.at)-new Date(b.at));
  }
  function reportStage(name){return (operationalData()?.stages||[]).find(s=>s.stage===name)||{deals:0,revenue:0,commission:0};}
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
      quizzes:()=>sb.from('sales_hq_quizzes').select('id,slug,title,track,pass_score,published').order('title').limit(100),
      attempts:()=>sb.from('sales_hq_quiz_attempts').select('quiz_id,rep_id,score,passed,submitted_at').order('submitted_at',{ascending:false}).limit(700),
      certifications:()=>sb.from('sales_hq_certifications').select('*').limit(1000),
      quoteLinks:()=>sb.from('sales_hq_quote_links').select('*').limit(1000),
      completedTasks:()=>sb.from('sales_hq_followup_completions').select('rep_id,task_type,task_id,due_at,completed_at').order('completed_at',{ascending:false}).limit(1000),
      reporting:()=>sb.rpc('sales_hq_reporting_snapshot'),
    };
    if(actualManager()){
      if(owner())req.quoteChoices=()=>sb.from('quotes').select('id,project_name,status,square_status,square_invoice_id,ceramic_price,solar_price,created_at').order('created_at',{ascending:false}).limit(300);
      req.team=()=>sb.from('profiles').select('id,full_name,email,role,active').eq('role','sales').limit(100);
      req.pool=()=>sb.from('sales_hq_hot_pool').select('lead_id,enabled,claimed_by').limit(500);
      req.leadChoices=()=>sb.from('leads').select('id,first_name,last_name,status,source,received_at,assigned_to').order('received_at',{ascending:false}).limit(250);
      req.coaching=()=>sb.from('sales_hq_coaching_notes').select('*').order('created_at',{ascending:false}).limit(300);
    }
    req.leaderboard=()=>sb.rpc('sales_hq_leaderboard');
    const keys=Object.keys(req),responses=await Promise.all(keys.map(async k=>{try{return await req[k]()}catch(e){return {error:e}}}));
    const problems=[];
    keys.forEach((k,i)=>{const r=responses[i];if(r.error){if(['leaderboard','quizzes','attempts','coaching','certifications','quoteLinks','completedTasks','reporting','quoteChoices'].includes(k)){
        state.data[k]=k==='reporting'?null:[];
        if(['quizzes','attempts'].includes(k))state.eliteInstalled=false;
        if(['certifications','quoteLinks','completedTasks','reporting'].includes(k))state.operationsInstalled=false;
        console.info('Sales HQ optional migration or permissions needed:',k,r.error?.message);
      }else problems.push(`${k}: ${r.error.message}`)}else state.data[k]=r.data||[];});
    state.lastLoadError=problems.join(' • ');
    if(problems.length){
      console.warn('Sales HQ read:',problems);
      const msg=$('shMessage');
      if(msg)msg.textContent='Sales HQ setup / permissions: '+problems.join(' • ')+'. Run SALES-HQ-SETUP.sql in your Supabase project.';
      return false;
    }
    return true;
  }
  function hello(){let hour=new Date().getHours();return hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';}
  function styleIcon(t){return ({leadership:'♛',dashboard:'◈',today:'◷',onboarding:'✦',academy:'◉',leads:'◉',knowledge:'▤',earnings:'◆',rewards:'✧',management:'⚙',reporting:'▥'})[t]||'◆';}
  function navigation(){const tabs=[...(manager()?[['leadership','Leadership HQ']]:[]),['dashboard',manager()?'Rep Dashboard':'Command Center'],['today','My Tasks'],['onboarding','Onboarding'],['academy','Elite Academy'],['leads','Leads'],['knowledge','Knowledge Vault'],['earnings','Earnings'],['rewards','Rewards']];if(manager())tabs.push(['management','Management']);if(owner()&&!preview())tabs.push(['reporting','Reports']);return tabs.map(([id,title])=>`<button type="button" data-sh-tab="${id}" class="${(state.section===id||(state.section==='resource'&&id===state.resourceBack)||(state.section==='reward_detail'&&id==='rewards')||(['quiz','quiz_result'].includes(state.section)&&id==='academy'))?'active':''}"><span>${styleIcon(id)}</span>${title}</button>`).join('');}
  function root(){return `<div class="sh-shell">
    <aside class="sh-sidebar"><div class="sh-brand"><img src="dynamic-tintz-mark.png" alt="Dynamic Tintz"><div><b>DYNAMIC TINTZ</b><small>SALES HQ</small></div></div><div class="sh-side-label">SALES OPERATIONS</div><nav class="sh-navigation">${navigation()}</nav><div class="sh-side-foot">SALES HQ · ${manager()?'MANAGEMENT':'REP WORKSPACE'}<small>Knowledge • Leads • Earnings</small></div></aside>
    <div class="sh-main"><header class="sh-top"><div><span class="sh-eyebrow">DYNAMIC TINTZ / SALES HQ</span><h2>${manager()?'Sales Operations Center':'My Sales Command Center'}</h2><p>${preview()?`Read-only preview for ${esc(displayName(rows('team').find(t=>t.id===state.previewRepId)))}.`:`${hello()}, ${esc(displayName(getProfile()).split(' ')[0])}. ${manager()?'Lead the team. Grow the culture.':'Your pipeline. Your progress. Your potential.'}`}</p></div><button type="button" class="sh-outline" data-sh-action="refresh">↻ Refresh</button></header>
      ${owner()?`<div class="sh-owner-preview"><label>Owner Preview · <select id="shOwnerPreview"><option value="">Owner workspace (real data)</option>${eligibleTeam().map(t=>`<option value="${esc(t.id)}" ${state.previewRepId===t.id?'selected':''}>View as ${esc(displayName(t))}</option>`).join('')}</select></label><small>${preview()?'PREVIEW ONLY · No writes or quiz submissions.':'Use this to inspect the actual rep layout without signing out.'}</small></div>`:''}
      ${preview()?'<p class="sh-preview-notice" role="status">Rep Preview Mode is read-only. No activities, sales, quizzes or approvals can be submitted here. Return to Owner workspace to make changes.</p>':''}
      <nav class="sh-mobile-tabs ${manager()?'sh-tabs-manager':'sh-tabs-rep'}" aria-label="Sales HQ sections">${navigation()}</nav>
      <div id="shMessage" class="sh-alert" role="status" aria-live="polite"></div>
      <div id="shContent">${section()}</div>
    </div></div>`}
  function rate(o,plan){return Number(o.commission_rate??(o.job_type==='commercial'?plan?.commercial_rate:plan?.small_rate)??10)}
  function repId(){return state.previewRepId||(manager()?(state.repFilter||rows('team')[0]?.id||user()):user())}
  function metrics(rid){
    const plan=rows('plans').find(p=>p.rep_id===rid)||{small_rate:10,commercial_rate:10,monthly_target:7500,base_status:'commission',weekly_base:0};
    const opportunities=rows('opportunities').filter(o=>o.rep_id===rid);
    const sum=(s,weighted=false)=>opportunities.filter(o=>o.stage===s).reduce((v,o)=>v+Number(o.estimated_revenue||0)*rate(o,plan)/100*(weighted?Number(o.probability||0)/100:1),0);
    return {plan,opportunities,potential:sum('pipeline',true),pending:sum('pending'),earned:sum('earned'),paid:sum('paid'),leadCount:rows('hot').filter(l=>l.claimed_by===rid).length,prospectCount:rows('prospects').filter(p=>p.rep_id===rid&&p.stage!=='lost').length,followups:pendingTasks(rid).filter(t=>new Date(t.at)<=new Date()).length};
  }
  function tile(label,value,desc,icon='◈'){return `<div class="sh-stat"><span class="sh-stat-icon">${icon}</span><small>${esc(label)}</small><strong>${esc(value)}</strong><em>${esc(desc)}</em></div>`}
  function progress(n,d){let pct=d>0?Math.min(100,Math.max(0,100*n/d)):0;return `<div class="sh-progress"><span style="width:${pct.toFixed(1)}%"></span></div>`}
  // Sales HQ home uses actual Sales HQ records only. It never invents revenue or rep performance.
  function dashboard(){
    const rid=repId(),m=metrics(rid),ownOpp=m.opportunities;
    const publicContent=rows('content').filter(c=>manager()||c.published);
    const objections=publicContent.filter(c=>c.kind==='objection').sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).slice(0,5);
    const scripts=publicContent.filter(c=>c.kind==='script').sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).slice(0,6);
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
        <section class="sh-panel sh-training"><div class="sh-panel-head"><div><h3>Elite Sales Academy</h3><p>Real film engineering. Real customer scenarios. Prove your skill in scored assessments.</p></div><span class="sh-label">${lessonCount} GUIDES</span></div>
          <div class="sh-path">${training.map(([icon,name,kind],i)=>`<button class="sh-path-card" type="button" data-sh-open-kind="${kind}"><span class="sh-path-number">0${i+1}</span><span class="sh-path-icon">${icon}</span><b>${name}</b></button>`).join('')}</div>
          <button type="button" class="sh-solid" data-sh-tab="academy">Enter the Elite Academy →</button></section>
        <section class="sh-panel sh-vault"><div class="sh-panel-head"><div><h3>Objection Intelligence Lab</h3><p>Diagnose the real barrier, provide evidence, and advance the conversation.</p></div></div><div class="sh-resource-lines">${objections.map(resourceRow).join('')||'<p>No published rebuttals yet. Load the Sales HQ starter library in Supabase.</p>'}</div><button class="sh-link" data-sh-open-kind="objection">All rebuttals →</button></section>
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
  function leads(){const hot=rows('hot'),mine=hot.filter(h=>h.claimed_by===repId()),available=hot.filter(h=>!h.claimed_by),cold=rows('prospects').filter(p=>manager()||p.rep_id===repId());
    const ready=rows('certifications').some(c=>c.rep_id===repId()&&c.status==='approved');
    const hotcard=(l,canClaim)=>`<article class="sh-lead"><div><div class="sh-lead-title">${esc(((l.first_name||'')+' '+(l.last_name||'')).trim()||'New opportunity')}</div><small>${esc(l.service_requested||'Window Film')} · ${esc(l.city||'DFW')} · ${esc(l.status||'new')}</small></div><div class="sh-actions">${l.phone?`<a class="sh-outline" href="tel:${esc(safePhone(l.phone))}">Call</a>`:''}${canClaim?(ready?`<button class="sh-solid" data-sh-claim="${esc(l.lead_id)}">Claim Lead</button>`:`<span class="sh-label">Certification required</span>`):`<span class="sh-label good">Claimed</span>`}</div></article>`;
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
    return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="${homeSection()}">← Back to Sales HQ</button><span>Sales Resources / ${esc(kinds.find(x=>x[0]===kind)?.[1]||'Library')}</span></div>
      <section class="sh-panel sh-library"><div class="sh-panel-head"><div><h3>Training, Rebuttals & Resources</h3><p>Practical written sales training, official talking points and scripts. No videos required.</p></div><span class="sh-label">${all.length} PUBLISHED & MANAGER ITEMS</span></div>
        <div class="sh-search"><input id="shSearch" aria-label="Search knowledge library" value="${esc(state.search)}" placeholder="Search price objections, ceramic, HOA, follow-ups…" autocomplete="off"/></div>
        <div class="sh-chips">${kinds.map(([v,n])=>`<button type="button" data-sh-kind="${v}" class="${kind===v?'active':''}">${n} (${v==='all'?all.length:all.filter(c=>c.kind===v).length})</button>`).join('')}</div>
        <div id="shKnowledgeList" class="sh-knowledge-grid">${found.map(c=>`<article class="sh-resource"><span class="sh-eyebrow">${esc(c.category||c.kind)} · ${esc(c.kind)}</span><h4>${esc(c.title)}</h4><p>${esc(c.summary||'Approved team reference')}</p><button class="sh-outline" data-sh-resource="${esc(c.id)}">Read Resource →</button>${manager()&&!c.published?'<span class="sh-label">DRAFT</span>':''}</article>`).join('')||'<p>No results. Clear the search or choose another resource category.</p>'}</div>
        ${!all.length?'<p class="sh-microcopy">The original Sales HQ starter SQL contains 19 written resources. If you have not run it, see INSTALL-FIRST.md in the upgrade ZIP.</p>':''}
      </section>`;
  }
  function resourceDetail(){const c=rows('content').find(r=>r.id===state.resourceId&&(manager()||r.published));
    if(!c)return `<div class="sh-crumb"><button data-sh-back="${esc(state.resourceBack||'knowledge')}" class="sh-outline">← Back to ${state.resourceBack==='academy'?'Academy':'Resources'}</button></div><section class="sh-panel"><h3>Resource unavailable</h3><p>It may have been unpublished or removed.</p></section>`;
    return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="${esc(state.resourceBack||'knowledge')}">← Back to ${state.resourceBack==='academy'?'Academy':'Resources'}</button><button type="button" class="sh-outline" data-sh-back="${homeSection()}">Sales HQ Home</button></div>
       <article class="sh-panel sh-reading"><span class="sh-eyebrow">${esc(c.kind)} · ${esc(c.category)}</span><h2>${esc(c.title)}</h2><p>${esc(c.summary)}</p><div class="sh-body-text">${esc(c.body)}</div><div class="sh-reading-actions"><button class="sh-solid" type="button" data-sh-copy="${esc(c.id)}">Copy Approved Text</button><button class="sh-outline" data-sh-back="${esc(state.resourceBack||'knowledge')}">← ${state.resourceBack==='academy'?'Elite Academy':'Resource Library'}</button></div></article>`;
  }
  function earnings(){let m=metrics(repId());let opportunities=manager()?rows('opportunities'):m.opportunities;return `<div class="sh-grid sh-kpis">${tile('Potential',money(m.potential),'Expected pipeline estimate','↗')}${tile('Pending',money(m.pending),'Manager review needed','◷')}${tile('Earned',money(m.earned),'Manager-confirmed','✓')}${tile('Paid',money(m.paid),'Manager-recorded','◆')}</div>
  <div class="sh-grid sh-two"><section class="sh-panel"><h3>New Potential Opportunity</h3><p>Add a possible sale to your earnings pipeline. This does not create a customer quote or an invoice.</p><form id="shOpportunityForm" class="sh-form">${manager()?`<label>Sales representative<select name="rep_id" required>${rows('team').map(t=>`<option value="${esc(t.id)}">${esc(displayName(t))}</option>`).join('')}</select></label>`:''}<label>Opportunity name<input name="name" required maxlength="150" placeholder="Jones residence or office project"></label><div class="sh-form-row"><label>Project type<select name="job_type"><option value="small">Small / residential</option><option value="commercial">Commercial</option></select></label><label>Estimated project value ($)<input name="estimated_revenue" type="number" step="0.01" min="0" required placeholder="250"></label></div><label>Estimated likelihood<select name="probability"><option value="25">25% · Early</option><option value="50" selected>50% · In conversation</option><option value="75">75% · Strong interest</option><option value="90">90% · Nearly confirmed</option></select></label><label>Notes<textarea name="notes" rows="2"></textarea></label><button type="submit" class="sh-solid">Add to Potential Earnings</button></form></section>
  <section class="sh-panel"><div class="sh-panel-head"><h3>Earnings Simulator</h3><span class="sh-label">EXAMPLE ONLY</span></div><p>Adjust daily sales to understand potential commission. The percentage shown is your currently configured small-job rate or the default illustrative 10%.</p><div class="sh-form"><label>Small jobs per day <input id="shSimCount" type="range" min="0" max="20" value="10"/></label><label>Average small job ($)<input id="shSimValue" type="number" min="0" step="25" value="250"></label><label>Commission rate (%)<input id="shSimRate" type="number" min="0" max="100" step="0.5" value="${Number(m.plan.small_rate||10)}" readonly></label><div class="sh-sim-result"><small>Illustrative potential per day</small><strong id="shSimOutput">${money(10*250*Number(m.plan.small_rate||10)/100)}</strong><em>Not guaranteed or payroll verified</em></div></div></section></div>
  <section class="sh-panel"><div class="sh-panel-head"><h3>Opportunity Register</h3><span class="sh-label">${opportunities.length} ITEMS</span></div><div class="sh-table-wrap"><table class="sh-table"><thead><tr><th>Opportunity</th><th>Estimated Value</th><th>Rate</th><th>Status</th><th>Commission</th>${manager()?'<th>Manager Action</th>':''}</tr></thead><tbody>${opportunities.map(o=>`<tr><td><strong>${esc(o.name)}</strong><small>${esc(o.job_type)} · ${esc(date(o.created_at))}</small>${(()=>{const link=rows('quoteLinks').find(l=>l.opportunity_id===o.id);return link?`<small>Quote linked · ${link.payment_review==='reviewed_paid'?'Owner-reviewed payment':link.payment_review==='rejected'?'Payment review rejected':'Payment not verified'}</small>`:'<small>Not linked to a saved quote</small>';})()}</td><td>${money(o.estimated_revenue)}</td><td>${num(o.commission_rate)}%</td><td><span class="sh-label ${o.stage==='earned'||o.stage==='paid'?'good':''}">${esc(o.stage)}</span></td><td>${money(Number(o.estimated_revenue)*Number(o.commission_rate)/100)}</td>${manager()?`<td><select data-sh-stage="${esc(o.id)}"><option value="pipeline" ${o.stage==='pipeline'?'selected':''}>Pipeline</option><option value="pending" ${o.stage==='pending'?'selected':''}>Pending</option><option value="earned" ${o.stage==='earned'?'selected':''}>Earned</option><option value="paid" ${o.stage==='paid'?'selected':''}>Paid</option><option value="lost" ${o.stage==='lost'?'selected':''}>Lost</option></select></td>`:''}</tr>`).join('')||`<tr><td colspan="6">No opportunities entered.</td></tr>`}</tbody></table></div><p>Manager-confirmed statuses do not send payments or change any Square invoices. Potential amounts are estimates only.</p></section>`}
  function rewards(){const rewards=rows('rewards').filter(r=>manager()||r.published),trip=rewards.find(r=>/cancun/i.test(r.title||''));return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="${homeSection()}">← Back to Sales HQ</button></div>
    <div class="sh-cancun-feature"><div class="sh-cancun-copy"><span class="sh-eyebrow">YOUR NEXT TEAM EXPERIENCE</span><h2>Cancun Experience</h2><p>Picture the destination. Build the team. Earn rewards through consistent performance.</p><button type="button" class="sh-solid" data-sh-reward="${esc(trip?.id||'cancun')}">Explore Cancun Experience →</button></div></div>
    <section class="sh-panel"><div class="sh-panel-head"><div><h3>Team Incentives & Recognition</h3><p>Published announcements, performance incentives and upcoming meetings.</p></div></div><div class="sh-reward-cards">${rewards.map(r=>`<button type="button" class="sh-reward-entry" data-sh-reward="${esc(r.id)}"><span class="sh-eyebrow">${esc(r.reward_type)}</span><h3>${esc(r.title)}</h3><p>${esc(r.description||'More information from management coming soon.')}</p>${Number(r.target)>0?`${progress(Number(r.progress),Number(r.target))}<small>${money(r.progress)} of ${money(r.target)}</small>`:'<small>Eligibility details set by management</small>'}<span class="sh-reward-open">Read details ›</span></button>`).join('')||'<p>No rewards have been published yet. Management can add them in Sales HQ → Management.</p>'}</div></section>
    <p class="sh-disclaimer">Trips, bonuses, lunches and base pay depend on published eligibility terms and manager approval. Sales HQ does not guarantee a reward or process payroll.</p>`}
  function rewardDetail(){const r=rows('rewards').find(r=>r.id===state.rewardId&&(manager()||r.published));const isCancun=(state.rewardId==='cancun'||/cancun/i.test(r?.title||''));
    const title=r?.title||(isCancun?'Cancun Experience':'Team Reward');
    return `<div class="sh-crumb"><button type="button" class="sh-outline" data-sh-back="rewards">← Back to Rewards</button><button type="button" class="sh-outline" data-sh-back="${homeSection()}">Sales HQ Home</button></div>
      ${isCancun?`<section class="sh-cancun-hero" aria-label="Cancun Experience destination photograph"><div class="sh-cancun-hero-text"><span class="sh-eyebrow">TEAM PERFORMANCE • BIG EXPERIENCES</span><h2>Cancun Experience</h2><p>Put in the work. Build something great together.</p></div></section>`:''}
      <div class="sh-grid sh-two"><section class="sh-panel"><div class="sh-panel-head"><h3>${esc(title)}</h3><span class="sh-label">${esc(r?.reward_type||'TEAM EXPERIENCE')}</span></div><p>${esc(r?.description||'A future team incentive that management will define and approve. No trip eligibility requirements have been published yet.')}</p>
        ${r&&Number(r.target)>0?`<div class="sh-progress-label">Official team progress: ${money(r.progress)} / ${money(r.target)}</div>${progress(Number(r.progress),Number(r.target))}`:`<div class="sh-reward-notice"><b>Qualification details pending</b><p>Management will publish the official sales milestones, qualifying period, award coverage, guest policy and approval terms before the reward can be earned.</p></div>`}
        ${r?.event_date?`<p>Announced date: ${esc(date(r.event_date))}</p>`:''}</section>
        <section class="sh-panel"><h3>Keep Your Momentum</h3><div class="sh-incentive-ladder"><div><span>01</span><b>Stay consistent</b><small>Document activity and follow through on customer commitments.</small></div><div><span>02</span><b>Close quality work</b><small>Build a healthy pipeline of real, correctly quoted opportunities.</small></div><div><span>03</span><b>Lift the team</b><small>Help your teammates improve and deliver a great customer experience.</small></div><div><span>04</span><b>Earn recognition</b><small>Qualify under management's written award terms when published.</small></div></div></section></div>
        <div class="sh-grid sh-two"><section class="sh-panel"><h3>Why We Celebrate</h3><p>Great performance is more than a single big sale. It's consistency, accountability, shared standards, and teamwork. Dynamic Tintz wants meaningful rewards to recognize that effort.</p><button type="button" class="sh-link" data-sh-tab="earnings">Check your commission progress →</button></section><section class="sh-panel sh-motivation"><h3>Eyes on the Goal</h3><blockquote>Build the pipeline. Help the team. Create opportunities worth celebrating.</blockquote><button type="button" class="sh-link" data-sh-back="${homeSection()}">← Return to Sales HQ</button></section></div>
      <p class="sh-disclaimer">This page is a motivational preview of a potential reward, not an offer of travel or an agreement to pay expenses. Only management-published eligibility, dates, and coverage terms apply.</p>`;
  }
  function management(){if(!manager())return '<section class="sh-panel">Access restricted.</section>';
    const team=rows('team'),pool=rows('pool'),candidates=rows('leadChoices').filter(l=>['new','contacted','follow_up','followup','attempted','no_answer','no_response','estimate_requested','estimate_scheduled'].includes(String(l.status||'').toLowerCase())&&!pool.some(p=>p.lead_id===l.id&&p.enabled));
    let opts=(list,selected='')=>list.map(x=>`<option value="${esc(x.id)}" ${x.id===selected?'selected':''}>${esc(displayName(x))}</option>`).join('');
    return `<div class="sh-grid sh-two"><section class="sh-panel"><h3>Sales Representatives & Compensation</h3><p>Accounts are created under Account → Employees. Choose the Sales role. Rates, qualification and base pay are controlled by management.</p><form id="shPlanForm" class="sh-form"><label>Sales rep<select name="rep_id" id="shPlanRep">${opts(team,team[0]?.id)}</select></label><div class="sh-form-row"><label>Small-job commission (%)<input name="small_rate" type="number" min="0" max="100" step="0.5" value="10"></label><label>Commercial commission (%)<input name="commercial_rate" type="number" min="0" max="100" step="0.5" value="10"></label></div><div class="sh-form-row"><label>Monthly sales target ($)<input name="monthly_target" type="number" min="0" step="100" value="7500"></label><label>Weekly base ($)<input name="weekly_base" type="number" min="0" step="25" value="0"></label></div><label>Base status<select name="base_status"><option value="commission">Commission only</option><option value="eligible">Eligible pending approval</option><option value="active">Base active</option><option value="paused">Base paused (prospective)</option></select></label><button class="sh-solid" type="submit" ${team.length?'':'disabled'}>Save Compensation Plan</button></form><hr class="sh-line"><h4>Monthly Qualification Review</h4><form id="shReviewForm" class="sh-form"><label>Review month<input name="review_month" type="month" value="${new Date().toISOString().slice(0,7)}" required></label><label>Decision<select name="qualified"><option value="true">Qualified</option><option value="false">Did not qualify</option></select></label><button class="sh-outline" ${team.length?'':'disabled'}>Record Review for Selected Rep</button></form><p>Two consecutive qualifying months inform eligibility; turning on base pay always requires a separate management decision.</p></section>
    <section class="sh-panel"><h3>Release Hot Leads</h3><p>Only leads you explicitly publish appear in reps' pool. The existing Leads page stays untouched.</p><form id="shReleaseForm" class="sh-form"><label>Inbound lead<select name="lead_id" required><option value="">Select an eligible lead</option>${candidates.map(l=>`<option value="${esc(l.id)}">${esc(((l.first_name||'')+' '+(l.last_name||'')).trim()||l.id)} · ${esc(l.source||'')} · ${esc(l.status)}</option>`).join('')}</select></label><button type="submit" class="sh-solid">Release Lead to Sales HQ</button></form><hr class="sh-line"><h4>Lead Pool</h4><div class="sh-stack">${pool.filter(p=>p.enabled).map(p=>{let l=rows('hot').find(h=>h.lead_id===p.lead_id);return `<div class="sh-list-row"><div><b>${esc(l?((l.first_name||'')+' '+(l.last_name||'')).trim():p.lead_id)}</b><small>${p.claimed_by?'Claimed':'Available'}</small></div><button class="sh-outline" data-sh-disable="${esc(p.lead_id)}">Remove</button></div>`}).join('')||'<p>Pool is empty.</p>'}</div></section></div>
    <div class="sh-grid sh-two"><section class="sh-panel"><h3>Manage Knowledge Library</h3><p>Create and publish written lessons, scripts, objection responses and resources. No videos.</p><form id="shContentForm" class="sh-form"><label>Existing resource (optional)<select name="id"><option value="">New resource</option>${rows('content').map(c=>`<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('')}</select></label><div class="sh-form-row"><label>Type<select name="kind"><option value="academy">Academy</option><option value="objection">Objection</option><option value="script">Script</option><option value="product">Product</option><option value="playbook">Playbook</option><option value="resource">Resource</option></select></label><label>Category<input name="category" value="General"></label></div><label>Title<input name="title" required></label><label>Short description<input name="summary"></label><label>Knowledge / approved script<textarea name="body" rows="5" required></textarea></label><label class="sh-check"><input name="published" type="checkbox" checked> Publish for sales reps</label><button type="submit" class="sh-solid">Save Resource</button></form></section>
    <section class="sh-panel"><h3>Team Rewards & Meetings</h3><p>Publish clear, attainable goals and rewards. Trips and bonuses must be separately authorized.</p><form id="shRewardForm" class="sh-form"><label>Existing reward (optional)<select name="id"><option value="">New reward</option>${rows('rewards').map(r=>`<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('')}</select></label><label>Reward name<input name="title" required placeholder="Team lunch or Cancun goal"></label><label>Type<select name="reward_type"><option value="team">Team challenge</option><option value="individual">Individual recognition</option><option value="meeting">Paid team meeting</option><option value="recognition">Recognition</option></select></label><label>Description / eligibility<textarea name="description" rows="3" required></textarea></label><div class="sh-form-row"><label>Team goal ($, optional)<input name="target" type="number" min="0" step="100" value="0"></label><label>Current progress ($)<input name="progress" type="number" min="0" step="100" value="0"></label></div><label>Date (optional)<input name="event_date" type="date"></label><label class="sh-check"><input name="published" type="checkbox" checked> Publish for reps</label><button type="submit" class="sh-solid">Publish Reward</button></form></section></div>
    ${owner()?`<section class="sh-panel"><span class="sh-eyebrow">OWNER ONLY · REVENUE ATTRIBUTION</span><h3>Match Opportunities to Real Quotes</h3><p>Link one Sales HQ opportunity to one existing Dynamic Tintz quote. This does not alter the quote or Square invoice. No payment is marked verified automatically.</p><form id="shQuoteLinkForm" class="sh-form"><label>Sales opportunity<select name="opportunity_id" required>${rows('opportunities').map(o=>`<option value="${esc(o.id)}">${esc(o.name)} · ${esc(displayName(rows('team').find(t=>t.id===o.rep_id)))}</option>`).join('')}</select></label><label>Saved quote<select name="quote_id" required><option value="">Choose existing quote</option>${rows('quoteChoices').map(q=>`<option value="${esc(q.id)}">${esc(q.project_name||'Untitled quote')} · ${esc(q.status||'')}</option>`).join('')}</select></label><label>Or enter an older quote ID (optional)<input name="older_quote_id" placeholder="Saved quote UUID outside recent list" pattern="[0-9a-fA-F-]{36}" title="Enter the complete quote UUID"></label><button class="sh-solid" type="submit">Link Quote</button></form><hr class="sh-line"><h3>Owner Payment Review</h3><p>Review the saved quote and live Square receipt independently before recording payment evidence. A quote status is not proof of payment.</p><form id="shPaymentReviewForm" class="sh-form"><label>Linked opportunity<select name="id" required>${rows('quoteLinks').map(l=>{const o=rows('opportunities').find(x=>x.id===l.opportunity_id),q=rows('quoteChoices').find(x=>x.id===l.quote_id);return `<option value="${esc(l.id)}">${esc(o?.name||'Opportunity')} · ${esc(q?.status||'Quote')} · Square: ${esc(q?.square_status||'Not available')} · ${esc(l.payment_review)}</option>`;}).join('')}</select></label><label>Review result<select name="payment_review"><option value="unverified">Unverified</option><option value="reviewed_paid">Owner-reviewed paid</option><option value="rejected">Rejected / needs correction</option></select></label><label>Amount confirmed ($)<input name="paid_amount" type="number" min="0" step="0.01" placeholder="Payment amount verified in Square"></label><label>Receipt / evidence reference<textarea name="evidence_notes" rows="2" placeholder="Describe independently verified Square receipt, date or transaction reference"></textarea></label><button class="sh-solid" ${rows('quoteLinks').length?'':'disabled'} type="submit">Record Payment Review</button></form><p class="sh-microcopy">This is an owner attestation, NOT an automated Square reconciliation or payroll instruction. Existing opportunities remain unchanged until management separately updates their stage.</p></section>`:''}
    <div class="sh-panel"><h3>Admin Note</h3><p>The manager confirms opportunities in the Earnings tab. This module does not automatically alter existing lead statuses, send invoices, calculate payroll, or grant employment benefits. Keep compensation terms and 1099 classification reviewed outside the application.</p></div>`}

  // ELITE ACADEMY / REAL DATA, NOT REPRESENTATIVE SAMPLE NUMBERS.
  const realFilmSpecs=[
    {name:'05',vlt:7,tser:82,shgc:.18,glare:92,ext:65,int:14},
    {name:'15',vlt:15,tser:75,shgc:.25,glare:84,ext:47,int:21},
    {name:'25',vlt:23,tser:69,shgc:.31,glare:74,ext:40,int:17},
    {name:'35',vlt:35,tser:58,shgc:.41,glare:61,ext:25,int:14},
    {name:'45',vlt:45,tser:51,shgc:.48,glare:51,ext:15,int:13}
  ];
  function academy(){
    const lessons=rows('content').filter(c=>c.slug?.startsWith('elite-')&&['academy','product','playbook'].includes(c.kind)&&(manager()||c.published));
    const quizzes=rows('quizzes').filter(q=>manager()||q.published),attempts=rows('attempts').filter(a=>a.rep_id===repId());
    const film=realFilmSpecs.find(x=>x.name===state.film)||realFilmSpecs[4];
    const cards=lessons.map((c,i)=>`<button type="button" class="sh-elite-lesson" data-sh-resource="${esc(c.id)}"><span class="sh-elite-index">${String(i+1).padStart(2,'0')}</span><span class="sh-elite-lesson-body"><small>${esc(c.category)}</small><strong>${esc(c.title)}</strong><em>${esc(c.summary)}</em></span><span class="sh-elite-open">↗</span></button>`).join('');
    return `<div class="sh-crumb"><button class="sh-outline" data-sh-back="${homeSection()}">← Sales HQ</button><span>Knowledge → Practice → Skill</span></div>
      <div class="sh-elite-hero"><div><span class="sh-eyebrow">DYNAMIC TINTZ · ELITE SALES DEVELOPMENT</span><h2>Build an expert.<br><span>Not a script reader.</span></h2><p>Real product science, intelligent discovery, objection mastery, and a company standard built around the customer. Every lesson should make you better in the field.</p><div class="sh-elite-hero-actions"><button class="sh-solid" data-sh-open-kind="objection">Objection Intelligence ↗</button><button class="sh-outline" data-sh-tab="leads">Work Your Pipeline</button></div></div><div class="sh-elite-seal"><b>DT</b><span>CRAFT<br>TRUST<br>RESULTS</span></div></div>
      <div class="sh-grid sh-kpis">${tile('Elite Lessons',num(lessons.length),'Deep training modules','▤')}${tile('Skills Assessments',num(quizzes.length),'Server-graded knowledge checks','◎')}${tile('My Passed Checks',num(new Set(attempts.filter(a=>a.passed).map(a=>a.quiz_id)).size),'Quiz passes, not field certification','✧')}${tile('Company Quality Standard','100%','No customer-supplied film','◇')}</div>
      <section class="sh-panel"><div class="sh-panel-head"><div><h3>Professional Film Intelligence</h3><p>The real DR Night View Ceramic performance figures from the five sheets provided by the owner. Choose a shade to inspect the tradeoffs.</p></div><span class="sh-label">SOURCE: OWNER SPEC SHEETS</span></div>
       <div class="sh-film-choices" role="group" aria-label="Select film shade">${realFilmSpecs.map(f=>`<button type="button" class="${film.name===f.name?'active':''}" data-sh-film="${f.name}"><small>DR CERAMIC</small><b>${f.name}</b><span>${f.vlt}% VLT</span></button>`).join('')}</div>
       <div class="sh-film-deep"><div><span class="sh-eyebrow">SELECTED SHADE</span><strong>DR ${film.name}</strong><p>${film.name==='05'?'Maximum listed solar rejection with dark, highly reflective appearance. Not a universal recommendation.':film.name==='45'?'Lightest option in these five sheets; best starting conversation when a customer prioritizes daylight and a subtler exterior look.':'A distinct balance of visible light, solar energy rejection and reflective appearance. Match the actual goal.'}</p></div><div class="sh-film-numbers"><div><small>Visible Light (VLT)</small><b>${film.vlt}%</b></div><div><small>Solar Rejected (TSER)</small><b>${film.tser}%</b></div><div><small>Glare Reduction</small><b>${film.glare}%</b></div><div><small>Exterior Reflectance</small><b>${film.ext}%</b></div></div></div>
       <div class="sh-table-wrap"><table class="sh-table sh-film-table"><thead><tr><th>DR Shade</th><th>VLT</th><th>TSER</th><th>SHGC</th><th>Glare ↓</th><th>Exterior reflection</th><th>Interior reflection</th><th>UV rejected</th></tr></thead><tbody>${realFilmSpecs.map(f=>`<tr class="${film.name===f.name?'is-active':''}"><td><b>${f.name}</b></td><td>${f.vlt}%</td><td>${f.tser}%</td><td>${f.shgc.toFixed(2)}</td><td>${f.glare}%</td><td>${f.ext}%</td><td>${f.int}%</td><td>&gt;99%</td></tr>`).join('')}</tbody></table></div>
       <div class="sh-spec-links"><span class="sh-eyebrow">ORIGINAL MANUFACTURER SPECIFICATION SHEETS</span><div>${realFilmSpecs.map(f=>`<a href="sales-hq-film-${f.name}.jpg" target="_blank" rel="noopener noreferrer">DR ${f.name} spec sheet ↗</a>`).join('')}</div></div><p class="sh-elite-caution">All five sheets: dual reflective · 2-ply · 2-mil · vapor-deposition metal · dye-free · dry adhesive · sheet lists single-pane &lt;100 SF / double-pane &lt;40 SF. These values are not blanket glass approval, a promised room-temperature reduction, an energy-bill guarantee, or an installation specification. Installer must verify actual glass suitability and current warranty terms.</p></section>
       <section class="sh-panel"><div class="sh-panel-head"><div><h3>Core Masterclasses</h3><p>More than product descriptions. Each module includes field conversations, risks, case work and a manager challenge.</p></div><span class="sh-label">${lessons.length} IN-DEPTH COURSES</span></div><div class="sh-elite-lessons">${cards||'<p>Elite curriculum not loaded yet. Run ELITE-ACADEMY-SETUP.sql in Supabase; the full manager-authored curriculum will appear here.</p>'}</div></section>
       <section class="sh-panel"><div class="sh-panel-head"><div><h3>Prove Your Knowledge</h3><p>Four progressively harder assessments. Answers are graded in Supabase and score history is saved for coaching. A passing quiz is NOT automatic field certification.</p></div><span class="sh-label">80% TARGET</span></div><div class="sh-elite-quiz-grid">${quizzes.map(q=>{const records=attempts.filter(a=>a.quiz_id===q.id),best=records.length?Math.max(...records.map(a=>a.score)):null;return `<div class="sh-quiz-card"><span class="sh-eyebrow">${esc(q.track)}</span><h4>${esc(q.title)}</h4><p>${best===null?'Not attempted':`Best recorded result: ${best}%`}</p><button class="sh-solid" data-sh-quiz="${esc(q.slug)}">${best===null?'Start Challenge':'Retake & Improve'} →</button></div>`}).join('')||'<p>Scored challenges activate after the Elite Academy SQL upgrade. Other Sales HQ sections continue working without it.</p>'}</div></section>
       <section class="sh-panel sh-elite-promise"><span class="sh-eyebrow">THE OWNER'S PROMISE</span><h3>Customers aren't what we do business around. They're why our business exists.</h3><p>Use quality you can stand behind. Respect their budget and their intelligence. Know your craft. Never promise what you cannot deliver. Make them proud they hired us.</p></section>`;
  }
  async function openQuiz(slug){
    state.quizSlug=slug;state.quizData=null;state.quizResult=null;state.quizLoading=true;state.section='quiz';refreshSection();
    try{const r=await sb.rpc('sales_hq_get_quiz',{p_slug:slug});if(r.error)throw r.error;state.quizData=r.data;}
    catch(e){state.quizData=null;showError(e);}finally{state.quizLoading=false;refreshSection();}
  }
  function quizPage(){
    if(state.section==='quiz_result'&&state.quizResult){const r=state.quizResult;return `<div class="sh-crumb"><button class="sh-outline" data-sh-back="academy">← Elite Academy</button></div><section class="sh-panel sh-quiz-results"><span class="sh-eyebrow">KNOWLEDGE CHECK · SERVER GRADED</span><h2>${r.passed?'Knowledge checkpoint passed':'Keep practicing, you’re close'}</h2><strong>${Number(r.score)||0}%</strong><p>${num(r.correctCount)} of ${num(r.total)} correct. Passing standard: ${num(r.passScore)}%. This is a knowledge checkpoint; field readiness still requires manager evaluation.</p>${(r.feedback||[]).map((f,i)=>`<div class="sh-quiz-feedback"><span>${f.correct?'✓':'↻'} Question ${i+1}</span><b>${esc(f.prompt)}</b><p>${esc(f.explanation)}</p></div>`).join('')}<button class="sh-solid" data-sh-quiz="${esc(state.quizSlug)}">Practice Again</button><button class="sh-outline" data-sh-back="academy">Return to Academy</button></section>`;}
    if(!state.quizData)return `<div class="sh-crumb"><button class="sh-outline" data-sh-back="academy">← Elite Academy</button></div><section class="sh-panel"><h3>${state.quizLoading?'Loading the assessment…':'Assessment unavailable'}</h3><p>${state.quizLoading?'Retrieving secure questions.':'Check the Sales HQ setup message and make sure the Elite Academy SQL has been applied.'}</p></section>`;
    const q=state.quizData;return `<div class="sh-crumb"><button class="sh-outline" data-sh-back="academy">← Elite Academy</button><span>Skill Assessment</span></div><section class="sh-panel sh-quiz-screen"><span class="sh-eyebrow">${esc(q.track)}</span><h2>${esc(q.title)}</h2><p>Every question matters. Select one answer for each, then submit for secure scoring. These questions test verified company standards, not sales tricks.</p><form id="shQuizForm" class="sh-form">${(q.questions||[]).map((item,i)=>`<fieldset class="sh-quiz-question"><legend><span>${String(i+1).padStart(2,'0')}</span> ${esc(item.prompt)}</legend>${(item.choices||[]).map((choice,j)=>`<label class="sh-quiz-option"><input type="radio" name="q${esc(item.id)}" value="${j}" required> <span>${esc(choice)}</span></label>`).join('')}</fieldset>`).join('')}<button class="sh-solid" type="submit">Submit for Scoring →</button></form></section>`;
  }
  function leadership(){if(!manager())return `<section class="sh-panel"><h3>Management access required.</h3></section>`;
    const team=rows('team'),opps=rows('opportunities'),activities=rows('activities'),prospects=rows('prospects'),attempts=rows('attempts'),coaching=rows('coaching');
    const confirmed=opps.filter(o=>['earned','paid'].includes(o.stage)),pipeline=opps.filter(o=>o.stage==='pipeline'),review=opps.filter(o=>o.stage==='pending'),lost=opps.filter(o=>o.stage==='lost');
    const full=operationalData();
    const wonRev=full?Number(reportStage('earned').revenue)+Number(reportStage('paid').revenue):confirmed.reduce((n,o)=>n+Number(o.estimated_revenue||0),0),
      pipelineRev=full?Number(reportStage('pipeline').revenue):pipeline.reduce((n,o)=>n+Number(o.estimated_revenue||0),0),
      pendingRev=full?Number(reportStage('pending').revenue):review.reduce((n,o)=>n+Number(o.estimated_revenue||0),0);
    const winsCount=full?Number(reportStage('earned').deals)+Number(reportStage('paid').deals):confirmed.length;
    const decided=winsCount+(full?Number(reportStage('lost').deals):lost.length);const conversion=decided?Math.round(100*winsCount/decided):null;
    const now=Date.now(),day=86400000;
    const perRep=team.map(t=>{const rOpp=opps.filter(o=>o.rep_id===t.id),cw=rOpp.filter(o=>['earned','paid'].includes(o.stage));const rActivities=activities.filter(a=>a.rep_id===t.id);const fups=prospects.filter(p=>p.rep_id===t.id&&p.stage!=='lost'&&p.follow_up_at&&new Date(p.follow_up_at).getTime()<now).length;
      const q=attempts.filter(a=>a.rep_id===t.id),passes=new Set(q.filter(a=>a.passed).map(a=>a.quiz_id)).size;
      const server=(full?.team||[]).find(y=>y.rep_id===t.id);
      return {t,revenue:server?Number(server.confirmed_revenue):cw.reduce((v,o)=>v+Number(o.estimated_revenue||0),0),wins:server?Number(server.confirmed_deals):cw.length,pipeline:server?Number(server.pipeline_revenue):rOpp.filter(o=>o.stage==='pipeline').reduce((v,o)=>v+Number(o.estimated_revenue||0),0),touches:server?Number(server.activities_7d):rActivities.filter(a=>now-new Date(a.created_at).getTime()<=7*day).length,followups:server?Number(server.overdue_followups):fups,passes,activities:rActivities.length};}).sort((a,b)=>b.revenue-a.revenue);
    const most=perRep.filter(x=>x.wins>0)[0],discipline=[...perRep].sort((a,b)=>b.touches-a.touches).find(x=>x.touches>0),academyStar=[...perRep].sort((a,b)=>b.passes-a.passes).find(x=>x.passes>0);
    const overdue=perRep.reduce((a,x)=>a+x.followups,0),needsPractice=perRep.filter(x=>x.passes===0).length,unworked=perRep.filter(x=>x.touches===0).length;
    const insights=[];
    if(overdue)insights.push({kind:'PIPELINE',title:`${overdue} overdue prospect follow-up${overdue===1?'':'s'}`,body:'Review whether reps need better prioritization, permission-based follow-up timing or fewer competing tasks.',action:'Open Team Leads',target:'leads'});
    if(needsPractice&&rows('quizzes').length)insights.push({kind:'COACHING',title:`${needsPractice} rep${needsPractice===1?'':'s'} without a recorded quiz pass`,body:'Run a friendly film-intelligence workshop. Knowledge checks indicate practice opportunities, not employee worth.',action:'Visit Academy',target:'academy'});
    if(unworked&&team.length)insights.push({kind:'LEADERSHIP',title:`${unworked} rep${unworked===1?'':'s'} with no logged activity in the last seven days`,body:'Check workload, access, and whether the activity log is being used before drawing any performance conclusions.',action:'Review Reps',target:'leadership'});
    if(pipeline.length)insights.push({kind:'SALES SYSTEM',title:`${pipeline.length} open opportunity record${pipeline.length===1?'':'s'}`,body:'Review next decision dates and stalled deals. Ask what support or technical information would advance each sale.',action:'Pipeline',target:'earnings'});
    if(!insights.length)insights.push({kind:'TEAM CULTURE',title:'Create the next win',body:'Set a practical development theme for the week, celebrate quality work, and schedule one short coaching check-in.',action:'Incentives',target:'management'});
    const ideas=[['Film IQ Friday','Run a short hands-on product comparison challenge; recognize growth and factual accuracy, not rote memory.'],['Follow-Up Rescue Sprint','If overdue tasks exist, celebrate thoughtful follow-through and useful next steps, not aggressive message volume.'],['Customer Experience Spotlight','Recognize a team member whose documented customer feedback shows outstanding care and follow-through.'],['Commercial Discovery Roundtable','Give each rep a complex facilities scenario and let the team solve it together over a company-hosted lunch.']];
    return `<div class="sh-leader-hero"><div><span class="sh-eyebrow">PRIVATE · OWNER / MANAGEMENT</span><h2>Lead a team worth believing in.</h2><p>See the real pipeline. Celebrate people, not just numbers. Understand what your reps need from you next.</p><button class="sh-solid" data-sh-tab="management">Open Incentive Studio & Admin ↗</button></div><div class="sh-leader-badge">DT<span>LEADERSHIP<br>INTELLIGENCE</span></div></div>
    <div class="sh-grid sh-kpis">${tile('Confirmed Team Sales',money(wonRev),'Manager-marked earned or paid opportunities','↗')}${tile('Active Team Pipeline',money(pipelineRev),'Unweighted estimated revenue','◈')}${tile('Pending Review',money(pendingRev),'Not yet confirmed earned','◷')}${tile('Decision Conversion',conversion===null?'—':conversion+'%',`${winsCount} won / ${decided} decided records`,'◎')}</div>
    <div class="sh-grid sh-two"><section class="sh-panel"><div class="sh-panel-head"><div><h3>Who's Shining?</h3><p>Celebrate multiple kinds of contribution, not only the biggest assigned lead pool.</p></div><span class="sh-label">DATA-VERIFIED</span></div><div class="sh-spotlight">${[[most,'Revenue Leadership',most?money(most.revenue)+' confirmed in recorded opportunities':'No confirmed results yet'],[discipline,'Activity Momentum',discipline?num(discipline.touches)+' logged actions in the last 7 days':'No activity recorded yet'],[academyStar,'Academy Excellence',academyStar?num(academyStar.passes)+' knowledge checkpoints passed':'Start the academy to build this signal']].map(([r,t,d],i)=>`<div class="sh-spotlight-row"><span>${['✦','↗','◇'][i]}</span><div><small>${t}</small><strong>${r?esc(displayName(r.t)):'Recognition begins here'}</strong><em>${esc(d)}</em></div></div>`).join('')}</div><p class="sh-microcopy">These are activity and record-based indicators, not verified payroll or a judgment of character. No fictional staff or figures are shown.</p></section>
    <section class="sh-panel"><div class="sh-panel-head"><div><h3>Leadership Intelligence</h3><p>Transparent coaching prompts from available Sales HQ records.</p></div><span class="sh-label">RULE-BASED</span></div><div class="sh-insight-list">${insights.slice(0,4).map(i=>`<div class="sh-insight"><span class="sh-eyebrow">${esc(i.kind)}</span><strong>${esc(i.title)}</strong><p>${esc(i.body)}</p><button class="sh-link" data-sh-tab="${esc(i.target)}">${esc(i.action)} →</button></div>`).join('')}</div></section></div>
    <section class="sh-panel"><div class="sh-panel-head"><div><h3>Team Performance Review</h3><p>Individual context, not just rankings. Talk with the person before taking action on missing or low activity numbers.</p></div><span class="sh-label">${num(team.length)} SALES REPS</span></div><div class="sh-table-wrap"><table class="sh-table"><thead><tr><th>Representative</th><th>Confirmed Sales</th><th>Deals</th><th>Active Pipeline</th><th>7-Day Activity</th><th>Overdue Follow-Ups</th><th>Quiz Passes</th></tr></thead><tbody>${perRep.map(x=>`<tr><td><strong>${esc(displayName(x.t))}</strong></td><td>${money(x.revenue)}</td><td>${num(x.wins)}</td><td>${money(x.pipeline)}</td><td>${num(x.touches)}</td><td>${num(x.followups)}</td><td>${num(x.passes)}</td></tr>`).join('')||'<tr><td colspan="7">No sales representatives found yet. Add a Sales role account under Account → Employees.</td></tr>'}</tbody></table></div></section>
    <div class="sh-grid sh-two"><section class="sh-panel"><div class="sh-panel-head"><div><h3>Private Coaching Center</h3><p>Make a concrete promise to support a rep. Notes are accessible to management only.</p></div><span class="sh-label">MANAGER ONLY</span></div><form id="shCoachForm" class="sh-form"><label>Team member<select name="rep_id" required>${team.map(t=>`<option value="${esc(t.id)}">${esc(displayName(t))}</option>`).join('')}</select></label><label>Strength to recognize<textarea name="strengths" rows="2" maxlength="1200" placeholder="What this person did well, with evidence"></textarea></label><label>Growth area<textarea name="focus_area" rows="2" maxlength="1200" placeholder="One specific skill, not a personal judgment"></textarea></label><label>My commitment / next action<textarea name="next_action" rows="3" maxlength="1800" required placeholder="What support, practice, or opportunity will I provide?"></textarea></label><label>Revisit on<input type="date" name="review_date"></label><button class="sh-solid" ${team.length?'':'disabled'} type="submit">Save Private Coaching Plan</button></form><hr class="sh-line"><h4>Open Leadership Commitments</h4>${coaching.filter(c=>c.status==='active').slice(0,8).map(c=>{let t=team.find(x=>x.id===c.rep_id);return `<div class="sh-coach-note"><strong>${esc(displayName(t))}</strong><small>Revisit: ${esc(c.review_date||'Not scheduled')}</small><p>${esc(c.next_action)}</p><select data-sh-coach-status="${esc(c.id)}" aria-label="Coaching status"><option value="active" selected>Active</option><option value="completed">Completed</option><option value="paused">Paused</option></select></div>`}).join('')||'<p>New coaching commitments will appear here.</p>'}</section>
      <section class="sh-panel"><div class="sh-panel-head"><div><h3>Incentive Innovation Lab</h3><p>Fresh ideas to recognize great service, professional growth and actual production.</p></div><span class="sh-label">MANAGER PROPOSALS</span></div>${ideas.map(([title,body],i)=>`<div class="sh-incentive-idea"><span>${String(i+1).padStart(2,'0')}</span><div><strong>${esc(title)}</strong><p>${esc(body)}</p></div></div>`).join('')}<button class="sh-solid" data-sh-tab="management">Publish an Approved Reward →</button><p class="sh-microcopy">Ideas are not automatically launched or promised. Define eligibility, funding, dates and approval before publishing rewards.</p></section></div>
    <p class="sh-disclaimer">${full?'Team revenue and activity rollups are computed across the full Sales HQ tables on the server.':'Reporting migration not installed: figures shown are limited to records loaded into the browser.'} "Confirmed" means manager-marked Sales HQ opportunity, not a verified Square payment or payroll amount. Check independently before compensation decisions.</p>`;
  }

  // An in-app task center: works offline with loaded records; completion requires Supabase.
  function today(){
    const rid=repId(),tasks=pendingTasks(rid),due=tasks.filter(t=>new Date(t.at)<=new Date()),upcoming=tasks.filter(t=>new Date(t.at)>new Date());
    const taskCard=t=>`<article class="sh-task"><div><span class="sh-eyebrow">${new Date(t.at)<=new Date()?'DUE / OVERDUE':'UPCOMING'} · ${esc(t.type)}</span><h4>${esc(t.title)}</h4><p>${esc(t.context)} · ${esc(new Date(t.at).toLocaleString())}</p></div>${!manager()&&!preview()?`<button type="button" class="sh-solid" data-sh-complete-task="${esc(`${t.type}|${t.id}|${t.at}`)}">Mark Complete</button>`:''}</article>`;
    return `<div class="sh-crumb"><button class="sh-outline" data-sh-back="${homeSection()}">← Back</button><span>My Tasks / Follow-up accountability</span></div>
      <div class="sh-grid sh-kpis">${tile('Due now',num(due.length),'Includes overdue actions','◷')}${tile('Upcoming',num(upcoming.length),'Future scheduled follow-ups','↗')}${tile('Completed',num(rows('completedTasks').filter(c=>c.rep_id===rid).length),'Recorded acknowledgments','✓')}</div>
      <section class="sh-panel"><div class="sh-panel-head"><div><h3>Due & Overdue</h3><p>Dates come from your Sales HQ prospect and activity records. Contact customers thoughtfully and within agreed follow-up windows.</p></div></div>${due.slice(0,100).map(taskCard).join('')||'<p>You are caught up on follow-ups.</p>'}</section>
      <section class="sh-panel"><h3>Coming Up</h3>${upcoming.slice(0,100).map(taskCard).join('')||'<p>No upcoming follow-ups scheduled.</p>'}</section>
      <p class="sh-disclaimer">Reminders display when the PWA is open. Push notifications while the app is closed require separate server notification infrastructure and are not enabled in this release.</p>`;
  }
  function onboarding(){
    const rid=repId(),cert=rows('certifications').find(c=>c.rep_id===rid),quizzes=rows('quizzes').filter(q=>q.published),passed=new Set(rows('attempts').filter(a=>a.rep_id===rid&&a.passed).map(a=>a.quiz_id));
    const current=cert?.status||'not_started';
    const checklist=[['orientation','Understand the business','Premium ceramic film, warranty limitations and customer-first service'],['training','Complete written training','Review Elite Academy, specs and approved scripts'],['knowledge','Pass knowledge checks',`${passed.size} of ${quizzes.length} published assessments passed`],['practice','Complete role-play evaluation','Owner observes real discovery and objection handling'],['approval','Owner field sign-off','Independent representation requires explicit approval']];
    const managed=owner()&&!preview();
    return `<div class="sh-crumb"><button class="sh-outline" data-sh-back="${homeSection()}">← Back</button><span>Onboarding / Readiness</span></div><section class="sh-panel"><span class="sh-eyebrow">DYNAMIC TINTZ · PEOPLE DEVELOPMENT</span><h2>From learning to field-ready.</h2><p>Knowledge quizzes are only one step. Field certification is a separate owner approval.</p><div class="sh-grid sh-kpis">${tile('Knowledge passed',num(passed.size)+' / '+num(quizzes.length),'Published Academy quizzes','◉')}${tile('Field status',current.replaceAll('_',' ').toUpperCase(),'Owner-controlled certification','✦')}</div>${checklist.map(([k,title,description],i)=>`<div class="sh-task"><span class="sh-task-index">${String(i+1).padStart(2,'0')}</span><div><h4>${esc(title)}</h4><p>${esc(description)}</p></div></div>`).join('')}<p class="sh-disclaimer">${cert?.approved_at?`Field readiness approved ${esc(date(cert.approved_at))}.`:'Field readiness has not been approved yet.'} Training progression does not automatically grant employment status, compensation or customer permissions.</p></section>
    ${managed?`<section class="sh-panel"><h3>Team Certification Review</h3><p>Select a representative and record practical readiness. Only the owner may approve field certification.</p><form id="shCertForm" class="sh-form"><label>Representative<select name="rep_id" required>${eligibleTeam().map(t=>`<option value="${esc(t.id)}">${esc(displayName(t))} · ${esc(rows('certifications').find(c=>c.rep_id===t.id)?.status||'not started')}</option>`).join('')}</select></label><label>Readiness stage<select name="status"><option value="not_started">Not started</option><option value="training">Learning company standards</option><option value="practice">Supervised practice</option><option value="review">Ready for evaluation</option><option value="approved">Approved for independent representation</option></select></label><label>Owner notes<textarea name="manager_notes" rows="3" maxlength="2000" placeholder="Specific evidence from the role-play or training evaluation"></textarea></label><button type="submit" class="sh-solid" ${eligibleTeam().length?'':'disabled'}>Record Certification</button></form></section>`:''}`;
  }
  function reporting(){
    if(!owner()||preview())return '<section class="sh-panel">Owner reporting access required.</section>';
    const d=operationalData();
    if(!d)return `<section class="sh-panel"><h3>Reporting setup required</h3><p>Apply the Sales HQ Operations SQL migration before viewing authoritative totals.</p></section>`;
    const audit=d.recent_audit||[],team=d.team||[];
    const linkCount=rows('quoteLinks').length,reviewed=rows('quoteLinks').filter(l=>l.payment_review==='reviewed_paid');
    return `<div class="sh-crumb"><button class="sh-outline" data-sh-back="leadership">← Leadership</button><span>Owner / Sales Reporting</span></div>
      <section class="sh-panel"><span class="sh-eyebrow">SERVER AGGREGATES · ${esc(new Date(d.as_of).toLocaleString())}</span><h2>Sales reporting without client list caps.</h2><p>Figures cover every accessible Sales HQ record. These are NOT automatic Square payment confirmations.</p>
      <div class="sh-grid sh-kpis">${tile('Recorded earned + paid',money(reportStage('earned').revenue+reportStage('paid').revenue),'Manager-marked opportunities','↗')}${tile('Active pipeline',money(reportStage('pipeline').revenue),'Estimated project value','◇')}${tile('Quote links',num(linkCount),'Manually attributed to saved quotes','▤')}${tile('Payment reviews',num(reviewed.length),'Owner-evidenced, not Square webhook','✓')}</div></section>
      <section class="sh-panel"><h3>Team Rollup</h3><div class="sh-table-wrap"><table class="sh-table"><thead><tr><th>Rep</th><th>Confirmed</th><th>Deals</th><th>Pipeline</th><th>Activity 7d</th><th>Overdue</th></tr></thead><tbody>${team.map(t=>`<tr><td>${esc(t.name||t.email||'Rep')}</td><td>${money(t.confirmed_revenue)}</td><td>${num(t.confirmed_deals)}</td><td>${money(t.pipeline_revenue)}</td><td>${num(t.activities_7d)}</td><td>${num(t.overdue_followups)}</td></tr>`).join('')||'<tr><td colspan="6">No active sales team records.</td></tr>'}</tbody></table></div></section>
      <section class="sh-panel"><h3>Recent Audit Events</h3><p>Changes to opportunities, quote attribution, compensation, monthly reviews and certification are recorded by the database.</p><div class="sh-stack">${audit.map(a=>`<div class="sh-list-row"><div><strong>${esc(a.action)} · ${esc(a.table)}</strong><small>${esc(date(a.at))} · Record ${esc(a.record)}</small></div></div>`).join('')||'<p>No audited changes yet.</p>'}</div></section>`;
  }
  function section(){return ({leadership,dashboard,today,onboarding,academy,quiz:quizPage,quiz_result:quizPage,leads,knowledge,resource:resourceDetail,earnings,rewards,reward_detail:rewardDetail,management,reporting})[state.section]?.()||dashboard()}
  function refreshSection(){if(!el())return;const box=$('shContent');if(!box)return;box.innerHTML=section();el().querySelectorAll('[data-sh-tab]').forEach(b=>b.classList.toggle('active',b.dataset.shTab===state.section||(state.section==='resource'&&b.dataset.shTab===state.resourceBack)||(state.section==='reward_detail'&&b.dataset.shTab==='rewards')||(['quiz','quiz_result'].includes(state.section)&&b.dataset.shTab==='academy')));
    if(preview()){
      el().querySelectorAll('#shContent form input,#shContent form textarea,#shContent form select,#shContent form button,#shContent [data-sh-claim],#shContent [data-sh-stage],#shContent [data-sh-prospect-stage],#shContent [data-sh-coach-status]').forEach(node=>{node.disabled=true;});
    }
  }
  async function load(){
    if(!el()||state.loading)return;
    state.loading=true;state.lastPollAt=Date.now();
    if(!state.initialized){if(manager())state.section='leadership';el().innerHTML=root();el().addEventListener('click',click);el().addEventListener('submit',submit);el().addEventListener('change',change);el().addEventListener('input',input);state.initialized=true;
      // Poll only while Sales HQ is visible, skipping active edits. No push permission requested.
      window.setInterval(()=>{
        const visible=document.visibilityState==='visible'&&document.querySelector('#sales_hq')?.classList.contains('active');
        if(!visible||state.loading||Date.now()-state.lastPollAt<120000||document.activeElement?.closest('#shContent form'))return;
        state.lastPollAt=Date.now();load().catch(showError);
      },120000);
    }
    const msg=$('shMessage');msg.textContent='Loading Sales HQ…';
    const okay=await fetchAll();state.loading=false;
    // Rebuild header navigation with the loaded rep roster for preview selector.
    if(owner()&&state.previewRepId&&!eligibleTeam().some(t=>t.id===state.previewRepId))state.previewRepId='';
    el().innerHTML=root();
    if(okay)$('shMessage').textContent=(!state.operationsInstalled&&owner())?'Sales HQ Operations setup pending. Apply DTOS-SALES-HQ-OPERATIONS-v7.25.0.sql in Supabase.':'';
    else $('shMessage').textContent='Sales HQ setup / permissions: '+state.lastLoadError;
    refreshSection();
    if(!actualManager()&&!preview()){
      const availableIds=rows('hot').filter(l=>!l.claimed_by).map(l=>l.lead_id);
      if(state.lastHotIds!==null){const newlyReleased=availableIds.filter(id=>!state.lastHotIds.includes(id));
        if(newlyReleased.length)notify(`${newlyReleased.length} new approved Sales HQ lead${newlyReleased.length===1?'':'s'} available.`);
      }
      state.lastHotIds=availableIds;
      const due=pendingTasks(user()).filter(t=>new Date(t.at)<=new Date()).length;
      const todayKey=new Date().toLocaleDateString('en-CA');
      if(due&&state.lastNudgeDate!==todayKey){state.lastNudgeDate=todayKey;notify(`${due} Sales HQ follow-up${due===1?'':'s'} due. Open My Tasks.`);}
    }
  }
  async function guarded(promise,success){if(preview())return notify('Read-only rep preview; no changes saved.');try{const{error}=await promise;if(error)throw error;notify(success);await load()}catch(e){showError(e)}}
  function showError(e){console.error('Sales HQ:',e);const m=$('shMessage');if(m)m.textContent='Sales HQ: '+(e?.message||String(e));notify('Could not save Sales HQ change. See message at top.');}
  function click(event){const b=event.target.closest('button');if(!b)return;
    if(preview()&&(b.dataset.shClaim||b.dataset.shDisable||b.dataset.shCompleteTask||b.dataset.shQuiz))return notify('Rep Preview is read-only.');
    if(b.dataset.shCompleteTask){
      const [taskType,taskId,taskAt]=b.dataset.shCompleteTask.split('|');
      if(!['prospect','activity'].includes(taskType)||!taskId||!taskAt)return;
      b.disabled=true;
      guarded(sb.from('sales_hq_followup_completions').upsert({rep_id:user(),task_type:taskType,task_id:taskId,due_at:taskAt},{onConflict:'rep_id,task_type,task_id,due_at'}),'Follow-up marked complete.');return;
    }
    if(b.dataset.shTab){if(b.dataset.shTab==='management'&&!manager())return;state.section=b.dataset.shTab;state.resourceId=null;state.rewardId=null;refreshSection();return;}
    if(b.dataset.shBack){state.section=b.dataset.shBack;refreshSection();return;}
    if(b.dataset.shOpenKind){state.kind=b.dataset.shOpenKind;state.search='';state.section='knowledge';refreshSection();return;}
    if(b.dataset.shReward){state.rewardId=b.dataset.shReward;state.section='reward_detail';refreshSection();return;}
    if(b.dataset.shKind){state.kind=b.dataset.shKind;refreshSection();return;}
    if(b.dataset.shAction==='refresh'){load();return;}
    if(b.dataset.shClaim){const id=b.dataset.shClaim;b.disabled=true;sb.rpc('sales_hq_claim_hot_lead',{p_lead_id:id}).then(async r=>{if(r.error)throw r.error;if(!r.data)throw new Error('Lead is already claimed or no longer eligible.');notify('Hot lead claimed.');await load()}).catch(showError);return;}
    if(b.dataset.shResource){const c=rows('content').find(c=>c.id===b.dataset.shResource);if(!c)return;state.resourceBack=state.section==='academy'?'academy':state.section==='dashboard'?'dashboard':'knowledge';state.resourceId=c.id;state.section='resource';refreshSection();return;}
    if(b.dataset.shFilm){state.film=b.dataset.shFilm;refreshSection();return;}
    if(b.dataset.shQuiz){openQuiz(b.dataset.shQuiz);return;}
    if(b.hasAttribute('data-sh-close-resource')){state.section='knowledge';refreshSection();return;}
    if(b.dataset.shCopy){const c=rows('content').find(c=>c.id===b.dataset.shCopy);if(c)navigator.clipboard?.writeText(c.body).then(()=>notify('Copied text.')).catch(()=>notify('Copy unavailable on this device.'));return;}
    if(b.dataset.shDisable&&manager()){if(!window.confirm('Remove this hot lead from the Sales HQ pool? The original lead will not be deleted.'))return;guarded(sb.from('sales_hq_hot_pool').update({enabled:false}).eq('lead_id',b.dataset.shDisable),'Removed from Sales HQ pool.');return;}
  }
  async function submit(e){if(!e.target.id?.startsWith('sh'))return;e.preventDefault();if(preview())return notify('Read-only rep preview.');const form=e.target,id=form.id;const data=Object.fromEntries(new FormData(form).entries());
    const trim=x=>String(x??'').trim();const ts=x=>x?new Date(x).toISOString():null;
    if(id==='shQuizForm'){
      if(!state.quizData?.questions?.length)return notify('Assessment unavailable.');
      const ans={};for(const item of state.quizData.questions){const picked=form.querySelector('input[name="q'+item.id+'"]:checked');if(picked)ans[item.id]=Number(picked.value);}
      if(Object.keys(ans).length<state.quizData.questions.length)return notify('Answer every question to submit.');
      try{const result=await sb.rpc('sales_hq_submit_quiz',{p_slug:state.quizSlug,p_answers:ans});if(result.error)throw result.error;state.quizResult=result.data;state.section='quiz_result';await fetchAll();refreshSection();notify('Assessment graded and recorded.');}catch(err){showError(err);}return;
    }
    if(id==='shCertForm'&&owner()){
      if(data.status==='approved'&&!window.confirm('Confirm this representative completed supervised practice and is approved for independent field representation?'))return;
      await guarded(sb.from('sales_hq_certifications').upsert({rep_id:data.rep_id,status:data.status,manager_notes:trim(data.manager_notes)},{onConflict:'rep_id'}),'Certification review saved with audit history.');return;
    }
    if(id==='shQuoteLinkForm'&&owner()){
      const quoteId=trim(data.older_quote_id)||data.quote_id;
      if(!data.opportunity_id||!quoteId)return notify('Choose an opportunity and a saved quote, or enter an older quote ID.');
      if(!window.confirm('Link this opportunity to the chosen saved quote? Existing invoice and customer data will not change.'))return;
      await guarded(sb.from('sales_hq_quote_links').upsert({opportunity_id:data.opportunity_id,quote_id:quoteId},{onConflict:'opportunity_id'}),'Quote linked to Sales HQ opportunity.');return;
    }
    if(id==='shPaymentReviewForm'&&owner()){
      if(!data.id)return notify('Select a linked opportunity.');
      if(data.payment_review==='reviewed_paid'&&(!Number(data.paid_amount)||trim(data.evidence_notes).length<8))return notify('Enter the paid amount and an 8-character or longer evidence reference.');
      if(data.payment_review==='reviewed_paid'&&!window.confirm('Have you personally verified the payment in Square? This records an owner attestation, not a Square sync.'))return;
      await guarded(sb.from('sales_hq_quote_links').update({payment_review:data.payment_review,paid_amount:data.payment_review==='reviewed_paid'?Number(data.paid_amount):null,evidence_notes:trim(data.evidence_notes)}).eq('id',data.id),'Owner payment review recorded.');return;
    }
    if(id==='shCoachForm'&&manager()){
      if(!data.rep_id)return notify('Choose a rep.');
      await guarded(sb.from('sales_hq_coaching_notes').insert({rep_id:data.rep_id,manager_id:user(),strengths:trim(data.strengths),focus_area:trim(data.focus_area),next_action:trim(data.next_action),review_date:data.review_date||null,status:'active'}),'Private coaching plan saved.');return;
    }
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
    if(field.id==='shOwnerPreview'&&owner()){
      const next=eligibleTeam().some(t=>t.id===field.value)?field.value:'';
      state.previewRepId=next;state.section=next?'dashboard':'leadership';state.repFilter=next;state.resourceId=null;state.quizResult=null;
      el().innerHTML=root();refreshSection();return;
    }
    if(preview()&&(field.dataset.shCoachStatus||field.dataset.shProspectStage||field.dataset.shStage))return notify('Read-only rep preview.');
    if(field.dataset.shCoachStatus&&manager()){guarded(sb.from('sales_hq_coaching_notes').update({status:field.value}).eq('id',field.dataset.shCoachStatus),'Coaching action updated.');return;}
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
  function setSection(section){if(['management','leadership','reporting'].includes(section)&&!manager())return;state.section=section;state.resourceId=null;state.rewardId=null;refreshSection()}
  return {load,setSection};
}
