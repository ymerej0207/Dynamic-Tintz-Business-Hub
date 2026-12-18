import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import {initReports} from "./reports-dashboard.js";
import {initSalesHQ} from "./sales-hq.js";
let operationsCache=[],teamTimeCache=[];
const sb=createClient("https://jypfmjuesuezlmgfmrjq.supabase.co","sb_publishable_pAu0w7YvY4vk5sMect4LQw_-SG6ngls",{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}),$=id=>document.getElementById(id);let session,profile,leads=[];
function toast(m){$("toast").textContent=m;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),1800)}
const reporting=initReports({sb,notify:toast});
const salesHQ=initSalesHQ({sb,notify:toast,getUser:()=>session?.user,getProfile:()=>profile});
function esc(s){return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]))}
function when(v){return v?new Date(v).toLocaleString():"—"}function owner(){return ["owner","manager"].includes(profile.role)}
async function login(){$("message").textContent="Signing in…";let{error}=await sb.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});$("message").textContent=error?error.message:""}
async function reset(){let e=$("email").value.trim();if(!e)return $("message").textContent="Enter your email first.";let{error}=await sb.auth.resetPasswordForEmail(e,{redirectTo:location.href});$("message").textContent=error?error.message:"Password reset sent."}
function lastViewKey(){return `dt.lastView.${session?.user?.id||"guest"}`}
function allowedView(id){
  const ownerViews=['owner','leads','auto_referral','reports','followups','quotes','optimizer','rollcalculator','inventory','operations','contentstudio','shortcuts','team','account','sales_hq'];
  const employeeViews=['employee','time','account'];
  if(profile?.role==='sales')return ['sales_hq','account'].includes(id)&&!!$(id);
  return (owner()?ownerViews:employeeViews).includes(id)&&!!$(id);
}
function navigationViewMap(){
  return owner()
    ?{owner:'dashboard',sales_hq:'salesHQ.load',leads:'loadLeads',auto_referral:'autoReferralUpdate',reports:'reporting.load',followups:'loadFollowups',quotes:'loadQuotes',optimizer:'loadRollOptimizer',rollcalculator:'renderRollCalculator',inventory:'loadInventory',operations:'loadOperations',contentstudio:'loadContentStudioPage',shortcuts:'renderShortcuts',team:'loadTeam',account:'account'}
    :(profile?.role==='sales'?{sales_hq:'salesHQ.load',account:'account'}:{employee:'loadEmployee',time:'loadTime',account:'account'});
}
function auditNavigation(){
  let missing=[];
  for(let [id,loader] of Object.entries(navigationViewMap())){
    if(!$(id))missing.push(`${id}: missing view`);
    if(loader!=='account'&&typeof globalThis[loader]==='undefined'){
      // Module functions are lexical rather than global; existence is validated at build time.
    }
  }
  if(missing.length)console.error('Dynamic Tintz navigation audit failed:',missing);
  else console.info('Dynamic Tintz navigation audit: all permitted pages exist.');
  return missing;
}
async function enter(){let{data,error}=await sb.from("profiles").select("*").eq("id",session.user.id).single();if(error)throw error;profile=data;$("auth").classList.add("hidden");$("app").classList.remove("hidden");$("userline").textContent=`${profile.full_name||profile.email} • ${profile.role}`;$("accountInfo").innerHTML=`<b>${esc(profile.full_name)}</b><br>${esc(profile.email)}<br><span class="pill">${profile.role}</span>`;renderNav();auditNavigation();setupEmployeeAdmin();if(owner()){$("calendarIntegrationCard")?.classList.remove("hidden");$("icloudCalendarCard")?.classList.remove("hidden");$("googleLsaCard")?.classList.remove("hidden");}let saved=localStorage.getItem(lastViewKey()),fallback=owner()?"owner":profile.role==='sales'?'sales_hq':"employee";show(saved&&allowedView(saved)?saved:fallback)}

const VAPID_PUBLIC_KEY='BAVc1W5wH-ch_X7G_t2gwEzV5QQejck8Mc05JQj8ghLnx9pbD98QFoGB_M6DvtDXwDGruqXo33c2oLtmV8U-LoY';
function base64UrlToUint8Array(value){
  let padding='='.repeat((4-value.length%4)%4),base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/');
  let raw=atob(base64),out=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
  return out;
}
function pushSupported(){
  return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
}
async function getPushSubscription(){
  if(!pushSupported())return null;
  let reg=await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
async function syncPushNotificationUI(){
  let st=$('pushNotificationStatus'),msg=$('pushNotificationMessage'),enable=$('enablePushNotifications'),
      disable=$('disablePushNotifications'),test=$('testPushNotification');
  if(!st)return;
  if(!pushSupported()){
    st.textContent='Not Supported';msg.textContent='This browser/device does not support PWA push notifications.';enable.disabled=true;disable.disabled=true;test.disabled=true;return;
  }
  let sub=await getPushSubscription();
  let permission=Notification.permission;
  if(sub){
    let {data:prefs}=await sb.from('push_subscriptions').select('notify_new_leads,notify_followups,notify_assignments,notify_job_tomorrow,notify_job_soon,notify_schedule_changes,notify_low_inventory').eq('endpoint',sub.endpoint).maybeSingle();
    if(prefs){
      if($('notifyNewLeads'))$('notifyNewLeads').checked=prefs.notify_new_leads!==false;
      if($('notifyFollowups'))$('notifyFollowups').checked=prefs.notify_followups!==false;
      if($('notifyAssignments'))$('notifyAssignments').checked=prefs.notify_assignments!==false;
      if($('notifyJobTomorrow'))$('notifyJobTomorrow').checked=prefs.notify_job_tomorrow!==false;
      if($('notifyJobSoon'))$('notifyJobSoon').checked=prefs.notify_job_soon===true;
      if($('notifyScheduleChanges'))$('notifyScheduleChanges').checked=prefs.notify_schedule_changes!==false;
      if($('notifyLowInventory'))$('notifyLowInventory').checked=prefs.notify_low_inventory!==false;
    }
  }
  st.textContent=sub&&permission==='granted'?'Enabled':permission==='denied'?'Blocked':'Off';
  enable.disabled=permission==='denied';
  disable.disabled=!sub;
  test.disabled=!sub;
  if(permission==='denied')msg.textContent='Notifications are blocked in this device/browser settings.';
  else if(sub)msg.textContent='This device is registered for free push notifications.';
  else msg.textContent='Notifications are not enabled on this device yet.';
}
async function savePushSubscription(sub){
  let json=sub.toJSON(),keys=json.keys||{};
  let payload={
    user_id:session.user.id,
    endpoint:json.endpoint,
    p256dh:keys.p256dh||'',
    auth:keys.auth||'',
    user_agent:navigator.userAgent,
    active:true,
    notify_new_leads:$('notifyNewLeads')?.checked!==false,
    notify_followups:$('notifyFollowups')?.checked!==false,
    notify_assignments:$('notifyAssignments')?.checked!==false,
    notify_job_tomorrow:$('notifyJobTomorrow')?.checked!==false,
    notify_job_soon:$('notifyJobSoon')?.checked===true,
    notify_schedule_changes:$('notifyScheduleChanges')?.checked!==false,
    notify_low_inventory:$('notifyLowInventory')?.checked!==false,
    updated_at:new Date().toISOString()
  };
  let{error}=await sb.from('push_subscriptions').upsert(payload,{onConflict:'endpoint'});
  if(error)throw error;
}
async function enablePushNotifications(){
  if(!pushSupported())return toast('Push notifications are not supported on this device.');
  try{
    let permission=await Notification.requestPermission();
    if(permission!=='granted'){await syncPushNotificationUI();return toast('Notification permission was not granted.')}
    let reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlToUint8Array(VAPID_PUBLIC_KEY)});
    await savePushSubscription(sub);
    await syncPushNotificationUI();
    toast('Notifications enabled on this device.');
  }catch(e){console.error('Enable push:',e);toast('Could not enable notifications: '+(e?.message||String(e)))}
}
async function disablePushNotifications(){
  try{
    let sub=await getPushSubscription();
    if(sub){
      await sb.from('push_subscriptions').update({active:false,updated_at:new Date().toISOString()}).eq('endpoint',sub.endpoint);
      await sub.unsubscribe();
    }
    await syncPushNotificationUI();
    toast('Notifications disabled on this device.');
  }catch(e){toast('Could not disable notifications: '+(e?.message||String(e)))}
}
async function savePushPreferences(){
  try{
    let sub=await getPushSubscription();if(!sub)return;
    await sb.from('push_subscriptions').update({
      notify_new_leads:$('notifyNewLeads')?.checked!==false,
      notify_followups:$('notifyFollowups')?.checked!==false,
      notify_assignments:$('notifyAssignments')?.checked!==false,
      notify_job_tomorrow:$('notifyJobTomorrow')?.checked!==false,
      notify_job_soon:$('notifyJobSoon')?.checked===true,
      notify_schedule_changes:$('notifyScheduleChanges')?.checked!==false,
      notify_low_inventory:$('notifyLowInventory')?.checked!==false,
      updated_at:new Date().toISOString()
    }).eq('endpoint',sub.endpoint);
    toast('Notification preference saved.');
  }catch(e){console.warn('Push preference:',e)}
}
async function testPushNotification(){
  try{
    let{data,error}=await sb.functions.invoke('push-notify',{body:{action:'test'}});
    if(error)throw error;
    if(data?.ok===false)throw new Error(data.error||'Test notification failed.');
    toast('Test notification sent.');
  }catch(e){toast('Test notification failed: '+(e?.message||String(e)))}
}

function navIcon(name){
  const icons={
    home:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5v8a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    leads:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4h-3A1.5 1.5 0 0 0 3 5.5C3 14.06 9.94 21 18.5 21a1.5 1.5 0 0 0 1.5-1.5v-3l-4-1.2-1.2 2.1a13.6 13.6 0 0 1-8.2-8.2L8.7 8z"/></svg>',
    quotes:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v5h5M9 12h7M9 16h7"/></svg>',
    schedule:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 14h2M12 14h2M16 14h2M8 18h2M12 18h2"/></svg>',
    inventory:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 4.5-9 4.5-9-4.5z"/><path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5"/></svg>',
    more:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
    clock:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/></svg>',
    account:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/></svg>'
  };return icons[name]||icons.more
}
function moreViews(){return ['reports','inventory','followups','optimizer','contentstudio','shortcuts','team','sales_hq','auto_referral','account']}
function openMoreMenu(){
  if(!owner())return show('account');
  $('moreMenu')?.classList.add('show');
}
function closeMoreMenu(){$('moreMenu')?.classList.remove('show')}
function renderNav(){
  let t=owner()
    ?[['owner','home','Home'],['leads','leads','Leads'],['quotes','quotes','Quotes'],['operations','schedule','Schedule'],['more','more','More']]
    :(profile?.role==='sales'?[['sales_hq','home','Sales HQ'],['account','account','Account']]:[['employee','home','Home'],['time','clock','Clock'],['account','account','Account']]);
  $("nav").style.gridTemplateColumns=`repeat(${t.length},1fr)`;
  $("nav").innerHTML=t.map(x=>`<button data-v="${x[0]}"><b class="nav-icon">${navIcon(x[1])}</b><span>${x[2]}</span></button>`).join('');
  /* Navigation clicks are handled by delegated app-level routing. */
}
// Automotive referral handoff: deliberately ephemeral. No database, localStorage or autosave calls.
// Kevin's provided pricing chart. Do not infer which truck/SUV standard rate applies.
const AUTO_REFERRAL_RATES=Object.freeze({
  car_standard:{price:225,film:'Standard',coverage:'Car: sides and rear'},
  car_ceramic:{price:425,film:'Ceramic',coverage:'Full car package',note:'Kevin calls this a full-car package. Confirm whether the windshield is included before promising it.'},
  truck_standard_250:{price:250,film:'Standard',coverage:'Truck / SUV: sides and rear',note:'Chart lists $250 / $265 for trucks/SUVs without an explanation. Confirm which applies with Kevin.'},
  truck_standard_265:{price:265,film:'Standard',coverage:'Truck / SUV: sides and rear',note:'Chart lists $250 / $265 for trucks/SUVs without an explanation. Confirm which applies with Kevin.'},
  truck_ceramic:{price:450,film:'Ceramic',coverage:'Full truck / SUV package',note:'Confirm whether the windshield is included before promising it.'},
  single_standard:{price:175,film:'Standard',coverage:'Single cab truck / coupe'},
  single_ceramic:{price:325,film:'Ceramic',coverage:'Single cab truck / coupe'},
  front2_standard:{price:100,film:'Standard',coverage:'Two front windows'},
  front2_ceramic:{price:160,film:'Ceramic',coverage:'Two front windows'},
  windshield:{price:200,film:'Ceramic',coverage:'Front windshield'},
  eyebrow:{price:60,film:'Not specified',coverage:'Eyebrow strip',note:'The chart does not specify standard versus ceramic for the eyebrow strip.'},
  removal_full:{price:150,film:'Removal only',coverage:'Full tint removal'},
  removal_side:{price:25,film:'Removal only',coverage:'Single side window tint removal'},
  removal_rear:{price:80,film:'Removal only',coverage:'Rear windshield tint removal'},
  boat:{price:400,film:'Not specified',coverage:'Boat tinting',note:'The chart does not specify standard versus ceramic for boats; confirm film type with Kevin.'},
  tractor_standard:{price:800,film:'Standard',coverage:'Tractor tinting'},
  tractor_ceramic:{price:1200,film:'Ceramic',coverage:'Tractor tinting'},
  equipment:{price:null,film:'Not specified',coverage:'Other equipment',note:'Kevin lists other equipment STARTING at $500. Ask Kevin for a specific quote before giving a final price.'},
  semi_standard:{price:200,film:'Standard',coverage:'Semi truck: sides and rear'},
  semi_ceramic:{price:400,film:'Ceramic',coverage:'Semi truck: sides and rear'}
});
const AUTO_REFERRAL_EXTRAS=Object.freeze({
  windshield:{price:200,label:'Front windshield (Ceramic)'},
  eyebrow:{price:60,label:'Eyebrow strip'},
  removal_full:{price:150,label:'Full tint removal'},
  removal_side:{price:25,label:'Single side window tint removal'},
  removal_rear:{price:80,label:'Rear windshield tint removal'}
});
const autoReferralMoney=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function autoReferralExtras(){
  return [...document.querySelectorAll('#autoReferralForm input[name="arExtra"]:checked:not(:disabled)')]
    .map(input=>({key:input.value,...AUTO_REFERRAL_EXTRAS[input.value]})).filter(x=>Number.isFinite(x.price));
}
function autoReferralRate(){return AUTO_REFERRAL_RATES[$('arRate')?.value]||null;}
function autoReferralSyncExtras(){
  const base=$('arRate')?.value||'';
  const selected=new Set([...document.querySelectorAll('#autoReferralForm input[name="arExtra"]:checked')].map(i=>i.value));
  const fullRemoval=selected.has('removal_full');
  const individualRemoval=selected.has('removal_side')||selected.has('removal_rear');
  document.querySelectorAll('#autoReferralForm input[name="arExtra"]').forEach(input=>{
    let blocked=input.value===base;
    if(base==='removal_full'&&input.value.startsWith('removal_'))blocked=true;
    if(base.startsWith('removal_')&&input.value==='removal_full')blocked=true;
    if(input.value==='removal_full'&&individualRemoval)blocked=true;
    if(['removal_side','removal_rear'].includes(input.value)&&fullRemoval)blocked=true;
    if(blocked)input.checked=false;
    input.disabled=blocked;
  });
}
function autoReferralCalculated(){
  const rate=autoReferralRate();
  const rawMiles=String($('arTravel')?.value||'').trim();
  const miles=rawMiles===''?0:Number(rawMiles);
  const milesValid=Number.isFinite(miles)&&miles>=0&&miles<=1000;
  const extras=autoReferralExtras();
  const subtotal=rate&&Number.isFinite(rate.price)?rate.price:null;
  return {rate,miles,milesValid,extras,subtotal,total:subtotal!==null&&milesValid?Math.round((subtotal+extras.reduce((sum,x)=>sum+x.price,0)+miles)*100)/100:null};
}
function autoReferralRateChanged(){
  const rate=autoReferralRate();
  if(rate){$('arFilm').value=rate.film;$('arWindows').value=rate.coverage;}
  autoReferralSyncExtras();
  $('arPrice').dataset.priceMode='auto';
  autoReferralRecalculate();
}
function autoReferralFilmChanged(){
  const rate=autoReferralRate();
  if(rate&&rate.film!=='Not specified'&&rate.film!==$('arFilm').value){
    $('arRate').value='custom';
    $('arPrice').value='';
    $('arPrice').dataset.priceMode='manual';
    autoReferralSyncExtras();
  }
  autoReferralUpdate();
}
function autoReferralRecalculate(){
  const calc=autoReferralCalculated(),priceInput=$('arPrice');
  if(!priceInput)return;
  if(calc.total!==null){priceInput.value=calc.total.toFixed(2);priceInput.dataset.priceMode='auto';}
  else if(priceInput.dataset.priceMode==='auto')priceInput.value='';
  autoReferralUpdate();
}
function autoReferralPriceChanged(){
  $('arPrice').dataset.priceMode='manual';
  autoReferralUpdate();
}
function autoReferralRead(){
  const val=id=>String($(id)?.value||'').trim();
  const rate=autoReferralRate();
  return {
    name:val('arCustomer'),phone:val('arPhone'),year:val('arYear'),make:val('arMake'),
    model:val('arModel'),film:val('arFilm'),windows:val('arWindows'),price:val('arPrice'),
    service:rate?rate.coverage:(val('arRate')==='custom'?'Custom service':'Unspecified service'),
    extras:autoReferralExtras(),travelMiles:val('arTravel'),notes:val('arNotes'),rateKey:val('arRate')
  };
}
function autoReferralMessage(data){
  const price=Number(data.price);
  const vehicle=[data.year,data.make,data.model].join(' ');
  const lines=[
    'Hey Kevin, I have another automotive tint referral for you.',
    '',
    `Customer: ${data.name}`,
    `Phone: ${data.phone}`,
    `Vehicle: ${vehicle}`,
    `Film requested: ${data.film}`,
    `Service: ${data.service}`,
    `Windows / coverage: ${data.windows}`
  ];
  if(data.extras.length)lines.push(`Additional services: ${data.extras.map(x=>x.label).join(', ')}`);
  if(Number(data.travelMiles)>0)lines.push($('arPrice')?.dataset.priceMode==='manual'?`Travel: ${data.travelMiles} miles at $1/mile (confirm if included in the quoted total)`:`Travel included: ${data.travelMiles} miles at $1/mile`);
  lines.push(`Price quoted: $${autoReferralMoney(price)}`);
  if(data.rateKey==='equipment')lines.push('Other equipment starts at $500 on your chart; please confirm the final price.');
  if(['truck_standard_250','truck_standard_265'].includes(data.rateKey))lines.push('Please confirm which truck/SUV standard rate applies ($250 or $265).');
  if(data.notes)lines.push(`Additional details: ${data.notes}`);
  lines.push('','Can you reach out to them directly to get them scheduled? Thanks, Jeremy.');
  return lines.join('\n');
}
function autoReferralUpdate(){
  if(!$('autoReferralForm'))return;
  const d=autoReferralRead(),calc=autoReferralCalculated(),missing=[];
  if(!d.name)missing.push('name');
  if(!d.phone)missing.push('phone number');
  if(!/^\d{4}$/.test(d.year)||Number(d.year)<1900||Number(d.year)>new Date().getFullYear()+2)missing.push('valid vehicle year');
  if(!d.make)missing.push('make');
  if(!d.model)missing.push('model');
  if(!d.rateKey)missing.push('service');
  if(!d.film)missing.push('film choice');
  if(!d.windows)missing.push('requested windows');
  if(!calc.milesValid)missing.push('valid travel miles');
  if(!d.price||!Number.isFinite(Number(d.price))||Number(d.price)<=0||Number(d.price)>999999)missing.push('valid quoted price');
  const good=missing.length===0;
  $('arMessage').value=good?autoReferralMessage(d):'';
  $('arCopy').disabled=!good;
  $('arShare').disabled=!good;
  $('arStatus').textContent=good?'Ready. Review the quoted amount, then copy or share with Kevin.':`Missing: ${missing.join(', ')}.`;
  $('arStatus').classList.toggle('ready',good);
  const hint=$('arRateHint'),calcLabel=$('arCalculation'),reset=$('arRecalculate');
  if(hint){
    const note=calc.rate?.note||(!d.rateKey?'Select a package to use Kevin\'s current chart.':d.rateKey==='custom'?'Custom price: confirm the amount with Kevin.':'');
    hint.textContent=note||'Price from Kevin\'s provided chart. Verify coverage with him before confirming a booking.';
    hint.classList.toggle('caution',!!calc.rate?.note||d.rateKey==='custom');
  }
  const manuallySet=$('arPrice')?.dataset.priceMode==='manual';
  if(calcLabel){
    const parts=[];
    if(calc.subtotal!==null)parts.push(`Package $${autoReferralMoney(calc.subtotal)}`);
    for(const x of calc.extras)parts.push(`${x.label} $${autoReferralMoney(x.price)}`);
    if(calc.miles>0&&calc.milesValid)parts.push(`Travel $${autoReferralMoney(calc.miles)}`);
    calcLabel.textContent=calc.total!==null?`${parts.join(' + ')} = $${autoReferralMoney(calc.total)}${manuallySet?' (manual quoted price entered above)':''}`:d.rateKey==='equipment'?'Starting at $500. Enter the amount Kevin confirmed.':d.rateKey==='custom'?'Enter Kevin-confirmed pricing manually.':'Select a chart-priced service to calculate the amount.';
  }
  if(reset){reset.hidden=!manuallySet||calc.total===null;reset.disabled=calc.total===null;}
}
async function autoReferralCopy(){
  autoReferralUpdate();
  const msg=$('arMessage')?.value;
  if(!msg)return toast('Finish the required fields first.');
  try{
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(msg);
    else{
      const target=$('arMessage');target.focus();target.select();
      if(!document.execCommand('copy'))throw new Error('Copy not available');
      target.setSelectionRange(0,0);
    }
    toast('Message copied for Kevin.');
  }catch(e){
    $('arStatus').textContent='Copy blocked by this browser. Select the message above to copy it manually.';
    $('arMessage')?.select();
  }
}
async function autoReferralShare(){
  autoReferralUpdate();
  const text=$('arMessage')?.value;
  if(!text)return toast('Finish the required fields first.');
  if(!navigator.share)return autoReferralCopy();
  try{await navigator.share({text});}
  catch(e){if(e?.name!=='AbortError')toast('Share unavailable. Try Copy Message instead.');}
}
function autoReferralClear(shouldFocus=true){
  $('autoReferralForm')?.reset();
  if($('arPrice'))$('arPrice').dataset.priceMode='auto';
  autoReferralSyncExtras();
  autoReferralUpdate();
  if(shouldFocus)$('arCustomer')?.focus({preventScroll:true});
}
async function show(id){if(!$(id)||!allowedView(id))id=owner()?'owner':profile?.role==='sales'?'sales_hq':'employee';if(id!=='quotes'&&typeof closeQuickShot==='function')closeQuickShot();closeMoreMenu();localStorage.setItem(lastViewKey(),id);document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));$(id).classList.add('active');document.querySelectorAll('#nav button').forEach(b=>{let active=b.dataset.v===id||(b.dataset.v==='more'&&moreViews().includes(id));b.classList.toggle('active',active)});if(id==='owner'){dashboard();loadCleaningApprovals()}if(id==='leads')loadLeads();if(id==='auto_referral'){autoReferralUpdate();window.scrollTo(0,0)}if(id==='reports')reporting.load();if(id==='sales_hq')salesHQ.load();if(id==='followups')loadFollowups();if(id==='time')loadTime();if(id==='employee')loadEmployee();if(id==='team')loadTeam();if(id==='quotes'){loadQuotes();renderMeasures();setTimeout(()=>restoreQuoteDraftIfNeeded(),40)}if(id==='optimizer')loadRollOptimizer();if(id==='rollcalculator')renderRollCalculator();if(id==='inventory')loadInventory();if(id==='shortcuts')renderShortcuts();if(id==='operations')loadOperations();if(id==='contentstudio')loadContentStudioPage();if(id==='account'&&owner()){loadEmployeeAdmin();loadGoogleLsaStatus();loadCalendarStatus();loadIcloudCalendarStatus();syncPushNotificationUI()}}
function mondayWeekBounds(reference=new Date()){
  let d=new Date(reference);d.setHours(0,0,0,0);
  let day=d.getDay(),diff=day===0?-6:1-day;
  let start=new Date(d);start.setDate(d.getDate()+diff);
  let end=new Date(start);end.setDate(start.getDate()+7);
  return {start,end};
}
function homeWeekDateKey(value){
  if(!value)return '';
  let d=new Date(value);
  if(Number.isNaN(d.getTime()))return '';
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
async function loadHomeWeekIcloudEvents(start,end){
  let ids=typeof getIcloudViewCalendarIds==='function'?getIcloudViewCalendarIds():[];
  if(!ids.length)return [];
  try{
    let{data,error}=await sb.functions.invoke('icloud-calendar-events',{body:{
      calendar_ids:ids,start:start.toISOString(),end:end.toISOString()
    }});
    if(error||data?.ok===false)throw new Error(error?.message||data?.error||'Could not load view-only iCloud events.');
    return (data.events||[]).map(e=>({...e,_external:true}));
  }catch(e){
    console.warn('Home week iCloud events:',e);
    return [];
  }
}
/* v7.20.0: Homepage presentation only. Reuses existing business data and navigation. */
let homeSelectedDate=new Date(),homeScheduleFilter='all',homeWeekCache=null;
function homeScheduleEntryKind(entry){
  if(entry.kind==='external')return 'personal';
  let job=entry.value||{},type=String(job.appointment_type||'').trim().toLowerCase(),title=String(job.title||'');
  if(type==='estimate'||/\b(on.?site\s+)?estimate\b/i.test(title))return 'estimate';
  if(/\bclean(ing)?\b/i.test(title))return 'cleaning';
  return 'install';
}
function homeScheduleEntries(jobs=[],external=[]){
  return [
    ...jobs.filter(j=>j.scheduled_start).map(j=>({kind:'job',date:j.scheduled_start,value:j})),
    ...external.filter(e=>e.start).map(e=>({kind:'external',date:e.start,value:e}))
  ].sort((a,b)=>new Date(a.date)-new Date(b.date));
}
function homeScheduleEntryText(entry){
  let e=entry.value||{};
  return entry.kind==='external'?String(e.summary||'Personal Event'):String(e.title||'Scheduled Job');
}
function homeScheduleEntryTime(entry){
  if(entry.kind==='external'&&entry.value?.all_day)return 'ALL DAY';
  return new Date(entry.date).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
}
function homeScheduleEntryMarkup(entry){
  let kind=homeScheduleEntryKind(entry),title=homeScheduleEntryText(entry),location=entry.kind==='job'?entry.value.service_address||'':entry.value.location||'',
      kindLabel={estimate:'ESTIMATE',install:'INSTALL',cleaning:'CLEANING',personal:'PERSONAL'}[kind]||'JOB';
  return `<button class="dt-home-agenda-row" data-homescheduledate="${esc(homeWeekDateKey(entry.date))}" data-go="operations">
    <time>${esc(homeScheduleEntryTime(entry))}</time><span class="dt-home-agenda-status ${kind}">${kindLabel}</span>
    <span class="dt-home-agenda-title"><b>${esc(title)}</b><small>${esc(location||String(entry.value?.status||''))}</small></span><span class="dt-home-agenda-chevron">›</span>
  </button>`;
}
function renderHomeWeekSchedule(jobs,external,start,end){
  let strip=$('homeWeekStrip'),range=$('homeWeekRange');if(!strip)return;
  let endDisplay=new Date(end);endDisplay.setDate(endDisplay.getDate()-1);
  if(range)range.textContent=`${start.toLocaleDateString([],{month:'short',day:'numeric'})} – ${endDisplay.toLocaleDateString([],{month:'short',day:'numeric'})}`;
  let entries=homeScheduleEntries(jobs||[],external||[]),byDate={};
  entries.forEach(x=>(byDate[homeWeekDateKey(x.date)]??=[]).push(x));
  let days=[];
  for(let i=0;i<7;i++){
    let d=new Date(start);d.setDate(d.getDate()+i);days.push({d,key:homeWeekDateKey(d),items:byDate[homeWeekDateKey(d)]||[]});
  }
  strip.innerHTML=days.map(({d,key,items})=>{
    let job=items[0],detail=job?`${homeScheduleEntryText(job)}${items.length>1?` +${items.length-1} more`:''}`:'Open',
        kind=job?homeScheduleEntryKind(job):'open',label={estimate:'Estimate',install:'Installation',cleaning:'Cleaning',personal:'Personal',open:'No appointments'}[kind];
    return `<button class="dt-home-week-row ${key===homeWeekDateKey(new Date())?'today':''}" data-go="operations" data-homeweekdate="${key}">
      <span class="dt-home-week-day"><b>${esc(d.toLocaleDateString([],{weekday:'short'}))}</b><small>${esc(d.toLocaleDateString([],{month:'short',day:'numeric'}))}</small></span>
      <span class="dt-home-week-kind ${kind}">${esc(label)}</span><span class="dt-home-week-title">${esc(detail)}</span><span class="dt-home-week-chevron">›</span>
    </button>`;
  }).join('');
  strip.querySelectorAll('[data-homeweekdate]').forEach(b=>b.onclick=()=>{
    try{sessionStorage.setItem('dynamicTintzOperationsDate',b.dataset.homeweekdate||'')}catch{}
    show('operations');
  });
}
async function renderHomeSelectedDay(){
  let host=$('homeTodaySchedule');if(!host)return;
  let d=new Date(homeSelectedDate);
  d.setHours(0,0,0,0);
  const next=new Date(d);
  next.setDate(d.getDate()+1);
  let label=$('homeDayToday');if(label)label.textContent=d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});
  let jobs,external;
  if(homeWeekCache&&d>=homeWeekCache.start&&d<homeWeekCache.end){jobs=homeWeekCache.jobs;external=homeWeekCache.external}
  else{
    let result=await sb.from('jobs').select('id,title,status,appointment_type,service_address,scheduled_start,scheduled_end').in('status',['Scheduled','Confirmed','En Route','In Progress']).gte('scheduled_start',d.toISOString()).lt('scheduled_start',next.toISOString()).order('scheduled_start');
    if(result.error){host.innerHTML=`<div class="dt-home-empty">Could not load schedule: ${esc(result.error.message)}</div>`;return}
    jobs=result.data||[];external=await loadHomeWeekIcloudEvents(d,next);
  }
  let entries=homeScheduleEntries(jobs,external).filter(e=>homeWeekDateKey(e.date)===homeWeekDateKey(d));
  let counts={all:entries.length,estimate:entries.filter(e=>homeScheduleEntryKind(e)==='estimate').length,
      install:entries.filter(e=>!['estimate','personal'].includes(homeScheduleEntryKind(e))).length};
  if($('homeAllCount'))$('homeAllCount').textContent=`(${counts.all})`;
  if($('homeEstimateCount'))$('homeEstimateCount').textContent=`(${counts.estimate})`;
  if($('homeInstallCount'))$('homeInstallCount').textContent=`(${counts.install})`;
  document.querySelectorAll('#owner [data-homefilter]').forEach(b=>b.classList.toggle('is-active',b.dataset.homefilter===homeScheduleFilter));
  let chosen=entries.filter(e=>homeScheduleFilter==='all'||(homeScheduleFilter==='estimate'?homeScheduleEntryKind(e)==='estimate':!['estimate','personal'].includes(homeScheduleEntryKind(e))));
  host.innerHTML=chosen.length?chosen.map(homeScheduleEntryMarkup).join(''):`<div class="dt-home-empty">${entries.length?'No appointments match this filter.':'No appointments scheduled for this day.'}</div>`;
  host.querySelectorAll('[data-homescheduledate]').forEach(b=>b.onclick=()=>{
    try{sessionStorage.setItem('dynamicTintzOperationsDate',b.dataset.homescheduledate||'')}catch{}
    show('operations');
  });
}
function homeMoveScheduleDay(delta){
  if(delta===0)homeSelectedDate=new Date();else homeSelectedDate.setDate(homeSelectedDate.getDate()+delta);
  renderHomeSelectedDay();
}
async function dashboard(){
  // Independent, read-only Angi summary. Never blocks the other Command Center panels.
  void reporting.loadHomeBudget();
  let now=new Date(),iso=now.toISOString(),monthStart=new Date(now.getFullYear(),now.getMonth(),1).toISOString(),week=mondayWeekBounds(now);
  let[a,b,c,pending,scheduled,completed,jobsResult,quotesResult,activeLeadResult,attentionQuotesResult]=await Promise.all([
    sb.from('leads').select('*',{count:'exact',head:true}).eq('status','new'),
    sb.from('leads').select('*',{count:'exact',head:true}).lte('next_follow_up_at',iso).not('status','in','("approved","lost","do_not_contact","no_response")'),
    sb.from('time_entries').select('*',{count:'exact',head:true}).eq('status','open'),
    sb.from('quotes').select('*',{count:'exact',head:true}).in('status',['New Lead','Estimate Requested','Quote Sent','Follow-Up Needed']),
    sb.from('jobs').select('*',{count:'exact',head:true}).in('status',['Scheduled','Confirmed','En Route','In Progress']).or('appointment_type.is.null,appointment_type.neq.estimate'),
    sb.from('jobs').select('*',{count:'exact',head:true}).eq('status','Completed').gte('updated_at',monthStart),
    sb.from('jobs').select('id,title,status,appointment_type,service_address,scheduled_start,scheduled_end').in('status',['Scheduled','Confirmed','En Route','In Progress']).gte('scheduled_start',week.start.toISOString()).lt('scheduled_start',week.end.toISOString()).order('scheduled_start'),
    sb.from('quotes').select('id,status,project_name,ceramic_price,created_at,customer:customers(first_name,last_name)').order('created_at',{ascending:false}).limit(20),
    sb.from('leads').select('*',{count:'exact',head:true}).not('status','in','("approved","lost","bad_lead","do_not_contact","no_response","completed")'),
    sb.from('quotes').select('*',{count:'exact',head:true}).in('status',['Quote Sent','Follow-Up Needed'])
  ]);
  const fill=(id,n)=>{if($(id))$(id).textContent=n??0};
  fill('homeActiveLeads',activeLeadResult.count);fill('newLeads',a.count);fill('dueLeads',b.count);
  fill('clocked',c.count);fill('pendingQuotes',pending.count);fill('scheduledJobs',scheduled.count);
  fill('completedMonth',completed.count);fill('homeAttentionFollowups',b.count);fill('homeAttentionQuotes',attentionQuotesResult.count);
  if($('homeHeaderDate'))$('homeHeaderDate').textContent=now.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'});
  if($('homeMobileDate'))$('homeMobileDate').textContent=now.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});
  let tasks=[];
  if(a.count)tasks.push(`${a.count} new leads need contact`);
  if(b.count)tasks.push(`${b.count} follow-ups due`);
  if(pending.count)tasks.push(`${pending.count} active quotes`);
  if($('mission'))$('mission').textContent=tasks.join(' · ')||'All caught up.';

  let weekJobs=jobsResult.data||[],weekExternal=await loadHomeWeekIcloudEvents(week.start,week.end);
  homeWeekCache={jobs:weekJobs,external:weekExternal,start:week.start,end:week.end};
  renderHomeWeekSchedule(weekJobs,weekExternal,week.start,week.end);
  await renderHomeSelectedDay();

  let recent=quotesResult.data||[];
  if($('recentQuotes'))$('recentQuotes').innerHTML=recent.length?recent.slice(0,5).map(q=>{
    let name=`${q.customer?.first_name||''} ${q.customer?.last_name||''}`.trim()||q.project_name||'Customer',status=String(q.status||'New');
    let state=/approved|completed/i.test(status)?'approved':/sent/i.test(status)?'sent':/follow.?up/i.test(status)?'followup':'pending';
    return `<button class="dt-home-quote-row" data-openquotehome="${q.id}">
      <span><b>${esc(name)}</b><small>${esc(q.project_name||'Window Film Project')}</small></span>
      <strong>${money(q.ceramic_price||0)}</strong><em class="dt-home-quote-status ${state}">${esc(status)}</em>
    </button>`;
  }).join(''):'<div class="dt-home-empty">No quotes yet.</div>';
  $('recentQuotes')?.querySelectorAll('[data-openquotehome]').forEach(b=>b.onclick=async()=>{await show('quotes');openCloudQuote(b.dataset.openquotehome)});

  let counts={};recent.forEach(q=>counts[q.status]=(counts[q.status]||0)+1);
  let pipeline=['New Lead','Estimate Requested','Quote Sent','Follow-Up Needed','Approved','Scheduled','Completed'],max=Math.max(1,...pipeline.map(s=>counts[s]||0));
  if($('pipelineSnapshot'))$('pipelineSnapshot').innerHTML=pipeline.map(s=>`<div class="pipeline-row"><span>${esc(s)}</span><div class="pipeline-track"><i style="width:${((counts[s]||0)/max)*100}%"></i></div><b>${counts[s]||0}</b></div>`).join('');
  document.querySelectorAll('#owner [data-go]').forEach(b=>b.onclick=()=>show(b.dataset.go));
  if($('homePrevDay'))$('homePrevDay').onclick=()=>homeMoveScheduleDay(-1);
  if($('homeNextDay'))$('homeNextDay').onclick=()=>homeMoveScheduleDay(1);
  if($('homeDayToday'))$('homeDayToday').onclick=()=>homeMoveScheduleDay(0);
  document.querySelectorAll('#owner [data-homefilter]').forEach(b=>b.onclick=()=>{homeScheduleFilter=b.dataset.homefilter;renderHomeSelectedDay()});
  await loadInventoryHomeAlerts();
}

let inventoryStatusCache=[],inventoryRollCache=[],inventoryProductCache=[];
function invSqft(widthIn,lengthIn){return (Number(widthIn)||0)*(Number(lengthIn)||0)/144}
function invLinearInchesFromSqft(sqft,widthIn){let w=Number(widthIn)||72;return w>0?(Number(sqft)||0)*144/w:0}
function optimizerMaterialSqft(plan){return invSqft(Number(plan?.roll_width)||72,Number(plan?.linear_inches_required)||0)}
function optimizerWasteSqft(plan,glassSqft=0){return Math.max(0,optimizerMaterialSqft(plan)-(Number(glassSqft)||0))}
function invFeet(inches){return (Number(inches)||0)/12}
function invFmt(value,digits=1){let n=Number(value)||0;return n.toLocaleString(undefined,{minimumFractionDigits:digits,maximumFractionDigits:digits})}
function stockAvailabilityPct(row){
  let projected=Math.max(0,Number(row?.projected_sqft)||0),
      threshold=Math.max(1,Number(row?.reorder_threshold_sqft)||75);
  // Ring communicates useful stock health, not "projected as a percentage of itself".
  // 0 sq ft = 0%; reorder threshold = 50%; 2× reorder threshold or more = 100%.
  return Math.max(0,Math.min(100,Math.round(projected/(threshold*2)*100)));
}
function inventoryStockLevel(value){
  let n=Math.max(0,Number(value)||0);
  if(n<=75)return 'critical';
  if(n<175)return 'warning';
  return 'good';
}
function inventorySqftDisplay(value,size='md'){
  let n=Math.max(0,Number(value)||0),level=inventoryStockLevel(n);
  return `<span class="inventory-sqft-display ${size} stock-${level}"><b>${invFmt(n,0)}</b><small>sq ft</small></span>`;
}

async function inventoryProducts(){
  let{data,error}=await sb.from('film_inventory_products').select('*').eq('active',true).order('name');
  if(error)throw error;inventoryProductCache=data||[];return inventoryProductCache
}

function normalizeFilmText(value){
  return String(value||'')
    .toLowerCase()
    .replace(/%/g,' percent ')
    .replace(/[^a-z0-9]+/g,' ')
    .replace(/\s+/g,' ')
    .trim();
}
function filmSignature(value){
  let t=normalizeFilmText(value);
  if(/\b15\b|\b15 percent\b/.test(t)&&t.includes('ceramic'))return '15c';
  if(/\b25\b|\b25 percent\b/.test(t)&&t.includes('ceramic'))return '25c';
  if(/\b35\b|\b35 percent\b/.test(t)&&t.includes('ceramic'))return '35c';
  if(/\b45\b|\b45 percent\b/.test(t)&&t.includes('ceramic'))return '45c';
  if(t.includes('security')||t.includes('2 mil')||t.includes('2mil'))return 'security';
  if(t.includes('blackout'))return 'blackout';
  if(t.includes('solar control')||t.includes('budget friendly'))return 'solar';
  return '';
}
function resolveInventoryProduct(products, quote={}, job={}){
  if(quote?.inventory_product_id){let linked=products.find(p=>p.id===quote.inventory_product_id);if(linked)return linked}
  let candidates=[
    quote.square_catalog_item_name,
    quote.film_type,
    quote.project_name,
    quote.notes,
    job.title
  ].filter(Boolean);

  // 1. Exact normalized name.
  for(let raw of candidates){
    let wanted=normalizeFilmText(raw);
    let exact=products.find(p=>normalizeFilmText(p.name)===wanted);
    if(exact)return exact;
  }

  // 2. Film signature (25c / 35c / etc.).
  for(let raw of candidates){
    let sig=filmSignature(raw);
    if(!sig)continue;
    let hit=products.find(p=>filmSignature(p.name)===sig);
    if(hit)return hit;
  }

  // 3. Conservative containment only when it identifies exactly one product.
  for(let raw of candidates){
    let wanted=normalizeFilmText(raw);
    if(!wanted)continue;
    let hits=products.filter(p=>{
      let pn=normalizeFilmText(p.name);
      return pn.includes(wanted)||wanted.includes(pn);
    });
    if(hits.length===1)return hits[0];
  }
  return null;
}

let scheduledReservationReconcilePromise=null;
async function reconcileCurrentScheduledReservations(){
  if(scheduledReservationReconcilePromise)return scheduledReservationReconcilePromise;
  scheduledReservationReconcilePromise=(async()=>{
    try{
      let products=await inventoryProducts();
      let{data:jobs,error:jobError}=await sb.from('jobs')
        .select('id,quote_id,title,status,appointment_type,quote:quotes!jobs_quote_id_fkey(id,total_sqft,measurements,square_catalog_item_name,inventory_product_id,project_name,notes)')
        .in('status',['Scheduled','Confirmed','En Route','In Progress']);
      if(jobError)throw jobError;
      // Estimates are calendar appointments, not installation jobs. Legacy jobs may have a null type.
      jobs=(jobs||[]).filter(j=>String(j.appointment_type||'').toLowerCase()!=='estimate');
      if(!jobs.length)return {created:0,skipped:0,unmatched:0,unmatchedJobs:[]};

      let jobIds=jobs.map(j=>j.id),
          quoteIds=jobs.map(j=>j.quote_id).filter(Boolean);

      let [plansRes,optRes]=await Promise.all([
        sb.from('job_material_plans').select('job_id').in('job_id',jobIds),
        quoteIds.length
          ?sb.from('roll_optimization_plans')
            .select('id,quote_id,roll_width,linear_inches_required,created_at')
            .in('quote_id',quoteIds)
            .order('created_at',{ascending:false})
          :Promise.resolve({data:[],error:null})
      ]);
      if(plansRes.error)throw plansRes.error;
      if(optRes.error)throw optRes.error;

      let existing=new Set((plansRes.data||[]).map(x=>x.job_id)),
          optimizerByQuote={};
      for(let p of (optRes.data||[])){
        if(!optimizerByQuote[p.quote_id])optimizerByQuote[p.quote_id]=p;
      }

      let created=0,skipped=0,unmatched=0,unmatchedJobs=[];
      for(let j of jobs){
        if(existing.has(j.id)){skipped++;continue}
        // A scheduled appointment without a real quote cannot reserve material.
        if(!j.quote_id){skipped++;continue}
        let q=j.quote||{};
        if(quoteIsMultiFilm(q.measurements)){
          try{await syncMultiFilmPlanForJob(j.id,q);created++;continue}
          catch(e){unmatched++;unmatchedJobs.push({job_id:j.id,quote_id:j.quote_id||null,title:j.title||'Scheduled Job',status:j.status,total_sqft:Number(q.total_sqft)||0,film:'Multiple films',reason:e.message||'Film assignment incomplete'});continue}
        }
        if(!j.quote_id||!(Number(q.total_sqft)>0)){
          unmatched++;
          unmatchedJobs.push({job_id:j.id,quote_id:j.quote_id||null,title:j.title||'Scheduled Job',status:j.status,total_sqft:Number(q.total_sqft)||0,film:q.square_catalog_item_name||'',reason:'Missing quote or square footage'});
          continue
        }

        let product=resolveInventoryProduct(products,q,j);
        if(!product){
          console.warn('Scheduled reservation could not identify film:',{
            job_id:j.id,
            title:j.title,
            quote_id:j.quote_id,
            film:q.square_catalog_item_name,
            project:q.project_name
          });
          unmatched++;
          unmatchedJobs.push({
            job_id:j.id,quote_id:j.quote_id||null,title:j.title||q.project_name||'Scheduled Job',
            status:j.status,total_sqft:Number(q.total_sqft)||0,
            film:q.square_catalog_item_name||'',reason:'Film type not identified'
          });
          continue
        }

        let optimizer=optimizerByQuote[j.quote_id]||null,
            width=Number(optimizer?.roll_width)||Number(product.default_roll_width_inches)||72,
            plannedSqft=optimizer?optimizerMaterialSqft(optimizer):Number(q.total_sqft)||0,
            linearInches=optimizer
              ?Number(optimizer.linear_inches_required)||0
              :invLinearInchesFromSqft(plannedSqft,width);

        if(!(plannedSqft>0)&&!(linearInches>0)){unmatched++;continue}

        let{error}=await sb.from('job_material_plans').upsert({
          job_id:j.id,
          product_id:product.id,
          source:optimizer?'optimizer':'manual',
          optimizer_plan_id:optimizer?.id||null,
          planned_linear_inches:linearInches,
          actual_linear_inches:null,
          roll_width_inches:width,
          notes:optimizer
            ?`Automatic scheduled-job reconciliation from saved optimizer plan: ${plannedSqft.toFixed(2)} sq ft reserved.`
            :`Automatic scheduled-job reconciliation from quote glass: ${plannedSqft.toFixed(2)} sq ft reserved.`,
          updated_at:new Date().toISOString()
        },{onConflict:'job_id'});
        if(error){
          console.warn('Scheduled reservation reconciliation:',j.id,error);
          unmatched++;
          unmatchedJobs.push({
            job_id:j.id,quote_id:j.quote_id||null,title:j.title||q.project_name||'Scheduled Job',
            status:j.status,total_sqft:Number(q.total_sqft)||0,
            film:q.square_catalog_item_name||'',reason:error.message||'Reservation could not be saved'
          });
          continue;
        }
        created++;
      }
      if(created)console.info(`Reconciled ${created} current scheduled inventory reservation${created===1?'':'s'}.`);
      return {created,skipped,unmatched,unmatchedJobs};
    }catch(e){
      console.warn('Current scheduled inventory reconciliation failed:',e);
      return {created:0,skipped:0,unmatched:0,unmatchedJobs:[],error:e};
    }finally{
      setTimeout(()=>{scheduledReservationReconcilePromise=null},1500);
    }
  })();
  return scheduledReservationReconcilePromise;
}


let activeReservationOverlayWarning=0,unmatchedScheduledReservationJobs=[];
async function assignScheduledReservationFilm(jobId,quoteId,productId,totalSqft){
  if(!jobId||!productId)return toast('Choose the film for this scheduled job.');
  const {data:job,error:jobError}=await sb.from('jobs').select('id,quote_id,appointment_type').eq('id',jobId).maybeSingle();
  if(jobError||!job)return toast(jobError?.message||'Scheduled job not found.');
  if(String(job.appointment_type||'').toLowerCase()==='estimate')return toast('Estimates are appointments and do not reserve film.');
  if(!job.quote_id||job.quote_id!==quoteId)return toast('A saved quote must be linked before reserving film.');
  let product=inventoryProductCache.find(p=>p.id===productId);
  if(!product){
    try{await inventoryProducts();product=inventoryProductCache.find(p=>p.id===productId)}catch{}
  }
  if(!product)return toast('Film type not found.');

  let sqft=Number(totalSqft)||0;
  if(!(sqft>0))return toast('This job does not have usable quote square footage.');

  let optimizer=quoteId?await latestOptimizerPlanForQuote(quoteId):null,
      width=Number(optimizer?.roll_width)||Number(product.default_roll_width_inches)||72,
      plannedSqft=optimizer?optimizerMaterialSqft(optimizer):sqft,
      linearInches=optimizer
        ?Number(optimizer.linear_inches_required)||0
        :invLinearInchesFromSqft(plannedSqft,width);

  let{error:planError}=await sb.from('job_material_plans').upsert({
    job_id:jobId,
    product_id:productId,
    source:optimizer?'optimizer':'manual',
    optimizer_plan_id:optimizer?.id||null,
    planned_linear_inches:linearInches,
    actual_linear_inches:null,
    roll_width_inches:width,
    notes:optimizer
      ?`Film assigned during scheduled reservation repair. Optimizer material reserved: ${plannedSqft.toFixed(2)} sq ft.`
      :`Film assigned during scheduled reservation repair. Quote glass reserved: ${plannedSqft.toFixed(2)} sq ft.`,
    updated_at:new Date().toISOString()
  },{onConflict:'job_id'});
  if(planError)return toast(planError.message);

  // Persist the selected film back to the quote so this job never becomes ambiguous again.
  if(quoteId){
    let{error:quoteError}=await sb.from('quotes').update({
      inventory_product_id:product.id,
      square_catalog_item_name:product.name,
      updated_at:new Date().toISOString()
    }).eq('id',quoteId);
    if(quoteError)console.warn('Reservation film quote update:',quoteError);
  }

  toast(`${product.name.replace(' Tint Install','')} reserved for scheduled job.`);
  unmatchedScheduledReservationJobs=[];
  await loadInventoryHomeAlerts();
  if($('inventoryStatusList'))await loadInventory();
}

function renderUnmatchedScheduledReservations(){
  if(!unmatchedScheduledReservationJobs.length)return '';
  let options=inventoryProductCache.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');
  return `<div class="scheduled-reservation-repair">
    <div class="scheduled-reservation-repair-head">
      <b>${unmatchedScheduledReservationJobs.length} scheduled job${unmatchedScheduledReservationJobs.length===1?'':'s'} need a film type</b>
      <span>Select the film once. The reservation will immediately reduce projected inventory and the choice is saved back to the quote.</span>
    </div>
    ${unmatchedScheduledReservationJobs.map((j,i)=>`
      <div class="scheduled-reservation-repair-row">
        <div>
          <b>${esc(j.title||'Scheduled Job')}</b>
          <small>${invFmt(j.total_sqft,2)} sq ft${j.film?` • Current: ${esc(j.film)}`:''}</small>
        </div>
        <select data-reservationrepairselect="${i}">
          <option value="">Select film…</option>
          ${options}
        </select>
        <button class="btn primary" data-reservationrepair="${i}">Reserve</button>
      </div>`).join('')}
  </div>`;
}

function bindUnmatchedScheduledReservationControls(host){
  host?.querySelectorAll('[data-reservationrepair]').forEach(b=>b.onclick=async()=>{
    let i=Number(b.dataset.reservationrepair),
        j=unmatchedScheduledReservationJobs[i],
        select=host.querySelector(`[data-reservationrepairselect="${i}"]`);
    if(!j||!select?.value)return toast('Choose the film for this scheduled job.');
    b.disabled=true;b.textContent='Reserving…';
    try{await assignScheduledReservationFilm(j.job_id,j.quote_id,select.value,j.total_sqft)}
    finally{b.disabled=false;b.textContent='Reserve'}
  });
}

async function applyActiveReservationOverlay(rows=[]){
  try{
    let{data:plans,error}=await sb.from('job_material_plans')
      .select('product_id,roll_width_inches,planned_linear_inches,actual_linear_inches,film_allocations,job:jobs!job_material_plans_job_id_fkey(id,status,appointment_type)');
    if(error)throw error;

    let activeStatuses=new Set(['Scheduled','Confirmed','En Route','In Progress']),
        reservedByProduct={},
        countByProduct={};

    for(let p of (plans||[])){
      let status=p.job?.status;
      if(!activeStatuses.has(status)||String(p.job?.appointment_type||'').toLowerCase()==='estimate')continue;
      let allocations=multiFilmAllocationList(p);
      let filmLines=allocations.length?allocations:[p];
      for(let a of filmLines){let sqft=invSqft(a.roll_width_inches,a.planned_linear_inches);if(!(sqft>0))continue;reservedByProduct[a.product_id]=(reservedByProduct[a.product_id]||0)+sqft;countByProduct[a.product_id]=(countByProduct[a.product_id]||0)+1;}
    }

    return (rows||[]).map(r=>{
      let onHand=Number(r.on_hand_sqft)||0,
          reserved=reservedByProduct[r.product_id]||0;
      return {
        ...r,
        reserved_sqft:reserved,
        reserved_job_count:countByProduct[r.product_id]||0,
        projected_sqft:Math.max(0,onHand-reserved)
      };
    });
  }catch(e){
    console.warn('Active reservation overlay failed:',e);
    return rows||[];
  }
}

async function loadInventoryHomeAlerts(){
  let host=$('inventoryHomeAlerts');if(!host)return;
  let reconcileResult=await reconcileCurrentScheduledReservations();
  let{data,error}=await sb.from('inventory_product_status').select('*').eq('active',true).order('product_name');
  if(error){console.error('Inventory forecast error',error);host.innerHTML=`<div class="app-empty"><b>Inventory forecast could not load.</b><br>${esc(error.message||'Unknown inventory error')}</div>`;return}

  let rows=await applyActiveReservationOverlay(data||[]);
  activeReservationOverlayWarning=Number(reconcileResult?.unmatched)||0;
  unmatchedScheduledReservationJobs=Array.isArray(reconcileResult?.unmatchedJobs)?reconcileResult.unmatchedJobs:[];
  let priorityNames=['15% Ceramic Tint Install','25% Ceramic Tint Install','35% Ceramic Tint Install','45% Ceramic Tint Install'];
  let priority=priorityNames.map(n=>rows.find(x=>x.product_name===n)).filter(Boolean);
  let frostPriority=rows.find(x=>String(x.product_name||'').trim().toLowerCase()==='frosted tint install')||rows.find(x=>/frost/i.test(String(x.product_name||'')));
  if(frostPriority&&!priority.some(x=>x.product_id===frostPriority.product_id))priority.push(frostPriority);
  let priorityIds=new Set(priority.map(x=>x.product_id));
  let otherLow=rows.filter(x=>!priorityIds.has(x.product_id)&&Number(x.projected_sqft)<=Number(x.reorder_threshold_sqft));
  if($('homeAttentionInventory'))$('homeAttentionInventory').textContent=rows.filter(x=>Number(x.projected_sqft)<=Number(x.reorder_threshold_sqft)).length+(Number(activeReservationOverlayWarning)||0);

  host.innerHTML=`<div class="app-inventory-snapshot">
    ${priority.map(x=>{
      let p=Number(x.projected_sqft)||0,t=Number(x.reorder_threshold_sqft)||75,low=p<=t;
      return `<button class="app-inventory-snapshot-card ${low?'is-low':''}" data-homeinventory="${x.product_id}">
        <span class="app-stock-copy"><b>${esc(x.product_name)}</b><small>${Number(x.active_roll_count)||0} roll${Number(x.active_roll_count)===1?'':'s'} • ${invFmt(p,1)} sq ft available</small>${low?'<em>ORDER SOON</em>':'<em>IN STOCK</em>'}</span>
        ${inventorySqftDisplay(p,'sm')}
        <span class="app-chevron">›</span>
      </button>`
    }).join('')}
  </div>
  ${otherLow.length?`<details class="app-low-stock"><summary>${otherLow.length} other film${otherLow.length===1?'':'s'} need attention</summary>${otherLow.map(x=>`<div><span>${esc(x.product_name)}</span><b>${invFmt(x.projected_sqft,1)} sq ft</b></div>`).join('')}</details>`:''}
  ${renderUnmatchedScheduledReservations()}`;
  host.querySelectorAll('[data-homeinventory]').forEach(b=>b.onclick=()=>openInventoryMetricEditor(b.dataset.homeinventory,'projected'));
  bindUnmatchedScheduledReservationControls(host);
}
async function loadInventoryBackfill(){
  let host=$('inventoryBackfillList');
  if(!host)return;
  host.innerHTML='<div class="muted">Loading completed jobs…</div>';
  let from=$('inventoryBackfillFrom')?.value||'';
  let query=sb.from('jobs').select('id,quote_id,title,status,scheduled_start,scheduled_end,archived_at,updated_at,created_at,quote:quotes!jobs_quote_id_fkey(id,project_name,total_sqft,square_catalog_item_name,customer:customers(first_name,last_name))').eq('status','Completed').order('scheduled_start',{ascending:false});
  let{data:jobs,error}=await query;
  if(error){host.innerHTML=`<div class="muted">${esc(error.message)}</div>`;return}
  jobs=(jobs||[]).filter(j=>!from||new Date(inventoryJobDate(j)||0)>=new Date(from+'T00:00:00'));
  if(!jobs.length){inventoryBackfillCache=[];host.innerHTML='<div class="muted">No completed jobs found for this date range.</div>';return}

  let ids=jobs.map(j=>j.id),quoteIds=jobs.map(j=>j.quote_id).filter(Boolean);
  let [plansRes,consRes,optRes,products]=await Promise.all([
    sb.from('job_material_plans').select('*').in('job_id',ids),
    sb.from('film_inventory_consumptions').select('job_id,reversed_at').in('job_id',ids),
    quoteIds.length?sb.from('roll_optimization_plans').select('id,quote_id,roll_width,linear_inches_required,created_at').in('quote_id',quoteIds).order('created_at',{ascending:false}):Promise.resolve({data:[]}),
    inventoryProducts()
  ]);

  let planMap=Object.fromEntries((plansRes.data||[]).map(x=>[x.job_id,x]));
  let consumed=new Set((consRes.data||[]).filter(x=>!x.reversed_at).map(x=>x.job_id));
  let optimizerMap={};
  for(let p of (optRes.data||[])){if(!optimizerMap[p.quote_id])optimizerMap[p.quote_id]=p}

  inventoryBackfillCache=jobs.map(j=>{
    let q=j.quote||{},plan=planMap[j.id]||null,opt=optimizerMap[j.quote_id]||null;
    let product=products.find(p=>p.name===q.square_catalog_item_name)||null;
    let usedSqft=plan?invSqft(plan.roll_width_inches,plan.actual_linear_inches??plan.planned_linear_inches):(opt?optimizerMaterialSqft(opt):null);
    let wasteSqft=plan?Math.max(0,usedSqft-Number(q.total_sqft||0)):(opt?optimizerWasteSqft(opt,q.total_sqft):null);
    let source=plan?(plan.source||'manual'):(opt?'optimizer':'manual');
    return {job:j,plan,opt,product,usedSqft,wasteSqft,source,processed:consumed.has(j.id)||!!plan?.multi_film_finalized_at};
  });
  renderInventoryBackfill();
}

function renderInventoryBackfill(){
  let host=$('inventoryBackfillList');if(!host)return;
  host.innerHTML=inventoryBackfillCache.length?inventoryBackfillCache.map((x,i)=>{
    let j=x.job,q=j.quote||{},cust=q.customer||{},name=[cust.first_name,cust.last_name].filter(Boolean).join(' ')||j.title||q.project_name||'Completed Job';
    let date=inventoryJobDate(j),film=x.product?.name||q.square_catalog_item_name||'';
    return `<div class="inventory-backfill-row ${x.processed?'processed':''}">
      <div class="inventory-backfill-main">
        <div><b>${esc(name)}</b><div class="muted">${date?new Date(date).toLocaleDateString():''} • ${esc(q.project_name||j.title||'Job')} • ${Number(q.total_sqft||0).toFixed(2)} glass sq ft</div></div>
        <span class="pill">${x.processed?'Already Deducted':x.opt?'Optimizer Found':'Needs Entry'}</span>
      </div>
      <div class="inventory-backfill-fields">
        <select data-backfillproduct="${i}" ${x.processed?'disabled':''}>
          <option value="">Select film…</option>
          ${inventoryProductCache.map(p=>`<option value="${p.id}" ${p.id===x.product?.id?'selected':''}>${esc(p.name)}</option>`).join('')}
        </select>
        <input data-backfillsqft="${i}" type="number" min="0" step="0.01" placeholder="Defaults to ${Number(q.total_sqft||0).toFixed(2)} sq ft" value="${x.usedSqft==null?'':invFmt(x.usedSqft,2)}" ${x.processed?'disabled':''}>
        <div class="muted">${x.processed?'Inventory already reflects this job.':x.opt?`Optimizer: ${invFmt(x.usedSqft,2)} sq ft pulled • ${invFmt(x.wasteSqft,2)} sq ft waste included.`:`Leave blank to deduct the job glass area (${Number(q.total_sqft||0).toFixed(2)} sq ft), or enter the actual total sq ft of film used.`}</div>
        ${x.processed?'':`<button class="btn primary" data-backfillapply="${i}">Deduct Historical Job</button>`}
      </div>
    </div>`
  }).join(''):'<div class="muted">No completed jobs loaded.</div>';

  host.querySelectorAll('[data-backfillapply]').forEach(b=>b.onclick=()=>applyHistoricalInventoryJob(Number(b.dataset.backfillapply)));
}

async function applyHistoricalInventoryJob(i){
  let x=inventoryBackfillCache[i];if(!x||x.processed)return;
  let q=x.job.quote||{},
      productId=document.querySelector(`[data-backfillproduct="${i}"]`)?.value,
      raw=document.querySelector(`[data-backfillsqft="${i}"]`)?.value??'',
      sqft=raw.trim()===''?Number(q.total_sqft||0):Number(raw);
  if(!productId||!Number.isFinite(sqft)||sqft<=0)return toast('Select the film and enter the square feet used, or leave it blank to use the job square footage.');
  let product=inventoryProductCache.find(p=>p.id===productId),
      width=Number(x.opt?.roll_width)||Number(product?.default_roll_width_inches)||72,
      linearInches=invLinearInchesFromSqft(sqft,width),
      glassSqft=Number(q.total_sqft||0),
      wasteSqft=Math.max(0,sqft-glassSqft);
  if(!confirm(`Deduct ${sqft.toFixed(2)} sq ft from inventory for this completed historical job?\n\nGlass: ${glassSqft.toFixed(2)} sq ft\nWaste/overage included: ${wasteSqft.toFixed(2)} sq ft`))return;

  let optimizerId=x.opt?.id||null,source=x.opt?'optimizer':'manual';
  let{error:planError}=await sb.from('job_material_plans').upsert({
    job_id:x.job.id,
    product_id:productId,
    source,
    optimizer_plan_id:optimizerId,
    planned_linear_inches:linearInches,
    actual_linear_inches:linearInches,
    roll_width_inches:width,
    notes:`Historical inventory backfill: ${sqft.toFixed(2)} sq ft total film used; ${wasteSqft.toFixed(2)} sq ft waste/overage`,
    updated_at:new Date().toISOString()
  },{onConflict:'job_id'});
  if(planError)return toast(planError.message);

  let{error}=await sb.rpc('inventory_finalize_job',{p_job_id:x.job.id});
  if(error)return toast(error.message);

  toast(`Historical job deducted: ${sqft.toFixed(2)} sq ft including ${wasteSqft.toFixed(2)} sq ft waste.`);
  await loadInventory();
  await loadInventoryBackfill();
  dashboard();
}

async function autoBackfillCompletedJobs(){
  let pending=inventoryBackfillCache.filter(x=>!x.processed&&x.opt&&x.product&&Number(x.usedSqft)>0);
  if(!pending.length)return toast('No completed jobs with saved optimizer plans are ready for automatic backfill.');
  let totalWaste=pending.reduce((s,x)=>s+Number(x.wasteSqft||0),0);
  if(!confirm(`Automatically deduct ${pending.length} completed job${pending.length===1?'':'s'} using their saved Roll Optimizer plans?\n\nThis includes ${totalWaste.toFixed(2)} sq ft of calculated optimizer waste across those jobs.\n\nJobs without an optimizer plan will remain for manual square-foot entry.`))return;
  let done=0;
  for(let x of pending){
    let q=x.job.quote||{},
        width=Number(x.opt.roll_width)||Number(x.product.default_roll_width_inches)||72,
        usedSqft=optimizerMaterialSqft(x.opt),
        wasteSqft=optimizerWasteSqft(x.opt,q.total_sqft);
    let{error:planError}=await sb.from('job_material_plans').upsert({
      job_id:x.job.id,product_id:x.product.id,source:'optimizer',optimizer_plan_id:x.opt.id,
      planned_linear_inches:Number(x.opt.linear_inches_required),actual_linear_inches:Number(x.opt.linear_inches_required),
      roll_width_inches:width,
      notes:`Historical optimizer backfill: ${usedSqft.toFixed(2)} sq ft total material; ${wasteSqft.toFixed(2)} sq ft calculated waste`,
      updated_at:new Date().toISOString()
    },{onConflict:'job_id'});
    if(planError)continue;
    let{error}=await sb.rpc('inventory_finalize_job',{p_job_id:x.job.id});
    if(!error)done++;
  }
  toast(`${done} historical completed job${done===1?'':'s'} deducted with optimizer waste included.`);
  await loadInventory();await loadInventoryBackfill();dashboard()
}


let scrapInventoryCache=[];

const scrapFilmAliases={
  '15c':'15% Ceramic Tint Install','15ceramic':'15% Ceramic Tint Install',
  '25c':'25% Ceramic Tint Install','25ceramic':'25% Ceramic Tint Install',
  '35c':'35% Ceramic Tint Install','35ceramic':'35% Ceramic Tint Install',
  '45c':'45% Ceramic Tint Install','45ceramic':'45% Ceramic Tint Install',
  'sec':'2 Mil Security Film','security':'2 Mil Security Film','2mil':'2 Mil Security Film',
  'bo':'Blackout Tint Install','blackout':'Blackout Tint Install',
  'solar':'Budget Friendly Solar Control','budget':'Budget Friendly Solar Control'
};

function parseScrapEntry(text){
  let raw=String(text||'').trim();
  if(!raw)return null;
  let normalized=raw.toLowerCase().replace(/[″"]/g,'').replace(/\s+/g,' ').trim();
  let dim=normalized.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/i);
  if(!dim)return null;
  let width=Number(dim[1]),height=Number(dim[2]);
  if(!(width>0&&height>0))return null;
  let tail=normalized.slice(dim.index+dim[0].length).trim();
  let token=tail.replace(/[^a-z0-9%]/g,'');
  let filmName=scrapFilmAliases[token]||null;
  if(!filmName){
    if(token.includes('25'))filmName='25% Ceramic Tint Install';
    else if(token.includes('15'))filmName='15% Ceramic Tint Install';
    else if(token.includes('35'))filmName='35% Ceramic Tint Install';
    else if(token.includes('45'))filmName='45% Ceramic Tint Install';
    else if(token.includes('security')||token.includes('2mil'))filmName='2 Mil Security Film';
    else if(token.includes('blackout'))filmName='Blackout Tint Install';
  }
  return {width,height,filmName,raw,sqft:width*height/144};
}

async function loadScrapInventory(){
  let host=$('scrapInventoryList');
  if(!host)return;
  host.innerHTML='<div class="muted">Loading scrap cutoffs…</div>';
  let{data,error}=await sb.from('film_scrap_inventory').select('*,product:film_inventory_products(name)').in('status',['available','reserved']).order('created_at',{ascending:false});
  if(error){host.innerHTML=`<div class="muted">${esc(error.message)}</div>`;return}
  scrapInventoryCache=data||[];
  renderScrapInventory();
}

let selectedScrapIds=new Set();
function toggleScrapSelection(id,checked){
  if(checked)selectedScrapIds.add(id);else selectedScrapIds.delete(id);
  updateScrapBulkBar();
}
function updateScrapBulkBar(){
  let bar=$('scrapBulkActions'),count=$('scrapSelectedCount'),btn=$('markSelectedScrapsUsed');
  let n=selectedScrapIds.size;
  if(count)count.textContent=`${n} selected`;
  if(btn){btn.disabled=n===0;btn.textContent=n?`Mark ${n} Used`:'Mark Selected Used'}
  if(bar)bar.classList.toggle('has-selection',n>0);
}
function clearScrapSelection(){
  selectedScrapIds.clear();
  document.querySelectorAll('[data-scrapused]').forEach(x=>x.checked=false);
  updateScrapBulkBar();
}
async function markSelectedScrapsUsed(){
  let ids=[...selectedScrapIds];
  if(!ids.length)return toast('Select one or more scrap pieces first.');
  let selected=scrapInventoryCache.filter(x=>ids.includes(x.id));
  let total=selected.reduce((s,x)=>s+Number(x.square_feet||0),0);
  if(!confirm(`Mark ${ids.length} selected scrap piece${ids.length===1?'':'s'} as USED?\n\nTotal material: ${invFmt(total,2)} sq ft\n\nThey will be removed from available scrap inventory.`))return;
  let{error}=await sb.from('film_scrap_inventory').update({
    status:'used',used_at:new Date().toISOString(),used_by:session?.user?.id||null
  }).in('id',ids);
  if(error)return toast(error.message);
  selectedScrapIds.clear();
  toast(`${ids.length} scrap piece${ids.length===1?'':'s'} marked used.`);
  await loadScrapInventory();
}
function renderScrapInventory(){
  let host=$('scrapInventoryList');if(!host)return;

  let total=scrapInventoryCache.reduce((s,x)=>s+Number(x.square_feet||0),0);
  let availableCount=scrapInventoryCache.filter(x=>x.status==='available').length,
      reservedCount=scrapInventoryCache.filter(x=>x.status==='reserved').length;

  if($('scrapInventorySummary')){
    $('scrapInventorySummary').textContent=`${availableCount} available • ${reservedCount} reserved • ${invFmt(total,2)} sq ft`;
  }

  if(!scrapInventoryCache.length){
    host.innerHTML='<div class="muted">No available or reserved scrap cutoffs.</div>';
    return;
  }

  const priorityOrder=[
    '25% Ceramic Tint Install','35% Ceramic Tint Install','45% Ceramic Tint Install',
    '15% Ceramic Tint Install','2 Mil Security Film','Blackout Tint Install',
    'Budget Friendly Solar Control'
  ];

  let filmGroups={};
  for(let scrap of scrapInventoryCache){
    let film=scrap.product?.name||'Other Film';
    if(!filmGroups[film])filmGroups[film]=[];
    filmGroups[film].push(scrap);
  }

  let filmNames=Object.keys(filmGroups).sort((a,b)=>{
    let ai=priorityOrder.indexOf(a),bi=priorityOrder.indexOf(b);
    if(ai===-1)ai=999;if(bi===-1)bi=999;
    return ai-bi||a.localeCompare(b);
  });

  host.innerHTML=filmNames.map(film=>{
    let filmPieces=filmGroups[film];
    let shortName=film;
    let filmSqft=filmPieces.reduce((s,x)=>s+Number(x.square_feet||0),0);
    let filmAvailable=filmPieces.filter(x=>x.status==='available').length;
    let filmReserved=filmPieces.filter(x=>x.status==='reserved').length;

    // Group physical scrap records by exact WxH dimensions.
    let sizeGroups={};
    for(let s of filmPieces){
      let w=Number(s.width_inches)||0,h=Number(s.height_inches)||0;
      let key=`${w}|${h}`;
      if(!sizeGroups[key])sizeGroups[key]={w,h,pieces:[]};
      sizeGroups[key].pieces.push(s);
    }

    let sizes=Object.values(sizeGroups).sort((a,b)=>{
      if(a.w!==b.w)return b.w-a.w;
      if(a.h!==b.h)return b.h-a.h;
      return 0;
    });

    return `<details class="scrap-film-group inventory-accordion">
      <summary class="scrap-film-header">
        <div>
          <h3>${esc(shortName)}</h3>
          <div class="muted">${filmAvailable} available • ${filmReserved} reserved</div>
        </div>
        <div class="scrap-film-total">${invFmt(filmSqft,2)}<small>sq ft scraps</small></div>
      </summary>

      <div class="scrap-film-pieces inventory-accordion-body">
        ${sizes.map(g=>{
          let available=g.pieces.filter(x=>x.status==='available').length;
          let reserved=g.pieces.filter(x=>x.status==='reserved').length;
          let eachSqft=g.w*g.h/144;
          return `<details class="scrap-size-group">
            <summary class="scrap-size-summary">
              <div>
                <b>${g.w}″ × ${g.h}″</b>
                <span class="scrap-qty">QTY ${g.pieces.length}</span>
              </div>
              <div class="scrap-size-meta">
                <span>${available} available${reserved?` • ${reserved} reserved`:''}</span>
                <b>${invFmt(eachSqft,2)} sq ft ea.</b>
              </div>
            </summary>

            <div class="scrap-size-items">
              ${g.pieces
                .sort((a,b)=>a.status===b.status?String(a.id).localeCompare(String(b.id)):(a.status==='available'?-1:1))
                .map((s,idx)=>`
                <label class="scrap-card ${s.status==='reserved'?'scrap-reserved':''}">
                  <div class="scrap-check-wrap">
                    <input type="checkbox" data-scrapused="${s.id}" aria-label="Mark scrap ${idx+1} used">
                  </div>
                  <div class="scrap-main">
                    <div class="head" style="margin:0">
                      <div>
                        <b>Piece ${idx+1}</b>
                        <div class="muted">${g.w}″ × ${g.h}″ • ${invFmt(s.square_feet,2)} sq ft</div>
                      </div>
                      <span class="pill ${s.status==='reserved'?'warn':''}">${s.status==='reserved'?'Reserved':'Available'}</span>
                    </div>
                    ${s.status==='reserved'?`<div class="muted"><b>Reserved for optimized job.</b></div>`:''}
                    ${s.notes?`<div class="muted">${esc(s.notes)}</div>`:''}
                    ${s.status==='reserved'?`<button class="btn mini" type="button" data-scraprelease="${s.id}">Release Reservation</button>`:''}
                  </div>
                  <button class="btn danger mini" type="button" data-scrapdelete="${s.id}">×</button>
                </label>`).join('')}
            </div>
          </details>`
        }).join('')}
      </div>
    </details>`;
  }).join('');

  host.querySelectorAll('[data-scrapused]').forEach(c=>{c.checked=selectedScrapIds.has(c.dataset.scrapused);c.onchange=()=>toggleScrapSelection(c.dataset.scrapused,c.checked)});updateScrapBulkBar();
  host.querySelectorAll('[data-scraprelease]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();releaseScrapReservation(b.dataset.scraprelease)});
  host.querySelectorAll('[data-scrapdelete]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();deleteScrap(b.dataset.scrapdelete)});
}
async function addScrapFromQuickEntry(){
  let text=$('scrapQuickEntry').value.trim();
  if(!text)return toast('Enter a scrap size, for example: 34x28 25c');
  let entries=text.split(/\n|,/).map(x=>x.trim()).filter(Boolean),added=0;
  if(!inventoryProductCache.length){try{await inventoryProducts()}catch(e){return toast(e.message)}}
  for(let entry of entries){
    let parsed=parseScrapEntry(entry);
    if(!parsed)continue;
    let product=inventoryProductCache.find(p=>p.name===parsed.filmName);
    if(!product)continue;
    let{error}=await sb.from('film_scrap_inventory').insert({
      product_id:product.id,width_inches:parsed.width,height_inches:parsed.height,
      square_feet:Number(parsed.sqft.toFixed(4)),label:entry,status:'available',
      created_by:session?.user?.id||null
    });
    if(!error)added++;
  }
  if(!added)return toast('No scraps were added. Use format like 34x28 25c.');
  $('scrapQuickEntry').value='';
  toast(`${added} scrap piece${added===1?'':'s'} added.`);
  await loadScrapInventory();
}

async function addScrapManual(){
  let productId=$('scrapProduct').value,w=Number($('scrapWidth').value),h=Number($('scrapHeight').value),notes=$('scrapNotes').value.trim();
  if(!productId||!(w>0)||!(h>0))return toast('Choose film and enter width and height.');
  let sqft=w*h/144;
  let{error}=await sb.from('film_scrap_inventory').insert({
    product_id:productId,width_inches:w,height_inches:h,square_feet:Number(sqft.toFixed(4)),
    notes,status:'available',created_by:session?.user?.id||null
  });
  if(error)return toast(error.message);
  $('scrapWidth').value='';$('scrapHeight').value='';$('scrapNotes').value='';
  toast(`Scrap added: ${invFmt(sqft,2)} sq ft.`);
  await loadScrapInventory();
}

async function markScrapUsed(id){
  let s=scrapInventoryCache.find(x=>x.id===id);if(!s)return;
  if(!confirm(`Mark ${Number(s.width_inches)}″ × ${Number(s.height_inches)}″ ${s.product?.name||'scrap'} as USED?\n\nIt will disappear from available scrap inventory.`)){
    renderScrapInventory();return;
  }
  let{error}=await sb.from('film_scrap_inventory').update({
    status:'used',used_at:new Date().toISOString(),used_by:session?.user?.id||null
  }).eq('id',id);
  if(error)return toast(error.message);
  toast('Scrap marked used.');
  await loadScrapInventory();
}


async function releaseScrapReservation(id){
  let{error}=await sb.from('film_scrap_inventory').update({status:'available',reserved_quote_id:null,reserved_at:null}).eq('id',id);
  if(error)return toast(error.message);
  toast('Scrap reservation released.');
  await loadScrapInventory();
}

async function deleteScrap(id){
  if(!confirm('Remove this scrap record completely?'))return;
  let{error}=await sb.from('film_scrap_inventory').delete().eq('id',id);
  if(error)return toast(error.message);
  toast('Scrap removed.');
  await loadScrapInventory();
}

async function findScrapsForWindow(width,height,productId=null){
  let w=Number(width),h=Number(height);if(!(w>0&&h>0))return[];
  let q=sb.from('film_scrap_inventory').select('*,product:film_inventory_products(name)').eq('status','available');
  if(productId)q=q.eq('product_id',productId);
  let{data,error}=await q;if(error)return[];
  return (data||[]).filter(s=>{
    let sw=Number(s.width_inches),sh=Number(s.height_inches);
    return (sw>=w&&sh>=h)||(sw>=h&&sh>=w)
  }).sort((a,b)=>Number(a.square_feet)-Number(b.square_feet));
}

async function loadInventory(){
  let host=$('inventoryStatusList');if(host)host.innerHTML='<div class="card muted">Loading film inventory…</div>';
  try{
    await reconcileCurrentScheduledReservations();
    let[statusResult,rollResult,products]=await Promise.all([
      sb.from('inventory_product_status').select('*').eq('active',true).order('product_name'),
      sb.from('film_inventory_rolls').select('*,product:film_inventory_products(name)').order('created_at'),
      inventoryProducts()
    ]);
    if(statusResult.error)throw statusResult.error;if(rollResult.error)throw rollResult.error;
    inventoryStatusCache=await applyActiveReservationOverlay(statusResult.data||[]);
    inventoryRollCache=rollResult.data||[];
    populateInventoryProductSelects(products);renderInventory();loadScrapInventory()
  }catch(e){if(host)host.innerHTML=`<div class="card inventory-alert"><b>Inventory database isn't installed yet.</b><div class="muted">${esc(e.message)}</div><div style="margin-top:8px">Run <b>INVENTORY-MANAGEMENT-MIGRATION.sql</b> in Supabase SQL Editor.</div></div>`}
}
function populateInventoryProductSelects(products=inventoryProductCache){
  let html='<option value="">Select film…</option>'+products.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');
  ['inventoryRollProduct','scheduleFilmProduct','scrapProduct'].forEach(id=>{let s=$(id);if(!s)return;let v=s.value;s.innerHTML=html;if(v&&products.some(p=>p.id===v))s.value=v})
}
function renderInventory(){
  let status=$('inventoryStatusList'),rolls=$('inventoryRollList');

  if(status){
    status.innerHTML=inventoryStatusCache.length?inventoryStatusCache.map(x=>{
      let projected=Number(x.projected_sqft)||0,
          threshold=Number(x.reorder_threshold_sqft)||75,
          low=projected<=threshold,
          onHand=Number(x.on_hand_sqft)||0,
          reserved=Number(x.reserved_sqft)||0;

      return `<details class="inventory-product-card inventory-accordion ${low?'inventory-low':''}">
        <summary class="inventory-product-summary app-film-summary">
          <div class="inventory-summary-name">
            <b>${esc(x.product_name)}</b>
            <span class="muted">${Number(x.active_roll_count)||0} active roll${Number(x.active_roll_count)===1?'':'s'} • ${invFmt(projected,1)} sq ft available</span>
            <span class="app-inline-stock ${low?'low':''}">${low?'ORDER SOON':'IN STOCK'}</span>
            ${inventoryProductCache.find(p=>p.id===x.product_id)?.notify_low_inventory===false?'<span class="inventory-alert-muted">LOW ALERT OFF</span>':''}
          </div>
          ${inventorySqftDisplay(projected,'md')}
          <button type="button" class="film-edit-button" data-editfilm="${x.product_id}" aria-label="Edit film inventory">Edit</button>
        </summary>

        <div class="inventory-accordion-body">
          <div class="inventory-metrics editable-metrics">
            <button type="button" data-invmetric="physical" data-productid="${x.product_id}"><span>Physical On Hand</span><b>${invFmt(onHand)}</b><small>sq ft • tap to adjust</small></button>
            <button type="button" data-invmetric="reserved" data-productid="${x.product_id}"><span>Scheduled / Reserved</span><b>${invFmt(reserved)}</b><small>sq ft • tap to edit</small></button>
            <button type="button" data-invmetric="projected" data-productid="${x.product_id}" class="${low?'inventory-danger':''}"><span>Projected Available</span><b>${invFmt(projected)}</b><small>sq ft • tap for sources</small></button>
            <button type="button" data-invmetric="threshold" data-productid="${x.product_id}" data-current="${threshold}"><span>Reorder Level</span><b>${invFmt(threshold,0)}</b><small>sq ft • tap to change</small></button>
          </div>
          <div class="muted">${invFmt(x.default_roll_width_inches,0)}″ standard roll width • ${Number(x.reserved_job_count)||0} scheduled job${Number(x.reserved_job_count)===1?'':'s'} reserving material</div>
          <div class="actions">
            <button class="btn" data-invthreshold="${x.product_id}" data-current="${threshold}">Change Reorder Level</button>
            <button class="btn" data-invaddroll="${x.product_id}">Add Roll</button>
          </div>
        </div>
      </details>`
    }).join(''):'<div class="card muted">No film types yet.</div>';
  }

  if(rolls){
    let activeRolls=inventoryRollCache.filter(r=>Number(r.remaining_length_inches)>0);
    let emptyRolls=inventoryRollCache.filter(r=>Number(r.remaining_length_inches)<=0);
    let grouped={};
    activeRolls.forEach(r=>{
      let name=r.product?.name||'Film';
      (grouped[name]??=[]).push(r);
    });
    let filmNames=Object.keys(grouped).sort((a,b)=>{
      let order=['25% Ceramic Tint Install','35% Ceramic Tint Install','45% Ceramic Tint Install'];
      let ai=order.indexOf(a),bi=order.indexOf(b);if(ai<0)ai=999;if(bi<0)bi=999;
      return ai-bi||a.localeCompare(b);
    });

    rolls.innerHTML=filmNames.length?filmNames.map(name=>{
      let rows=grouped[name].sort((a,b)=>Number(b.remaining_length_inches)-Number(a.remaining_length_inches));
      let totalSqft=rows.reduce((s,r)=>s+invSqft(r.roll_width_inches,r.remaining_length_inches),0);
      return `<details class="inventory-roll-group inventory-accordion">
        <summary class="inventory-roll-group-summary">
          <div><b>${esc(name)}</b><span class="muted">${rows.length} active roll${rows.length===1?'':'s'}</span></div>
          <div><b>${invFmt(totalSqft,1)} sq ft</b><span class="app-chevron">›</span></div>
        </summary>
        <div class="inventory-accordion-body">
          ${rows.map(r=>`
            <details class="inventory-roll-card inventory-accordion">
              <summary class="inventory-roll-summary">
                <div>
                  <b>${esc(r.label||'Roll')}</b>
                  <div class="muted">${invFmt(r.roll_width_inches,0)}″ wide</div>
                </div>
                <div class="inventory-roll-balance">
                  <b>${invFmt(invSqft(r.roll_width_inches,r.remaining_length_inches),1)} sq ft</b>
                  <small>${invFmt(invFeet(r.remaining_length_inches),1)} linear ft</small>
                </div>
              </summary>
              <div class="inventory-accordion-body">
                <div class="actions">
                  <button class="btn primary" data-invpullroll="${r.id}">Pull Film</button>
                  <button class="btn" data-invadjustroll="${r.id}">Set Remaining</button>
                  <button class="btn danger" data-invdeleteroll="${r.id}">Remove</button>
                </div>
              </div>
            </details>`).join('')}
        </div>
      </details>`
    }).join(''):'<div class="card muted">No active rolls on hand.</div>';

    if(emptyRolls.length){
      rolls.innerHTML+=`<details class="inventory-empty-rolls inventory-accordion">
        <summary><div><b>Empty / Used-Up Rolls</b><span class="muted">${emptyRolls.length} roll${emptyRolls.length===1?'':'s'} • excluded from Film Inventory totals</span></div><span class="app-chevron">›</span></summary>
        <div class="inventory-accordion-body">${emptyRolls.map(r=>`<div class="empty-roll-row"><span>${esc(r.product?.name||'Film')} • ${esc(r.label||'Roll')}</span><button class="btn danger mini" data-invdeleteroll="${r.id}">Remove</button></div>`).join('')}</div>
      </details>`;
    }
  }

  document.querySelectorAll('[data-editfilm]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openInventoryMetricEditor(b.dataset.editfilm,'projected')});
  document.querySelectorAll('[data-invmetric]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openInventoryMetricEditor(b.dataset.productid,b.dataset.invmetric)});
  document.querySelectorAll('[data-invthreshold]').forEach(b=>b.onclick=e=>{e.preventDefault();changeInventoryThreshold(b.dataset.invthreshold,Number(b.dataset.current))});
  document.querySelectorAll('[data-invaddroll]').forEach(b=>b.onclick=e=>{e.preventDefault();openAddRollModal(b.dataset.invaddroll)});
  document.querySelectorAll('[data-invpullroll]').forEach(b=>b.onclick=e=>{e.preventDefault();openManualFilmPull(b.dataset.invpullroll)});
  document.querySelectorAll('[data-invadjustroll]').forEach(b=>b.onclick=e=>{e.preventDefault();adjustInventoryRoll(b.dataset.invadjustroll)});
  document.querySelectorAll('[data-invdeleteroll]').forEach(b=>b.onclick=e=>{e.preventDefault();deleteInventoryRoll(b.dataset.invdeleteroll)})
}

let inventoryMetricProductId=null,inventoryMetricReservations=[];

async function openInventoryMetricEditor(productId,focus='projected'){
  let row=inventoryStatusCache.find(x=>x.product_id===productId);
  if(!row){
    let{data,error}=await sb.from('inventory_product_status').select('*').eq('product_id',productId).maybeSingle();
    if(error||!data)return toast(error?.message||'Inventory film not found.');
    row=data;
  }
  inventoryMetricProductId=productId;
  let rolls=inventoryRollCache.filter(r=>r.product_id===productId&&Number(r.remaining_length_inches)>0);
  $('inventoryMetricTitle').textContent=row.product_name||'Film Inventory';
  $('inventoryMetricSubtitle').textContent=`${invFmt(row.projected_sqft,1)} sq ft projected available`;
  $('inventoryMetricThreshold').value=Number(row.reorder_threshold_sqft)||75;
  let productSettings=inventoryProductCache.find(p=>p.id===productId);
  if(!productSettings){
    let pr=await sb.from('film_inventory_products').select('id,notify_low_inventory').eq('id',productId).maybeSingle();
    productSettings=pr.data||null;
  }
  if($('inventoryMetricLowStockNotify'))$('inventoryMetricLowStockNotify').checked=productSettings?.notify_low_inventory!==false;

  $('inventoryMetricRolls').innerHTML=rolls.length?rolls.map((r,i)=>`
    <div class="metric-roll-editor">
      <div><b>${esc(r.label||`Roll ${i+1}`)}</b><small>${invFmt(r.roll_width_inches,0)}″ wide • ${invFmt(invFeet(r.remaining_length_inches),1)} linear ft</small></div>
      <label><span>sq ft remaining</span><input type="number" min="0" step="0.01" value="${invFmt(invSqft(r.roll_width_inches,r.remaining_length_inches),2)}" data-metricroll="${r.id}" data-width="${r.roll_width_inches}" data-oldinches="${r.remaining_length_inches}"></label>
    </div>`).join(''):'<div class="app-empty">No active rolls. Add a roll to establish physical inventory.</div>';

  let{data:plans,error:planError}=await sb.from('job_material_plans')
    .select('id,job_id,product_id,roll_width_inches,planned_linear_inches,actual_linear_inches,film_allocations,source,job:jobs!job_material_plans_job_id_fkey(id,title,status,appointment_type,scheduled_start,quote:quotes!jobs_quote_id_fkey(project_name,customer:customers(first_name,last_name)))');
  if(planError){
    console.warn('Reservation editor query:',planError);
    plans=[];
  }
  inventoryMetricReservations=(plans||[]).filter(p=>['Scheduled','Confirmed','Rescheduled','En Route','In Progress'].includes(p.job?.status)&&String(p.job?.appointment_type||'').toLowerCase()!=='estimate'&&(p.product_id===productId||multiFilmAllocationList(p).some(a=>a.product_id===productId)));
  $('inventoryMetricReservations').innerHTML=inventoryMetricReservations.length?inventoryMetricReservations.map(p=>{
    let c=p.job?.quote?.customer||{},name=[c.first_name,c.last_name].filter(Boolean).join(' ')||p.job?.quote?.project_name||p.job?.title||'Scheduled Job';
    let allocation=multiFilmAllocationList(p).find(a=>a.product_id===productId),sqft=allocation?invSqft(allocation.roll_width_inches,allocation.planned_linear_inches):invSqft(p.roll_width_inches,p.actual_linear_inches==null?p.planned_linear_inches:p.actual_linear_inches);
    return `<div class="metric-reservation-editor">
      <div><b>${esc(name)}</b><small>${p.job?.scheduled_start?new Date(p.job.scheduled_start).toLocaleDateString():''} • ${esc(p.job?.status||'')}</small></div>
      <label><span>reserved sq ft</span><input type="number" min="0" step="0.01" value="${invFmt(sqft,2)}" data-metricplan="${p.id}" data-width="${allocation?.roll_width_inches||p.roll_width_inches}" ${allocation?'disabled title="Managed by window measurements"':''}></label>
    </div>`
  }).join(''):'<div class="app-empty">No active scheduled reservations for this film.</div>';

  let physical=Number(row.on_hand_sqft)||0,reserved=Number(row.reserved_sqft)||0,projected=Number(row.projected_sqft)||0;
  $('inventoryMetricSummary').innerHTML=`
    <button data-metricjump="physical"><span>Physical</span><b>${invFmt(physical,1)}</b><small>sq ft</small></button>
    <button data-metricjump="reserved"><span>Reserved</span><b>${invFmt(reserved,1)}</b><small>sq ft</small></button>
    <button data-metricjump="projected"><span>Projected</span><b>${invFmt(projected,1)}</b><small>sq ft</small></button>
    <button data-metricjump="threshold"><span>Reorder</span><b>${invFmt(row.reorder_threshold_sqft,0)}</b><small>sq ft</small></button>`;
  $('inventoryMetricSummary').querySelectorAll('[data-metricjump]').forEach(b=>b.onclick=()=>inventoryMetricFocus(b.dataset.metricjump));

  $('inventoryMetricModal').classList.add('show');
  setTimeout(()=>inventoryMetricFocus(focus),30);
}

function inventoryMetricFocus(focus){
  let id=focus==='physical'?'inventoryMetricPhysical':focus==='reserved'?'inventoryMetricReserved':focus==='threshold'?'inventoryMetricReorder':'inventoryMetricProjected';
  $(id)?.scrollIntoView({behavior:'smooth',block:'center'});
  document.querySelectorAll('.inventory-metric-section').forEach(x=>x.classList.remove('metric-focus'));
  $(id)?.classList.add('metric-focus');
}

async function saveInventoryMetricEditor(){
  if(!inventoryMetricProductId)return;
  let rollInputs=[...$('inventoryMetricRolls').querySelectorAll('[data-metricroll]')];
  let planInputs=[...$('inventoryMetricReservations').querySelectorAll('[data-metricplan]')];
  let threshold=Number($('inventoryMetricThreshold').value);
  if(!Number.isFinite(threshold)||threshold<0)return toast('Enter a valid reorder level.');

  let errors=[];
  for(let input of rollInputs){
    let sqft=Number(input.value),width=Number(input.dataset.width)||72,oldInches=Number(input.dataset.oldinches)||0;
    if(!Number.isFinite(sqft)||sqft<0){errors.push('Invalid physical inventory amount.');continue}
    let newInches=invLinearInchesFromSqft(sqft,width);
    if(Math.abs(newInches-oldInches)<0.01)continue;
    let r=await sb.from('film_inventory_rolls').update({remaining_length_inches:newInches,updated_at:new Date().toISOString()}).eq('id',input.dataset.metricroll);
    if(r.error){errors.push(r.error.message);continue}
    await sb.from('film_inventory_adjustments').insert({roll_id:input.dataset.metricroll,old_length_inches:oldInches,new_length_inches:newInches,reason:'Metric editor physical inventory correction',created_by:session?.user?.id||null});
  }

  for(let input of planInputs){
    let sqft=Number(input.value),width=Number(input.dataset.width)||72;
    if(!Number.isFinite(sqft)||sqft<0){errors.push('Invalid reservation amount.');continue}
    let inches=invLinearInchesFromSqft(sqft,width);
    let r=await sb.from('job_material_plans').update({planned_linear_inches:inches,actual_linear_inches:null,updated_at:new Date().toISOString()}).eq('id',input.dataset.metricplan);
    if(r.error)errors.push(r.error.message);
  }

  let lowStockNotify=$('inventoryMetricLowStockNotify')?.checked!==false;
  let tr=await sb.from('film_inventory_products').update({
    reorder_threshold_sqft:threshold,
    notify_low_inventory:lowStockNotify,
    updated_at:new Date().toISOString()
  }).eq('id',inventoryMetricProductId);
  if(tr.error)errors.push(tr.error.message);

  if(errors.length)return toast('Some inventory changes failed: '+errors[0]);
  $('inventoryMetricModal').classList.remove('show');
  toast('Inventory metrics updated.');
  await loadInventory();
  await dashboard();
}

function metricEditorAddRoll(){
  if(!inventoryMetricProductId)return;
  $('inventoryMetricModal').classList.remove('show');
  openAddRollModal(inventoryMetricProductId);
}


function openAddRollModal(productId=null){
  if(productId&&$('inventoryRollProduct'))$('inventoryRollProduct').value=productId;
  $('inventoryAddRollModal')?.classList.add('show');
  setTimeout(()=>$('inventoryRollLength')?.focus(),40);
}
function openAddFilmTypeModal(){
  $('inventoryAddFilmModal')?.classList.add('show');
  setTimeout(()=>$('inventoryProductName')?.focus(),40);
}
function openPullFromMetricFilm(){
  if(!inventoryMetricProductId)return;
  let rolls=inventoryRollCache.filter(r=>r.product_id===inventoryMetricProductId&&Number(r.remaining_length_inches)>0);
  if(!rolls.length)return toast('No active roll is available for this film. Add a roll first.');
  if(rolls.length===1){
    $('inventoryMetricModal')?.classList.remove('show');
    openManualFilmPull(rolls[0].id);
    return;
  }
  let names=rolls.map((r,i)=>`${i+1}. ${r.label||'Roll'} — ${invFmt(invSqft(r.roll_width_inches,r.remaining_length_inches),1)} sq ft`).join('\n');
  let pick=prompt(`Choose a roll to pull from:\n\n${names}`,'1');
  if(pick===null)return;
  let idx=Number(pick)-1;
  if(!Number.isInteger(idx)||idx<0||idx>=rolls.length)return toast('Choose a valid roll number.');
  $('inventoryMetricModal')?.classList.remove('show');
  openManualFilmPull(rolls[idx].id);
}

async function addInventoryProduct(){
  let name=$('inventoryProductName').value.trim(),width=Number($('inventoryProductWidth').value)||72,threshold=Number($('inventoryProductThreshold').value)||75;if(!name)return toast('Enter a film name.');
  let{error}=await sb.from('film_inventory_products').insert({name,default_roll_width_inches:width,reorder_threshold_sqft:threshold});if(error)return toast(error.message);
  $('inventoryProductName').value='';$('inventoryAddFilmModal')?.classList.remove('show');toast('Film type added.');await loadInventory();await dashboard()
}
async function addInventoryRoll(){
  let productId=$('inventoryRollProduct').value,width=Number($('inventoryRollWidth').value)||0,lengthFt=Number($('inventoryRollLength').value)||0,label=$('inventoryRollLabel').value.trim(),notes=$('inventoryRollNotes').value.trim(),receivedDate=$('inventoryRollReceivedDate')?.value||new Date().toISOString().slice(0,10);
  if(!productId||lengthFt<=0)return toast('Select the film and enter the remaining roll length.');
  let p=inventoryProductCache.find(x=>x.id===productId);if(width<=0)width=Number(p?.default_roll_width_inches)||72;let inches=lengthFt*12;
  let{error}=await sb.from('film_inventory_rolls').insert({product_id:productId,label:label||`${lengthFt} ft roll`,roll_width_inches:width,starting_length_inches:inches,remaining_length_inches:inches,received_date:receivedDate,notes});if(error)return toast(error.message);
  $('inventoryRollLength').value='';$('inventoryRollLabel').value='';$('inventoryRollNotes').value='';



if($('inventoryRollReceivedDate'))$('inventoryRollReceivedDate').value=new Date().toISOString().slice(0,10);$('inventoryAddRollModal')?.classList.remove('show');toast('Roll added to inventory.');await loadInventory();await dashboard()
}

// QuickShot Quote: fast, polished visual estimate. This intentionally does not
// write to Supabase or Square. A formal quote/invoice can be created later if accepted.
let quickShotBlob=null;
let quickShotReference='';
function quickShotNumber(value){
  let n=Number(String(value??'').replace(/[^0-9.-]/g,''));
  return Number.isFinite(n)?n:0;
}
function quickShotMoney(n){return '$'+(Number(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
function quickShotQuoteData(){
  let sqft=Math.max(0,quickShotNumber($('qsSqft')?.value));
  let standardRate=Math.max(0,quickShotNumber($('qsStandardRate')?.value)||12);
  let rate=Math.max(0,quickShotNumber($('qsRate')?.value));
  let standardValue=sqft*standardRate;
  let subtotal=sqft*rate;
  let savings=Math.max(0,standardValue-subtotal);
  let savingsPct=standardValue>0?Math.max(0,(savings/standardValue)*100):0;
  let tax=subtotal*.0625;
  let total=subtotal+tax;
  let deposit=total*.5;
  return {sqft,standardRate,rate,standardValue,subtotal,savings,savingsPct,tax,total,deposit};
}
function updateQuickShotSummary(){
  let d=quickShotQuoteData();
  if($('qsStandardValue'))$('qsStandardValue').textContent=quickShotMoney(d.standardValue);
  if($('qsDealValue'))$('qsDealValue').textContent=quickShotMoney(d.subtotal);
  if($('qsSavingsValue'))$('qsSavingsValue').textContent=quickShotMoney(d.savings);
  if($('qsSavingsPercent'))$('qsSavingsPercent').textContent=`${d.savingsPct.toFixed(d.savingsPct>=10?0:1)}% savings`;
  if($('qsTaxValue'))$('qsTaxValue').textContent=quickShotMoney(d.tax);
  if($('qsTotalValue'))$('qsTotalValue').textContent=quickShotMoney(d.total);
  const distanceRaw=$('qsMiles')?.value?.trim(),distance=distanceRaw!==''?Number(distanceRaw):(quoteMileageFromLocation($('qsAddress')?.value)||0);
  const min=shopMinimumFor(d.sqft,distance);const notice=$('qsShopMinimumNotice');
  if(notice){notice.classList.toggle('hidden',!min);if(min)notice.textContent=`Shop minimum applies up to 22 sq ft. Starting at ${money(min.price)} for this location estimate (${min.outside?'over 35 miles':'within 35 miles'}). ${d.subtotal<min.price-.009?'Your QuickShot price is BELOW the required shop minimum.':'Confirm actual miles before sharing.'}`;}
}
function quickShotOpenQuote(quote){
  if(!quote)return toast('Quote not found.');
  if(/cleaning|window care/i.test(String(quote.project_type||'')+' '+String(quote.square_catalog_item_name||'')))return openCareQuickShot(quote);
  let customer=[quote.customer?.first_name,quote.customer?.last_name].filter(Boolean).join(' ').trim();
  let sqft=Math.max(0,Number(quote.total_sqft)||0);
  let base=Math.max(0,Number(quote.ceramic_price)||0);
  $('qsCustomer').value=customer||quote.project_name||'Customer';
  $('qsProject').value=quote.project_name||'Window Film Project';
  $('qsAddress').value=quote.service_address||quote.customer?.service_address||'';
  if($('qsMiles'))$('qsMiles').value=Number(quote.miles??0).toFixed(1);
  $('qsService').value=quote.square_catalog_item_name||'25% Ceramic Tint Install';
  $('qsType').value=quote.project_type||'Residential';
  $('qsDealLabel').value='Special Pricing';
  $('qsSqft').value=sqft?sqft.toFixed(2):'';
  $('qsStandardRate').value='12.00';
  $('qsRate').value=(sqft>0&&base>0)?(base/sqft).toFixed(2):'';
  $('qsNote').value='';
  quickShotBlob=null;
  quickShotReference='';
  quickShotRef();
  updateQuickShotSummary();
  $('quickShotPreviewWrap')?.classList.add('hidden');
  $('quickShotModal')?.classList.add('show');
  $('quickShotModal')?.setAttribute('aria-hidden','false');
  setTimeout(()=>$('qsRate')?.focus(),50);
}
function quickShotPrefill(){
  let quotes=window._cloudQuotes||[];
  if(!quotes.length)return toast('No saved quotes are available yet.');
  $('quickShotPicker')?.classList.add('show');
  $('quickShotPicker')?.setAttribute('aria-hidden','false');
  renderQuickShotPicker();
  setTimeout(()=>$('quickShotSearch')?.focus(),50);
}
function closeQuickShotPicker(){
  $('quickShotPicker')?.classList.remove('show');
  $('quickShotPicker')?.setAttribute('aria-hidden','true');
}
function renderQuickShotPicker(){
  let search=String($('quickShotSearch')?.value||'').trim().toLowerCase();
  let quotes=(window._cloudQuotes||[]).filter(q=>{
    if(!search)return true;
    let text=[q.customer?.first_name,q.customer?.last_name,q.project_name,q.service_address,q.customer?.service_address,q.square_catalog_item_name,q.status].filter(Boolean).join(' ').toLowerCase();
    return text.includes(search);
  });
  let host=$('quickShotQuoteList');if(!host)return;
  host.innerHTML=quotes.length?quotes.map(q=>{
    let name=[q.customer?.first_name,q.customer?.last_name].filter(Boolean).join(' ').trim()||q.project_name||'Customer';
    let address=q.service_address||q.customer?.service_address||'';
    let sqft=Number(q.total_sqft)||0;
    return `<button type="button" class="quickshot-quote-choice" data-quickshotquote="${q.id}"><span><b>${esc(name)}</b><small>${esc(q.project_name||'Window Film Project')}${address?` • ${esc(address)}`:''}</small></span><span><strong>${/Cleaning$/.test(q.project_type||'')?'Window care':sqft.toFixed(2)+' sq ft'}</strong><small>${esc(q.status||'')}</small></span></button>`;
  }).join(''):'<div class="app-empty">No matching quotes.</div>';
  host.querySelectorAll('[data-quickshotquote]').forEach(b=>b.onclick=()=>{let q=(window._cloudQuotes||[]).find(x=>x.id===b.dataset.quickshotquote);closeQuickShotPicker();quickShotOpenQuote(q)});
}
function closeQuickShot(){
  $('quickShotModal')?.classList.remove('show');
  $('quickShotModal')?.setAttribute('aria-hidden','true');
}
function quickShotWrap(ctx,text,x,y,maxWidth,lineHeight,maxLines=4){
  let words=String(text||'').trim().split(/\s+/).filter(Boolean),line='',lines=[];
  for(let word of words){let test=line?line+' '+word:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word}else line=test}
  if(line)lines.push(line);lines=lines.slice(0,maxLines);
  lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight));
  return y+lines.length*lineHeight;
}
function quickShotRef(){
  if(quickShotReference)return quickShotReference;
  let d=new Date(),pad=n=>String(n).padStart(2,'0');
  quickShotReference=`QS-${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  return quickShotReference;
}

async function buildQuickShotImage(){
  let customer=$('qsCustomer')?.value.trim()||'Customer';
  let project=$('qsProject')?.value.trim()||'Window Film Project';
  let address=$('qsAddress')?.value.trim()||'';
  let service=$('qsService')?.value.trim()||'Window Film Installation';
  let type=$('qsType')?.value||'Residential';
  let dealLabel=$('qsDealLabel')?.value.trim()||'Special Pricing';
  let note=$('qsNote')?.value.trim()||'';
  let d=quickShotQuoteData();
  if(!(d.sqft>0))throw new Error('Enter the total square footage first.');
  if(!(d.rate>0))throw new Error('Enter the QuickShot price per square foot first.');
  const distanceRaw=$('qsMiles')?.value?.trim();
  const quickMin=shopMinimumFor(d.sqft,distanceRaw!==''?Number(distanceRaw):(quoteMileageFromLocation(address)||0));
  if(quickMin&&d.subtotal<quickMin.price-.009)throw new Error(`QuickShot is below the ${money(quickMin.price)} shop minimum for up to 22 sq ft. Confirm mileage and adjust the rate or create a formal quote first.`);

  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=1800;const ctx=canvas.getContext('2d');
  let bg=ctx.createLinearGradient(0,0,1200,1800);bg.addColorStop(0,'#020808');bg.addColorStop(.52,'#07191b');bg.addColorStop(1,'#020707');ctx.fillStyle=bg;ctx.fillRect(0,0,1200,1800);
  let glow=ctx.createRadialGradient(1100,70,0,1100,70,480);glow.addColorStop(0,'rgba(20,219,215,.19)');glow.addColorStop(1,'rgba(20,219,215,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,1200,600);
  ctx.strokeStyle='rgba(84,236,231,.34)';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(38,38,1124,1724,42);ctx.stroke();

  // Header
  try{let img=new Image();img.src='dynamic-tintz-mark.png';await img.decode();ctx.drawImage(img,72,72,170,170)}catch{}
  ctx.fillStyle='#fff';ctx.font='800 54px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('Dynamic Tintz',272,130);
  ctx.fillStyle='#8ff9f3';ctx.font='800 25px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('QUICKSHOT ESTIMATE',274,176);
  ctx.fillStyle='#8ba4a7';ctx.font='500 20px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('Professional Residential & Commercial Window Film',274,216);
  ctx.textAlign='right';ctx.fillStyle='#fff';ctx.font='700 20px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(quickShotRef(),1120,112);
  ctx.fillStyle='#8ba4a7';ctx.font='500 18px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(new Date().toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}),1120,145);ctx.textAlign='left';
  ctx.strokeStyle='rgba(255,255,255,.12)';ctx.beginPath();ctx.moveTo(72,270);ctx.lineTo(1128,270);ctx.stroke();

  // Prepared for / project card
  ctx.fillStyle='rgba(255,255,255,.045)';ctx.beginPath();ctx.roundRect(72,315,1056,250,28);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.09)';ctx.stroke();
  ctx.fillStyle='#7e989b';ctx.font='800 17px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('PREPARED FOR',108,360);
  ctx.fillStyle='#fff';ctx.font='800 39px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';quickShotWrap(ctx,customer,108,410,500,46,2);
  ctx.fillStyle='#8ff9f3';ctx.font='700 20px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(type.toUpperCase()+' PROJECT',108,505);
  ctx.fillStyle='#7e989b';ctx.font='800 17px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('PROJECT DETAILS',654,360);
  ctx.fillStyle='#fff';ctx.font='700 25px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';quickShotWrap(ctx,project,654,402,430,32,2);
  if(address){ctx.fillStyle='#a9babc';ctx.font='500 19px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';quickShotWrap(ctx,address,654,484,430,27,2)}

  // Pricing table
  ctx.fillStyle='#062326';ctx.beginPath();ctx.roundRect(72,610,1056,420,30);ctx.fill();ctx.strokeStyle='rgba(143,249,243,.22)';ctx.stroke();
  ctx.fillStyle='#8ff9f3';ctx.font='800 18px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('PROJECT PRICING',108,656);
  ctx.fillStyle='#fff';ctx.font='800 30px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';quickShotWrap(ctx,service,108,705,975,38,2);
  ctx.strokeStyle='rgba(255,255,255,.10)';ctx.beginPath();ctx.moveTo(108,790);ctx.lineTo(1092,790);ctx.stroke();
  ctx.fillStyle='#7e989b';ctx.font='800 15px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
  ctx.fillText('GLASS AREA',108,830);ctx.fillText('STANDARD RATE',370,830);ctx.fillText('YOUR RATE',650,830);ctx.textAlign='right';ctx.fillText('YOUR PROJECT PRICE',1092,830);ctx.textAlign='left';
  ctx.fillStyle='#fff';ctx.font='800 28px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
  ctx.fillText(`${d.sqft.toLocaleString('en-US',{maximumFractionDigits:2})} sq ft`,108,880);ctx.fillText(`${quickShotMoney(d.standardRate)} / sq ft`,370,880);
  ctx.fillStyle='#8ff9f3';ctx.fillText(`${quickShotMoney(d.rate)} / sq ft`,650,880);ctx.textAlign='right';ctx.font='900 36px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(quickShotMoney(d.subtotal),1092,882);ctx.textAlign='left';
  ctx.strokeStyle='rgba(255,255,255,.10)';ctx.beginPath();ctx.moveTo(108,925);ctx.lineTo(1092,925);ctx.stroke();
  ctx.fillStyle='#9cb1b3';ctx.font='600 20px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(`Standard Dynamic Tintz value at ${quickShotMoney(d.standardRate)} / sq ft`,108,972);ctx.textAlign='right';ctx.fillStyle='#dbe5e6';ctx.font='800 23px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(quickShotMoney(d.standardValue),1092,972);ctx.textAlign='left';

  // Savings callout
  let saveGrad=ctx.createLinearGradient(72,1060,1128,1205);saveGrad.addColorStop(0,'rgba(0,213,216,.23)');saveGrad.addColorStop(1,'rgba(0,213,216,.07)');ctx.fillStyle=saveGrad;ctx.beginPath();ctx.roundRect(72,1065,1056,145,28);ctx.fill();ctx.strokeStyle='rgba(143,249,243,.45)';ctx.stroke();
  ctx.fillStyle='#8ff9f3';ctx.font='800 18px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(dealLabel.toUpperCase(),108,1110);
  ctx.fillStyle='#fff';ctx.font='900 35px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(`You save ${quickShotMoney(d.savings)}`,108,1162);
  ctx.textAlign='right';ctx.fillStyle='#8ff9f3';ctx.font='900 40px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(`${d.savingsPct.toFixed(d.savingsPct>=10?0:1)}% SAVINGS`,1092,1160);ctx.textAlign='left';

  // Totals
  ctx.fillStyle='rgba(255,255,255,.045)';ctx.beginPath();ctx.roundRect(72,1250,1056,275,28);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.09)';ctx.stroke();
  ctx.fillStyle='#98abad';ctx.font='600 21px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('Project subtotal',108,1308);ctx.textAlign='right';ctx.fillStyle='#fff';ctx.font='700 22px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(quickShotMoney(d.subtotal),1092,1308);
  ctx.textAlign='left';ctx.fillStyle='#98abad';ctx.font='600 21px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('Texas sales tax 6.25%',108,1364);ctx.textAlign='right';ctx.fillStyle='#fff';ctx.font='700 22px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(quickShotMoney(d.tax),1092,1364);
  ctx.strokeStyle='rgba(255,255,255,.12)';ctx.beginPath();ctx.moveTo(108,1405);ctx.lineTo(1092,1405);ctx.stroke();
  ctx.textAlign='left';ctx.fillStyle='#8ff9f3';ctx.font='900 27px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('ESTIMATED TOTAL',108,1468);ctx.textAlign='right';ctx.font='900 50px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(quickShotMoney(d.total),1092,1472);ctx.textAlign='left';

  // Terms / warranty
  let warranty=type==='Commercial'?'12 Year Commercial Warranty':'Residential Lifetime Manufacturer Warranty';
  ctx.fillStyle='#8ff9f3';ctx.font='800 20px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('✓ '+warranty,72,1580);
  ctx.fillStyle='#d3dfe0';ctx.font='600 19px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText(`50% deposit to reserve project: ${quickShotMoney(d.deposit)}`,72,1620);
  if(note){ctx.fillStyle='#aebfc1';ctx.font='500 18px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';quickShotWrap(ctx,note,72,1664,1056,25,2)}
  ctx.fillStyle='#677f82';ctx.font='500 15px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('Preliminary visual estimate. Final measurements, scope and pricing are confirmed before invoicing.',72,1718);
  ctx.fillStyle='#fff';ctx.font='800 18px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('dynamictintz.com  •  469-840-4008  •  Veteran Owned & Operated',72,1750);

  let blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png',1));if(!blob)throw new Error('Could not create the QuickShot picture.');quickShotBlob=blob;
  let url=URL.createObjectURL(blob);let img=$('quickShotPreview');if(img){let old=img.dataset.url;if(old)URL.revokeObjectURL(old);img.src=url;img.dataset.url=url}$('quickShotPreviewWrap')?.classList.remove('hidden');return blob;
}
async function previewQuickShot(){try{await buildQuickShotImage();toast('QuickShot preview ready.')}catch(e){alert(e.message)}}
async function shareQuickShot(){
  try{let blob=await buildQuickShotImage(),safe=($('qsCustomer')?.value||'Customer').trim().replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')||'Customer',file=new File([blob],`Dynamic-Tintz-QuickShot-${safe}.png`,{type:'image/png'});
    if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Dynamic Tintz QuickShot Quote'});return}
    let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast('QuickShot picture saved.');
  }catch(e){if(e?.name!=='AbortError')alert(e.message||'Could not share the QuickShot picture.')}
}


// Window Care QuickShot is kept in memory. Editing it never changes the quote or Square draft.
let careQuickShotLines=[];
let careQuickShotTaxRate=6.25;
function openCareQuickShot(q){
 const fromQuote=!!q;
 careQuickShotTaxRate=fromQuote?(Number(q.tax_rate)||0):6.25;
 let lines=fromQuote?(Array.isArray(q.additional_services)?q.additional_services:[]):careLines();
 // Older saved cleaning quotes may have no additional_services even though their
 // package and price are stored in the quote itself. Keep QuickShot available.
 if(fromQuote&&!lines.length){
   const name=q.square_catalog_item_name||q.project_name||'Window Cleaning';
   const price=Math.max(0,Number(q.ceramic_price)||0);
   lines=[{name,variation:'Saved cleaning quote',qty:1,price,kind:'package'}];
 }
 if(!lines.length){alert('Select a cleaning package first.');return;}
 const required=['careQuickShotModal','cqsCustomer','cqsAddress','cqsProject','cqsNote','cqsSavings','careQuickShotPreviewWrap','cqsLines'];
 const missing=required.filter(id=>!$(id));
 if(missing.length)throw new Error('QuickShot interface is missing: '+missing.join(', '));
 careQuickShotLines=lines.map(l=>({name:l.name,variation:l.variation||'',qty:Number(l.qty)||1,price:Number(l.price)||0,minimum:Number(l.minimum)||0}));
 $('cqsCustomer').value=fromQuote?([q.customer?.first_name,q.customer?.last_name].filter(Boolean).join(' ')||q.project_name||'Customer'):[ $('careFirst').value,$('careLast').value].filter(Boolean).join(' ')||'Customer';
 $('cqsAddress').value=fromQuote?(q.service_address||q.customer?.service_address||''):$('careAddress').value;
 $('cqsProject').value=fromQuote?(q.project_name||'Window Cleaning - Interior and/or Exterior'):$('careProject').value||'Window Cleaning - Interior and/or Exterior';
 $('cqsNote').value='';$('cqsSavings').value='0';quickShotReference='';quickShotRef();
 $('careQuickShotPreviewWrap').classList.add('hidden');$('careQuickShotModal').classList.add('show');$('careQuickShotModal').setAttribute('aria-hidden','false');renderCareQuickShot();$('careQuickShotModal').querySelector('.quickshot-panel')?.scrollTo(0,0);
}
function renderCareQuickShot(){
 let host=$('cqsLines');if(!host)return;
 host.innerHTML=careQuickShotLines.map((l,i)=>`<div class="care-quickshot-line"><div><b>${esc(l.name)}</b><small>${esc(l.variation)}</small></div><label>Qty<input type="number" min="1" step="1" data-cqs-qty="${i}" value="${l.qty}"></label><label>Price $<input type="number" min="0" step="0.01" data-cqs-price="${i}" value="${l.price}"></label><strong>${money(careLineTotal(l))}</strong></div>`).join('');
 host.querySelectorAll('[data-cqs-qty],[data-cqs-price]').forEach(el=>el.onchange=()=>{let i=Number(el.dataset.cqsQty??el.dataset.cqsPrice),field=el.hasAttribute('data-cqs-qty')?'qty':'price';careQuickShotLines[i][field]=field==='qty'?Math.max(1,Math.floor(Number(el.value)||1)):Math.max(0,Number(el.value)||0);renderCareQuickShot()});
 let sum=careQuickShotLines.reduce((n,l)=>n+careLineTotal(l),0),savings=Math.min(sum,Math.max(0,Number($('cqsSavings').value)||0));
 let taxable=Math.max(0,sum-savings),tax=Math.round(taxable*careQuickShotTaxRate)/100;
 $('cqsSubtotal').textContent=money(sum);$('cqsSavingsValue').textContent=money(savings);
 if($('cqsTaxValue'))$('cqsTaxValue').textContent=money(tax);
 $('cqsTotal').textContent=money(taxable+tax);
}
function closeCareQuickShot(){$('careQuickShotModal').classList.remove('show');$('careQuickShotModal').setAttribute('aria-hidden','true')}
async function buildCareQuickShotImage(){
 const customer=$('cqsCustomer').value.trim()||'Customer',address=$('cqsAddress').value.trim(),project=$('cqsProject').value.trim()||'Window Cleaning - Interior and/or Exterior',note=$('cqsNote').value.trim();
 const subtotal=careQuickShotLines.reduce((n,l)=>n+careLineTotal(l),0),savings=Math.min(subtotal,Math.max(0,Number($('cqsSavings').value)||0));
 const taxable=Math.max(0,subtotal-savings),tax=Math.round(taxable*careQuickShotTaxRate)/100;
 if(!subtotal)throw new Error('Add a priced cleaning service first.');
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=Math.max(1450,1080+careQuickShotLines.length*105);const ctx=canvas.getContext('2d');let h=canvas.height;
 let bg=ctx.createLinearGradient(0,0,1200,h);bg.addColorStop(0,'#020808');bg.addColorStop(.55,'#07191b');bg.addColorStop(1,'#020707');ctx.fillStyle=bg;ctx.fillRect(0,0,1200,h);ctx.strokeStyle='rgba(84,236,231,.34)';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(38,38,1124,h-76,42);ctx.stroke();
 try{let img=new Image();img.src='dynamic-tintz-mark.png';await img.decode();ctx.drawImage(img,72,72,150,150)}catch{}
 ctx.fillStyle='#fff';ctx.font='800 54px Arial,sans-serif';ctx.fillText('Dynamic Tintz',250,129);ctx.fillStyle='#8ff9f3';ctx.font='800 25px Arial,sans-serif';ctx.fillText('WINDOW CARE QUICKSHOT',252,176);ctx.fillStyle='#b6cacc';ctx.font='20px Arial,sans-serif';ctx.fillText('A fresh view for your home or business',252,215);
 ctx.textAlign='right';ctx.fillStyle='#fff';ctx.font='700 19px Arial,sans-serif';ctx.fillText(quickShotRef(),1120,104);ctx.fillStyle='#a9babc';ctx.fillText(new Date().toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}),1120,137);ctx.textAlign='left';
 ctx.fillStyle='#062326';ctx.beginPath();ctx.roundRect(72,270,1056,210,26);ctx.fill();ctx.fillStyle='#8ff9f3';ctx.font='800 18px Arial,sans-serif';ctx.fillText('PREPARED FOR',105,315);ctx.fillStyle='#fff';ctx.font='800 38px Arial,sans-serif';quickShotWrap(ctx,customer,105,364,925,43,2);ctx.fillStyle='#d3dfe0';ctx.font='21px Arial,sans-serif';quickShotWrap(ctx,[project,address].filter(Boolean).join(' • '),105,423,970,28,2);
 ctx.fillStyle='#8ff9f3';ctx.font='800 19px Arial,sans-serif';ctx.fillText('YOUR WINDOW CARE',90,543);let y=586;
 for(let l of careQuickShotLines){ctx.fillStyle='rgba(255,255,255,.045)';ctx.beginPath();ctx.roundRect(72,y-27,1056,88,14);ctx.fill();ctx.fillStyle='#fff';ctx.font='700 23px Arial,sans-serif';quickShotWrap(ctx,l.name,98,y+1,690,28,2);ctx.fillStyle='#b6cacc';ctx.font='18px Arial,sans-serif';ctx.fillText(l.variation||'Qty '+l.qty,98,y+36);ctx.textAlign='right';ctx.fillStyle='#8ff9f3';ctx.font='800 25px Arial,sans-serif';ctx.fillText(quickShotMoney(careLineTotal(l)),1095,y+16);ctx.textAlign='left';y+=105}
 y+=45;ctx.strokeStyle='rgba(255,255,255,.18)';ctx.beginPath();ctx.moveTo(90,y);ctx.lineTo(1110,y);ctx.stroke();y+=55;ctx.fillStyle='#d3dfe0';ctx.font='23px Arial,sans-serif';ctx.fillText('Services',100,y);ctx.textAlign='right';ctx.fillText(quickShotMoney(subtotal),1095,y);ctx.textAlign='left';
 if(savings){y+=49;ctx.fillStyle='#8ff9f3';ctx.fillText('Courtesy savings',100,y);ctx.textAlign='right';ctx.fillText('-'+quickShotMoney(savings),1095,y);ctx.textAlign='left'}
 y+=49;ctx.fillStyle='#d3dfe0';ctx.font='22px Arial,sans-serif';ctx.fillText('Sales tax ('+careQuickShotTaxRate+'%)',100,y);ctx.textAlign='right';ctx.fillText(quickShotMoney(tax),1095,y);ctx.textAlign='left';
 y+=87;ctx.fillStyle='#8ff9f3';ctx.font='800 27px Arial,sans-serif';ctx.fillText('ESTIMATED TOTAL',100,y);ctx.textAlign='right';ctx.font='900 45px Arial,sans-serif';ctx.fillText(quickShotMoney(taxable+tax),1095,y);ctx.textAlign='left';
 if(note){ctx.fillStyle='#d3dfe0';ctx.font='19px Arial,sans-serif';quickShotWrap(ctx,note,100,Math.min(h-225,y+70),990,29,3)}
 ctx.fillStyle='#9cb1b3';ctx.font='16px Arial,sans-serif';ctx.fillText('Preliminary visual estimate. Final scope and pricing confirmed before invoicing.',72,h-117);ctx.fillStyle='#fff';ctx.font='800 20px Arial,sans-serif';ctx.fillText('dynamictintz.com  •  469-840-4008  •  Locally owned in Anna, Texas',72,h-77);
 let blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('Could not create the picture.');let url=URL.createObjectURL(blob),img=$('careQuickShotPreview');if(img.dataset.url)URL.revokeObjectURL(img.dataset.url);img.src=url;img.dataset.url=url;$('careQuickShotPreviewWrap').classList.remove('hidden');return blob;
}
async function previewCareQuickShot(){try{await buildCareQuickShotImage();toast('Window Care QuickShot ready.')}catch(e){toast(e.message)}}
async function shareCareQuickShot(){try{let blob=await buildCareQuickShotImage(),safe=($('cqsCustomer').value||'Customer').replace(/[^a-z0-9]+/gi,'-'),file=new File([blob],`Dynamic-Tintz-Window-Care-${safe}.png`,{type:'image/png'});if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Dynamic Tintz Window Care'});return}let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast('QuickShot picture saved.')}catch(e){if(e?.name!=='AbortError')toast(e.message||'Could not share the picture.')}}
$('closeCareQuickShot').onclick=closeCareQuickShot;$('previewCareQuickShot').onclick=previewCareQuickShot;$('shareCareQuickShot').onclick=shareCareQuickShot;$('cqsSavings').oninput=renderCareQuickShot;
// QuickShot dialogs were authored inside the collapsed Fast Quote Builder <details>.
// A fixed-position modal cannot display while an ancestor <details> is closed.
// Move the EXISTING dialogs into the Quotes view once; do not clone or alter them.
(function keepQuickShotDialogsOutsideClosedBuilder(){
  const host=$('quotes');
  if(!host)return;
  for(const id of ['quickShotPicker','quickShotModal','careQuickShotModal']){
    const dialog=$(id);
    if(dialog&&dialog.parentElement!==host)host.appendChild(dialog);
  }
})();


let manualPullRollId=null,manualPullJobs=[];

async function openManualFilmPull(rollId){
  let roll=inventoryRollCache.find(r=>r.id===rollId);if(!roll)return;
  manualPullRollId=rollId;
  let width=Number(roll.roll_width_inches)||72,maxSqft=invSqft(width,roll.remaining_length_inches);
  $('manualPullFilmName').textContent=roll.product?.name||'Film';
  $('manualPullRollInfo').textContent=`${invFmt(width,0)}″ roll • ${invFmt(maxSqft,2)} sq ft physically available`;
  $('manualPullSqft').value='';
  $('manualPullNotes').value='';
  $('manualPullMessage').textContent='';
  $('manualPullJob').innerHTML='<option value="">No job / general shop pull</option>';
  try{
    let{data,error}=await sb.from('jobs')
      .select('id,title,status,scheduled_start,quote_id,quote:quotes!jobs_quote_id_fkey(project_name,square_catalog_item_name,customer:customers(first_name,last_name))')
      .in('status',['Scheduled','Confirmed','Rescheduled','En Route','In Progress'])
      .order('scheduled_start',{ascending:true});
    if(!error){
      manualPullJobs=(data||[]).filter(j=>!j.quote?.square_catalog_item_name||j.quote.square_catalog_item_name===roll.product?.name);
      $('manualPullJob').innerHTML+=manualPullJobs.map(j=>{let c=j.quote?.customer||{},n=[c.first_name,c.last_name].filter(Boolean).join(' ')||j.title||j.quote?.project_name||'Job',d=j.scheduled_start?new Date(j.scheduled_start).toLocaleDateString():'';return `<option value="${j.id}">${esc(n)}${d?' • '+esc(d):''}</option>`}).join('');
    }
  }catch{}
  $('manualFilmPullModal').classList.add('show');
}

async function saveManualFilmPull(){
  let roll=inventoryRollCache.find(r=>r.id===manualPullRollId);if(!roll)return;
  let sqft=Number($('manualPullSqft').value),jobId=$('manualPullJob').value||null,notes=$('manualPullNotes').value.trim();
  if(!Number.isFinite(sqft)||sqft<=0){$('manualPullMessage').textContent='Enter the square feet you are pulling.';return}
  let maxSqft=invSqft(roll.roll_width_inches,roll.remaining_length_inches);
  if(sqft>maxSqft+0.001){$('manualPullMessage').textContent=`That roll only has ${invFmt(maxSqft,2)} sq ft available.`;return}
  let job=manualPullJobs.find(j=>j.id===jobId),jobName=job?(job.quote?.project_name||job.title||'scheduled job'):'general shop pull';
  if(!confirm(`Pull ${sqft.toFixed(2)} sq ft of ${roll.product?.name||'film'} now?\n\nLinked to: ${jobName}\n\nThis immediately reduces physical roll inventory.${jobId?'\nThe scheduled reservation/final completion will automatically account for this pull so it is not deducted twice.':''}`))return;
  let{data,error}=await sb.rpc('inventory_manual_pull',{p_roll_id:manualPullRollId,p_sqft:sqft,p_job_id:jobId,p_notes:notes||null});
  if(error){$('manualPullMessage').textContent=error.message;return}
  $('manualFilmPullModal').classList.remove('show');
  toast(`Pulled ${sqft.toFixed(2)} sq ft from inventory.`);
  await loadInventory();dashboard();
}

async function adjustInventoryRoll(id){
  let r=inventoryRollCache.find(x=>x.id===id);if(!r)return;let v=prompt(`Set remaining length for ${r.product?.name||'this roll'} (linear feet):`,String(invFmt(invFeet(r.remaining_length_inches),1)));if(v===null)return;
  let ft=Number(v);if(!Number.isFinite(ft)||ft<0)return toast('Enter a valid remaining length.');let reason=prompt('Reason for adjustment (optional):','Physical count / roll measurement')||'Manual adjustment',newInches=ft*12,oldInches=Number(r.remaining_length_inches)||0;
  let{error}=await sb.from('film_inventory_rolls').update({remaining_length_inches:newInches,updated_at:new Date().toISOString()}).eq('id',id);if(error)return toast(error.message);
  await sb.from('film_inventory_adjustments').insert({roll_id:id,old_length_inches:oldInches,new_length_inches:newInches,reason,created_by:session?.user?.id||null});toast('Roll balance updated.');await loadInventory();dashboard()
}
async function deleteInventoryRoll(id){
  let r=inventoryRollCache.find(x=>x.id===id);if(!r||!confirm(`Remove ${r.product?.name||'this roll'} from inventory?\n\nUse Set Remaining instead if you are only correcting the amount.`))return;
  let{error}=await sb.from('film_inventory_rolls').delete().eq('id',id);if(error)return toast(error.message);toast('Roll removed.');await loadInventory();dashboard()
}
async function changeInventoryThreshold(productId,current){
  let v=prompt('Reorder warning threshold in square feet:',String(current||75));if(v===null)return;let n=Number(v);if(!Number.isFinite(n)||n<0)return toast('Enter a valid square-foot threshold.');
  let{error}=await sb.from('film_inventory_products').update({reorder_threshold_sqft:n,updated_at:new Date().toISOString()}).eq('id',productId);if(error)return toast(error.message);toast('Reorder threshold updated.');await loadInventory();dashboard()
}
async function inventoryProductForQuote(q){
  if(!inventoryProductCache.length){try{await inventoryProducts()}catch{return null}}
  return resolveInventoryProduct(inventoryProductCache,q,{});
}
async function latestOptimizerPlanForQuote(quoteId){
  if(!quoteId)return null;let{data,error}=await sb.from('roll_optimization_plans').select('id,quote_id,roll_width,linear_inches_required,created_at').eq('quote_id',quoteId).order('created_at',{ascending:false}).limit(1).maybeSingle();return error?null:data
}
function buildMultiFilmAllocations(quote,products=inventoryProductCache,optimizer=null){
  let rows=quote?.measurements||[],breakdown=quoteFilmBreakdown(rows),glassTotal=breakdown.reduce((sum,b)=>sum+b.glass_sqft,0);
  let optimizerSqft=optimizer?optimizerMaterialSqft(optimizer):0;
  // Use the same optimizer overage ratio that the original single-film job used.
  // Without an optimizer the existing rule is measured glass area, with no invented waste percentage.
  let factor=optimizerSqft>0&&glassTotal>0?optimizerSqft/glassTotal:1;
  return breakdown.map(b=>{
    let p=products.find(x=>x.id===b.product_id);
    if(!p)throw new Error(`Inventory film not found for ${b.film_name||'one window'}.`);
    let width=Number(p.default_roll_width_inches)||72;
    let plannedSqft=b.glass_sqft*factor;
    return {product_id:p.id,film_name:p.name,roll_width_inches:width,glass_sqft:b.glass_sqft,planned_sqft:plannedSqft,planned_linear_inches:invLinearInchesFromSqft(plannedSqft,width),areas:b.areas};
  });
}
function multiFilmAllocationList(plan){return Array.isArray(plan?.film_allocations)?plan.film_allocations:[]}
function multiFilmSummaryMarkup(allocations){
  return '<b>Film by window (automatic inventory tracking)</b>'+allocations.map(a=>`<div style="display:flex;justify-content:space-between;gap:8px;margin-top:6px"><span>${esc(a.film_name||'Film')}</span><strong>${invFmt(a.planned_sqft??invSqft(a.roll_width_inches,a.planned_linear_inches),2)} sq ft</strong></div>`).join('')+'<small>Each film is deducted from its own rolls when the job is completed. No extra entry required.</small>';
}
function scheduleMultiFilmDisplay(active,allocations=[]){
  let card=$('scheduleJobModal')?.querySelector('.job-material-card'),summary=$('scheduleMultiFilmSummary');
  if(!card||!summary)return;
  let single=$('scheduleFilmProduct')?.closest('.field'),amounts=$('scheduleMaterialLinearFt')?.closest('.grid2');
  if(single)single.hidden=!!active;if(amounts)amounts.hidden=!!active;
  summary.hidden=!active;let projection=$('scheduleMaterialProjection');if(projection)projection.hidden=!!active;
  summary.innerHTML=active?multiFilmSummaryMarkup(allocations):'';
}
async function syncMultiFilmPlanForJob(jobId,quote=null){
  if(!jobId)return null;
  // Never create a multi-film material reservation for an on-site estimate.
  let {data:jobType,error:jobTypeError}=await sb.from('jobs').select('appointment_type').eq('id',jobId).maybeSingle();
  if(jobTypeError)throw jobTypeError;
  if(!jobType||String(jobType.appointment_type||'').toLowerCase()==='estimate')return null;
  if(!quote){let {data:job,error:jobError}=await sb.from('jobs').select('quote:quotes!jobs_quote_id_fkey(id,measurements,total_sqft)').eq('id',jobId).single();if(jobError)throw jobError;quote=job?.quote}
  if(!quoteIsMultiFilm(quote?.measurements)){
    let previous=await sb.from('job_material_plans').select('film_allocations').eq('job_id',jobId).maybeSingle();
    if(previous.error)throw previous.error;
    if(multiFilmAllocationList(previous.data).length)throw new Error('This quote was changed back to one film. Open the scheduled job and save its material plan before completing it.');
    return null;
  }
  let products=await inventoryProducts(),validation=quoteMultiFilmValidation(quote.measurements);
  if(validation)throw new Error(validation);
  let existingRes=await sb.from('job_material_plans').select('*').eq('job_id',jobId).maybeSingle();
  if(existingRes.error)throw existingRes.error;
  let existing=existingRes.data;
  if(existing?.multi_film_finalized_at)return existing;
  if(existing){let consumed=await sb.from('film_inventory_consumptions').select('id').eq('plan_id',existing.id).is('reversed_at',null).limit(1);if(consumed.error)throw consumed.error;if(consumed.data?.length)throw new Error('Inventory was already deducted for this job. Film assignments cannot be changed without an inventory correction.')}
  let optimizer=await latestOptimizerPlanForQuote(quote.id),allocations=buildMultiFilmAllocations(quote,products,optimizer);
  if(!allocations.length)throw new Error('No film measurements found for this job.');
  let first=allocations[0];
  let payload={job_id:jobId,product_id:first.product_id,source:'manual',optimizer_plan_id:null,planned_linear_inches:first.planned_linear_inches,actual_linear_inches:null,roll_width_inches:first.roll_width_inches,film_allocations:allocations,multi_film_finalized_at:null,notes:'Window-by-window film allocation. Each inventory film is deducted separately at completion.',updated_at:new Date().toISOString()};
  let saved=await sb.from('job_material_plans').upsert(payload,{onConflict:'job_id'}).select('*').single();
  if(saved.error)throw saved.error;
  return saved.data;
}
async function loadScheduleMaterialPlan(quote,jobId){
  let select=$('scheduleFilmProduct'),planned=$('scheduleMaterialLinearFt'),actual=$('scheduleMaterialActualFt'),hint=$('scheduleMaterialHint');if(!select||!planned||!actual)return;
  try{
    let products=await inventoryProducts();populateInventoryProductSelects(products);let existing=null;
    if(quoteIsMultiFilm(quote?.measurements)){let allocations=buildMultiFilmAllocations(quote,products,await latestOptimizerPlanForQuote(quote?.id));scheduleMultiFilmDisplay(true,allocations);hint.textContent='Film usage is calculated from the windows on this quote.';updateScheduleMaterialProjection();return}
    scheduleMultiFilmDisplay(false);
    if(jobId){let r=await sb.from('job_material_plans').select('*').eq('job_id',jobId).maybeSingle();existing=r.data||null}
    let product=existing?products.find(p=>p.id===existing.product_id):await inventoryProductForQuote(quote),optimizer=await latestOptimizerPlanForQuote(quote?.id);
    select.value=product?.id||existing?.product_id||'';
    if(existing){
      let plannedSqft=invSqft(existing.roll_width_inches,existing.planned_linear_inches),actualSqft=existing.actual_linear_inches==null?null:invSqft(existing.roll_width_inches,existing.actual_linear_inches),glass=Number(quote?.total_sqft||0);
      planned.value=invFmt(plannedSqft,2);actual.value=actualSqft==null?'':invFmt(actualSqft,2);planned.dataset.source=existing.source||'manual';planned.dataset.optimizerPlanId=existing.optimizer_plan_id||'';planned.dataset.rollWidth=existing.roll_width_inches||product?.default_roll_width_inches||72;
      hint.innerHTML=`<b>${existing.source==='optimizer'?'Optimizer-based plan':'Manual material plan'}</b> • ${invFmt(plannedSqft,2)} sq ft reserved • ${invFmt(Math.max(0,plannedSqft-glass),2)} sq ft waste/overage.`
    }
    else if(optimizer){
      let materialSqft=optimizerMaterialSqft(optimizer),wasteSqft=optimizerWasteSqft(optimizer,quote?.total_sqft);
      planned.value=invFmt(materialSqft,2);actual.value='';planned.dataset.source='optimizer';planned.dataset.optimizerPlanId=optimizer.id;planned.dataset.rollWidth=optimizer.roll_width||product?.default_roll_width_inches||72;
      hint.innerHTML=`<b>Optimizer plan detected.</b> ${invFmt(materialSqft,2)} sq ft total material will be reserved, including ${invFmt(wasteSqft,2)} sq ft calculated waste. Change it anytime to override manually.`
    }
    else{
      let calculatedSqft=Number(quote?.total_sqft)||0;
      planned.value=calculatedSqft>0?invFmt(calculatedSqft,2):'';
      actual.value='';
      planned.dataset.source='manual';
      planned.dataset.optimizerPlanId='';
      planned.dataset.rollWidth=product?.default_roll_width_inches||72;
      hint.innerHTML=calculatedSqft>0
        ?`<b>Calculated reservation.</b> ${invFmt(calculatedSqft,2)} sq ft from this quote will be reserved immediately when the job is scheduled. Final inventory usage is replaced by your actual material entry when the job is completed.`
        :'<b>No calculated material found.</b> Enter the total square feet of film you expect this job to use.';
    }
    updateScheduleMaterialProjection()
  }catch(e){hint.textContent='Could not load film plan: '+(e.message||'Inventory unavailable');console.warn('Schedule material plan:',e)}
}
function updateScheduleMaterialProjection(){
  let select=$('scheduleFilmProduct'),planned=$('scheduleMaterialLinearFt'),host=$('scheduleMaterialProjection');if(!select||!planned||!host)return;
  let p=inventoryProductCache.find(x=>x.id===select.value),sqft=Number(planned.value)||0;host.textContent=sqft>0?`${invFmt(sqft,2)} sq ft of roll material will be reserved while this job is active.`:'No inventory reservation yet.'
}
// DB source constraint: quote-calculated reservations use source='manual'; optimizer reservations use source='optimizer'.
async function saveScheduleMaterialPlan(jobId,quote=null){
  if(!jobId)return;
  let {data:jobType,error:jobTypeError}=await sb.from('jobs').select('appointment_type').eq('id',jobId).maybeSingle();
  if(jobTypeError)throw jobTypeError;
  if(!jobType||String(jobType.appointment_type||'').toLowerCase()==='estimate')return;
  if(quoteIsMultiFilm(quote?.measurements)){await syncMultiFilmPlanForJob(jobId,quote);return}
  let productId=$('scheduleFilmProduct')?.value,plannedSqft=Number($('scheduleMaterialLinearFt')?.value)||0,actualRaw=$('scheduleMaterialActualFt')?.value??'',actualSqft=actualRaw===''?null:Number(actualRaw),plannedEl=$('scheduleMaterialLinearFt');if(!jobId)return;
  if(!productId||plannedSqft<=0){let prior=await sb.from('job_material_plans').select('multi_film_finalized_at').eq('job_id',jobId).maybeSingle();if(prior.error)throw prior.error;if(prior.data?.multi_film_finalized_at)throw new Error('This job already deducted inventory.');await sb.from('job_material_plans').delete().eq('job_id',jobId);return}
  let prior=await sb.from('job_material_plans').select('id,multi_film_finalized_at').eq('job_id',jobId).maybeSingle();if(prior.error)throw prior.error;if(prior.data?.multi_film_finalized_at)throw new Error('This job already deducted inventory. Reopening it will not deduct again.');
  let p=inventoryProductCache.find(x=>x.id===productId),width=Number(plannedEl.dataset.rollWidth)||Number(p?.default_roll_width_inches)||72,
      plannedLinear=invLinearInchesFromSqft(plannedSqft,width),actualLinear=Number.isFinite(actualSqft)?invLinearInchesFromSqft(actualSqft,width):null;
  let{error}=await sb.from('job_material_plans').upsert({job_id:jobId,product_id:productId,source:plannedEl.dataset.source||'manual',optimizer_plan_id:plannedEl.dataset.optimizerPlanId||null,planned_linear_inches:plannedLinear,actual_linear_inches:actualLinear,roll_width_inches:width,film_allocations:null,multi_film_finalized_at:null,updated_at:new Date().toISOString()},{onConflict:'job_id'});if(error)throw error
}
async function finalizeScheduledJobInventory(jobId,actualOverride=null){
  if(!jobId)return {ok:true,skipped:true};
  let refreshed=await syncMultiFilmPlanForJob(jobId);
  let{data:plan,error}=await sb.from('job_material_plans').select('*').eq('job_id',jobId).maybeSingle();
  if(error)throw error;
  if(!plan)return {ok:true,skipped:true};
  if(multiFilmAllocationList(plan).length){
    if(plan.multi_film_finalized_at)return {ok:true,alreadyFinalized:true};
    let r=await sb.rpc('inventory_finalize_job',{p_job_id:jobId});if(r.error)throw r.error;
    return {ok:true,multiFilm:true,films:multiFilmAllocationList(plan).length};
  }

  let plannedSqft=invSqft(plan.roll_width_inches,plan.planned_linear_inches),
      actualSqft=actualOverride==null?null:Number(actualOverride);

  if(actualSqft==null||!Number.isFinite(actualSqft)){
    let entered=prompt(
      `Final film used for this job (sq ft):\n\nReserved / calculated: ${invFmt(plannedSqft,2)} sq ft\n\nEnter the ACTUAL total film used. This replaces the reservation and becomes the permanent inventory deduction.`,
      invFmt(plannedSqft,2)
    );
    if(entered===null)return {ok:false,canceled:true};
    actualSqft=Number(entered);
  }
  if(!Number.isFinite(actualSqft)||actualSqft<0)throw new Error('Enter a valid actual film usage amount.');

  let actualLinear=invLinearInchesFromSqft(actualSqft,Number(plan.roll_width_inches)||72);
  let u=await sb.from('job_material_plans').update({actual_linear_inches:actualLinear,updated_at:new Date().toISOString()}).eq('job_id',jobId);
  if(u.error)throw u.error;

  let r=await sb.rpc('inventory_finalize_job',{p_job_id:jobId});
  if(r.error)throw r.error;
  return {ok:true,actualSqft};
}

async function applyInventoryToOptimizer(q){
  try{let p=await inventoryProductForQuote(q);if(!p)return;let{data,error}=await sb.from('film_inventory_rolls').select('*').eq('product_id',p.id).gt('remaining_length_inches',0).order('remaining_length_inches',{ascending:false});if(error||!data?.length)return;let r=data[0];$('optimizerRollWidth').value=Number(r.roll_width_inches)||Number(p.default_roll_width_inches)||72;$('optimizerRollLength').value=optimizerRound(invFeet(r.remaining_length_inches),2);$('optimizerMessage').textContent=`Loaded quote and current ${p.name} inventory: ${invFmt(invFeet(r.remaining_length_inches),1)} linear ft available on ${r.label||'the largest active roll'}.`}catch{}
}

function openOrganicLeadModal(){['organicFirstName','organicLastName','organicPhone','organicEmail','organicAddress','organicNotes'].forEach(id=>{if($(id))$(id).value=''});$('organicSource').value='Google';$('organicService').value='Window Film';$('organicLeadMessage').textContent='';$('organicLeadModal').classList.add('show')}
async function saveOrganicLead(){let p={first_name:$('organicFirstName').value.trim(),last_name:$('organicLastName').value.trim(),phone:$('organicPhone').value.trim(),email:$('organicEmail').value.trim(),service_address:$('organicAddress').value.trim(),service_requested:$('organicService').value,notes:$('organicNotes').value.trim(),source:'organic',source_detail:$('organicSource').value,status:'new',created_at:new Date().toISOString(),updated_at:new Date().toISOString()};if(!p.first_name&&!p.last_name&&!p.phone&&!p.email){$('organicLeadMessage').textContent='Enter at least a name, phone, or email.';return}let{error}=await sb.from('leads').insert(p);if(error){delete p.source_detail;let r=await sb.from('leads').insert(p);if(r.error){$('organicLeadMessage').textContent=r.error.message;return}}$('organicLeadModal').classList.remove('show');$('leadStatusFilter').value='new';toast('Organic lead added.');await loadLeads()}
function leadSourceLabel(l){
  if(l.source==='organic')return l.source_detail||'Organic';
  return l.source||'Angi';
}
function leadRequestText(l){
  return String(l.original_message||l.message||l.notes||'').trim();
}
function card(l,due=false){
  let name=((l.first_name||'')+' '+(l.last_name||'')).trim()||'Unnamed Lead',
      source=leadSourceLabel(l),
      request=String(l.service_requested||'').trim(),
      description=leadRequestText(l),
      location=l.service_address||l.city||'',
      hasDescription=!!description;

  return `<article class="item lead-app-card">
    <div class="head lead-card-head">
      <div>
        <h2>${esc(name)}</h2>
        <div class="muted lead-source-row"><span class="lead-source-badge ${String(source).toLowerCase().includes('google local services')?'is-lsa':String(source).toLowerCase().includes('angi')?'is-angi':''}">${esc(source)}</span><span>• ${when(l.received_at)}</span></div>
      </div>
      <div>${angiFlagged(l)?`<span class="angi-credit-badge">ANGI CREDIT</span> `:''}${angiNoticeSent(l)?`<span class="notice-sent-badge">NOTICE SENT</span> `:''}<span class="pill">${esc(String(l.status||'new').replaceAll('_',' '))}</span></div>
    </div>

    <div class="lead-contact-line">
      ${l.phone?`<a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>`:''}
      ${l.email?`<span>${esc(l.email)}</span>`:''}
      ${location?`<span>${esc(location)}</span>`:''}
    </div>

    ${request?`<section class="lead-request-block">
      <span class="lead-detail-label">PROJECT REQUEST</span>
      <b>${esc(request)}</b>
    </section>`:''}

    ${hasDescription?`<section class="lead-description-block">
      <span class="lead-detail-label">${String(source).toLowerCase().includes('angi')?'ANGI DESCRIPTION / CUSTOMER MESSAGE':'CUSTOMER MESSAGE / NOTES'}</span>
      <div>${esc(description)}</div>
    </section>`:`<section class="lead-description-block is-empty">
      <span class="lead-detail-label">CUSTOMER MESSAGE</span>
      <div>No additional description was submitted.</div>
    </section>`}

    <div class="lead-attempt-line">Attempts: <b>${l.attempt_count||0}</b>${due?` • Follow-up: <b>${when(l.next_follow_up_at)}</b>`:''}</div>

    <div class="actions lead-actions quote-style-actions">
      ${l.phone?`<a class="btn primary lead-call-btn" href="tel:${esc(l.phone)}">Call</a><button class="btn" data-copyphone="${esc(l.phone)}">Copy Phone</button>`:''}
      ${location?`<a class="btn lead-directions-btn" target="_blank" href="https://maps.apple.com/?q=${encodeURIComponent(location)}">Directions</a>`:''}
      <button class="btn" data-log="${l.id}">Log Attempt</button>
      <button class="btn" data-leadestimate="${l.id}">Schedule Estimate</button>
      <button class="btn" data-leadquote="${l.id}">Create Quote</button>
      <button class="btn" data-leadcare="${l.id}">Window Care Quote</button>
      ${angiLead(l)?`<span class="lead-credit-separator" aria-hidden="true"></span>${l.phone?`<button class="btn" data-angi-copy-followup="${l.id}">Copy Follow-Up</button>`:''}<button class="btn ${angiFlagged(l)?'warn':''}" data-angicredit="${l.id}">${angiFlagged(l)?'Credit Flagged':'Flag for Angi Credit'}</button>${l.email&&angiFlagged(l)&&!angiNoticeSent(l)?`<button class="btn" data-angi-automotive-notice="${l.id}">Send Automotive Notice</button>`:''}`:''}
      ${owner()?`<button class="btn danger" data-deletelead="${l.id}">Delete</button>`:''}
    </div>
  </article>`
}
async function copyText(value){
  if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(value);return}
  let area=document.createElement('textarea');area.value=value;area.setAttribute('readonly','');area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();let copied=document.execCommand('copy');area.remove();if(!copied)throw new Error('Copy failed')
}
async function copyPhone(phone){
  let number=String(phone||'').trim();
  if(!number)return toast('No phone number is saved for this lead.');
  try{await copyText(number);toast('Phone number copied.')}catch(error){toast('Could not copy automatically. Press and hold the number to copy it.')}
}
function bindLeadActions(container=document){container.querySelectorAll('[data-angi-automotive-notice]').forEach(b=>b.onclick=()=>sendAngiAutomotiveNotice(b.dataset.angiAutomotiveNotice,b));container.querySelectorAll('[data-angicredit]').forEach(b=>b.onclick=()=>toggleAngiCredit(b.dataset.angicredit));container.querySelectorAll('[data-angi-copy-followup]').forEach(b=>b.onclick=()=>copyAngiLeadFollowup(b.dataset.angiCopyFollowup));container.querySelectorAll('[data-copyphone]').forEach(b=>b.onclick=()=>copyPhone(b.dataset.copyphone));container.querySelectorAll('[data-log]').forEach(b=>b.onclick=()=>{$('activityId').value=b.dataset.log;$('activityModal').classList.add('show')});container.querySelectorAll('[data-leadestimate]').forEach(b=>b.onclick=()=>openLeadEstimate(b.dataset.leadestimate));container.querySelectorAll('[data-leadquote]').forEach(b=>b.onclick=()=>createQuoteFromLead(b.dataset.leadquote));container.querySelectorAll('[data-leadcare]').forEach(b=>b.onclick=()=>createCareQuoteFromLead(b.dataset.leadcare));container.querySelectorAll('[data-deletelead]').forEach(b=>b.onclick=()=>deleteLead(b.dataset.deletelead))}
function leadDate(l){return new Date(l.received_at||l.created_at||l.updated_at||0)}
function angiLead(l){return String(leadSourceLabel(l)).toLowerCase().includes('angi')}
function angiFee(l){
  let raw=l?.raw_payload||{},meta=raw?._dynamicTintzMetadata||{},v=meta.fee??raw.fee??'';
  let n=Number(String(v).replace(/[$,\s]/g,''));
  if(Number.isFinite(n))return n;
  let m=String(l?.original_message||'').match(/Lead Fee:\s*\$?([\d,.]+)/i);
  return m?Number(m[1].replace(/,/g,''))||0:0;
}
function angiCleanMessage(value){
  return String(value||'').split(/\n{2,}|\n/).filter(x=>!/^Lead Fee:/i.test(x.trim())).join('\n').trim();
}
function angiCycleForDate(value=new Date()){
  let d=new Date(value),y=d.getFullYear(),m=d.getMonth(),day=d.getDate(),start,end;
  if(day>=7){start=new Date(y,m,7,0,0,0,0);end=new Date(y,m+1,6,23,59,59,999)}
  else{start=new Date(y,m-1,7,0,0,0,0);end=new Date(y,m,6,23,59,59,999)}
  return {start,end};
}
function angiDateKey(d){let x=new Date(d),y=x.getFullYear(),m=String(x.getMonth()+1).padStart(2,'0'),day=String(x.getDate()).padStart(2,'0');return `${y}-${m}-${day}`}
function angiCycleLabel(c){return `${c.start.toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'})} through ${c.end.toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'})}`}
function angiInCycle(l,c){let d=leadDate(l);return d>=c.start&&d<=c.end}
function angiFlagged(l){return !!l.credit_flagged}
function angiCurrentCycleLeads(){let c=angiCycleForDate();return leads.filter(l=>angiLead(l)&&angiInCycle(l,c))}
function angiCurrentFlagged(){return angiCurrentCycleLeads().filter(angiFlagged)}
// Historical cycles are reconstructed from retained Angi lead records.
function angiAvailableCycles(){
  const cycles=new Map();
  const add=c=>cycles.set(angiDateKey(c.start),c);
  add(angiCycleForDate());
  leads.filter(angiLead).forEach(l=>{const d=leadDate(l);if(!Number.isNaN(d.getTime()))add(angiCycleForDate(d))});
  return [...cycles.values()].sort((a,b)=>b.start-a.start);
}
function angiSelectedCycle(){
  const key=$('angiCycleSelect')?.value;
  return angiAvailableCycles().find(c=>angiDateKey(c.start)===key)||angiCycleForDate();
}
function refreshAngiCycleSelector(){
  const select=$('angiCycleSelect');if(!select)return;
  const old=select.value;
  select.innerHTML=angiAvailableCycles().map(c=>`<option value="${angiDateKey(c.start)}">${esc(angiCycleLabel(c))}</option>`).join('');
  if([...select.options].some(o=>o.value===old))select.value=old;
}


function angiFollowupMessage(l){
  const first=String(l?.first_name||'').trim();
  const service=String(l?.service_requested||'').trim();
  const project=service&&service.length<75?`your ${service.toLowerCase()} request`:'your window service request';
  return `Hi${first?' '+first:''}, this is Jeremy with Dynamic Tintz. I was reaching out about ${project} through Angi. I tried giving you a call but we weren't able to connect. If you're still interested in getting the project taken care of, feel free to call or text me back at 469-840-4008. Happy to answer any questions and help you figure out the next step.`;
}
async function copyAngiLeadFollowup(id){
  const l=leads.find(x=>x.id===id);
  if(!l)return toast('Lead not found.');
  try{await copyText(angiFollowupMessage(l));toast('Angi follow-up copied. Paste into your text message.')}catch{toast('Could not copy the follow-up. Try again.')}
}
function angiNoticeSent(l){return !!l.automotive_notice_sent_at}
async function sendAngiAutomotiveNotice(id,button){
  let l=leads.find(x=>x.id===id);
  if(!l||!angiLead(l))return toast('This notice is only for Angi leads.');
  if(!angiFlagged(l))return toast('Flag this lead for Angi credit first.');
  if(!l.email)return toast('This Angi lead does not have an email address.');
  if(angiNoticeSent(l))return toast('The automotive notice was already sent.');
  if(!confirm(`Send the automotive service notice to ${l.email}?`))return;
  let old=button?.textContent;if(button){button.disabled=true;button.textContent='Sending…'}
  let {data,error}=await sb.functions.invoke('send-angi-automotive-notice',{body:{lead_id:id}});
  if(button){button.disabled=false;button.textContent=old||'Send Automotive Notice'}
  if(error||data?.ok===false)return toast(error?.message||data?.error||'Could not send the automotive notice.');
  toast('Automotive notice sent.');
  await loadLeads();
}

const ANGI_CREDIT_REASONS={
  automotive:'Auto Tint Request',
  out_of_area:'Out Of Service Area',
  no_opportunity:'Already Chosen Someone Else/No Opportunity',
  no_contact:'No Answer/Pickup After 3 Separate Attempts',
  wrong_number:'Wrong Number/Number Not In Service'
};
let pendingAngiCreditId=null;
function closeAngiCreditReason(){pendingAngiCreditId=null;$('angiCreditReasonModal')?.classList.remove('show')}
function openAngiCreditReason(id){
  const l=leads.find(x=>x.id===id);
  if(!l||!angiLead(l))return toast('Only Angi leads can be flagged for credit review.');
  pendingAngiCreditId=id;
  const name=[l.first_name,l.last_name].filter(Boolean).join(' ').trim()||'this lead';
  $('angiCreditReasonLead').textContent=name;
  const checked=document.querySelector('input[name="angiCreditReasonChoice"]:checked');if(checked)checked.checked=false;
  $('angiCreditReasonModal').classList.add('show');
}
async function saveAngiCreditReason(){
  const id=pendingAngiCreditId;
  const l=leads.find(x=>x.id===id);
  if(!l||!angiLead(l))return toast('Lead not found.');
  const reasonKey=document.querySelector('input[name="angiCreditReasonChoice"]:checked')?.value;
  const reason=ANGI_CREDIT_REASONS[reasonKey];
  if(!reason)return toast('Choose a reason for this credit review.');
  const c=angiCycleForDate(leadDate(l));
  const button=$('angiCreditReasonSave');if(button)button.disabled=true;
  try{
    const {error}=await sb.from('leads').update({
      credit_flagged:true,credit_provider:'Angi',credit_reason:reason,
      credit_flagged_at:new Date().toISOString(),credit_status:'flagged',
      credit_cycle_start:angiDateKey(c.start),credit_cycle_end:angiDateKey(c.end)
    }).eq('id',id);
    if(error)throw error;
    closeAngiCreditReason();
    toast('Angi credit review flagged: '+reason+'.');
    await loadLeads();
  }catch(e){toast(e?.message||'Could not flag Angi lead.')}
  finally{if(button)button.disabled=false}
}
async function toggleAngiCredit(id){
  const l=leads.find(x=>x.id===id);
  if(!l||!angiLead(l))return toast('Only Angi leads can be flagged for Angi credit.');
  if(!angiFlagged(l))return openAngiCreditReason(id);
  if(!confirm('Remove the Angi credit flag from this lead?'))return;
  const {error}=await sb.from('leads').update({
    credit_flagged:false,credit_provider:null,credit_reason:null,credit_flagged_at:null,credit_status:null,
    credit_cycle_start:null,credit_cycle_end:null,credit_resolved_at:null,credit_amount_received:null
  }).eq('id',id);
  if(error)return toast(error.message);
  toast('Angi credit flag removed.');
  await loadLeads();
}
function angiSubtractBusinessDays(value,count){
  let d=new Date(value);d.setHours(0,0,0,0);
  while(count>0){d.setDate(d.getDate()-1);let day=d.getDay();if(day!==0&&day!==6)count--}
  return d;
}
function angiReportReadyDate(c){
  // Report window opens 2 business days before the next billing cycle begins on the 7th.
  let nextStart=new Date(c.end.getFullYear(),c.end.getMonth(),7,0,0,0,0);
  return angiSubtractBusinessDays(nextStart,2);
}
function angiCycleAdjustmentRequested(flagged){return flagged.length>0&&flagged.every(l=>String(l.credit_status||'').toLowerCase()==='requested')}
function updateAngiCreditCenter(){
  refreshAngiCycleSelector();
  let c=angiCycleForDate(),all=angiCurrentCycleLeads(),flagged=all.filter(angiFlagged);
  if($('angiCreditCycleLabel'))$('angiCreditCycleLabel').textContent=`${angiCycleLabel(c)} • ${flagged.length} flagged`;
  let banner=$('angiCreditBanner');if(!banner)return;
  let now=new Date(),ready=angiReportReadyDate(c),requested=angiCycleAdjustmentRequested(flagged);
  if(now>=ready&&!requested){
    banner.classList.remove('hidden');
    banner.innerHTML=`<strong>ANGI CREDIT REPORT READY</strong><span>${esc(angiCycleLabel(c))} • ${flagged.length} Angi lead${flagged.length===1?'':'s'} flagged. Review the report and call Angi before the next billing cycle begins.</span><div class="actions" style="margin-top:10px"><a class="btn primary" href="tel:8779473639">Call Angi: 877-947-3639</a><button class="btn" id="angiBannerReport">View Report</button></div>`;
    $('angiBannerReport').onclick=openAngiCreditReport;
  }else banner.classList.add('hidden');
}
function angiReportRows(flagged,includePrice=true){
  return flagged.map(l=>{
    let name=((l.first_name||'')+' '+(l.last_name||'')).trim()||'Unnamed Lead',loc=l.service_address||l.city||'',msg=angiCleanMessage(l.original_message||'');
    return `<tr><td>${esc(new Date(l.received_at||l.created_at).toLocaleDateString())}</td><td><b>${esc(name)}</b><br><small>${esc(l.external_lead_id||'No lead ID')}</small></td><td>${esc(l.phone||'—')}<br>${esc(l.email||'')}</td><td>${esc(loc||'—')}</td><td>${esc(l.service_requested||'—')}${msg?`<br><small>${esc(msg)}</small>`:''}</td><td>${esc(l.credit_reason||'Automotive / Service Not Offered')}</td>${includePrice?`<td><b>$${angiFee(l).toFixed(2)}</b></td>`:''}</tr>`
  }).join('');
}
function openAngiCreditReport(){
  let c=angiSelectedCycle(),all=leads.filter(l=>angiLead(l)&&angiInCycle(l,c)),flagged=all.filter(angiFlagged),allSpend=all.reduce((s,l)=>s+angiFee(l),0),flagSpend=flagged.reduce((s,l)=>s+angiFee(l),0);
  let pct=all.length?Math.round(flagged.length/all.length*100):0;
  const historical=angiDateKey(c.start)!==angiDateKey(angiCycleForDate().start);
  $('angiCreditReportBody').innerHTML=`
    <div class="angi-credit-metrics">
      <div class="angi-credit-metric"><span>Angi Leads</span><b>${all.length}</b></div>
      <div class="angi-credit-metric"><span>Credit Flagged</span><b>${flagged.length}</b></div>
      <div class="angi-credit-metric"><span>Invalid Rate</span><b>${pct}%</b></div>
      <div class="angi-credit-metric"><span>Internal Flagged Spend</span><b>$${flagSpend.toFixed(2)}</b></div>
    </div>
    <div class="angi-credit-internal"><b>Internal only</b><div>Total Angi spend this cycle: $${allSpend.toFixed(2)}. Flagged lead spend: $${flagSpend.toFixed(2)}. These prices are not included on the Angi-facing print report.</div></div>
    <div class="head"><div><h3>${esc(angiCycleLabel(c))}</h3><div class="muted">Flagged leads by reason</div></div><div class="actions"><button class="btn" id="printAngiCreditReport">Print / PDF for Angi</button>${historical?'<span class="muted">Historical report • read-only</span>':'<button class="btn primary" id="markAngiCreditRequested">Mark Adjustment Requested</button>'}</div></div>
    <div class="angi-credit-table-wrap"><table class="angi-credit-table"><thead><tr><th>Received</th><th>Customer / Lead ID</th><th>Contact</th><th>Location</th><th>Angi Request</th><th>Credit Reason</th><th>Internal Cost</th></tr></thead><tbody>${flagged.length?angiReportRows(flagged,true):'<tr><td colspan="7">No Angi leads have been flagged in this cycle yet.</td></tr>'}</tbody></table></div>`;
  $('angiCreditReportModal').classList.add('show');
  $('printAngiCreditReport').onclick=()=>printAngiCreditReport(c,flagged);
  if(!historical)$('markAngiCreditRequested').onclick=()=>markAngiAdjustmentRequested(c,flagged);
}
function angiReportFileName(c){return `Dynamic-Tintz-Angi-Credit-Report-${angiDateKey(c.start)}-to-${angiDateKey(c.end)}.pdf`}
async function angiLogoDataUrl(){
  try{let r=await fetch('dynamic-tintz-mark.png',{cache:'force-cache'});if(!r.ok)throw new Error('logo');let b=await r.blob();return await new Promise((ok,no)=>{let fr=new FileReader();fr.onload=()=>ok(fr.result);fr.onerror=no;fr.readAsDataURL(b)})}catch{return null}
}
function angiBrandedReportHtml(c,flagged){
  let rows=angiReportRows(flagged,false),logo=`<img src="dynamic-tintz-mark.png" alt="Dynamic Tintz logo">`;
  return `<section class="angi-share-report"><header><div class="angi-share-brand">${logo}<div><h1>Dynamic Tintz</h1><strong>Jeremy McPherson, Owner</strong><span>469-840-4008 • dynamictintzllc@gmail.com</span><span>dynamictintz.com</span></div></div><div class="angi-share-title"><span>ANGI CREDIT ADJUSTMENT</span><h2>Lead Credit Review</h2></div></header><div class="angi-share-summary"><div><span>Billing Cycle</span><b>${esc(angiCycleLabel(c))}</b></div><div><span>Reason</span><b>Listed for each lead</b></div><div><span>Flagged Customers</span><b>${flagged.length}</b></div><div><span>Report Date</span><b>${esc(new Date().toLocaleDateString())}</b></div></div><div class="angi-share-table-wrap"><table class="angi-share-table"><thead><tr><th>Received</th><th>Customer / Lead ID</th><th>Contact</th><th>Location</th><th>Angi Request</th><th>Credit Reason</th></tr></thead><tbody>${rows||'<tr><td colspan="6">No flagged leads.</td></tr>'}</tbody></table></div><footer>Prepared by Dynamic Tintz • Jeremy McPherson, Owner • 469-840-4008 • dynamictintzllc@gmail.com</footer></section>`
}
function printAngiCreditReport(c,flagged){
  let body=$('angiPdfPreviewBody');if(!body)return toast('Report preview is unavailable.');
  body.innerHTML=angiBrandedReportHtml(c,flagged);$('angiPdfPreviewModal').classList.add('show');
  $('angiPdfClose').onclick=()=>$('angiPdfPreviewModal').classList.remove('show');
  $('angiPdfSave').onclick=()=>saveAngiPdf(c,flagged,false);
  $('angiPdfShare').onclick=()=>saveAngiPdf(c,flagged,true);
  $('angiPdfPrint').onclick=()=>printAngiPreview(c,flagged);
}
async function buildAngiPdf(c,flagged){
  if(!window.jspdf?.jsPDF)throw new Error('PDF library did not load. Refresh DT OS and try again.');
  let {jsPDF}=window.jspdf,doc=new jsPDF({orientation:'landscape',unit:'pt',format:'letter'}),logo=await angiLogoDataUrl();
  if(logo)try{doc.addImage(logo,'PNG',38,28,54,54)}catch{}
  doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('DYNAMIC TINTZ',104,45);doc.setFontSize(10);doc.text('Jeremy McPherson, Owner',104,61);
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text('469-840-4008  |  dynamictintzllc@gmail.com  |  dynamictintz.com',104,76);
  doc.setDrawColor(40,160,190);doc.setLineWidth(2);doc.line(38,94,754,94);
  doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text('Angi Credit Adjustment Report',38,121);doc.setFontSize(9);doc.setFont('helvetica','normal');
  doc.text(`Billing cycle: ${angiCycleLabel(c)}    |    Reasons: see each lead    |    Flagged customers: ${flagged.length}`,38,139);
  let body=flagged.map(l=>{let name=((l.first_name||'')+' '+(l.last_name||'')).trim()||'Unnamed Lead',loc=l.service_address||l.city||'',msg=angiCleanMessage(l.original_message||''),req=[l.service_requested||'—',msg].filter(Boolean).join(' | ');return [new Date(l.received_at||l.created_at).toLocaleDateString(),`${name}\n${l.external_lead_id||'No lead ID'}`,`${l.phone||'—'}\n${l.email||''}`,loc||'—',req,l.credit_reason||'Automotive / Service Not Offered']});
  if(typeof doc.autoTable!=='function')throw new Error('PDF table library did not load. Refresh DT OS and try again.');
  doc.autoTable({startY:155,head:[['Received','Customer / Lead ID','Contact','Location','Angi Request','Credit Reason']],body:body.length?body:[['','','','','No flagged leads.','']],styles:{fontSize:7.5,cellPadding:5,valign:'top'},headStyles:{fillColor:[31,42,55],textColor:255},columnStyles:{0:{cellWidth:58},1:{cellWidth:112},2:{cellWidth:120},3:{cellWidth:95},4:{cellWidth:185},5:{cellWidth:125}},margin:{left:38,right:38,bottom:34},didDrawPage:()=>{doc.setFontSize(7.5);doc.setTextColor(90);doc.text('Dynamic Tintz • Jeremy McPherson, Owner • 469-840-4008 • dynamictintzllc@gmail.com',38,585)}});
  return doc.output('blob');
}
async function saveAngiPdf(c,flagged,share){
  try{let blob=await buildAngiPdf(c,flagged),name=angiReportFileName(c),file=new File([blob],name,{type:'application/pdf'});
    if(share&&navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({title:'Dynamic Tintz Angi Credit Report',text:`Angi credit adjustment report for ${angiCycleLabel(c)}`,files:[file]});return}
    let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);if(share)toast('PDF downloaded. Attach it to your email or message.');
  }catch(e){if(e?.name!=='AbortError')toast(e?.message||'Could not create PDF.')}
}
function printAngiPreview(c,flagged){
  let w=window.open('','_blank','width=1100,height=800');if(!w)return toast('Allow pop-ups to print the Angi report.');
  w.document.write(`<!doctype html><html><head><title>${esc(angiReportFileName(c))}</title><style>body{font-family:Arial,sans-serif;margin:0;padding:28px;color:#17202a}.angi-share-report{max-width:1100px;margin:auto}header{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #2aa5bd;padding-bottom:16px}.angi-share-brand{display:flex;gap:14px;align-items:center}.angi-share-brand img{width:64px;height:64px;object-fit:contain}.angi-share-brand h1{margin:0;font-size:22px}.angi-share-brand strong,.angi-share-brand span{display:block;font-size:11px;margin-top:3px}.angi-share-title{text-align:right}.angi-share-title span{font-size:9px;font-weight:bold;letter-spacing:.12em}.angi-share-title h2{margin:5px 0 0}.angi-share-summary{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:18px 0}.angi-share-summary div{border:1px solid #ccd3d8;padding:10px}.angi-share-summary span{display:block;font-size:9px;text-transform:uppercase;color:#667}.angi-share-summary b{display:block;margin-top:4px;font-size:11px}table{width:100%;border-collapse:collapse;font-size:9px}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #ccd3d8;padding:7px}th{background:#1f2a37;color:#fff}small{white-space:pre-wrap}footer{margin-top:18px;padding-top:10px;border-top:1px solid #ccd3d8;font-size:9px;color:#667}@media print{body{padding:0}}</style></head><body>${angiBrandedReportHtml(c,flagged)}<script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();
}
async function markAngiAdjustmentRequested(c,flagged){
  if(!flagged.length)return toast('There are no flagged Angi leads in this cycle.');
  if(!confirm(`Mark ${flagged.length} flagged Angi lead${flagged.length===1?'':'s'} as adjustment requested?`))return;
  let ids=flagged.map(l=>l.id),{error}=await sb.from('leads').update({credit_status:'requested',credit_resolved_at:new Date().toISOString()}).in('id',ids);
  if(error)return toast(error.message);
  toast('Angi adjustment marked requested.');
  $('angiCreditReportModal').classList.remove('show');
  await loadLeads();
}

function leadIsTerminal(l){return ['approved','deposit_paid','scheduled','completed','lost','bad_lead','do_not_contact','no_response'].includes(l.status)}
function leadNeedsAttention(l){let due=l.next_follow_up_at&&new Date(l.next_follow_up_at)<=new Date();return l.status==='new'||(!leadIsTerminal(l)&&due)}
function leadAgeText(l){let ms=Date.now()-leadDate(l).getTime();if(!Number.isFinite(ms)||ms<0)return '—';let h=Math.floor(ms/36e5);if(h<1)return 'Just now';if(h<24)return `${h}h`;let d=Math.floor(h/24);return `${d}d`}
function updateLeadCommandCounts(){if(!$('leadAttentionCount'))return;let set=(id,n)=>{if($(id))$(id).textContent=n};set('leadAttentionCount',leads.filter(leadNeedsAttention).length);set('leadNewCount',leads.filter(x=>x.status==='new').length);set('leadFollowCount',leads.filter(x=>x.status==='follow_up').length);set('leadWonCount',leads.filter(x=>['approved','deposit_paid','scheduled','completed'].includes(x.status)).length)}
function renderLeadResults(){let q=($('leadSearch')?.value||'').trim().toLowerCase(),status=$('leadStatusFilter')?.value??'all',archived=['completed','lost','bad_lead','do_not_contact','no_response'],items=leads.filter(l=>{let statusMatch=status==='active'?!archived.includes(l.status):status==='archived'?archived.includes(l.status):status==='attention'?leadNeedsAttention(l):status==='all'||status===''?true:l.status===status;return statusMatch&&JSON.stringify(l).toLowerCase().includes(q)}).sort((a,b)=>{if(status==='all'||status==='')return leadDate(b)-leadDate(a);let aa=leadNeedsAttention(a),bb=leadNeedsAttention(b);if(aa!==bb)return aa?-1:1;return leadDate(b)-leadDate(a)});updateLeadCommandCounts();$('leadList').innerHTML=items.length?items.map(x=>card(x,!!(x.next_follow_up_at&&new Date(x.next_follow_up_at)<=new Date()))).join(''):'<div class="card muted">No matching leads.</div>';bindLeadActions($('leadList'));$('leadList').querySelectorAll('.lead-app-card').forEach((el,i)=>{let id=items[i]?.id;if(id){el.classList.toggle('needs-attention',leadNeedsAttention(items[i]));el.insertAdjacentHTML('afterbegin',`<div class="lead-ops-strip"><span>${leadNeedsAttention(items[i])?'NEEDS ATTENTION':'IN PIPELINE'}</span><b>${esc(leadAgeText(items[i]))} old</b></div>`);let actions=el.querySelector('.lead-actions');if(actions)actions.insertAdjacentHTML('afterbegin',`<button class="btn primary" data-managelead="${id}">Manage Lead</button>`)}});$('leadList').querySelectorAll('[data-managelead]').forEach(b=>b.onclick=()=>openLeadWorkspace(b.dataset.managelead))}
// Load every page. Supabase/PostgREST commonly caps individual requests at 1,000 rows.
// Without pagination, older Angi leads can disappear even while remaining in the database.
let leadLoadSequence=0;
function ensureLeadStatusOptions(){
  const filter=$('leadStatusFilter');
  if(!filter)return;
  // The original HTML already includes All Leads with an empty value.
  // Normalize that existing option rather than inserting a duplicate.
  const options=[...filter.options];
  const allOptions=options.filter(o=>o.value===''||o.value==='all');
  let allOption=allOptions[0];
  if(!allOption){allOption=new Option('All Leads','all');filter.add(allOption,0)}
  allOption.value='all';allOption.textContent='All Leads';
  for(const duplicate of allOptions.slice(1))duplicate.remove();
  if(![...filter.options].some(o=>o.value==='estimate_scheduled'))
    filter.add(new Option('Estimate Scheduled','estimate_scheduled'));
  // Default to the complete lead list on initial load; preserve explicit choices.
  if(!filter.dataset.dtLeadFilterInitialized){
    filter.value='all';
    filter.dataset.dtLeadFilterInitialized='true';
  }
}
async function loadLeads(){
  const sequence=++leadLoadSequence,all=[],pageSize=500;
  ensureLeadStatusOptions();
  for(let offset=0;;offset+=pageSize){
    const {data,error}=await sb.from('leads').select('*')
      .order('received_at',{ascending:false,nullsFirst:false})
      .order('id',{ascending:true}).range(offset,offset+pageSize-1);
    if(sequence!==leadLoadSequence)return;
    if(error){console.error('Lead retrieval failed:',error);toast('Could not load leads: '+error.message);return}
    all.push(...(data||[]));
    if(!data||data.length<pageSize)break;
  }
  if(sequence!==leadLoadSequence)return;
  leads=all;
  renderLeadResults();
  updateAngiCreditCenter();
  reporting.renderLeadBudget(leads);
}
async function openLeadWorkspace(id){let l=leads.find(x=>x.id===id);if(!l)return toast('Lead not found.');$('leadWorkspaceName').textContent=((l.first_name||'')+' '+(l.last_name||'')).trim()||'Unnamed Lead';let {data:activities}=await sb.from('lead_activities').select('*').eq('lead_id',id).order('created_at',{ascending:false});let location=l.service_address||l.city||'',source=leadSourceLabel(l);$('leadWorkspaceBody').innerHTML=`<div class="lead-workspace-hero"><div><span class="lead-source-badge ${String(source).toLowerCase().includes('google local services')?'is-lsa':String(source).toLowerCase().includes('angi')?'is-angi':''}">${esc(source)}</span><strong>${esc(l.service_requested||'Window Film Lead')}</strong><small>${esc(location||'No location saved')}</small></div><div><span>Lead Age</span><b>${esc(leadAgeText(l))}</b></div><div><span>Attempts</span><b>${l.attempt_count||0}</b></div></div><div class="actions lead-workspace-actions">${l.phone?`<a class="btn primary" href="tel:${esc(l.phone)}">Call</a><a class="btn" href="sms:${esc(l.phone)}">Text</a>`:''}<button class="btn primary" data-wsestimate="${id}">Schedule Estimate</button><button class="btn" data-wsquote="${id}">Create Quote</button>${location?`<a class="btn" target="_blank" href="https://maps.apple.com/?q=${encodeURIComponent(location)}">Directions</a>`:''}</div><div class="lead-workspace-grid"><div class="card"><h3>Pipeline</h3><div class="field"><label>Status</label><select id="leadWorkspaceStatus"><option value="new">New</option><option value="contacted">Contacted</option><option value="follow_up">Follow Up</option><option value="estimate_scheduled">Estimate Scheduled</option><option value="approved">Approved / Won</option><option value="deposit_paid">Deposit Paid</option><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="bad_lead">Bad Lead</option><option value="lost">Lost</option><option value="no_response">No Response</option><option value="do_not_contact">Do Not Contact</option></select></div><div class="field"><label>Next Follow Up</label><input id="leadWorkspaceFollowup" type="datetime-local"></div><button class="btn primary wide" data-wssave="${id}">Save Lead</button></div><div class="card"><h3>Lead Details</h3><div class="lead-workspace-details"><span>Phone</span><b>${esc(l.phone||'—')}</b><span>Email</span><b>${esc(l.email||'—')}</b><span>Received</span><b>${esc(when(l.received_at||l.created_at))}</b>${l.external_lead_id?`<span>Google Lead ID</span><b>${esc(l.external_lead_id)}</b>`:''}</div></div></div><div class="card"><div class="head" style="margin-top:0"><h3>Activity History</h3><button class="btn" data-wslog="${id}">+ Log Activity</button></div><div class="lead-activity-timeline">${(activities||[]).length?(activities||[]).map(a=>`<div><span></span><section><b>${esc(String(a.activity_type||'activity').replaceAll('_',' '))}</b><small>${esc(when(a.created_at))}</small>${a.notes?`<p>${esc(a.notes)}</p>`:''}</section></div>`).join(''):'<div class="muted">No activity logged yet.</div>'}</div></div>`;if(l.status&&![...$('leadWorkspaceStatus').options].some(o=>o.value===l.status))$('leadWorkspaceStatus').add(new Option(String(l.status).replaceAll('_',' '),l.status));$('leadWorkspaceStatus').value=l.status||'new';if(l.next_follow_up_at){let d=new Date(l.next_follow_up_at);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());$('leadWorkspaceFollowup').value=d.toISOString().slice(0,16)}$('leadWorkspaceModal').classList.add('show');$('leadWorkspaceBody').querySelector('[data-wsestimate]')?.addEventListener('click',()=>{$('leadWorkspaceModal').classList.remove('show');openLeadEstimate(id)});$('leadWorkspaceBody').querySelector('[data-wsquote]')?.addEventListener('click',()=>{ $('leadWorkspaceModal').classList.remove('show');createQuoteFromLead(id)});$('leadWorkspaceBody').querySelector('[data-wslog]')?.addEventListener('click',()=>{$('activityId').value=id;$('activityModal').classList.add('show')});$('leadWorkspaceBody').querySelector('[data-wssave]')?.addEventListener('click',()=>saveLeadWorkspace(id))}
async function saveLeadWorkspace(id){let status=$('leadWorkspaceStatus').value,raw=$('leadWorkspaceFollowup').value,next=raw?new Date(raw).toISOString():null,{error}=await sb.from('leads').update({status,next_follow_up_at:next,updated_at:new Date().toISOString()}).eq('id',id);if(error)return toast(error.message);$('leadWorkspaceModal').classList.remove('show');toast('Lead updated.');await loadLeads()}
async function loadFollowups(){let now=new Date(),future=new Date(now);future.setDate(future.getDate()+7);let{data,error}=await sb.from('leads').select('*').not('status','in','("approved","lost","do_not_contact","no_response")').not('next_follow_up_at','is',null).lte('next_follow_up_at',future.toISOString()).order('next_follow_up_at');if(error)return toast(error.message);let due=(data||[]).filter(x=>new Date(x.next_follow_up_at)<=now),upcoming=(data||[]).filter(x=>new Date(x.next_follow_up_at)>now);$('overdueFollowups').textContent=due.length;$('upcomingFollowups').textContent=upcoming.length;$('followList').innerHTML=due.length?due.map(x=>card(x,true)).join(''):'<div class="card muted">No follow-ups due right now.</div>';$('upcomingFollowList').innerHTML=upcoming.length?upcoming.map(x=>card(x,true)).join(''):'<div class="card muted">No follow-ups scheduled in the next seven days.</div>';bindLeadActions($('followList'));bindLeadActions($('upcomingFollowList'))}
async function createCareQuoteFromLead(id){let l=leads.find(x=>x.id===id);if(!l){let r=await sb.from('leads').select('*').eq('id',id).maybeSingle();l=r.data}if(!l)return toast('Lead not found.');careReset();careLeadId=l.id;careCustomerId=l.customer_id||null;careCustomerChosen();for(let [field,value] of Object.entries({careFirst:l.first_name,careLast:l.last_name,careEmail:l.email,carePhone:l.phone,careAddress:l.service_address||l.city,careProject:l.service_requested,careNotes:l.original_message||l.notes}))if(value)$(field).value=value;let source=leadSourceLabel(l);$('careLeadSource').value=[...$('careLeadSource').options].some(o=>o.value===source)?source:'Other';$('careStatus').value='Estimate Requested';if(/store|office|business|commercial/i.test(l.service_requested||'')){$('careMarket').value='commercial';careSelectOptions()}show('quotes');$('quoteBuilderPanel').open=false;$('careBuilderPanel').open=true;$('careBuilderPanel').scrollIntoView({behavior:'smooth',block:'start'});toast('Lead loaded into Window Care.')}
function createQuoteFromLead(id){let l=leads.find(x=>x.id===id);if(!l)return toast('Lead not found.');if(/clean|wash|window care/i.test(l.service_requested||''))return createCareQuoteFromLead(id);clearQuoteForm(false);editingLeadId=l.id;$('qFirst').value=l.first_name||'';$('qLast').value=l.last_name||'';$('qEmail').value=l.email||'';$('qPhone').value=l.phone||'';$('qAddress').value=l.service_address||l.city||'';$('qProject').value=l.service_requested||'Window Film Project';let source=leadSourceLabel(l);$('qLead').value=[...$('qLead').options].some(o=>o.value===source)?source:(String(source).toLowerCase().includes('angi')?'Angi':'Other');$('qNotes').value=l.original_message||l.notes||'';$('qStatus').value='Estimate Requested';quoteMilesManual=false;autoFillQuoteMiles(l.service_address||l.city||'',true);show('quotes');$('quoteBuilderPanel')?.setAttribute('open','');toast('Lead loaded into Quote Builder.')}
async function saveLead(){let p={source:'Angi',first_name:$('lfn').value.trim(),last_name:$('lln').value.trim(),phone:$('lphone').value.trim(),email:$('lemail').value.trim(),city:$('lcity').value.trim(),service_requested:$('lservice').value.trim(),original_message:$('lmessage').value.trim(),status:'new',attempt_count:0,next_follow_up_at:new Date().toISOString()};let{error}=await sb.from('leads').insert(p);if(error)return toast(error.message);$('leadModal').classList.remove('show');toast('Lead added to immediate follow-up.');loadLeads()}
async function deleteLead(id){
  if(!owner())return toast('Only an owner or manager can delete leads.');
  let lead=leads.find(x=>x.id===id);
  if(!lead){let result=await sb.from('leads').select('*').eq('id',id).maybeSingle();if(result.error)return toast(result.error.message);lead=result.data}
  if(!lead)return toast('Lead not found.');
  let name=((lead.first_name||'')+' '+(lead.last_name||'')).trim()||'this lead';
  if(!confirm(`Permanently delete ${name}?\n\nThis removes the lead and its activity history. If its customer record is unused by any other lead, quote, or job, that empty customer record will also be removed.\n\nThis cannot be undone.`))return;
  let activityResult=await sb.from('lead_activities').delete().eq('lead_id',id);
  if(activityResult.error)return toast('Lead was not deleted because its activity history could not be removed: '+activityResult.error.message);
  let deleteResult=await sb.from('leads').delete().eq('id',id);
  if(deleteResult.error)return toast(deleteResult.error.message);
  if(lead.customer_id){
    let [otherLeads,quotes,jobs]=await Promise.all([
      sb.from('leads').select('id',{count:'exact',head:true}).eq('customer_id',lead.customer_id),
      sb.from('quotes').select('id',{count:'exact',head:true}).eq('customer_id',lead.customer_id),
      sb.from('jobs').select('id',{count:'exact',head:true}).eq('customer_id',lead.customer_id)
    ]);
    if(!otherLeads.error&&!quotes.error&&!jobs.error&&(otherLeads.count||0)===0&&(quotes.count||0)===0&&(jobs.count||0)===0){
      await sb.from('customers').delete().eq('id',lead.customer_id);
    }
  }
  leads=leads.filter(x=>x.id!==id);
  renderLeadResults();
  dashboard();
  toast('Lead permanently deleted.');
}
function nextDue(n){let d=new Date();if(n===1){d.setHours(18,0,0,0);if(d<new Date())d.setHours(new Date().getHours()+2)}else if(n===2){d.setDate(d.getDate()+1);d.setHours(9,0,0,0)}else if(n===3){d.setDate(d.getDate()+3);d.setHours(9,0,0,0)}else if(n===4){d.setDate(d.getDate()+7);d.setHours(9,0,0,0)}else return null;return d}
async function saveActivity(){let id=$('activityId').value,type=$('activityType').value,note=$('activityNotes').value.trim(),l=leads.find(x=>x.id===id)||(await sb.from('leads').select('*').eq('id',id).single()).data,attempts=l.attempt_count+(['call_no_answer','voicemail','text_sent'].includes(type)?1:0),status=type==='call_no_answer'?'no_answer':type,terminal=['contacted','estimate_scheduled','quote_sent','approved','lost'].includes(status),due=terminal?null:nextDue(attempts);let[a,b]=await Promise.all([sb.from('lead_activities').insert({lead_id:id,activity_type:type,notes:note}),sb.from('leads').update({status,attempt_count:attempts,next_follow_up_at:due?due.toISOString():null,updated_at:new Date().toISOString()}).eq('id',id)]);if(a.error||b.error)return toast((a.error||b.error).message);$('activityModal').classList.remove('show');toast(due?`Next follow-up: ${when(due)}`:'Activity saved.');loadLeads()}
async function openShift(){return (await sb.from('time_entries').select('*,time_breaks(*)').eq('employee_id',session.user.id).eq('status','open').limit(1).maybeSingle()).data}
function renderClock(el,s){if(!s){el.innerHTML=`<div class="clock"><div class="big">${new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</div><p class="muted">Ready to start</p></div><button class="btn primary wide" id="clockIn">Clock In</button>`;el.querySelector('#clockIn').onclick=clockIn;return}let br=s.time_breaks?.find(x=>!x.break_end);el.innerHTML=`<div class="clock"><div class="big">${br?'On Break':'Clocked In'}</div><p class="muted">Started ${when(s.clock_in)}</p></div><div class="actions">${br?'<button class="btn primary wide" id="endBreak">End Unpaid Break</button>':'<button class="btn" id="startBreak">Start Unpaid Break</button><button class="btn danger" id="clockOut">Clock Out</button>'}</div>`;if(br)el.querySelector('#endBreak').onclick=()=>endBreak(br.id);else{el.querySelector('#startBreak').onclick=()=>startBreak(s.id);el.querySelector('#clockOut').onclick=()=>clockOut(s.id)}}
async function clockIn(){let{error}=await sb.from('time_entries').insert({employee_id:session.user.id});if(error)return toast(error.message);toast('Clocked in.');loadTime();loadEmployee()}
async function clockOut(id){let{error}=await sb.from('time_entries').update({clock_out:new Date().toISOString(),status:'closed'}).eq('id',id);if(error)return toast(error.message);toast('Clocked out.');loadTime();loadEmployee()}
async function startBreak(id){let{error}=await sb.from('time_breaks').insert({time_entry_id:id,unpaid:true});if(error)return toast(error.message);toast('Break started.');loadTime();loadEmployee()}
async function endBreak(id){let{error}=await sb.from('time_breaks').update({break_end:new Date().toISOString()}).eq('id',id);if(error)return toast(error.message);toast('Break ended.');loadTime();loadEmployee()}
function week(){let d=new Date(),day=d.getDay();d.setDate(d.getDate()-day);d.setHours(0,0,0,0);return d.toISOString()}
async function loadTime(){renderClock($('timeCard'),await openShift());let{data}=await sb.from('time_entry_totals').select('*').eq('employee_id',session.user.id).gte('clock_in',week()).order('clock_in',{ascending:false}),tot=(data||[]).reduce((s,x)=>s+Number(x.net_hours||0),0);$('timeList').innerHTML=`<div class="card metric"><b>${tot.toFixed(2)}</b><span>Net hours this week</span></div>`+(data||[]).map(x=>`<div class="item muted">${when(x.clock_in)} → ${when(x.clock_out)}<br>${Number(x.net_hours||0).toFixed(2)} hours</div>`).join('')}
async function loadEmployee(){renderClock($('employeeClock'),await openShift());let{data,error}=await sb.from('jobs').select('*,quote:quotes!jobs_quote_id_fkey(id,project_name,project_type,total_sqft,measurements,notes,status)').neq('status','Completed').order('scheduled_start');data=(data||[]).filter(j=>j.assigned_to===session.user.id||(j.assigned_installers||[]).includes(session.user.id));if(error){$('jobs').innerHTML=`<div class="item muted">${esc(error.message)}</div>`;return}window._assignedJobs=data||[];$('jobs').innerHTML=data?.length?data.map((j,i)=>{let q=j.quote,roomCount=Array.isArray(q?.measurements)?q.measurements.length:0,status=j.status||'Scheduled';return `<div class="item"><div class="head"><div><b>${esc(j.title||q?.project_name||'Installation')}</b><div class="muted">${when(j.scheduled_start)}<br>${esc(j.service_address)}</div></div><span class="pill">${esc(status)}</span></div>${q?`<div class="muted">${Number(q.total_sqft||0).toFixed(2)} total sq ft • ${roomCount} measurement row${roomCount===1?'':'s'}</div><div class="actions"><button class="btn primary" data-jobdetails="${i}">Open Job</button><a class="btn" target="_blank" href="https://maps.apple.com/?q=${encodeURIComponent(j.service_address||'')}">Directions</a>${status==='Scheduled'?`<button class="btn warn" data-jobstatus="${i}" data-status="En Route">Mark En Route</button>`:''}${status==='En Route'?`<button class="btn warn" data-jobstatus="${i}" data-status="In Progress">Start Job</button>`:''}${status==='In Progress'?`<button class="btn primary" data-jobstatus="${i}" data-status="Completed">Mark Complete</button>`:''}</div>`:`<div class="muted">No quote is linked to this job yet.</div>`}</div>`}).join(''):'No assigned jobs yet.';$('jobs').querySelectorAll('[data-jobdetails]').forEach(b=>b.onclick=()=>openJobDetails(Number(b.dataset.jobdetails)));$('jobs').querySelectorAll('[data-jobstatus]').forEach(b=>b.onclick=()=>updateJobStatus(Number(b.dataset.jobstatus),b.dataset.status))}function openJobDetails(i){let j=window._assignedJobs?.[i],q=j?.quote;if(!q)return toast('No quote is linked to this job.');let measurements=Array.isArray(q.measurements)?q.measurements:[];$('jobDetailModal').dataset.jobIndex=i;$('jobDetailTitle').textContent=j.title||q.project_name||'Job Details';$('jobDetailMeta').innerHTML=`${esc(j.service_address||'')}<br>${Number(q.total_sqft||0).toFixed(2)} total sq ft<br><b>Status:</b> ${esc(j.status||'Scheduled')}${q.notes?`<br><b>Project notes:</b> ${esc(q.notes)}`:''}`;$('jobInstallerNotes').value=j.notes||'';$('jobStatusSelect').value=j.status||'Scheduled';$('jobDimensionList').innerHTML=measurements.length?measurements.map((m,n)=>{let area=Number(m.w||0)*Number(m.h||0)*Number(m.qty||1)/144;return `<div class="dimension-card"><div><b>${n+1}. ${esc(m.area||'Window')}</b><div class="muted">${Number(m.w||0)}″ W × ${Number(m.h||0)}″ H • Qty ${Number(m.qty||1)}${m.film_name?` • ${esc(m.film_name.replace(/\s*Tint Install\s*/i,''))}`:''}</div></div><strong>${area.toFixed(2)} sq ft</strong></div>`}).join(''):'<div class="muted">No measurements are stored on this quote.</div>';$('jobDetailModal').classList.add('show')}async function updateJobStatus(i,status){let j=window._assignedJobs?.[i];if(!j)return toast('Job not found.');if(status==='Completed'){if(!confirm('Mark this installation complete?\n\nConfirm actual film used next so inventory can be finalized.'))return;try{let f=await finalizeScheduledJobInventory(j.id);if(f?.canceled)return toast('Completion canceled.')}catch(e){return toast('Inventory finalization failed: '+e.message)}}let{error}=await sb.from('jobs').update({status,archived_at:status==='Completed'?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq('id',j.id);if(error)return toast(error.message);if(j.quote_id)await lifecycleAfterSchedule(j.quote_id,status);toast(`Job marked ${status}.`);await loadEmployee();await dashboard()}async function saveInstallerJobUpdate(){let i=Number($('jobDetailModal').dataset.jobIndex),j=window._assignedJobs?.[i];if(!j)return toast('Job not found.');let status=$('jobStatusSelect').value,notes=$('jobInstallerNotes').value.trim();if(status==='Completed'&&j.status!=='Completed'){try{let f=await finalizeScheduledJobInventory(j.id);if(f?.canceled)return toast('Completion canceled.')}catch(e){return toast('Inventory finalization failed: '+e.message)}}let{error}=await sb.from('jobs').update({status,notes,archived_at:status==='Completed'?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq('id',j.id);if(error)return toast(error.message);if(j.quote_id)await lifecycleAfterSchedule(j.quote_id,status);$('jobDetailModal').classList.remove('show');toast('Job update saved.');await loadEmployee();await dashboard()}
async function loadTeam(){let{data,error}=await sb.from('time_entry_totals').select('*,employee:profiles!time_entries_employee_id_fkey(full_name,email)').gte('clock_in',week()).order('clock_in',{ascending:false});if(error)return toast(error.message);teamTimeCache=data||[];let groups={};teamTimeCache.forEach(x=>{let id=x.employee_id;groups[id]??={name:x.employee?.full_name||x.employee?.email||'Employee',total:0,entries:[]};groups[id].total+=Number(x.net_hours||0);groups[id].entries.push(x)});$('teamList').innerHTML=Object.values(groups).length?Object.values(groups).map(g=>`<div class="card"><div class="head"><h2>${esc(g.name)}</h2><span class="pill">${g.total.toFixed(2)} hrs</span></div>${g.entries.map(x=>`<div class="time-row"><span>${when(x.clock_in)} → ${when(x.clock_out)}</span><b>${Number(x.net_hours||0).toFixed(2)} hrs</b></div>`).join('')}</div>`).join(''):'<div class="card muted">No time entries this week.</div>'}
function exportTimeCsv(){if(!teamTimeCache.length)return toast('No weekly time records to export.');let rows=[['Employee','Clock In','Clock Out','Net Hours','Status'],...teamTimeCache.map(x=>[x.employee?.full_name||x.employee?.email||'Employee',when(x.clock_in),when(x.clock_out),Number(x.net_hours||0).toFixed(2),x.status||''])],csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\n'),blob=new Blob([csv],{type:'text/csv'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`dynamic-tintz-time-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(a.href);toast('Weekly time CSV exported.')}

// Window Care uses the existing quote/customer tables. Its line items live in
// additional_services, leaving film measurements and roll inventory untouched.
const CARE_PACKAGES={
 residential:[
  {id:'res-ext',name:'Residential Exterior Window Cleaning',initial:[{name:'First/Initial',price:219,sku:'DTC-RES-EXT-FIRST'}],return:[{name:'Return Visit',price:189,sku:'DTC-RES-EXT-RETURN'}],sides:'exterior'},
  {id:'res-both',name:'Residential Interior and Exterior Window Cleaning',initial:[{name:'First/Initial',price:309,sku:'DTC-RES-FULL-FIRST'}],return:[{name:'Return',price:269,sku:'DTC-RES-FULL-RETURN'}],sides:'both'}
 ],
 commercial:[
  {id:'store-ext',name:'Commercial Storefront Exterior Window Cleaning',initial:[{name:'Smaller storefront',price:115},{name:'Larger storefront',price:145}],return:[{name:'Smaller storefront',price:85},{name:'Larger storefront',price:115}],sides:'exterior'},
  {id:'store-both',name:'Commercial Storefront Interior and Exterior Window Cleaning',initial:[{name:'Smaller storefront',price:155},{name:'Larger storefront',price:225}],return:[{name:'Smaller storefront',price:115},{name:'Larger storefront',price:175}],sides:'both'},
  {id:'office',name:'Commercial Office Window Cleaning',initial:[{name:'First/Initial',price:275}],return:[{name:'Return',price:235}],sides:'both'}
 ]
};
let careLeadId=null,careEditingId=null,careCustomerId=null,careSquareCustomerId=null,careCustomerMatches=[],careSearchTimer=null,careSearchSequence=0,careVisitCheckSequence=0,careVisitManuallySet=false;
function carePhoneDigits(value){return String(value||'').replace(/\D/g,'').slice(-10)}
function careCustomerChosen(){
 let box=$('careCustomerSelected');if(!box)return;
 if(!careCustomerId&&!careSquareCustomerId){box.classList.add('hidden');box.textContent='';return}
 box.classList.remove('hidden');
 box.innerHTML='<span>✓ '+esc(careCustomerId?'Existing OS customer linked':'Existing Square customer selected')+'</span><button type="button" id="careUnlinkCustomer" class="btn">Change</button>';
 $('careUnlinkCustomer').onclick=()=>{careCustomerId=null;careSquareCustomerId=null;careCustomerChosen();$('careCustomerSearch').focus()};
}
async function careFindCustomers(){
 const term=$('careCustomerSearch').value.trim(),seq=++careSearchSequence,results=$('careCustomerResults');
 if(term.length<3){results.replaceChildren();return}
 results.textContent='Searching customers…';
 let fields=['first_name','last_name','email','phone'],queries=fields.map(field=>sb.from('customers').select('id,first_name,last_name,email,phone,service_address').ilike(field,'%'+term.replace(/[%_]/g,'')+'%').limit(8));
 let digits=carePhoneDigits(term);if(digits.length>=7)queries.push(sb.from('customers').select('id,first_name,last_name,email,phone,service_address').ilike('phone','%'+digits.slice(-4)+'%').limit(12));
 let responses=await Promise.all(queries),local=[...new Map(responses.flatMap(r=>r.data||[]).map(c=>[c.id,c])).values()].filter(c=>!digits||digits.length<7||!c.phone||carePhoneDigits(c.phone).includes(digits.slice(-7))||[c.first_name,c.last_name,c.email].some(v=>String(v||'').toLowerCase().includes(term.toLowerCase()))).slice(0,8);
 let square=[],squareError='';
 if((term.includes('@')&&term.includes('.'))||digits.length===10){
  try{
   let{data,error}=await sb.functions.invoke('create-square-cleaning-draft',{body:{action:'search-customers',term}});
   if(error)throw error;square=data.customers||[];
  }catch(e){squareError='Square search unavailable. OS results still work.'}
 }
 if(seq!==careSearchSequence)return;
 const emails=new Set(local.map(c=>String(c.email||'').toLowerCase()).filter(Boolean)),phones=new Set(local.map(c=>carePhoneDigits(c.phone)).filter(Boolean));
 square=square.filter(c=>!(c.email&&emails.has(c.email.toLowerCase()))&&!(c.phone&&phones.has(carePhoneDigits(c.phone))));
 careCustomerMatches=[...local.map(c=>({...c,source:'os'})),...square.map(c=>({...c,source:'square'}))];
 results.innerHTML=careCustomerMatches.length?careCustomerMatches.map((c,i)=>'<button type="button" data-care-customer="'+i+'" class="care-customer-match"><b>'+esc([c.first_name,c.last_name].filter(Boolean).join(' ')||'Customer')+'</b><small>'+esc([c.email,c.phone,c.service_address].filter(Boolean).join(' · '))+'</small><span>'+esc(c.source==='os'?'Dynamic Tintz OS':'Square')+'</span></button>').join(''):'<div class="muted">No matching customer. Continue with a new customer.</div>';
 if(squareError)results.insertAdjacentHTML('beforeend','<small class="muted">'+esc(squareError)+'</small>');
 results.querySelectorAll('[data-care-customer]').forEach(button=>button.onclick=()=>{
  let c=careCustomerMatches[Number(button.dataset.careCustomer)];if(!c)return;
  careCustomerId=c.source==='os'?c.id:null;careSquareCustomerId=c.source==='square'?c.id:null;
  for(let [id,value] of Object.entries({careFirst:c.first_name,careLast:c.last_name,careEmail:c.email,carePhone:c.phone,careAddress:c.service_address}))if(value)$(id).value=value;
  results.replaceChildren();$('careCustomerSearch').value='';careCustomerChosen();careVisitManuallySet=false;careAutoVisitForCustomer();careRender();
 });
}
async function careAutoVisitForCustomer(){
 const seq=++careVisitCheckSequence,status=$('careVisitStatus');
 if(careEditingId||careVisitManuallySet)return;
 if(!careCustomerId){
  document.querySelector('input[name="careVisit"][value="initial"]').checked=true;if($('careVisitStatus'))$('careVisitStatus').textContent='First visit selected for a new customer.';
  if(status)status.textContent=careSquareCustomerId?'First visit selected. No completed Dynamic Tintz cleaning history is linked to this Square-only customer.':'First visit selected for a new customer.';
  careRender();return;
 }
 if(status)status.textContent='Checking completed cleaning history…';
 try{
  const cutoff=new Date();cutoff.setFullYear(cutoff.getFullYear()-1);
  let {data:quotes,error:qError}=await sb.from('quotes').select('id').eq('customer_id',careCustomerId).in('project_type',['Residential Cleaning','Commercial Cleaning']);
  if(qError)throw qError;
  if(seq!==careVisitCheckSequence)return;
  const quoteIds=(quotes||[]).map(q=>q.id);
  let eligible=false,lastCompleted=null;
  if(quoteIds.length){
   let {data:jobs,error:jError}=await sb.from('jobs').select('scheduled_start,updated_at').in('quote_id',quoteIds).eq('status','Completed').gte('scheduled_start',cutoff.toISOString()).order('scheduled_start',{ascending:false}).limit(1);
   if(jError)throw jError;
   if(seq!==careVisitCheckSequence)return;
   if(jobs?.length){eligible=true;lastCompleted=jobs[0].scheduled_start||jobs[0].updated_at}
  }
  document.querySelector('input[name="careVisit"][value="'+(eligible?'return':'initial')+'"]').checked=true;
  if(status)status.textContent=eligible?'Return visit selected automatically. Completed window cleaning found within the last 12 months'+(lastCompleted?' ('+new Date(lastCompleted).toLocaleDateString()+').':'.'):'First visit selected. No completed window cleaning found within the last 12 months.';
  careRender();
 }catch(e){
  console.warn('Window cleaning visit eligibility:',e);
  document.querySelector('input[name="careVisit"][value="initial"]').checked=true;
  if(status)status.textContent='First visit selected. Cleaning history could not be verified automatically.';
  careRender();
 }
}
function careVisit(){return document.querySelector('input[name="careVisit"]:checked')?.value||'initial'}
function careInt(id){return Math.max(0,Math.floor(Number($(id)?.value)||0))}
function carePackage(){return [...CARE_PACKAGES.residential,...CARE_PACKAGES.commercial].find(p=>p.id===$('carePackage')?.value)}
function careSelectOptions(){
 let market=$('careMarket').value,old=$('carePackage').value;
 $('carePackage').innerHTML=CARE_PACKAGES[market].map(p=>p.initial.map((variant,i)=>'<option value="'+p.id+':'+i+'">'+esc(market==='residential'?(p.sides==='both'?'Interior + Exterior':'Exterior Only'):p.name+' | '+variant.name)+'</option>').join('')).join('');
 if([...$('carePackage').options].some(o=>o.value===old))$('carePackage').value=old;
 careRender();
}
function careSelection(){
 let [id,index]=($('carePackage').value||'').split(':'),pkg=[...CARE_PACKAGES.residential,...CARE_PACKAGES.commercial].find(p=>p.id===id);if(!pkg)return null;
 let visit=careVisit(),variant=pkg[visit][Number(index)||0];
 if($('careMarket').value==='residential'){
  let count=Math.max(1,careInt('careWindowCount')||1),both=pkg.id==='res-both';
  // Residential tiers: first visit and 10% lower recurring service.
  // Above 30 windows: 30-window package plus manually reviewable per-window extras.
  const tiers=[{max:5,key:'01-05',label:'1 to 5 Windows',ext:79,both:109},{max:10,key:'06-10',label:'6 to 10 Windows',ext:99,both:149},{max:15,key:'11-15',label:'11 to 15 Windows',ext:139,both:179},{max:20,key:'16-20',label:'16 to 20 Windows',ext:179,both:229},{max:25,key:'21-25',label:'21 to 25 Windows',ext:219,both:279},{max:30,key:'26-30',label:'26 to 30 Windows',ext:259,both:329}];
  const tier=tiers.find(t=>count<=t.max)||tiers[tiers.length-1];
  const firstPrice=both?tier.both:tier.ext;
  const returnPrices=both?[98,134,161,206,251,296]:[71,89,125,161,197,233];
  const price=visit==='return'?returnPrices[tiers.indexOf(tier)]:firstPrice;
  variant={name:tier.label+', '+(visit==='initial'?'First Visit':'Return Visit'),price,sku:'DTC-WC-RES-'+(both?'BOTH':'EXT')+'-'+tier.key+'-'+(visit==='initial'?'FIRST':'RETURN')};
 }
 return{pkg,index:Number(index)||0,variant};
}
function careLines(){
 let s=careSelection();if(!s)return[];
 let visit=careVisit(),lines=[{name:s.pkg.name,variation:s.variant.name,qty:1,price:s.variant.price,kind:'package',sku:s.variant.sku||('DTC-WC-'+s.pkg.id.toUpperCase()+'-'+s.index+'-'+visit.toUpperCase())}];
 let n=0; // 31+ residential windows require a custom quote; never auto-invoice extras.
 if($('careMarket').value==='residential'&&n){let both=s.pkg.sides==='both';lines.push({name:'Additional Standard Window, '+(both?'Both Sides':'Exterior')+(visit==='return'?' Return':''),qty:n,price:both?15:10,kind:'addition'})}
 for(const [check,qty,name,price,sku] of [['careScreens','careScreenQty','Window Screen Cleaning',5,'DTC-WC-ADD-SCREEN'],['careTracks','careTrackQty','Window Track Detailing',5,'DTC-WC-ADD-TRACK'],['careCombo','careComboQty','Screen and Track Detail',7,'DTC-WC-ADD-SCREEN-TRACK'],['careHardWater','careHardWaterQty','Hard-Water Spot Treatment',20,'DTC-WC-ADD-HARDWATER']]){
  if($(check).checked&&careInt(qty))lines.push({name,qty:careInt(qty),price,sku,kind:'addition'});
 }
 if($('careRepellent').checked&&careInt('careRepellentQty')){let qty=careInt('careRepellentQty');lines.push({name:'Exterior Glass Water-Repellent Finish',sku:'DTC-WC-REPEL-EXT',qty,price:8,minimum:40,kind:'addition'})}
 if($('careTravel').checked)lines.push({name:'Extended Service Area',sku:'DTC-WC-FEE-TRAVEL',qty:1,price:65,kind:'addition'});
 for(const [id,qty,name,price,sku] of [['careAccessLight','careAccessLightQty','Additional Window Access / Ladder Work',5,'DTC-WC-ACCESS-LIGHT'],['careAccessSecond','careAccessSecondQty','Additional Window Access / Ladder Work',10,'DTC-WC-ACCESS-SECOND'],['careAccessHigh','careAccessHighQty','Additional Window Access / Ladder Work',20,'DTC-WC-ACCESS-HIGH']])if($(id)?.checked&&careInt(qty))lines.push({name,variation:sku.endsWith('LIGHT')?'Light Ladder Access':sku.endsWith('SECOND')?'Second-Story Ladder Access':'Difficult High Access',qty:careInt(qty),price,sku,kind:'addition'});
 return lines;
}
function careLineTotal(line){return Math.max(Number(line.minimum)||0,line.price*line.qty)}
function careRender(){
 let lines=careLines(),base=lines.filter(l=>l.kind==='package').reduce((t,l)=>t+careLineTotal(l),0),extras=lines.filter(l=>l.kind!=='package').reduce((t,l)=>t+careLineTotal(l),0),subtotal=base+extras,taxRate=6.25,tax=Math.round(subtotal*taxRate)/100,total=subtotal+tax;
 $('careResidentialScope')?.classList.toggle('hidden',$('careMarket')?.value!=='residential');
 $('careResidentialExtras')?.classList.add('hidden');
 if($('careAutoTier'))$('careAutoTier').textContent=$('careMarket')?.value==='residential'?(careInt('careWindowCount')?careSelection().variant.name+' · '+Math.max(0,careInt('careWindowCount')-30)+' windows over 30 (confirm quote manually)':'Enter a window count to calculate pricing'):'Commercial pricing uses the selected service variation.';
 if($('careBasePrice'))$('careBasePrice').textContent=money(base);
 if($('careExtrasPrice'))$('careExtrasPrice').textContent=money(extras);
 if($('careSubtotalPrice'))$('careSubtotalPrice').textContent=money(subtotal);
 if($('careTaxPrice'))$('careTaxPrice').textContent=money(tax);
 if($('careTotalPrice'))$('careTotalPrice').textContent=money(total);
 return{lines,base,extras,subtotal,taxRate,tax,total};
}
function careReset(){
 careEditingId=null;careLeadId=null;careCustomerId=null;careSquareCustomerId=null;careSearchSequence++;careVisitCheckSequence++;careVisitManuallySet=false;
 for(const id of ['careFirst','careLast','careEmail','carePhone','careAddress','careProject','careNotes'])$(id).value='';
 $('careCustomerSearch').value='';$('careCustomerResults').replaceChildren();careCustomerChosen();
 $('careLeadSource').value='Organic';$('careStatus').value='Estimate Requested';$('careMarket').value='residential';careSelectOptions();
 if($('careScope'))$('careScope').value='whole';if($('careWindowCount'))$('careWindowCount').value=1;
 document.querySelector('input[name="careVisit"][value="initial"]').checked=true;if($('careVisitStatus'))$('careVisitStatus').textContent='First visit selected for a new customer.';
 for(const id of ['careScreens','careTracks','careCombo','careHardWater','careRepellent','careTravel','careAccessLight','careAccessSecond','careAccessHigh'])$(id).checked=false;
 for(const id of ['careExtraWindows','careScreenQty','careTrackQty','careComboQty','careHardWaterQty','careRepellentQty','careAccessLightQty','careAccessSecondQty','careAccessHighQty'])$(id).value=0;
 careRender();
}
function careSavedSummary(q){return ['Dynamic Tintz Window Care Proposal',q.project_name||'',q.service_address||'',...(q.additional_services||[]).map(l=>l.name+' · '+l.qty+' × '+money(l.price)+' = '+money(careLineTotal(l))),'Estimated total: '+money(q.ceramic_price||0),'Dynamic Tintz • 469-840-4008'].join('\n')}
function cloudQuoteText(q){return ['Dynamic Tintz Window Film Proposal',q.project_name||'',q.service_address||'',Number(q.total_sqft||0).toFixed(2)+' sq ft',q.square_catalog_item_name||'',money(q.ceramic_price||0),'Dynamic Tintz • 469-840-4008'].join('\n')}
function careSummary(){let c=careRender();return ['Dynamic Tintz Window Care Proposal','',[$('careFirst').value,$('careLast').value].filter(Boolean).join(' '),$('careAddress').value,'',...c.lines.map(l=>l.name+' · '+(l.variation||'')+' · '+l.qty+' × '+money(l.price)+(l.minimum?' (minimum '+money(l.minimum)+')':'')+' = '+money(careLineTotal(l))),'','Estimated total: '+money(c.total),'Water-repellent finish is temporary and can be refreshed on future visits.','Dynamic Tintz • 469-840-4008'].join('\n')}
async function ensureCareLead(customerId){
 const source=$('careLeadSource').value,now=new Date().toISOString(),status=$('careStatus').value==='Quote Sent'?'quote_sent':'contacted';
 const lead={customer_id:customerId,source,first_name:$('careFirst').value.trim(),last_name:$('careLast').value.trim(),phone:$('carePhone').value.trim(),email:$('careEmail').value.trim(),service_address:$('careAddress').value.trim(),service_requested:$('careProject').value.trim()||'Window Cleaning - Interior and/or Exterior',original_message:$('careNotes').value.trim(),status,attempt_count:0,next_follow_up_at:now,updated_at:now};
 if(careLeadId){const r=await sb.from('leads').update({customer_id:customerId,first_name:lead.first_name,last_name:lead.last_name,phone:lead.phone,email:lead.email,service_address:lead.service_address,service_requested:lead.service_requested,status,updated_at:now}).eq('id',careLeadId);if(r.error)console.warn('Window care lead update:',r.error);return}
 if(careEditingId&&window._cloudQuotes?.some(q=>q.id===careEditingId))return;
 let r=await sb.from('leads').insert(lead).select('id').single();
 if(r.error){let {customer_id,updated_at,...fallback}=lead;r=await sb.from('leads').insert(fallback).select('id').single()}
 if(r.error){console.warn('Window care lead creation:',r.error);return}
 careLeadId=r.data.id;
 const q=window._cloudQuotes?.find(x=>x.id===careEditingId);
 if(!q){let current=careSelection();let metaUpdate=await sb.from('quotes').update({measurements:[{service:'window_care',package_id:current.pkg.id,variant_index:current.index,visit:careVisit(),market:$('careMarket').value,extra_sides:$('careExtraSides').value,scope:$('careScope')?.value||'whole',window_count:careInt('careWindowCount'),square_customer_id:careSquareCustomerId||null,lead_source:source,lead_id:careLeadId}]}).eq('id',careEditingId);if(metaUpdate.error)console.warn('Window care lead link:',metaUpdate.error)}
}
async function careSave(){
 let name=$('careFirst').value.trim(),address=$('careAddress').value.trim(),c=careRender(),button=$('saveCareQuote');
 if($('careMarket').value==='residential'&&careInt('careWindowCount')>30)return toast('31+ windows require a custom quote. Do not use the 26–30 Square package.');
 if($('careCombo').checked&&( $('careScreens').checked||$('careTracks').checked))return toast('Choose the $7 screen + track bundle OR individual screen/track services, not both.');
 if(!name||!address)return toast('Enter a first name and service address.');
 if(!c.lines.length)return toast('Choose a service package.');
 if($('careMarket').value==='residential'&&careInt('careWindowCount')<1)return toast('Enter the total number of windows to clean.');
 if(careEditingId&&window._cloudQuotes?.find(q=>q.id===careEditingId)?.square_invoice_id)return toast('Release the existing Square draft before changing this cleaning quote.');
 button.disabled=true;button.textContent='Saving…';
 try{
  let customer={first_name:name,last_name:$('careLast').value.trim(),email:$('careEmail').value.trim(),phone:$('carePhone').value.trim(),service_address:address,lead_source:$('careLeadSource').value,updated_at:new Date().toISOString()};
  let customerId=careCustomerId;
  if(!customerId){
   let matching=null,email=customer.email.toLowerCase(),phone=carePhoneDigits(customer.phone);
   if(email){let r=await sb.from('customers').select('id').ilike('email',email).limit(2);if(r.error)throw r.error;if(r.data?.length===1)matching=r.data[0]}
   if(!matching&&phone.length===10){let r=await sb.from('customers').select('id,phone').ilike('phone','%'+phone.slice(-4)+'%').limit(30);if(r.error)throw r.error;let exact=(r.data||[]).filter(x=>carePhoneDigits(x.phone)===phone);if(exact.length===1)matching=exact[0]}
   if(matching)customerId=matching.id;
  }
  if(!customerId){let r=await sb.from('customers').insert(customer).select('id').single();if(r.error)throw r.error;customerId=r.data.id}else if(careCustomerId){let r=await sb.from('customers').update(customer).eq('id',customerId);if(r.error)throw r.error}
  let selected=careSelection(),payload={customer_id:customerId,project_name:$('careProject').value.trim()||'Window Cleaning - Interior and/or Exterior',project_type:$('careMarket').value==='commercial'?'Commercial Cleaning':'Residential Cleaning',square_catalog_item_name:selected.pkg.name,inventory_product_id:null,status:$('careStatus').value,service_address:address,miles:0,total_sqft:0,ceramic_list_price:c.total,ceramic_price:c.total,ceramic_savings:0,solar_price:0,tax_rate:6.25,notes:$('careNotes').value.trim(),additional_services:c.lines,additional_services_total:c.extras,measurements:[{service:'window_care',package_id:selected.pkg.id,variant_index:selected.index,visit:careVisit(),market:$('careMarket').value,extra_sides:$('careExtraSides').value,scope:$('careScope')?.value||'whole',window_count:careInt('careWindowCount'),square_customer_id:careSquareCustomerId||null,lead_source:$('careLeadSource').value,lead_id:careLeadId||null}],updated_at:new Date().toISOString()};
  let r=careEditingId?await sb.from('quotes').update(payload).eq('id',careEditingId):await sb.from('quotes').insert(payload).select('id').single();
  if(r.error)throw r.error;careEditingId=careEditingId||r.data.id;careCustomerId=customerId;await ensureCareLead(customerId);
  await loadQuotes();toast('Cleaning quote saved.');
 }catch(e){toast(e.message||'Could not save cleaning quote.')}finally{button.disabled=false;button.textContent='Save cleaning quote'}
}
async function openCareQuote(id){
 let{data:q,error}=await sb.from('quotes').select('*,customer:customers(*)').eq('id',id).single();if(error)return toast(error.message);
 $('quoteBuilderPanel').open=false;$('careBuilderPanel').open=true;careReset();
 careEditingId=q.id;careVisitManuallySet=true;careCustomerId=q.customer_id;if($('careVisitStatus'))$('careVisitStatus').textContent='Saved visit type loaded from this quote. You can override it manually.';$('careStatus').value=[...$('careStatus').options].some(o=>o.value===q.status)?q.status:'Estimate Requested';
 for(const [id,v] of Object.entries({careFirst:q.customer?.first_name,careLast:q.customer?.last_name,careEmail:q.customer?.email,carePhone:q.customer?.phone,careAddress:q.service_address,careProject:q.project_name,careNotes:q.notes}))$(id).value=v||'';
 let meta=Array.isArray(q.measurements)?q.measurements.find(x=>x.service==='window_care'):null,market=meta?.market||(/Commercial/i.test(q.project_type)?'commercial':'residential');
 careSquareCustomerId=meta?.square_customer_id||null;careLeadId=meta?.lead_id||null;$('careLeadSource').value=[...$('careLeadSource').options].some(o=>o.value===meta?.lead_source)?meta.lead_source:'Organic';careCustomerChosen();
 $('careMarket').value=market;careSelectOptions();
 if(meta){let key=meta.package_id+':'+meta.variant_index;if([...$('carePackage').options].some(o=>o.value===key))$('carePackage').value=key;document.querySelector('input[name="careVisit"][value="'+(meta.visit||'initial')+'"]').checked=true;$('careExtraSides').value=meta.extra_sides||'exterior';if($('careScope'))$('careScope').value='whole';if($('careWindowCount'))$('careWindowCount').value=Math.max(1,Number(meta.window_count)||1)}
 let map={'careExtraWindows':/^Additional Standard Window/,'careScreenQty':/^Window Screen Cleaning$/,'careTrackQty':/^Window Track Detailing$/,'careComboQty':/^Screen and Track Detail$/,'careHardWaterQty':/^Hard-Water Spot Treatment$/,'careRepellentQty':/^Exterior Glass Water-Repellent Finish$/,'careAccessLightQty':/^Additional Window Access \/ Ladder Work$/,'careAccessSecondQty':/^Additional Window Access \/ Ladder Work$/,'careAccessHighQty':/^Additional Window Access \/ Ladder Work$/};
 for(const [id,pattern] of Object.entries(map)){let line=(q.additional_services||[]).find(x=>pattern.test(x.name));$(id).value=line?.qty||0}
 for(const [id,sku] of [['careAccessLightQty','DTC-WC-ACCESS-LIGHT'],['careAccessSecondQty','DTC-WC-ACCESS-SECOND'],['careAccessHighQty','DTC-WC-ACCESS-HIGH']])$(id).value=(q.additional_services||[]).find(x=>x.sku===sku)?.qty||0;
 for(const [id,qty] of [['careAccessLight','careAccessLightQty'],['careAccessSecond','careAccessSecondQty'],['careAccessHigh','careAccessHighQty']])$(id).checked=careInt(qty)>0;
 for(const [id,qty] of [['careScreens','careScreenQty'],['careTracks','careTrackQty'],['careCombo','careComboQty'],['careHardWater','careHardWaterQty'],['careRepellent','careRepellentQty']])$(id).checked=careInt(qty)>0;
 $('careTravel').checked=(q.additional_services||[]).some(x=>x.name==='Extended Service Area');careRender();$('careBuilderPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
function setupCareBuilder(){
 if(!$('careBuilderPanel'))return;
 $('careCustomerSearch').addEventListener('input',()=>{clearTimeout(careSearchTimer);careSearchTimer=setTimeout(careFindCustomers,300)});
 for(const id of ['careFirst','careEmail','carePhone'])$(id).addEventListener('input',()=>{
  if(careCustomerId||careSquareCustomerId){careCustomerId=null;careSquareCustomerId=null;careCustomerChosen()}
  const term=$(id).value.trim();if(term.length>=3){$('careCustomerSearch').value=term;clearTimeout(careSearchTimer);careSearchTimer=setTimeout(careFindCustomers,350)}
 });
 $('careMarket').addEventListener('change',careSelectOptions);careSelectOptions();
 document.querySelectorAll('input[name="careVisit"]').forEach(r=>r.addEventListener('change',()=>{if(r.checked){careVisitManuallySet=true;if($('careVisitStatus'))$('careVisitStatus').textContent='Visit type manually selected.';careRender()}}));
 
 $('careBuilderPanel').addEventListener('input',careRender);$('careBuilderPanel').addEventListener('change',careRender);
 $('newCareQuote').onclick=()=>{careReset();$('quoteBuilderPanel').open=false;$('careBuilderPanel').open=true;$('careBuilderPanel').scrollIntoView({behavior:'smooth',block:'start'})};
 $('saveCareQuote').onclick=careSave;$('resetCareQuote').onclick=careReset;$('careQuickShotButton').onclick=(event)=>{event.preventDefault();try{openCareQuickShot()}catch(error){console.error('Window Care QuickShot:',error);alert('QuickShot could not open: '+(error?.message||error))}};
 $('copyCareQuote').onclick=()=>navigator.clipboard.writeText(careSummary()).then(()=>toast('Cleaning quote copied.'));
}
setupCareBuilder();

const QUOTE_ADDON_CATALOG=[
 {key:'removal',name:'Tint removal',squareName:'Tint removal',unit:'hr',price:100},{key:'removal-reapply',name:'Tint removal w/reapplication',squareName:'Tint removal w/reapplication',unit:'hr',price:50},{key:'shop-min',name:'Shop Minimum',squareName:'Shop Minimum',unit:'ea',price:250},{key:'shop-min-50',name:'Shop Minimum 50+',squareName:'Shop Minimum 50+',unit:'ea',price:350},{key:'scaffold',name:'Scaffolding Usage',squareName:'Scaffolding Usage',unit:'ea',price:250},{key:'manlift',name:'Manlift Rental 4 week term',squareName:'Manlift Rental 4 week term',unit:'ea',price:5000},{key:'custom-film',name:'Custom Film Order Fee',squareName:'Custom Film Order Fee',unit:'ea',price:450},{key:'half-roll',name:'Half Roll Order — Special Order Film',squareName:'Roll Order (Special Order Film)',unit:'ea',price:150},{key:'full-roll',name:'Full Roll Order — Special Order Film',squareName:'Roll Order (Special Order Film)',unit:'ea',price:250}];
let quoteAddons=[];
function addonCatalogItem(k){return QUOTE_ADDON_CATALOG.find(x=>x.key===k)} function addonTotal(){return quoteAddons.reduce((n,x)=>n+(Number(x.qty)||0)*(Number(x.price)||0),0)}
function normalizeAddons(a){return (Array.isArray(a)?a:[]).map((x,i)=>{let c=addonCatalogItem(x.key)||QUOTE_ADDON_CATALOG.find(v=>v.squareName===x.squareName&&Number(v.price)===Number(x.price));return{id:x.id||`${Date.now()}-${i}`,key:x.key||c?.key||'',name:x.name||c?.name||x.squareName||'Service',squareName:x.squareName||c?.squareName||x.name||'Service',unit:x.unit||c?.unit||'ea',price:Number(x.price??c?.price??0),qty:Number(x.qty)||1}})}
function refreshAddonTotals(){let extra=addonTotal(),base=parseFloat((($('qCerPrice')?.textContent)||'$0').replace(/[^0-9.-]/g,''))||0,total=base+extra;if($('qDeposit'))$('qDeposit').textContent=money(total*1.0625/2);if($('qAddonTotal'))$('qAddonTotal').textContent=money(extra);$('qAddonSummary')?.classList.toggle('hidden',extra<=0);if($('qGrandTotal'))$('qGrandTotal').textContent=money(total);$('qGrandSummary')?.classList.toggle('hidden',extra<=0)}
function renderQuoteAddons(){let h=$('quoteAddonRows');if(!h)return;if(!quoteAddons.length){h.innerHTML='<div class="app-empty">No additional services or fees.</div>';refreshAddonTotals();return}let opts=QUOTE_ADDON_CATALOG.map(x=>`<option value="${x.key}">${esc(x.name)} — ${money(x.price)}/${x.unit}</option>`).join('');h.innerHTML=quoteAddons.map((r,i)=>`<div class="quote-addon-row"><select data-addon-key="${i}">${opts}</select><label><span>Qty</span><input type="number" min=".01" step="${r.unit==='hr'?'.25':'1'}" value="${r.qty}" data-addon-qty="${i}"></label><div class="quote-addon-price"><small>${esc(r.unit)}</small><b>${money(r.price*r.qty)}</b></div><button type="button" class="btn danger" data-addon-remove="${i}">×</button></div>`).join('');quoteAddons.forEach((r,i)=>{let s=h.querySelector(`[data-addon-key="${i}"]`);if(s)s.value=r.key});h.querySelectorAll('[data-addon-key]').forEach(s=>s.onchange=()=>{let i=Number(s.dataset.addonKey),c=addonCatalogItem(s.value);if(c)quoteAddons[i]={...quoteAddons[i],...c};renderQuoteAddons();scheduleQuoteAutosave()});h.querySelectorAll('[data-addon-qty]').forEach(x=>x.onchange=()=>{quoteAddons[Number(x.dataset.addonQty)].qty=Math.max(.01,Number(x.value)||1);renderQuoteAddons();scheduleQuoteAutosave()});h.querySelectorAll('[data-addon-remove]').forEach(b=>b.onclick=()=>{quoteAddons.splice(Number(b.dataset.addonRemove),1);renderQuoteAddons();scheduleQuoteAutosave()});refreshAddonTotals()}
function addQuoteAddon(){let c=QUOTE_ADDON_CATALOG[0];quoteAddons.push({id:String(Date.now()),...c,qty:1});renderQuoteAddons();scheduleQuoteAutosave()}

const ceramicMatrix=[[0,49,12],[50,99,11],[100,199,10],[200,299,9],[300,399,8],[400,499,7],[500,999999,6.5]],solarMatrix=[[0,99,7.5],[100,199,6.5],[200,299,6],[300,399,5.5],[400,999999,5]];
let multiFilmEnabled=false;
let measures=[{id:1,area:'',w:0,h:0,qty:1}],nextMeasure=2,editingQuoteId=null,editingCustomerId=null,editingLeadId=null,quoteMilesManual=false;
let quoteAutosaveTimer=null,quoteCloudAutosaveTimer=null,quoteDraftRestoring=false,quoteAutosaveMuted=false;
// DT OS 2.0: quote scope is independent of the permanent property measurement library.
let quoteMasterRows=[];
let scopeRevisionPending=false;
const windowIncluded=r=>r.included!==false;
function masterWindowRows(){return quoteMasterRows.length?quoteMasterRows:measures}
function activeWindowRows(){return measures.filter(windowIncluded)}
function selectionSummary(){
  const rows=masterWindowRows(),active=rows.filter(windowIncluded),sq=active.reduce((v,r)=>v+(Number(r.w)||0)*(Number(r.h)||0)*(Number(r.qty)||1)/144,0);
  const summary=$('windowSelectionSummary');if(summary)summary.innerHTML=`<b>${active.length} of ${rows.length} rows included</b><span>${sq.toFixed(2)} sq ft selected</span><small>${rows.length-active.length} saved for future options</small>`;
  const chips=$('roomSelectionChips');if(chips){let rooms=[...new Set(rows.map(r=>String(r.area||'Unassigned').trim()||'Unassigned'))];chips.innerHTML=rooms.map((name,i)=>{let group=rows.filter(r=>(String(r.area||'Unassigned').trim()||'Unassigned')===name),count=group.filter(windowIncluded).length;return `<button type="button" class="room-selection-chip" data-scope-room="${i}"><span>${esc(name)}</span><b>${count}/${group.length}</b></button>`}).join('');chips.querySelectorAll('[data-scope-room]').forEach(b=>b.onclick=()=>{let name=rooms[Number(b.dataset.scopeRoom)],group=rows.filter(r=>(String(r.area||'Unassigned').trim()||'Unassigned')===name),include=!group.every(windowIncluded);group.forEach(r=>r.included=include);scopeRevisionPending=true;renderMeasures();scheduleQuoteAutosave()})}
}
function setAllWindowSelections(included){masterWindowRows().forEach(r=>r.included=included);scopeRevisionPending=true;renderMeasures();scheduleQuoteAutosave()}
function propertyWindowKey(customerId,address){return String(customerId||'')+'|'+String(address||'').trim().toLowerCase()}
async function savePropertyWindows(customerId){
 const address=$('qAddress').value.trim();if(!address||!customerId)throw new Error('Customer and service address are required to retain property measurements.');
 const key=propertyWindowKey(customerId,address),rows=structuredClone(masterWindowRows());
 const {error}=await sb.from('property_window_libraries').upsert({property_key:key,customer_id:customerId,service_address:address,windows:rows,updated_at:new Date().toISOString()},{onConflict:'property_key'});
 if(error)throw new Error('Could not preserve the permanent window library. Run the included database migration before using window selection. '+error.message);
}
async function loadPropertyWindows(customerId,address,fallback){
 const key=propertyWindowKey(customerId,address),{data,error}=await sb.from('property_window_libraries').select('windows').eq('property_key',key).maybeSingle();
 if(error){console.warn('Property window library:',error.message);return structuredClone(fallback||[])}
 return Array.isArray(data?.windows)&&data.windows.length?data.windows:structuredClone(fallback||[]);
}
async function saveQuoteAsOption(){
 if(!editingCustomerId||!editingQuoteId){toast('Save the original quote first, then create a new option.');return}
 if(!activeWindowRows().some(r=>Number(r.w)>0&&Number(r.h)>0)){toast('Select at least one measured window.');return}
 if(shopMinimumFor(qSqft(),Number($('qMiles').value)||0)&&quoteHasDuplicateMinimumAddon(quoteAddons))return toast('Remove the Shop Minimum from Additional Services first. It is already included in the price.');
 const label=prompt('Name this quote option (for example: Main living areas or Budget option):','Budget option');if(label===null)return;
 const base=(($('qProject').value||'Window Film Project').replace(/ \| Option:.*$/,''));
 await savePropertyWindows(editingCustomerId);
 let sqft=qSqft(),m=Number($('qMiles').value)||0,cer=qPrice(ceramicMatrix,sqft,m),sol=qPrice(solarMatrix,sqft,m),list=12*sqft;
 const payload={customer_id:editingCustomerId,project_name:base+' | Option: '+(label.trim()||'Custom'),project_type:$('qType').value,square_catalog_item_name:$('qSquareItem').value,status:'New Lead',service_address:$('qAddress').value.trim(),miles:m,total_sqft:sqft,ceramic_list_price:list,ceramic_price:cer.price,ceramic_savings:Math.max(0,list-cer.price),solar_price:sol.price,tax_rate:6.25,notes:$('qNotes').value.trim(),additional_services:quoteAddons,additional_services_total:addonTotal(),measurements:structuredClone(activeWindowRows()),updated_at:new Date().toISOString()};
 const {data,error}=await sb.from('quotes').insert(payload).select('id').single();if(error){toast(error.message);return}
 toast('New quote option saved. Original quote unchanged.');await loadQuotes();scopeRevisionPending=false;await openCloudQuote(data.id,{jumpToMeasurements:false});
}
function quoteIsMultiFilm(rows){
  return Array.isArray(rows)&&rows.some(r=>r?.film_mode==='multi');
}
function quoteFilmRows(rows){
  return (Array.isArray(rows)?rows:[]).filter(r=>Number(r.w)>0&&Number(r.h)>0&&Number(r.qty||1)>0);
}
function quoteFilmBreakdown(rows){
  let totals=new Map();
  for(let r of quoteFilmRows(rows)){
    let productId=String(r.film_product_id||'');
    if(!productId)continue;
    let item=totals.get(productId)||{product_id:productId,film_name:r.film_name||'',glass_sqft:0,areas:[]};
    item.glass_sqft+=Number(r.w)*Number(r.h)*Number(r.qty||1)/144;
    if(r.area&&!item.areas.includes(r.area))item.areas.push(r.area);
    totals.set(productId,item);
  }
  return [...totals.values()];
}
function quoteMultiFilmValidation(rows){
  if(!quoteIsMultiFilm(rows))return '';
  let usable=quoteFilmRows(rows);
  if(!usable.length)return 'Add window measurements before saving a multiple-film quote.';
  let missing=usable.find(r=>!r.film_product_id||!inventoryProductCache.some(p=>p.id===r.film_product_id));
  return missing?'Select an inventory film for every measured window before saving or scheduling.':'';
}
function multiFilmChoices(){
  return '<option value="">Select inventory film…</option>'+inventoryProductCache.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
}
async function setQuoteMultiFilm(enabled,restore=false){
  multiFilmEnabled=!!enabled;
  if($('qMultiFilm'))$('qMultiFilm').value=multiFilmEnabled?'yes':'no';
  if(multiFilmEnabled){
    try{await inventoryProducts()}catch(e){toast('Could not load inventory films: '+e.message)}
    let primary=resolveInventoryProduct(inventoryProductCache,{square_catalog_item_name:$('qSquareItem')?.value},{});
    measures.forEach(r=>{r.film_mode='multi';if(!r.film_product_id&&primary){r.film_product_id=primary.id;r.film_name=primary.name}});
  }else{
    measures.forEach(r=>{delete r.film_mode;delete r.film_product_id;delete r.film_name});
  }
  if($('qMultiFilmHint'))$('qMultiFilmHint').textContent=multiFilmEnabled?'Select the inventory film beneath each room. Measurements and pricing stay the same.':'No changes to your normal single-film quote.';
  renderMeasures();if(!restore)scheduleQuoteAutosave();
}
function quoteDraftKey(){return `dt.quoteDraft.${session?.user?.id||'guest'}`}
// Keep a recoverable history when a new quote is started before Save to Cloud.
function quoteDraftArchiveKey(){return `dt.quoteDraft.archive.${session?.user?.id||'guest'}`}
function archiveCurrentQuoteDraft(){
  try{
    const draft=quoteDraftPayload();
    if(!quoteDraftHasContent(draft))return false;
    const existing=JSON.parse(localStorage.getItem(quoteDraftArchiveKey())||'[]');
    const archive=Array.isArray(existing)?existing:[];
    archive.unshift({...draft,archived_at:new Date().toISOString()});
    localStorage.setItem(quoteDraftArchiveKey(),JSON.stringify(archive.slice(0,25)));
    return true;
  }catch(e){console.warn('Could not archive quote draft:',e);return false}
}
function recoverPreviousQuoteDraft(){
  let archive=[];
  try{archive=JSON.parse(localStorage.getItem(quoteDraftArchiveKey())||'[]')}catch{}
  if(!Array.isArray(archive)||!archive.length)return toast('No earlier unsaved quote drafts found on this device.');
  const entry=archive[0];
  const label=[entry.fields?.qFirst,entry.fields?.qLast,entry.fields?.qProject].filter(Boolean).join(' ')||'Untitled quote';
  if(!confirm(`Restore previous unsaved quote: ${label}?\n\nYour current quote will be kept in draft history.`))return;
  archiveCurrentQuoteDraft();
  archive.shift();
  try{localStorage.setItem(quoteDraftArchiveKey(),JSON.stringify(archive));localStorage.setItem(quoteDraftKey(),JSON.stringify(entry))}catch(e){return alert('Could not restore draft: '+e.message)}
  editingQuoteId=null;
  restoreQuoteDraftIfNeeded();
}

function quoteDraftPayload(){
  return {
    version:1,
    saved_at:new Date().toISOString(),
    editingQuoteId,
    editingCustomerId,
    editingLeadId,
    fields:{
      qFirst:$('qFirst')?.value||'',qLast:$('qLast')?.value||'',qEmail:$('qEmail')?.value||'',
      qPhone:$('qPhone')?.value||'',qAddress:$('qAddress')?.value||'',qProject:$('qProject')?.value||'',
      qType:$('qType')?.value||'Residential',qSquareItem:$('qSquareItem')?.value||'25% Ceramic Tint Install',
      qStatus:$('qStatus')?.value||'New Lead',qMiles:$('qMiles')?.value||'0',
      qLead:$('qLead')?.value||'Angi',qNotes:$('qNotes')?.value||''
    },
    multiFilmEnabled,
    addons:JSON.parse(JSON.stringify(quoteAddons||[])),
    measures:JSON.parse(JSON.stringify(measures||[]))
  }
}
function quoteDraftHasContent(draft){
  if(!draft)return false;
  let f=draft.fields||{};
  return ['qFirst','qLast','qEmail','qPhone','qAddress','qProject','qNotes'].some(k=>String(f[k]||'').trim())
    ||(draft.measures||[]).some(r=>String(r.area||'').trim()||Number(r.w)>0||Number(r.h)>0);
}
function saveQuoteDraftLocal(){
  if(quoteAutosaveMuted||quoteDraftRestoring)return;
  try{
    let draft=quoteDraftPayload();
    if(!quoteDraftHasContent(draft)){localStorage.removeItem(quoteDraftKey());updateQuoteAutosaveIndicator('');return}
    localStorage.setItem(quoteDraftKey(),JSON.stringify(draft));
    updateQuoteAutosaveIndicator(`Draft saved ${new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`);
  }catch(e){console.warn('Quote local autosave failed:',e);updateQuoteAutosaveIndicator('Autosave failed: storage unavailable','warning');}
}
function clearQuoteDraftLocal(){
  try{localStorage.removeItem(quoteDraftKey())}catch{}
  updateQuoteAutosaveIndicator('');
}
function updateQuoteAutosaveIndicator(text,state='saved'){
  let el=$('quoteAutosaveStatus');if(!el)return;
  el.textContent=text||'';
  el.dataset.state=state;
}
function scheduleQuoteAutosave(){
  if(quoteAutosaveMuted||quoteDraftRestoring)return;
  clearTimeout(quoteAutosaveTimer);
  updateQuoteAutosaveIndicator('Saving draft…','saving');
  quoteAutosaveTimer=setTimeout(()=>{
    saveQuoteDraftLocal();
    if(editingQuoteId&&!scopeRevisionPending)scheduleQuoteCloudAutosave();
  },350);
}
function scheduleQuoteCloudAutosave(){
  if(!editingQuoteId||quoteAutosaveMuted||quoteDraftRestoring)return;
  clearTimeout(quoteCloudAutosaveTimer);
  quoteCloudAutosaveTimer=setTimeout(()=>autosaveExistingCloudQuote(),1600);
}
async function autosaveExistingCloudQuote(){
  if(!editingQuoteId||quoteAutosaveMuted||quoteDraftRestoring)return;
  try{
    let customer={first_name:$('qFirst').value.trim(),last_name:$('qLast').value.trim(),email:$('qEmail').value.trim(),phone:$('qPhone').value.trim(),service_address:$('qAddress').value.trim(),lead_source:$('qLead').value.trim(),notes:$('qNotes').value.trim(),updated_at:new Date().toISOString()};
    if(editingCustomerId){
      let c=await sb.from('customers').update(customer).eq('id',editingCustomerId);
      if(c.error)throw c.error;
    }
    let s=qSqft(),cprice=qPrice(ceramicMatrix,s,Number($('qMiles').value)||0),solar=qPrice(solarMatrix,s,Number($('qMiles').value)||0),list=12*s;
    let payload={
      project_name:$('qProject').value.trim(),project_type:$('qType').value,
      square_catalog_item_name:$('qSquareItem')?.value||'25% Ceramic Tint Install',
      status:$('qStatus').value,service_address:$('qAddress').value.trim(),
      miles:Number($('qMiles').value)||0,total_sqft:s,ceramic_list_price:list,
      ceramic_price:cprice.price,ceramic_savings:Math.max(0,list-cprice.price),
      solar_price:solar.price,tax_rate:6.25,notes:$('qNotes').value.trim(),additional_services:quoteAddons,additional_services_total:addonTotal(),
      measurements:activeWindowRows(),updated_at:new Date().toISOString()
    };
    await savePropertyWindows(editingCustomerId);
    let q=await sb.from('quotes').update(payload).eq('id',editingQuoteId);
    if(q.error)throw q.error;
    updateQuoteAutosaveIndicator(`Cloud autosaved ${new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`,'cloud');
  }catch(e){
    console.warn('Quote cloud autosave failed:',e);
    updateQuoteAutosaveIndicator('Saved locally • cloud retry pending','warning');
  }
}
function restoreQuoteDraftIfNeeded(){
  if(editingQuoteId||quoteDraftRestoring)return false;
  let raw=null;try{raw=localStorage.getItem(quoteDraftKey())}catch{}
  if(!raw)return false;
  let draft=null;try{draft=JSON.parse(raw)}catch{return false}
  if(!quoteDraftHasContent(draft))return false;
  quoteDraftRestoring=true;
  try{
    let f=draft.fields||{};
    Object.entries(f).forEach(([id,val])=>{if($(id))$(id).value=val??''});
    if(Array.isArray(draft.measures)&&draft.measures.length){
      measures=draft.measures;quoteMasterRows=measures;
      nextMeasure=Math.max(0,...measures.map(x=>Number(x.id)||0))+1;
    }
    multiFilmEnabled=!!draft.multiFilmEnabled||quoteIsMultiFilm(measures);if($('qMultiFilm'))$('qMultiFilm').value=multiFilmEnabled?'yes':'no';
    if(multiFilmEnabled)inventoryProducts().then(renderMeasures).catch(()=>{});
    quoteAddons=normalizeAddons(draft.addons||[]);renderQuoteAddons();
    editingQuoteId=draft.editingQuoteId||null;
    editingCustomerId=draft.editingCustomerId||null;editingLeadId=draft.editingLeadId||null;
    renderMeasures();
    calculateQuote();
    $('quoteBuilderPanel')?.setAttribute('open','');
    updateQuoteAutosaveIndicator(`Recovered draft from ${draft.saved_at?new Date(draft.saved_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'autosave'}`,'recovered');
    toast('Unsaved quote draft recovered.');
    return true;
  }finally{quoteDraftRestoring=false}
}

const SHORTCUT_LIBRARY_VERSION='2026-11-03-cleaning-pricing-v2';
const defaultShortcuts=[{"key":"newlead","category":"New Leads","text":"Hey! This is Jeremy with Dynamic Tintz. We’re a local veteran-owned family business right here in Anna and we work all over DFW. Ceramic window film is what we install most often because it helps cut down the Texas heat, glare and UV coming through the glass without making your home feel dark or closed off. If you can send me the window dimensions and service address, I can get you a pretty accurate quote.","builtin":true},{"key":"newleadmeasurements","category":"New Leads","text":"Hey! Jeremy with Dynamic Tintz. I’d be happy to help with this. Ceramic is the film we install most often because it helps reduce heat through the glass, glare and UV without taking away all the natural light. If you can send me the width and height of each window plus the service address, I can usually get you a very accurate quote without making you wait on an appointment.","builtin":true},{"key":"newleadnodark","category":"New Leads","text":"Hey! Jeremy with Dynamic Tintz. One thing I always like to show people is that you don’t have to make your windows crazy dark to get good heat reduction. Ceramic film can make a big difference with solar heat, glare and UV while keeping the home bright. I’m attaching photos of our most commonly installed shade so you can see exactly what I mean. Send me your window dimensions and service address and I’ll work up a quote.","builtin":true},{"key":"newleadneighbor","category":"New Leads","text":"Hey! This is Jeremy with Dynamic Tintz. We’re a small veteran-owned family business here in Anna, so you’re talking directly to the guy who’ll be working on your home. Ceramic is our most popular option because it helps with the Texas heat and glare while still keeping your natural light. I attached a few photos of the shade we install most often. Send me the dimensions and address whenever you’re ready and I’ll take it from there.","builtin":true},{"key":"newleadshort","category":"New Leads","text":"Hey! Jeremy with Dynamic Tintz. Thanks for reaching out! Ceramic is what we install most often for homeowners because it helps knock down the heat, glare and UV without making the windows super dark. I’m attaching a couple photos of our most popular shade. Send me the window dimensions and service address and I’ll get you a quote.","builtin":true},{"key":"newleadheat","category":"New Leads","text":"Hey! Jeremy with Dynamic Tintz. If heat is the main problem, ceramic is definitely the direction I’d point you. It helps reduce the solar heat coming through the glass, cuts glare and UV, and you can still keep the house nice and bright. I’m attaching a few photos of the shade we install most often around here. Send me the window dimensions and service address and I can get you a quote.","builtin":true},{"key":"newleadphotos","category":"New Leads","text":"Hey! This is Jeremy with Dynamic Tintz. We’re a local veteran-owned family business right here in Anna. I’m attaching a few photos of our most commonly installed ceramic shade so you can see what it actually looks like on a home. Ceramic helps cut down the Texas heat, glare and UV coming through the glass while still keeping plenty of natural light. Send me the window dimensions and service address when you get a chance and I’ll get some numbers together for you.","builtin":true},{"key":"quote","category":"Estimates","text":"Hey! Thanks for giving us a shot at your project. We’re a small local family business, so I try to keep everything simple and straightforward. Send me the window dimensions, service address and a few photos if you have them, and I’ll put together the best option for you. For most homes, ceramic is our go-to because it makes a big difference with heat and glare while still keeping the natural light.","builtin":true},{"key":"quotesent","category":"Estimates","text":"Hey {{Customer}}, I just sent your Dynamic Tintz quote over. Take a look whenever you get a chance and if anything doesn’t make sense, just text me. Once the 50% deposit is taken care of, that officially reserves the project and I can get you on the schedule.","builtin":true},{"key":"quotecheckin","category":"Estimates","text":"Hey {{Customer}}, just wanted to make sure the quote came through on your end. If you have any questions about the film, shade or pricing, send them my way. Once you’re ready, the 50% deposit locks the project in and we’ll get a date on the calendar.","builtin":true},{"key":"photos","category":"New Leads","text":"Hey! I’m attaching a few photos of our most commonly installed ceramic shade so you can get a real idea of what it looks like on a home. Ceramic does a great job reducing solar heat, glare and UV coming through the glass without having to go super dark. If you send me the window dimensions and service address, I can get a quote together for you.","builtin":true},{"key":"followup","category":"Follow-Ups","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz checking back in. Just wanted to make sure you had everything you needed from me. If you have any questions about the film, pricing or what shade would work best, just shoot me a message. No pressure at all.","builtin":true},{"key":"followup2","category":"Follow-Ups","text":"Hey {{Customer}}, just circling back on your window film project. I know home projects can get pushed around pretty easily, so I wanted to make sure you weren’t waiting on anything from me. If you’re still considering it, I’m happy to help whenever the timing is right.","builtin":true},{"key":"evening","category":"Follow-Ups","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. I know the day gets away from all of us, so I just wanted to bump this back up for you this evening. If you still need help with the windows, I’m around and happy to answer anything.","builtin":true},{"key":"nextmorning","category":"Follow-Ups","text":"Good morning {{Customer}}! Jeremy with Dynamic Tintz. Just wanted to check back in on the window film request from yesterday. Whenever you have a minute, send me what you have and I’ll help you get it figured out.","builtin":true},{"key":"threeDay","category":"Follow-Ups","text":"Hey {{Customer}}, just checking in on the window film project. I didn’t want you thinking I forgot about you. If you still need anything from me, measurements, film recommendations or pricing questions, I’m happy to help.","builtin":true},{"key":"finalfollowup","category":"Follow-Ups","text":"Hey {{Customer}}, I’ll leave you alone after this one, promise. I just wanted to make sure you had my number in case the window film project comes back around. We’d be glad to help whenever you’re ready.","builtin":true},{"key":"ceramic","category":"Residential","text":"Ceramic is the film we install most often in homes around here. It helps reduce the solar heat coming through the glass, cuts glare and blocks a huge amount of UV while still letting you keep the natural light. The biggest advantage is you don’t have to make the windows extremely dark just to get meaningful heat reduction.","builtin":true},{"key":"residential","category":"Residential","text":"Hey! For residential work, ceramic is usually where I point people first. It helps keep rooms more comfortable by reducing heat through the glass, cuts glare and UV, and still keeps the home bright. We install it every week around DFW and it’s a really clean upgrade that doesn’t make the house feel closed in.","builtin":true},{"key":"commercial","category":"Commercial","text":"Hey! Jeremy with Dynamic Tintz. We handle commercial window film all over DFW, from offices and storefronts to larger facilities. Depending on what you’re fighting, we can help with heat, glare, UV, privacy or security while keeping the finished look clean and professional. Send me a few photos, the property address and approximate dimensions if you have them and I’ll help you figure out the right direction.","builtin":true},{"key":"warranty","category":"Warranty","text":"Absolutely. Our residential window film is backed by a lifetime manufacturer warranty, and our commercial installations carry a 12-year manufacturer warranty. We’ve been installing film around DFW for years, so if you ever have a question after the job, you’re not dealing with some company across the country. You can reach right back out to us.","builtin":true},{"key":"booking","category":"Scheduling","text":"Hey {{Customer}}, we’re ready to get you on the calendar! Once we have the deposit taken care of, your project is officially reserved. Send me what days generally work best for you and I’ll see where I can fit you in.","builtin":true},{"key":"reminder","category":"Scheduling","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. Just a quick neighborly reminder that we have you on the schedule for {{Date}}. If anything has changed on your end, just shoot me a message. Otherwise we’ll see you then!","builtin":true},{"key":"late","category":"Scheduling","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. Just wanted to give you a heads-up that we’re running a little behind today. I’d rather keep you in the loop than leave you wondering where we are. I’ll keep you updated and get to you as soon as I can. Thanks for bearing with us!","builtin":true},{"key":"reschedule","category":"Scheduling","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. I need to move our scheduled time around a bit and I’m sorry for the inconvenience. I know your time matters too. Let me get you the next best option and we’ll make sure you’re taken care of.","builtin":true},{"key":"review","category":"Reviews","text":"Hey {{Customer}}, thank you again for trusting our little family business with your windows. Reviews make a huge difference for a local company like ours. If you were happy with everything, I’d really appreciate you taking a minute to leave us a review. It helps other homeowners around DFW feel comfortable giving us a shot too.","builtin":true},{"key":"thanks","category":"Thank You","text":"Hey {{Customer}}, thank you again for choosing Dynamic Tintz. We know you have plenty of options around DFW, and it genuinely means a lot when someone chooses our family business. If you ever need anything with the film, just reach back out to me.","builtin":true},{"key":"payment","category":"Payments","text":"Hey {{Customer}}, just a quick note from me on the payment for your project. If you need the invoice resent or have any questions about it, let me know and I’ll get you taken care of.","builtin":true},{"key":"deposit","category":"Payments","text":"Hey {{Customer}}, once the 50% deposit is taken care of, that officially reserves your project and lets me lock you into the schedule. If you need the invoice sent again or have any questions before paying it, just let me know.","builtin":true},{"key":"minimum","category":"Pricing","text":"For smaller projects, we do have a shop minimum because we’re a mobile family business and still have the same travel, setup and installation time involved. I always try to be upfront about that before we get too far into anything so there aren’t any surprises.","builtin":true},{"key":"noauto","category":"General","text":"Hey! Just a heads-up, you’re talking directly with Jeremy at Dynamic Tintz, not an automated system. If I’m on an install I may be a little slower getting back to you, but I’ll respond as soon as I can.","builtin":true},{"key":"facebook","category":"Community","text":"Hey neighbors! Jeremy with Dynamic Tintz here. We’re a veteran-owned family window film business based right here in Anna and serving DFW. We help homeowners and businesses with Texas heat, glare, UV and privacy using professional window film, with ceramic being our most popular residential option. If you ever have questions about your windows, even if you’re just trying to figure out your options, feel free to reach out.","builtin":true},{"key":"nextdoor","category":"Community","text":"Hey neighbors! I’m Jeremy with Dynamic Tintz, a veteran-owned family business based right here in Anna. We install residential and commercial window film all over the area. Ceramic is what most of our homeowners choose because it helps fight the Texas heat and glare without giving up all that natural light. If you’ve ever wondered whether film would help a room in your home, send me a picture. I’m always happy to give a neighbor some direction.","builtin":true},{"key":"recommendation","category":"Community","text":"Hey, I really appreciate you recommending Dynamic Tintz. Word of mouth means a ton to a small local business like ours. We’ll take good care of anyone you send our way.","builtin":true},{"key":"referral","category":"Referrals","text":"Hey {{Customer}}, if you have a friend, neighbor or family member fighting the same Texas heat through their windows, feel free to send them my way. We’re a small family business and referrals are one of the biggest compliments we can get. I’ll make sure they’re taken care of.","builtin":true},{"key":"referralthanks","category":"Referrals","text":"Hey {{Customer}}, thank you for sending someone our way! That genuinely means a lot to us. We’ve built Dynamic Tintz one home and one recommendation at a time, and I really appreciate you trusting us enough to put our name out there.","builtin":true},{"key":"complete","category":"Job Completion","text":"Hey {{Customer}}, we’re all wrapped up! Thank you again for trusting Dynamic Tintz with your home. Give the film a little time to fully dry and settle, and if anything ever looks off or you have a question, just reach out to me. We’re local and we’re here after the install too.","builtin":true},{"key":"care","category":"Job Completion","text":"For the first few days, just let the film sit and do its thing while it dries. A little haze or moisture can be normal during the curing process. Once it’s cured, use a soft microfiber cloth and an ammonia-free cleaner. If you’re ever unsure about something, send me a picture before messing with it and I’ll help you out.","builtin":true},{"key":"privacy","category":"Education","text":"Window film can absolutely help with privacy, but the right film depends on when and how you need the privacy. Reflective films work best when it’s brighter outside than inside, while frost is a great option when you want dependable privacy day and night. Send me a photo of the window and I can point you toward what makes the most sense.","builtin":true},{"key":"uv","category":"Education","text":"One of the benefits people don’t always think about is UV protection. Quality window film can block the overwhelming majority of UV rays coming through the glass, which helps protect flooring, furniture, artwork and everything else sitting in that Texas sun. Ceramic gives you that protection while also helping with heat and glare.","builtin":true},{"key":"heat","category":"Education","text":"If heat is what you’re fighting, ceramic is usually the first thing I recommend. It’s designed to reduce a significant amount of the solar energy coming through the glass without forcing you to make the windows super dark. That means a more comfortable room while still keeping the natural light you actually like.","builtin":true},{"key":"glare","category":"Education","text":"If you have a room where you’re constantly closing the blinds just to see the TV or work on a computer, window film can make a huge difference. It cuts down the harsh glare while still letting you enjoy the windows and natural light instead of covering everything up.","builtin":true},{"key":"freeestimate","category":"Estimates","text":"Hey! We do free residential and commercial estimates all over DFW. Send me the service address, a few photos and the window dimensions if you have them. For heat problems, ceramic is usually our first recommendation because it reduces solar heat, glare and UV without taking away all your natural light.","builtin":true},{"key":"postcallwaiting","category":"Post Call","text":"Hey {{Customer}}, thanks again for taking a few minutes to talk with me today! I’m sending over a few photos so you can get a better idea of what to expect and what our finished work looks like.\n\nOnce I get the remaining information we talked about, I’ll get everything put together and send your quote directly to your email.\n\nIn the meantime, please don’t hesitate to text or call me if you think of any questions at all. I’m always happy to help, even if it’s just something you’re curious about before making a decision.\n\nAnd please feel free to check us out for yourself! You can find Dynamic Tintz on Google to see what our customers have had to say about working with us, and you can learn more about us and our work at dynamictintz.com.\n\nI really appreciate you reaching out to our small business and giving us the opportunity to help with your home. Talk to you soon!\n\nJeremy\nDynamic Tintz\n469-840-4008","builtin":true},{"key":"postcallquoteready","category":"Post Call","text":"Hey {{Customer}}, thanks again for taking the time to talk with me today! I really enjoyed speaking with you. I’m sending over a few photos so you can get a better idea of what to expect and what our finished work looks like.\n\nI’ve got everything I need on my end, so I’ll also be sending your personalized quote directly to your email. Once you get it, take your time looking everything over. If you have any questions whatsoever, just text or call me. My door is always open, and I’d much rather you ask me a hundred questions and feel completely comfortable with everything before moving forward.\n\nI also encourage you to check us out for yourself. Search Dynamic Tintz on Google to read what our customers have said about their experience with us, and take a look around dynamictintz.com to learn a little more about who we are and the work we do.\n\nWe genuinely appreciate the opportunity to earn your business. As a small, family run local business, it means a lot when someone chooses to give us a shot with their home. If you decide Dynamic Tintz is the right fit, we’ll make sure you’re taken care of from start to finish.\n\nThanks again, {{Customer}}!\n\nJeremy\nDynamic Tintz\n469-840-4008","builtin":true}];
defaultShortcuts.push(...[{'key': 'cleanlead', 'category': 'Window Cleaning', 'text': 'Hey {{Customer}}, Jeremy with Dynamic Tintz here. Thanks for reaching out about window cleaning! Justin and I handle the work ourselves. Send me the service address, whether you want the outside only or both sides, and a rough window count or a few photos. I’ll get you a clear price.', 'builtin': true}, {'key': 'cleanrespricing', 'category': 'Window Cleaning', 'text': 'Exterior cleaning starts at $79 for up to 5 standard windows or $99 for 6–10. Inside + outside starts at $109 for up to 5 or $149 for 6–10. Recurring cleanings qualify for 10% off. Reply with your window count and preferred service and I can confirm a price by text. Additional detailing and difficult access are quoted separately.', 'builtin': true}, {'key': 'cleanstorepricing', 'category': 'Window Cleaning', 'text': 'For storefronts, exterior cleaning starts at $115 for a smaller first visit or $145 for a larger one. Return route visits start at $85 and $115. Inside and outside starts at $155 small or $225 larger; return visits start at $115 and $175. Send me a photo of the storefront and I’ll pin down which size fits.', 'builtin': true}, {'key': 'cleanaddons', 'category': 'Window Cleaning', 'text': 'We can add screen cleaning for $6 each, track detailing for $7 each, or both together for $11 per set. Extra standard windows are $12 each outside or $18 each for both sides on a first visit. We can look at hard water spots separately, starting at $20 per pane. I’ll itemize everything before we schedule.', 'builtin': true}, {'key': 'cleanfinish', 'category': 'Window Cleaning', 'text': 'We also offer an Exterior Glass Water-Repellent Finish after cleaning. It’s a temporary spray finish that helps water bead on the glass, and we can refresh it on future visits. It’s $8 per window with a $40 minimum. If there are a few windows you especially care about, let me know which ones.', 'builtin': true}, {'key': 'cleanquote', 'category': 'Window Cleaning', 'text': 'Hey {{Customer}}, I put your window cleaning estimate together and sent it over. Take a look when you have a minute. If you want to add screens, tracks, or a few extra windows, just text me and I’ll adjust it for you.', 'builtin': true}, {'key': 'cleanfollowup', 'category': 'Window Cleaning', 'text': 'Hey {{Customer}}, Jeremy checking in on the window cleaning estimate. Justin and I would be glad to help whenever it makes sense for you. Any questions about the windows, pricing, or timing? Just reply here.', 'builtin': true}, {'key': 'cleanbooking', 'category': 'Window Cleaning', 'text': 'Hey {{Customer}}, we’re ready to get your window cleaning visit on the calendar. Send me a couple of days that work for you, and I’ll see where we can fit you into our route.', 'builtin': true}, {'key': 'cleanreturn', 'category': 'Window Cleaning', 'text': 'Hey {{Customer}}, Jeremy with Dynamic Tintz. Hope the windows are still looking good! We can get you back on the route at our return visit rate when you’re ready. Want me to check the next opening in your area?', 'builtin': true}, {'key': 'cleanthanks', 'category': 'Window Cleaning', 'text': 'Hey {{Customer}}, thanks for having Justin and me out to take care of your windows. We really appreciate you choosing our little local business. If you spot anything we missed, please send me a photo and I’ll take care of it.', 'builtin': true}]);
defaultShortcuts.push(...[{"key": "ayala_1", "category": "Nick Ayala | Price Objections", "text": "Hey {{Customer}}, I understand. Is that higher than you expected for the project, or are you comparing it with another quote? I want to understand what you are weighing before we change anything.", "builtin": true}, {"key": "ayala_2", "category": "Nick Ayala | Price Objections", "text": "We can look at getting closer to your budget. Rather than cutting corners on the film or installation, we could focus on the windows causing the biggest issue first. Would that be worth exploring?", "builtin": true}, {"key": "ayala_3", "category": "Nick Ayala | Price Objections", "text": "I get that it is an investment. The quote includes the film we discussed, preparation, professional installation, and standing behind the work. If there is a particular part you want me to walk through, I am happy to explain it.", "builtin": true}, {"key": "ayala_4", "category": "Nick Ayala | Competitor Comparisons", "text": "They may be cheaper, and I respect that. Do you know what film they are quoting and what is included? I want to make sure you are comparing the same material, scope, and warranty.", "builtin": true}, {"key": "ayala_5", "category": "Nick Ayala | Competitor Comparisons", "text": "I am happy to look at the other proposal with you. If the film specifications and scope match, I can tell you where we stand. If they are different, I will explain the differences so you can make an informed decision.", "builtin": true}, {"key": "ayala_6", "category": "Nick Ayala | Follow-Ups", "text": "Hey {{Customer}}, checking back on the window film quote. Is there anything about the film, timing, or budget that is holding up the decision? I am happy to help you sort it out.", "builtin": true}, {"key": "ayala_7", "category": "Nick Ayala | Follow-Ups", "text": "Hey {{Customer}}, I do not want to keep bothering you if the timing is not right. Are you still considering the project, or would you rather I check back another time? Either answer is fine.", "builtin": true}, {"key": "ayala_8", "category": "Nick Ayala | Closing", "text": "Hey {{Customer}}, I think we have the right film and scope figured out. If everything looks good to you, the next step is the deposit to reserve your installation date. Want me to send that over?", "builtin": true}, {"key": "ayala_9", "category": "Nick Ayala | Closing", "text": "Before we get you on the calendar, is there anything about the film, finished look, or installation that you still have questions about? I would rather clear it up now.", "builtin": true}, {"key": "ayala_10", "category": "Nick Ayala | Negotiation", "text": "We can absolutely do the project in phases. Which windows are giving you the most trouble right now? I can prioritize those and quote the remaining areas separately.", "builtin": true}, {"key": "ayala_11", "category": "Nick Ayala | Negotiation", "text": "Absolutely, we can include those windows. Let me add them to the measurements and update the quote so the full scope and price are clear before we move forward.", "builtin": true}, {"key": "ayala_12", "category": "Nick Ayala | Negotiation", "text": "What budget are you trying to stay within? I can show you what scope makes sense at that number without compromising the installation.", "builtin": true}, {"key": "ayala_13", "category": "Nick Ayala | Lost Jobs", "text": "Thanks for letting me know, {{Customer}}. I appreciate you considering us. Can I ask what ultimately made the difference in your decision? That feedback is genuinely helpful.", "builtin": true}, {"key": "ayala_14", "category": "Nick Ayala | Lost Jobs", "text": "Understood, and thanks for the update. If you need help with another window or project down the road, you have my number. I appreciate the opportunity.", "builtin": true}, {"key": "ayala_15", "category": "Nick Ayala | Angi Leads", "text": "Hey {{Customer}}, Jeremy with Dynamic Tintz. I saw your request through Angi. What are you mainly trying to improve with the glass: heat, glare, privacy, or appearance? I want to recommend the right film for your situation.", "builtin": true}, {"key": "ayala_16", "category": "Nick Ayala | Angi Leads", "text": "Hey {{Customer}}, if you send me the service address, approximate window dimensions, and a couple of photos, I can put together a quote based on your actual project and explain what I recommend.", "builtin": true}, {"key": "ayala_17", "category": "Nick Ayala | Value Building", "text": "If heat and glare are the main issues, ceramic is often a great direction because it can help reduce solar heat while preserving natural light. The best shade depends on your glass and what you want the room to feel like.", "builtin": true}, {"key": "ayala_18", "category": "Nick Ayala | Value Building", "text": "Frost is about privacy without giving up that beautiful soft natural light. It works especially well for bathrooms, entryways, and spaces where you want the light but not the view through the glass.", "builtin": true}, {"key": "ayala_19", "category": "Nick Ayala | Value Building", "text": "Decorative film starts with the finished look you want. Whether it is a reeded-glass effect, a pattern, or more privacy, I would rather choose the film around your design goal than push a one-size-fits-all option.", "builtin": true}, {"key": "ayala_20", "category": "Nick Ayala | Value Building", "text": "One thing about working with us is that you are speaking directly with the people responsible for the job. We keep the process straightforward, explain the options, and are here if you have questions after the installation.", "builtin": true}]);
defaultShortcuts.push(...[{"key":"menu_tint_1to3","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. For just 1 to 3 windows, I can keep this pretty straightforward. Our local installation minimum starts at $250 ($350 for farther service areas), and ceramic film is generally $12 per square foot on smaller projects.\n\nWe specialize in glass, so you're talking directly to the people doing the work, not a sales department. If you've got a couple pictures of those windows, send them over. Are you mainly trying to beat the heat, cut glare, or get more privacy? That'll help me point you in the right direction.","builtin":true},{"key":"menu_tint_4to6","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. With 4 to 6 windows, you're right in the range where I'd want to look at the actual glass before giving you a flat number. Our ceramic pricing starts at $12 per square foot installed, and the rate can improve as the total coverage goes up.\n\nSome homes with six smaller windows cost less than homes with three huge panes. That's why I don't throw out a made-up per-window price. If you have a few photos, send them my way. Are these all in one room, or spread throughout the house? You might land in a better pricing tier than you expect.","builtin":true},{"key":"menu_tint_7to10","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. For 7 to 10 windows, we may already be into our volume pricing instead of the small-job rate. Ceramic starts at $12 per square foot installed, but our price per square foot steps down as the total film coverage increases.\n\nA lot of homeowners are surprised how much difference it makes to do the problem areas together. If you've got photos, send them over and tell me what's bothering you most: heat, glare, fading, or privacy. I'll help you figure out which windows are actually worth treating, then give you a clear number.","builtin":true},{"key":"menu_tint_11to15","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. With 11 to 15 windows, I wouldn't automatically price every pane at our small-job rate. Ceramic starts at $12 per square foot, but larger coverage qualifies for lower per-square-foot tiers. That's where the overall job can become a better value.\n\nFor perspective, many smaller residential ceramic projects fall somewhere around $600 to $1,200, but the window sizes make the difference. Send me a few pictures if you have them. Are you looking to tint the whole home or mainly the rooms taking the worst afternoon sun? I can help you see where your project falls.","builtin":true},{"key":"menu_tint_16plus","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. Once we're talking 16 or more windows, I look at this as a larger project, not a bunch of separate small jobs. Our ceramic pricing starts at $12 per square foot on smaller areas, with better rates as the total coverage increases.\n\nThat's one of the advantages of letting us price the project together. You may be in a much better tier than you think. If you can send a few pictures and tell me whether we're treating the whole house or certain sides, I'll work out the most sensible way to do it. We handle the installation ourselves and keep the process personal.","builtin":true},{"key":"menu_tint_wholehome","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy here, owner of Dynamic Tintz. If you're considering a whole-home installation, there's a good chance the price per square foot will be lower than our standard $12 small-project ceramic rate. We price larger jobs based on the total coverage, not by stacking a small-job charge on every window.\n\nI'd rather get the right film on the right glass than sell you something you don't need. A few pictures are plenty to start. Are you after heat reduction throughout the house, or are a few rooms the real trouble spots? I'll show you the options and where the larger-project pricing kicks in.","builtin":true},{"key":"menu_tint_budget","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. Just so you're not guessing at the cost, our ceramic tint starts at $12 per square foot installed for smaller areas, and we have lower per-square-foot rates as projects get larger. A 50 to 100 square foot project works out to roughly $550 to $1,000 before tax at our current volume tiers.\n\nWindow count alone doesn't tell the whole story, because glass sizes vary a lot. If you've got a few photos, send them over. I'll tell you where your project lands on that scale, and whether doing several rooms together gives you a better rate. We also look after our veterans and law enforcement.","builtin":true},{"key":"menu_tint_mix","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. If you're doing a mix of ceramic tint and privacy film, we can handle that in the same visit. Ceramic is great when the goal is solar heat and glare control; frost is for privacy while keeping soft natural light.\n\nWe price ceramic by square footage, starting at $12 per square foot on smaller areas, with lower rates for larger coverage. Frost and decorative films are quoted based on the material and glass. If you have photos of the different windows, send them over. Which ones need heat control and which ones need privacy? I'll put the right combination together without guessing.","builtin":true},{"key":"menu_tint_vet","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. We're a veteran-owned business and we genuinely appreciate our veterans and law enforcement. If that applies to you, let me know when we're putting your quote together.\n\nFor ceramic film, smaller projects start at $12 per square foot installed, with better per-square-foot pricing as the job gets larger. Our local minimum is $250. If you've got a few pictures of the windows, send them over and tell me what you're trying to fix. I'd love to see where your project lands and make sure you're getting the right film.","builtin":true},{"key":"menu_tint_commercial","category":"Service Menu | Window Tinting","text":"Hey {{Customer}}, Jeremy with Dynamic Tintz. For larger residential or commercial glass projects, we don't just multiply a small-job price by every window. Ceramic starts at $12 per square foot for smaller installs, and our rate steps down as the total coverage grows. Specialty and privacy films depend on the material.\n\nWe've worked directly with businesses across DFW, and you'll deal with the same people from the quote through installation. If you have pictures of the glass, send them over. Is the main goal heat and glare, privacy, or the appearance of the space? I'll help narrow down the film and see what larger-project pricing applies.","builtin":true},{"key":"menu_clean_1to5_ext","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. For 1–5 standard windows, exterior-only cleaning is just $79 on the first visit. We also offer 10% off qualifying recurring cleanings. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_1to5_both","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. For 1–5 standard windows, inside-and-out cleaning is just $109 on the first visit. We also offer 10% off qualifying recurring cleanings. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_6to10_ext","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. For 6–10 standard windows, exterior-only cleaning is just $99 on the first visit. We also offer 10% off qualifying recurring cleanings. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_6to10_both","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. For 6–10 standard windows, inside-and-out cleaning is just $149 on the first visit. We also offer 10% off qualifying recurring cleanings. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_11to15_ext","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. For 11–15 standard windows, exterior-only cleaning is just $139 on the first visit. We also offer 10% off qualifying recurring cleanings. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_11to15_both","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. For 11–15 standard windows, inside-and-out cleaning is just $179 on the first visit. We also offer 10% off qualifying recurring cleanings. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_16plus","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. Our first-visit menu is:\n\nEXTERIOR ONLY\n1–5: $79 | 6–10: $99 | 11–15: $139\n16–20: $179 | 21–25: $219 | 26–30: $259\n\nINSIDE + OUTSIDE\n1–5: $109 | 6–10: $149 | 11–15: $179\n16–20: $229 | 21–25: $279 | 26–30: $329\n\n31+ windows: custom quote. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_menu_all","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. Our first-visit menu is:\n\nEXTERIOR ONLY\n1–5: $79 | 6–10: $99 | 11–15: $139\n16–20: $179 | 21–25: $219 | 26–30: $259\n\nINSIDE + OUTSIDE\n1–5: $109 | 6–10: $149 | 11–15: $179\n16–20: $229 | 21–25: $279 | 26–30: $329\n\n31+ windows: custom quote. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_route","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. Already keeping up with your windows? We offer 10% off our standard residential cleaning packages for qualifying recurring visits. Exterior starts at $79 first visit, and inside + outside starts at $109. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_addons","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. Our standard cleaning covers ordinary dirt and buildup. Optional screens, tracks, hard-water treatment, and bonded-debris removal can be quoted separately. We will always confirm the price before doing extra detailing, and we will only use tools appropriate for your glass. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_big_ask","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. Our first-visit menu is:\n\nEXTERIOR ONLY\n1–5: $79 | 6–10: $99 | 11–15: $139\n16–20: $179 | 21–25: $219 | 26–30: $259\n\nINSIDE + OUTSIDE\n1–5: $109 | 6–10: $149 | 11–15: $179\n16–20: $229 | 21–25: $279 | 26–30: $329\n\n31+ windows: custom quote. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_vet","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. Exterior cleaning starts at $79 for up to 5 standard windows, or $99 for 6–10. Inside + outside starts at $109 for up to 5, or $149 for 6–10. We appreciate fellow veterans and law enforcement. These rates cover standard, easily accessible glass with normal buildup. Screens, detailed tracks, heavy debris and difficult access are additional only with your approval. Send your window count and whether you want outside only or both sides, and I'll confirm your price right here. No phone call needed.","builtin":true},{"key":"menu_clean_hook_fast","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local, veteran-owned family business serving DFW. Justin and I handle the work ourselves. Our most popular quick-start offers are $99 exterior only or $149 inside + outside for 6–10 standard, accessible windows. Smaller jobs start at $79 exterior or $109 for both sides. Tell me your window count and preferred service and I can price it here by text. Want me to check our next opening?","builtin":true},{"key":"menu_clean_hook_short","category":"Service Menu | Window Cleaning","text":"Hey! This is Jeremy with Dynamic Tintz. We're a local veteran-owned family business. Exterior window cleaning starts at $79 for up to 5 standard windows, or $99 for 6–10. Inside + outside starts at $109 for up to 5, or $149 for 6–10. Standard accessible glass only; specialty detailing is extra with approval. How many windows do you have, and would you like both sides or exterior only? I can get you a price right here!","builtin":true}]);
defaultShortcuts.push(...[{"key":"angi_missed_call","category":"Angi Follow-Ups","text":"Hi {{Customer}}, this is Jeremy with Dynamic Tintz. I tried reaching you about the window service request you submitted through Angi, but we weren't able to connect. If you're still looking to get the project taken care of, feel free to call or text me back at 469-840-4008. I'd be happy to go over the details with you.","builtin":true},{"key":"angi_disconnected","category":"Angi Follow-Ups","text":"Hi {{Customer}}, Jeremy with Dynamic Tintz here. We weren't able to connect when I called earlier, so I figured I'd send a quick text. Your window service request came through Angi, and I wanted to see how we could help. If you're still interested, you can call or text me back at 469-840-4008 whenever it's convenient.","builtin":true},{"key":"angi_no_answer","category":"Angi Follow-Ups","text":"Hey {{Customer}}, this is Jeremy, owner of Dynamic Tintz. I'm following up on your Angi request for window services. I gave you a call and wanted to make sure you had a direct way to reach me. If you've got a couple photos of the windows, feel free to send them over, or we can talk through what you're looking to have done. You can reach me at 469-840-4008.","builtin":true},{"key":"angi_last_check","category":"Angi Follow-Ups","text":"Hi {{Customer}}, Jeremy with Dynamic Tintz checking in one more time about your Angi request. If the timing isn't right or you've already found someone, no worries at all. If you're still considering the project, just reply here or give me a call at 469-840-4008 and I'll be glad to help.","builtin":true},{"key":"angi_wrong_number","category":"Angi Follow-Ups","text":"Hi, this is Jeremy with Dynamic Tintz. I received a window service inquiry through Angi associated with this number. If you were the person who requested help, feel free to call or text me at 469-840-4008. If this reached you in error, I apologize for the interruption and won't contact you again.","builtin":true}]);
let shortcutData=[];
let savedShortcutData=[];
try{
  savedShortcutData=JSON.parse(localStorage.getItem('dt.cloud.shortcuts')||'null')||[];
}catch(error){
  console.warn('Shortcut storage was reset because it contained invalid data.',error);
  localStorage.removeItem('dt.cloud.shortcuts');
}
let shortcutVersion=localStorage.getItem('dt.cloud.shortcuts.version');
if(shortcutVersion!==SHORTCUT_LIBRARY_VERSION){
  let custom=savedShortcutData.filter(s=>!s.builtin&&!defaultShortcuts.some(d=>d.key===s.key));
  shortcutData=[...defaultShortcuts,...custom.map(s=>({...s,category:s.category||'Custom',builtin:false}))];
  localStorage.setItem('dt.cloud.shortcuts',JSON.stringify(shortcutData));
  localStorage.setItem('dt.cloud.shortcuts.version',SHORTCUT_LIBRARY_VERSION);
}else{
  shortcutData=savedShortcutData.length?savedShortcutData:defaultShortcuts;
}

function money(n){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0)}
// Shop minimum policy: 0 < measured glass <= 22 sq ft; <=35 miles is $250, >35 miles is $350.
// Square catalog references are applied by create-square-minimum-draft, not as additional fees.
const SHOP_MINIMUM_SQFT=22,SHOP_MINIMUM_MILE_CUTOFF=35;
function shopMinimumFor(sqft,miles){
  const area=Number(sqft),distance=Number(miles);
  if(!(area>0&&area<=SHOP_MINIMUM_SQFT))return null;
  const outside=Number.isFinite(distance)&&distance>SHOP_MINIMUM_MILE_CUTOFF;
  return {price:outside?350:250,outside, squareItem:outside?'Shop Minimum 50+':'Shop Minimum',
    label:outside?'$350 Shop Minimum · Over 35 miles':'$250 Shop Minimum · Within 35 miles'};
}
function quoteHasDuplicateMinimumAddon(addons){return (Array.isArray(addons)?addons:[]).some(x=>['shop-min','shop-min-50'].includes(x?.key)||/^Shop Minimum(?: 50\+)?$/i.test(String(x?.squareName||'')))}
function qPrice(matrix,s,miles){const minimum=shopMinimumFor(s,miles);if(minimum)return {price:minimum.price,label:minimum.label,minimum:true};let b=matrix.find(x=>s>=x[0]&&s<=x[1])||matrix[0];return{price:b[2]*s,label:money(b[2])+' per sq ft'}}
const annaMileageByCity={
  'anna':0,'melissa':8,'mckinney':15,'princeton':18,'van alstyne':14,'sherman':30,'denison':38,
  'frisco':25,'prosper':18,'celina':17,'plano':30,'allen':22,'lucas':25,'parker':27,'fairview':18,
  'wylie':31,'murphy':31,'richardson':38,'garland':40,'dallas':50,'carrollton':40,'the colony':32,
  'lewisville':39,'denton':42,'little elm':30,'aubrey':32,'pilot point':28,'gunter':20,'howe':24,
  'whitewright':30,'bonham':38,'greenville':45,'farmersville':28,'royse city':46,'rockwall':48,
  'forney':58,'mesquite':58,'fort worth':65,'arlington':68,'irving':55,'grapevine':50,'southlake':48,
  'keller':55,'flower mound':45,'coppell':48,'addison':42,'farmers branch':45,'highland park':47,
  'university park':46,'rowlett':45,'sachse':38,'lavon':37,'nevada':35,'blue ridge':22,'leonard':28,
  'trenton':26,'bells':32,'pottsboro':42,'gainesville':50,'sanger':47,'argyle':48,'krum':49,
  'justin':55,'roanoke':54,'haslet':61,'northlake':51,'trophy club':52,'colleyville':54,
  'bedford':58,'euless':58,'hurst':60,'grand prairie':62,'sunnyvale':53,'heath':52,'fate':46,
  'caddo mills':42,'commerce':48,'terrell':63,'crandall':64,'seagoville':64,'red oak':72,
  'waxahachie':82,'mansfield':78
};
function normalizeMileageLocation(value){
  return String(value||'')
    .toLowerCase()
    .replace(/[.,#]/g,' ')
    .replace(/\btexas\b/g,'tx')
    .replace(/\s+/g,' ')
    .trim();
}
function quoteMileageFromLocation(value){
  let text=normalizeMileageLocation(value);
  if(!text)return null;

  // Prefer the longest city name so "flower mound" wins over partial matches.
  let cities=Object.keys(annaMileageByCity).sort((a,b)=>b.length-a.length);
  for(let city of cities){
    let normalizedCity=normalizeMileageLocation(city);
    if(text===normalizedCity||text.includes(` ${normalizedCity} `)||text.startsWith(`${normalizedCity} `)||text.endsWith(` ${normalizedCity}`)){
      return annaMileageByCity[city];
    }
  }
  return null;
}
function setMileageAutoStatus(text=''){
  let el=$('qMilesAutoStatus');
  if(el)el.textContent=text;
}
function autoFillQuoteMiles(location,force=false){
  if(quoteMilesManual&&!force)return false;
  let miles=quoteMileageFromLocation(location);
  if(miles==null){
    setMileageAutoStatus(location?'City not recognized — enter miles manually':'');
    return false;
  }
  $('qMiles').value=String(miles);
  quoteMilesManual=false;
  setMileageAutoStatus(`Auto estimate from service location: ${miles} mi`);
  calculateQuote();
  scheduleQuoteAutosave();
  return true;
}
let quoteMileageTimer=null;
function scheduleQuoteMileageAutofill(){
  clearTimeout(quoteMileageTimer);
  quoteMileageTimer=setTimeout(()=>autoFillQuoteMiles($('qAddress')?.value||''),350);
}
function openNewServiceQuote(){
  const modal=$('newServiceQuoteModal');
  if(!modal)return;
  modal.classList.add('show');
  modal.setAttribute('aria-hidden','false');
}
function closeNewServiceQuote(){
  const modal=$('newServiceQuoteModal');
  if(!modal)return;
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden','true');
}
function startNewTintQuote(){
  closeNewServiceQuote();
  clearQuoteForm(false);
  editingLeadId=null;
  quoteMilesManual=false;
  if($('qLead'))$('qLead').value='Organic';
  if($('qStatus'))$('qStatus').value='Estimate Requested';
  show('quotes');
  if($('careBuilderPanel'))$('careBuilderPanel').open=false;
  $('quoteBuilderPanel')?.setAttribute('open','');
  setTimeout(()=>$('qFirst')?.focus(),80);
}
function startNewCleaningQuote(){
  closeNewServiceQuote();
  show('quotes');
  if($('quoteBuilderPanel'))$('quoteBuilderPanel').open=false;
  careReset();
  if($('careBuilderPanel'))$('careBuilderPanel').open=true;
  setTimeout(()=>$('careFirst')?.focus(),80);
}
function openNewLeadQuote(source='Angi'){
  clearQuoteForm(false);
  editingLeadId=null;
  quoteMilesManual=false;
  if($('qLead'))$('qLead').value=source;
  if($('qStatus'))$('qStatus').value='Estimate Requested';
  show('quotes');
  $('quoteBuilderPanel')?.setAttribute('open','');
  setTimeout(()=>$('qFirst')?.focus(),80);
  toast(`${source} lead ready for quote details.`);
}

function qSqft(){return activeWindowRows().reduce((s,r)=>s+(Number(r.w)*Number(r.h)*Number(r.qty||1))/144,0)}
function calculateQuote(){
  let s=qSqft(),m=Number($('qMiles').value)||0,c=qPrice(ceramicMatrix,s,m),o=qPrice(solarMatrix,s,m),list=12*s,save=Math.max(0,list-c.price),pct=list?Math.round(save/list*100):0;
  $('qSqft').textContent=s.toFixed(2);$('qCerPrice').textContent=money(c.price);$('qCerTier').textContent=c.label;
  $('qSolarPrice').textContent=money(o.price);$('qSolarTier').textContent=o.label;$('qListPrice').textContent=money(list);
  $('qTierPrice').textContent=money(c.price);$('qSavings').textContent=c.minimum?'Shop minimum pricing':money(save)+' ('+pct+'%)';
  if($('qSavingsTitle'))$('qSavingsTitle').textContent=c.minimum?'Price rule':'Customer Savings';
  $('qDeposit').textContent=money(c.price*1.0625/2);
  if($('mobileSqft'))$('mobileSqft').textContent=s.toFixed(2)+' sq ft';if($('mobilePrice'))$('mobilePrice').textContent=money(c.price);
  const badge=$('qShopMinimumNotice');if(badge){
    const minimum=shopMinimumFor(s,m),duplicate=minimum&&quoteHasDuplicateMinimumAddon(quoteAddons);
    badge.classList.toggle('hidden',!minimum);
    if(minimum)badge.innerHTML=`<strong>${minimum.outside?'$350 OUT-OF-AREA SHOP MINIMUM':'$250 LOCAL SHOP MINIMUM'}</strong><span>${s.toFixed(2)} sq ft · ${m.toFixed(1)} miles from 75409 · 22 sq ft or less. Square item: ${esc(minimum.squareItem)}.</span>${duplicate?'<em>Remove the Shop Minimum entry from Additional Services: the minimum is already in the base price.</em>':''}<small>Verify actual travel distance before saving or invoicing. Mileage auto-fill is an estimate.</small>`;
  }
  refreshAddonTotals();
}

const commonRoomAreas=[
  'Living Room',
  'Office',
  'Home Office',
  'Kitchen',
  'Dining Room',
  'Master Bedroom',
  'Primary Bedroom',
  'Master Bathroom',
  'Primary Bathroom',
  'Bedroom',
  'Upstairs Bedroom',
  'Downstairs Bedroom',
  'Guest Bedroom',
  'Kids Bedroom',
  'Nursery',
  'Bathroom',
  'Guest Bathroom',
  'Half Bath',
  'Powder Room',
  'Game Room',
  'Media Room',
  'Theater Room',
  'Family Room',
  'Great Room',
  'Den',
  'Study',
  'Library',
  'Breakfast Nook',
  'Breakfast Area',
  'Sunroom',
  'Bonus Room',
  'Loft',
  'Playroom',
  'Exercise Room',
  'Gym',
  'Laundry Room',
  'Mudroom',
  'Entry',
  'Entryway',
  'Foyer',
  'Hallway',
  'Stairway',
  'Stairwell',
  'Landing',
  'Front Door',
  'Back Door',
  'Patio Door',
  'Sliding Door',
  'French Doors',
  'Patio',
  'Enclosed Patio',
  'Pool Room',
  'Garage',
  'Garage Door',
  'Workshop',
  'Basement',
  'Attic',
  'Closet',
  'Walk-In Closet',
  'Pantry',
  'Storefront',
  'Lobby',
  'Reception',
  'Conference Room',
  'Break Room',
  'Waiting Room',
  'Exam Room',
  'Treatment Room',
  'Classroom',
  'Office Front',
  'Office Rear',
  'Front Elevation',
  'Rear Elevation',
  'Left Elevation',
  'Right Elevation',
  'North Side',
  'South Side',
  'East Side',
  'West Side'
];
function roomAreaOptions(){
  return commonRoomAreas.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
}

// Measurement input modes are display-only. Stored quote dimensions always remain inches.
const quoteDimensionModes=new Map();
function quoteDimensionParts(inches){
  const total=Math.max(0,Number(inches)||0),feet=Math.floor(total/12);
  return {feet,inches:Number((total-feet*12).toFixed(4))};
}
function quoteDimensionNumber(value){
  const n=Number(value);return Number.isFinite(n)&&n>=0?n:0;
}
function quoteDimensionInput(row,axis){
  const mode=quoteDimensionModes.get(row.id)||'in';
  if(mode==='in')return `<input data-mid="${row.id}" data-k="${axis}" inputmode="decimal" placeholder="${axis==='w'?'Width':'Height'} (in)" aria-label="${axis==='w'?'Width':'Height'} in inches" value="${row[axis]||''}">`;
  const parts=quoteDimensionParts(row[axis]);
  return `<div class="measure-feet-input"><input type="number" min="0" step="1" inputmode="numeric" data-dim-id="${row.id}" data-dim-axis="${axis}" data-dim-unit="ft" aria-label="${axis==='w'?'Width':'Height'} feet" placeholder="ft" value="${parts.feet||''}"><span>ft</span><input type="number" min="0" max="11.9999" step="any" inputmode="decimal" data-dim-id="${row.id}" data-dim-axis="${axis}" data-dim-unit="in" aria-label="${axis==='w'?'Width':'Height'} inches" placeholder="in" value="${parts.inches||''}"><span>in</span></div>`;
}
function renderMeasures(){
  let el=$('measureRows');
  if(!el)return;
  el.innerHTML='';
  measures.forEach((r,index)=>{
    let d=document.createElement('div');
    d.className='measure-row'+(windowIncluded(r)?'':' window-excluded');
    let area=(Number(r.w)*Number(r.h)*Number(r.qty||1)/144).toFixed(2);
    d.innerHTML=`<label class="measure-select" title="Include this window in the quote"><input type="checkbox" data-include="${r.id}" ${windowIncluded(r)?'checked':''} aria-label="Include window ${index+1}"></label><div class="measure-index">${index+1}</div>
      <div class="room-area-picker">
        <input class="area" data-mid="${r.id}" data-k="area" placeholder="Type room / area" value="${esc(r.area)}" autocomplete="off">
        <select class="room-area-select" data-roomselect="${r.id}" aria-label="Choose a common room or area">
          <option value="">Choose room…</option>
          ${roomAreaOptions()}
        </select>
        ${multiFilmEnabled?`<label class="window-film-label">Film for this window<select class="window-film-select" data-windowfilm="${r.id}">${multiFilmChoices()}</select></label>`:''}
      </div>
      <div class="measure-dimension-field"><div class="measure-dimension-switch"><button type="button" data-dim-toggle="${r.id}" aria-label="Toggle dimension units">${quoteDimensionModes.get(r.id)==='ft'?'Feet + inches':'Inches'} ▾</button></div>${quoteDimensionInput(r,'w')}</div>
      <div class="measure-dimension-field">${quoteDimensionInput(r,'h')}</div>
      <input data-mid="${r.id}" data-k="qty" inputmode="numeric" placeholder="Qty" value="${r.qty||1}">
      <div class="measure-total">${area} sq ft</div>
      <button class="btn mini" data-duplicate="${r.id}" title="Duplicate window">⧉</button>
      <button class="btn danger mini" data-remove="${r.id}" title="Delete window">×</button>`;
    el.appendChild(d);
    if(multiFilmEnabled){let filmSelect=d.querySelector('[data-windowfilm]');if(filmSelect)filmSelect.value=r.film_product_id||''}
  });
  el.querySelectorAll('[data-dim-toggle]').forEach(button=>button.onclick=()=>{
    const id=Number(button.dataset.dimToggle);
    quoteDimensionModes.set(id,quoteDimensionModes.get(id)==='ft'?'in':'ft');
    renderMeasures();
    el.querySelector(`[data-mid="${id}"][data-k="w"], [data-dim-id="${id}"][data-dim-axis="w"]`)?.focus();
  });
  el.querySelectorAll('[data-dim-id]').forEach(input=>input.oninput=()=>{
    const id=Number(input.dataset.dimId),axis=input.dataset.dimAxis,row=measures.find(r=>r.id===id);
    if(!row)return;
    const container=input.closest('.measure-feet-input');
    const feet=quoteDimensionNumber(container?.querySelector('[data-dim-unit="ft"]')?.value);
    const inches=quoteDimensionNumber(container?.querySelector('[data-dim-unit="in"]')?.value);
    row[axis]=Number((feet*12+inches).toFixed(4));
    const total=input.closest('.measure-row')?.querySelector('.measure-total');
    if(total)total.textContent=((Number(row.w)*Number(row.h)*Number(row.qty||1))/144).toFixed(2)+' sq ft';
    calculateQuote();scheduleQuoteAutosave();
  });
  el.querySelectorAll('[data-include]').forEach(input=>input.onchange=()=>{let row=measures.find(r=>r.id===Number(input.dataset.include));if(row){row.included=input.checked;scopeRevisionPending=true;renderMeasures();scheduleQuoteAutosave()}});
  el.querySelectorAll('[data-windowfilm]').forEach(sel=>sel.onchange=()=>{
    let row=measures.find(r=>r.id===Number(sel.dataset.windowfilm)),product=inventoryProductCache.find(p=>p.id===sel.value);
    if(!row)return;row.film_product_id=product?.id||'';row.film_name=product?.name||'';row.film_mode='multi';scheduleQuoteAutosave();
  });
  el.querySelectorAll('input[data-mid]').forEach(i=>{
    i.oninput=()=>{
      let r=measures.find(x=>x.id===Number(i.dataset.mid));
      r[i.dataset.k]=i.dataset.k==='area'?i.value:Number(i.value)||0;
      calculateQuote();
      scheduleQuoteAutosave();
      let row=i.closest('.measure-row'),total=row?.querySelector('.measure-total');
      if(total)total.textContent=((Number(r.w)*Number(r.h)*Number(r.qty||1))/144).toFixed(2)+' sq ft'
    };
    i.onkeydown=e=>{
      if(e.key!=='Enter')return;
      e.preventDefault();
      let order=['area','w','h','qty'],position=order.indexOf(i.dataset.k);
      if(position<order.length-1){
        i.closest('.measure-row')?.querySelector(`[data-k="${order[position+1]}"]`)?.focus()
      }else{
        addMeasure(true)
      }
    }
  });
  el.querySelectorAll('[data-roomselect]').forEach(s=>{
    s.onchange=()=>{
      if(!s.value)return;
      let id=Number(s.dataset.roomselect),r=measures.find(x=>x.id===id);
      if(!r)return;
      r.area=s.value;
      let input=s.closest('.room-area-picker')?.querySelector('[data-k="area"]');
      if(input)input.value=s.value;
      s.value='';
      calculateQuote();
      setTimeout(()=>s.closest('.measure-row')?.querySelector('[data-k="w"]')?.focus(),20)
    }
  });
  el.querySelectorAll('[data-duplicate]').forEach(b=>b.onclick=()=>duplicateMeasure(Number(b.dataset.duplicate)));
  el.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
    if(!confirm('Permanently delete this measurement? To remove a window from the quote without losing its dimensions, uncheck it instead.'))return;
    measures=measures.filter(x=>x.id!==Number(b.dataset.remove));quoteMasterRows=measures;
    if(!measures.length)measures=[{id:nextMeasure++,area:'',w:0,h:0,qty:1}];
    renderMeasures()
  });
  selectionSummary();calculateQuote()
}
function addMeasure(focus=true,preset=null){let id=nextMeasure++,row=preset||{id,area:'',w:0,h:0,qty:1};row={...row,id};if(multiFilmEnabled){row.film_mode='multi';if(!row.film_product_id){let primary=resolveInventoryProduct(inventoryProductCache,{square_catalog_item_name:$('qSquareItem')?.value},{});row.film_product_id=primary?.id||'';row.film_name=primary?.name||''}}measures.push(row);quoteMasterRows=measures;renderMeasures();if(focus)setTimeout(()=>document.querySelector(`[data-mid="${id}"][data-k="${preset&&row.area?'w':'area'}"]`)?.focus(),40);scheduleQuoteAutosave()}
function duplicateMeasure(id){let source=measures.find(x=>x.id===id);if(!source)return;addMeasure(false,{...source});toast('Window duplicated')}
function duplicateLastMeasure(){let last=measures[measures.length-1];if(!last)return;duplicateMeasure(last.id)}
function clearQuoteForm(confirmFirst=true){
  clearTimeout(quoteAutosaveTimer);clearTimeout(quoteCloudAutosaveTimer);
  if(confirmFirst&&!confirm('Clear this quote and start another?'))return;
  if(!editingQuoteId)archiveCurrentQuoteDraft();
  quoteDimensionModes.clear();
  quoteAutosaveMuted=true;['qFirst','qLast','qEmail','qPhone','qAddress','qProject','qNotes'].forEach(id=>$(id).value='');$('qMiles').value='0';$('qType').value='Residential';if($('qSquareItem'))$('qSquareItem').value='25% Ceramic Tint Install';multiFilmEnabled=false;if($('qMultiFilm'))$('qMultiFilm').value='no';if($('qMultiFilmHint'))$('qMultiFilmHint').textContent='No changes to your normal single-film quote.';$('qStatus').value='New Lead';$('qLead').value='Angi';quoteAddons=[];renderQuoteAddons();measures=[{id:1,area:'',w:0,h:0,qty:1}];quoteMasterRows=measures;scopeRevisionPending=false;nextMeasure=2;editingQuoteId=null;editingCustomerId=null;editingLeadId=null;quoteMilesManual=false;setMileageAutoStatus('');renderMeasures();clearQuoteDraftLocal();quoteAutosaveMuted=false}
function currentQuoteText(){
 let s=qSqft(),m=Number($('qMiles').value)||0,c=qPrice(ceramicMatrix,s,m),o=qPrice(solarMatrix,s,m),list=12*s,save=Math.max(0,list-c.price),pct=list?Math.round(save/list*100):0;
 let pricing=c.minimum?`Shop Minimum (${s.toFixed(2)} sq ft, ${m.toFixed(1)} miles): ${money(c.price)}\nMinimum tier: ${m>35?'Over 35 miles':'Within 35 miles'}`:`Premium Ceramic normal price: ${money(list)}\nVolume-tier price: ${money(c.price)}\nCustomer savings: ${money(save)} (${pct}%)`;
 return `Dynamic Tintz Window Film Proposal\n\nCustomer: ${$('qFirst').value} ${$('qLast').value}\nProject: ${$('qProject').value||'Window Film Project'}\nAddress: ${$('qAddress').value}\nTotal glass: ${s.toFixed(2)} sq ft\n\n${pricing}\nSolar Control: ${money(o.price)}\n\n50% deposit due at invoicing; balance due upon completion.\nResidential Lifetime Warranty • 12 Year Commercial Warranty\nProudly Veteran Owned and Operated\nDynamic Tintz • 469-840-4008`;
}
async function ensureLeadForQuoteCustomer(customerId){
  let source=$('qLead')?.value||'Organic',
      leadPayload={
        customer_id:customerId,
        source,
        first_name:$('qFirst').value.trim(),
        last_name:$('qLast').value.trim(),
        phone:$('qPhone').value.trim(),
        email:$('qEmail').value.trim(),
        service_address:$('qAddress').value.trim(),
        service_requested:$('qProject').value.trim()||'Window Film Project',
        original_message:$('qNotes').value.trim(),
        status:'contacted',
        attempt_count:0,
        next_follow_up_at:new Date().toISOString(),
        updated_at:new Date().toISOString()
      };
  if(editingLeadId){
    let {error}=await sb.from('leads').update({
      customer_id:customerId,
      first_name:leadPayload.first_name,last_name:leadPayload.last_name,
      phone:leadPayload.phone,email:leadPayload.email,
      service_address:leadPayload.service_address,
      service_requested:leadPayload.service_requested,
      status:'contacted',updated_at:new Date().toISOString()
    }).eq('id',editingLeadId);
    if(error)console.warn('Existing lead link update:',error);
    return editingLeadId;
  }
  if(editingQuoteId)return null;
  let {data,error}=await sb.from('leads').insert(leadPayload).select('id').single();
  if(error){
    // Compatibility fallback for older leads schemas with fewer optional fields.
    let fallback={
      source,first_name:leadPayload.first_name,last_name:leadPayload.last_name,
      phone:leadPayload.phone,email:leadPayload.email,
      service_address:leadPayload.service_address,service_requested:leadPayload.service_requested,
      original_message:leadPayload.original_message,status:'contacted',
      attempt_count:0,next_follow_up_at:new Date().toISOString()
    };
    let retry=await sb.from('leads').insert(fallback).select('id').single();
    if(retry.error){console.warn('Manual quote lead creation:',retry.error);return null}
    editingLeadId=retry.data?.id||null;
    return editingLeadId;
  }
  editingLeadId=data?.id||null;
  return editingLeadId;
}

let quoteSaveInProgress=false;
function quoteSaveNotice(message,kind='info'){
  let el=$('quoteSaveNotice');
  if(!el){el=document.createElement('div');el.id='quoteSaveNotice';el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.style.cssText='margin:12px 0;padding:12px 14px;border-radius:10px;font-weight:650;line-height:1.4;';let anchor=$('saveQuote');anchor?.parentElement?.appendChild(el)}
  if(el){el.textContent=message;el.style.display='block';el.style.background=kind==='error'?'#3a151a':kind==='success'?'#103d38':'#163139';el.style.color=kind==='error'?'#ffb6bd':kind==='success'?'#a7fff1':'#d5faff';el.style.border='1px solid '+(kind==='error'?'#a84955':kind==='success'?'#249a8e':'#42616a')}
  if(kind==='error')console.error('Quote save:',message);
  toast(message);
}
async function saveCloudQuote(){
  if(quoteSaveInProgress)return;
  quoteSaveInProgress=true;
  clearTimeout(quoteCloudAutosaveTimer);
  const saveButtons=[$('saveQuote'),$('mobileSaveQuote'),$('quoteSaveDockButton')].filter(Boolean);
  const saveLabels=saveButtons.map(b=>b.textContent);
  saveButtons.forEach(b=>{b.disabled=true;b.textContent='Saving…'});
  quoteSaveNotice('Saving quote to cloud…');
  try{
    if(multiFilmEnabled){if(!inventoryProductCache.length)await inventoryProducts();let validation=quoteMultiFilmValidation(activeWindowRows());if(validation)throw new Error(validation)}
    if(shopMinimumFor(qSqft(),Number($('qMiles').value)||0)&&quoteHasDuplicateMinimumAddon(quoteAddons))throw new Error('Remove the Shop Minimum from Additional Services before saving. It is included in the base quote price.');
    let selectedFilmName=$('qSquareItem')?.value||'25% Ceramic Tint Install',selectedInventoryProduct=null;
    try{let products=await inventoryProducts();selectedInventoryProduct=resolveInventoryProduct(products,{square_catalog_item_name:selectedFilmName},{});if(selectedInventoryProduct)selectedFilmName=selectedInventoryProduct.name}catch(e){console.warn('Quote inventory product link:',e)}
    const now=new Date().toISOString();
    const customer={first_name:$('qFirst').value.trim(),last_name:$('qLast').value.trim(),email:$('qEmail').value.trim(),phone:$('qPhone').value.trim(),service_address:$('qAddress').value.trim(),lead_source:$('qLead').value.trim(),notes:$('qNotes').value.trim(),updated_at:now};
    if(!customer.first_name&&!customer.last_name)throw new Error('Enter a customer name before saving.');
    if(!customer.service_address)throw new Error('Enter a service address before saving.');
    let customerId=editingCustomerId;
    if(customerId){let{error}=await sb.from('customers').update(customer).eq('id',customerId);if(error)throw error}
    else{let{data,error}=await sb.from('customers').insert(customer).select('id').single();if(error)throw error;customerId=data.id;editingCustomerId=customerId}
    await savePropertyWindows(customerId);
    // Lead creation is secondary to saving the quote; don't let it silently abort the save.
    try{await ensureLeadForQuoteCustomer(customerId)}catch(e){console.warn('Quote lead link:',e)}
    let s=qSqft(),c=qPrice(ceramicMatrix,s,Number($('qMiles').value)||0),o=qPrice(solarMatrix,s,Number($('qMiles').value)||0),list=12*s;
    const payload={customer_id:customerId,project_name:$('qProject').value.trim(),project_type:$('qType').value,square_catalog_item_name:selectedFilmName,inventory_product_id:selectedInventoryProduct?.id||null,status:$('qStatus').value,service_address:customer.service_address,miles:Number($('qMiles').value)||0,total_sqft:s,ceramic_list_price:list,ceramic_price:c.price,ceramic_savings:Math.max(0,list-c.price),solar_price:o.price,tax_rate:6.25,notes:customer.notes,additional_services:quoteAddons,additional_services_total:addonTotal(),measurements:activeWindowRows(),updated_at:now};
    const existingId=editingQuoteId;
    const result=existingId
      ?await sb.from('quotes').update(payload).eq('id',existingId).select('id,updated_at').single()
      :await sb.from('quotes').insert(payload).select('id,updated_at').single();
    if(result.error)throw result.error;
    const savedQuoteId=result.data?.id;
    if(!savedQuoteId)throw new Error('Cloud did not confirm a saved quote ID.');
    editingQuoteId=savedQuoteId;
    scopeRevisionPending=false;
    // A confirmed write is success even if the subsequent list reload fails.
    clearQuoteDraftLocal();
    quoteSaveNotice('Quote saved to cloud successfully. Refreshing recent quotes…','success');
    if($('quoteSearch'))$('quoteSearch').value='';
    if($('quoteStatusFilter'))$('quoteStatusFilter').value='';
    quoteVisibleLimit=5;
    try{
      await loadQuotes({strict:true});
      if(!(window._cloudQuotes||[]).some(q=>q.id===savedQuoteId))throw new Error('Saved quote not returned by the Quotes list.');
      quoteSaveNotice('Quote saved to cloud successfully and added to Recent Quotes.','success');
    }catch(refreshError){
      console.warn('Quote saved; list refresh issue:',refreshError);
      quoteSaveNotice('Quote saved to cloud, but the Quotes list could not refresh: '+(refreshError.message||String(refreshError)),'error');
    }
    updateQuoteAutosaveIndicator('Saved to cloud','cloud');
    scrollToCurrentQuoteTop();
  }catch(e){
    saveQuoteDraftLocal();
    quoteSaveNotice('Quote could not be saved: '+(e?.message||String(e))+'. Your measurements are still retained locally.','error');
  }finally{
    quoteSaveInProgress=false;
    saveButtons.forEach((b,i)=>{b.disabled=false;b.textContent=saveLabels[i]});
  }
}
async function loadQuotes(options={}){
  let{data,error}=await sb.from('quotes').select('*,customer:customers(first_name,last_name,email,phone,service_address,lead_source),jobs:jobs!jobs_quote_id_fkey(id,title,scheduled_start,scheduled_end,status,assigned_to)').order('created_at',{ascending:false});
  if(error){if(options.strict)throw error;toast('Unable to load quotes: '+error.message);return}
  // Show the quotes immediately after the read. Existing Square-draft lifecycle
  // reconciliation must not hold the Quotes page blank while it makes writes.
  window._cloudQuotes=data||[];
  for(let q of window._cloudQuotes)if(squareDraftSyncedQuoteIds.has(q.id)&&q.square_invoice_id&&quoteCanAdvanceToSent(q.status))q.status='Quote Sent';
  renderQuoteResults();
  await syncSquareDraftQuotes(data||[]);
  // Keep the original Quote Sent behavior; refresh only if reconciliation
  // changed a visible status. No invoice or customer pricing is modified here.
  let statusUpdated=false;
  for(let q of (data||[])){
    if(squareDraftSyncedQuoteIds.has(q.id)&&q.square_invoice_id&&quoteCanAdvanceToSent(q.status)&&q.status!=='Quote Sent'){
      q.status='Quote Sent';
      statusUpdated=true;
    }
  }
  if(statusUpdated&&$('quotes')?.classList.contains('active'))renderQuoteResults();
  try{await loadCleaningApprovals()}catch(e){console.warn('Cleaning approvals refresh:',e)}
}

async function syncCustomerLifecycle(customerId,status){
  if(!customerId)return {ok:true,count:0};
  let now=new Date().toISOString(),payload={status,next_follow_up_at:null,updated_at:now};
  let{data,error}=await sb.from('leads').update(payload).eq('customer_id',customerId).select('id');
  if(error){console.warn('Lead lifecycle sync:',error);return {ok:false,error}}
  return {ok:true,count:(data||[]).length};
}
async function syncQuoteLifecycle(quoteId,quoteStatus,leadStatus){
  if(!quoteId)return {ok:false};
  let{data:q,error}=await sb.from('quotes').select('id,customer_id,status').eq('id',quoteId).single();
  if(error){console.warn('Quote lifecycle lookup:',error);return {ok:false,error}}
  if(quoteStatus&&q.status!==quoteStatus){
    let r=await sb.from('quotes').update({status:quoteStatus,updated_at:new Date().toISOString()}).eq('id',quoteId);
    if(r.error){console.warn('Quote lifecycle sync:',r.error);return {ok:false,error:r.error}}
  }
  if(leadStatus&&q.customer_id)await syncCustomerLifecycle(q.customer_id,leadStatus);
  return {ok:true,customer_id:q.customer_id};
}
// Dynamic Tintz OS workflow: creating a Square draft IS the Quote Sent milestone.
// It is not a Square publication/sending check, and customer approval remains manual.
function squareInvoiceIsSent(status){
  return ['UNPAID','PARTIALLY_PAID','PAID','PUBLISHED','SENT','PAYMENT_PENDING'].includes(String(status||'').trim().toUpperCase());
}
function quoteCanAdvanceToSent(status){
  return ['New Lead','Estimate Requested','Follow-Up Needed','Quote Sent'].includes(String(status||''));
}
function leadCanAdvanceToSent(status){
  return !['approved','deposit_paid','scheduled','completed','lost','bad_lead','do_not_contact'].includes(String(status||'').toLowerCase());
}
// Called only after a successful Square draft creation, or when a quote already has a Square invoice linked.
async function markQuoteAndLeadSent(quoteId,{draftCreated=false,knownInvoiceId=null}={}){
  let {data:q,error}=await sb.from('quotes').select('id,customer_id,status,square_invoice_id').eq('id',quoteId).single();
  if(error)throw error;
  if(!draftCreated&&!q.square_invoice_id&&!knownInvoiceId)throw new Error('No Square invoice is linked to this quote.');
  // Preserve explicit owner choices such as Approved, Deposit Paid, Scheduled, or Completed.
  if(!quoteCanAdvanceToSent(q.status))return {ok:true,skipped:true,reason:'Quote has progressed past Quote Sent'};
  const now=new Date().toISOString();
  if(q.status!=='Quote Sent'){
    let r=await sb.from('quotes').update({status:'Quote Sent',updated_at:now}).eq('id',quoteId).eq('status',q.status);
    if(r.error)throw r.error;
  }
  if(q.customer_id){
    let {data:customerLeads,error:leadError}=await sb.from('leads').select('id,status').eq('customer_id',q.customer_id);
    if(leadError)throw leadError;
    for(let lead of (customerLeads||[])){
      if(!leadCanAdvanceToSent(lead.status)||lead.status==='quote_sent')continue;
      // Only update the status read from the database; never overwrite a simultaneous approval.
      let r=await sb.from('leads').update({status:'quote_sent',next_follow_up_at:null,updated_at:now}).eq('id',lead.id).eq('status',lead.status);
      if(r.error)throw r.error;
    }
  }
  return {ok:true};
}
// Reconcile pre-existing Square drafts, including Leon's, without creating another invoice.
let squareDraftSyncedQuoteIds=new Set();
async function syncSquareDraftQuotes(rows){
  const pending=(rows||[]).filter(q=>q.square_invoice_id&&quoteCanAdvanceToSent(q.status)&&!squareDraftSyncedQuoteIds.has(q.id));
  for(let q of pending){
    try{await markQuoteAndLeadSent(q.id);squareDraftSyncedQuoteIds.add(q.id)}
    catch(e){console.warn('Square draft lifecycle sync failed:',q.id,e)}
  }
}

async function lifecycleAfterSchedule(quoteId,status){
  if(status==='Completed')return syncQuoteLifecycle(quoteId,'Completed','completed');
  if(status==='Canceled')return syncQuoteLifecycle(quoteId,'Approved','approved');
  return syncQuoteLifecycle(quoteId,'Scheduled','scheduled');
}
async function createSquareDraft(quoteId,button){
  let quote=(window._cloudQuotes||[]).find(q=>q.id===quoteId);
  if(!quote)return toast('Quote not found.');
  if(quote.square_invoice_id)return toast(`Square draft ${quote.square_invoice_number||'already exists'}.`);
  if(/Cleaning$/.test(quote.project_type||''))return createSquareCleaningDraft(quoteId,button);
  let actual=Number(quote.total_sqft)||0,billed=Math.ceil(actual);
  if(!billed)return toast('Add window measurements before creating the Square draft.');
  let item=quote.square_catalog_item_name||'25% Ceramic Tint Install';
  const minimum=shopMinimumFor(actual,Number(quote.miles)||0);
  if(minimum){
    if(quoteHasDuplicateMinimumAddon(quote.additional_services))return alert('This quote also contains a Shop Minimum fee in Additional Services. Open the quote and remove that fee before invoicing to avoid double billing.');
    if(Math.abs(Number(quote.ceramic_price||0)-minimum.price)>.009)return alert(`This saved quote uses old pricing (${money(quote.ceramic_price)}). Open the quote and Save to Cloud so the ${money(minimum.price)} Shop Minimum is saved before generating a Square draft.`);
    if(!confirm(`Confirm the actual distance from 75409 is ${Number(quote.miles||0).toFixed(1)} miles.\n\n${actual.toFixed(2)} sq ft is within the 22 sq ft shop minimum threshold.\nSquare catalog: ${minimum.squareItem}\nQuote price: ${money(minimum.price)} (before tax and other valid services).\n\nProceed with this distance and minimum tier?`))return;
  }
  if(!confirm(`Create a Square draft?\n\n${minimum?minimum.squareItem:item}\n${actual.toFixed(2)} measured sq ft${minimum?' · '+minimum.label:' → '+billed+' billed sq ft'}\n\nThe quote and linked lead will be marked Quote Sent in Dynamic Tintz OS. Square will still create a draft.`))return;
  let original=button?.textContent||'Create Square Draft';
  if(button){button.disabled=true;button.textContent='Creating…'}
  try{
    const {data:{session:activeSession},error:sessionError}=await sb.auth.getSession();
    if(sessionError)throw sessionError;
    if(!activeSession?.access_token)throw new Error('Your login session has expired. Sign out and sign back in.');
    let{data,error}=await sb.functions.invoke(minimum?'create-square-minimum-draft':'create-square-draft',{
      body:{quoteId},
      headers:{Authorization:`Bearer ${activeSession.access_token}`}
    });
    if(error){
      let message=error.message||'Square draft request failed.';
      try{
        let details=await error.context?.json();
        message=details?.message||details?.error||message;
      }catch{}
      throw new Error(message);
    }
    if(!data||data.status!=='success')throw new Error(data?.message||'Square did not create the draft.');
    if(minimum&&!data.attachmentsVerified)throw new Error('Square draft was created without confirmed service documents. Do not publish; use Sync Service Docs after refreshing.');
    // A successful Square draft is the Quote Sent action in Dynamic Tintz OS.
    await markQuoteAndLeadSent(quoteId,{draftCreated:true});
    squareDraftSyncedQuoteIds.add(quoteId);
    toast(data.duplicate?'Square draft already exists. Quote Sent status updated.':minimum?`Square draft created • ${money(minimum.price)} ${minimum.squareItem} • Quote Sent`:`Square draft created • ${data.billedSqft} sq ft • ${data.catalogItemName} • Quote Sent`);
    await loadQuotes();
    if($('leads')?.classList.contains('active'))await loadLeads();
    await dashboard();
  }catch(error){
    console.error('createSquareDraft error',error);
    alert(error?.message||'Square draft could not be created.');
    // An invoice may have been created and linked before a PDF upload failed.
    // Refresh the quote list so Sync Service Docs appears without a duplicate create.
    try { await loadQuotes(); } catch(refreshError) { console.warn('Could not refresh linked Square draft',refreshError); }
  }finally{
    if(button&&document.body.contains(button)){
      button.disabled=false;
      button.textContent=original;
    }
  }
}

async function syncSquareMinimumDocuments(quoteId,button){
  const quote=(window._cloudQuotes||[]).find(q=>q.id===quoteId);
  if(!quote?.square_invoice_id)return toast('No linked Square invoice was found.');
  if(!shopMinimumFor(Number(quote.total_sqft)||0,Number(quote.miles)||0))return toast('This action is only for shop minimum invoices.');
  if(!confirm('Check and attach missing service documents on the EXISTING Square invoice? No new invoice will be created.\n\nNote: If an older draft already displays private Angi notes, remove them in Square before sending.'))return;
  const original=button?.textContent||'Sync Service Docs';
  if(button){button.disabled=true;button.textContent='Checking documents…'}
  try{
    const {data:{session:activeSession},error:authError}=await sb.auth.getSession();
    if(authError||!activeSession?.access_token)throw new Error('Your session has expired. Sign in again.');
    const {data,error}=await sb.functions.invoke('create-square-minimum-draft',{
      body:{quoteId},headers:{Authorization:`Bearer ${activeSession.access_token}`}
    });
    if(error){let message=error.message||'Could not verify documents.';try{let details=await error.context?.json();message=details?.message||details?.error||message}catch{}throw new Error(message)}
    if(data?.status!=='success'||!data.attachmentsVerified)throw new Error(data?.message||'Required service documents were not confirmed.');
    toast('Both service documents verified on the existing Square invoice. No duplicate invoice created.');
  }catch(e){alert(e?.message||'Could not sync the service documents.');}
  finally{if(button&&document.body.contains(button)){button.disabled=false;button.textContent=original}}
}

async function createSquareCleaningDraft(quoteId,button){
 let quote=(window._cloudQuotes||[]).find(q=>q.id===quoteId),lines=quote?.additional_services||[];
 if(!lines.length)return toast('Add cleaning services before creating a Square draft.');
 if(!confirm('Create a Square draft with '+lines.length+' window care line item(s)?\n\nThe quote and linked lead will be marked Quote Sent in Dynamic Tintz OS. Square will still create a draft.'))return;
 let original=button?.textContent||'Create Square Draft';
 if(button){button.disabled=true;button.textContent='Creating…'}
 try{
  let{data:{session:activeSession},error:authError}=await sb.auth.getSession();
  if(authError||!activeSession?.access_token)throw new Error('Sign in again before creating a Square draft.');
  let{data,error}=await sb.functions.invoke('create-square-cleaning-draft',{body:{quoteId},headers:{Authorization:'Bearer '+activeSession.access_token}});
  if(error){let msg=error.message;try{let details=await error.context?.json();msg=details?.error||details?.message||msg}catch{}throw new Error(msg)}
  if(data?.status!=='success')throw new Error(data?.error||'Square did not create the draft.');
  await markQuoteAndLeadSent(quoteId,{draftCreated:true});
  squareDraftSyncedQuoteIds.add(quoteId);
  toast(data.duplicate?'Square draft already exists. Quote Sent status updated.':'Square cleaning draft created • Quote Sent.');
  await loadQuotes();
  if($('leads')?.classList.contains('active'))await loadLeads();
  await dashboard();
 }catch(e){alert(e.message||'Could not create the Square draft.')}finally{if(button&&document.body.contains(button)){button.disabled=false;button.textContent=original}}
}


async function releaseSquareDraft(quoteId){
  let quote=(window._cloudQuotes||[]).find(q=>q.id===quoteId);
  if(!quote)return toast('Quote not found.');
  if(!quote.square_invoice_id&&!quote.square_order_id)return toast('This quote is not linked to a Square draft.');
  if(!confirm('Release the Square draft from this quote?\n\nThis only removes the Square linkage inside Dynamic Tintz OS. It does NOT delete anything in Square.'))return;
  let {error}=await sb.from('quotes').update({
    square_order_id:null,
    square_invoice_id:null,
    square_invoice_number:null,
    square_invoice_url:null,
    square_status:null,
    square_synced_at:null,
    square_catalog_variation_id:null,
    square_billed_sqft:null,
    square_unit_price_cents:null,
    square_draft_generation:Number(quote.square_draft_generation||0)+1,
    updated_at:new Date().toISOString()
  }).eq('id',quoteId);
  if(error)return toast(error.message);
  toast('Square draft released. You can create a new draft anytime.');
  await loadQuotes();
}


function quoteProjectIcon(type){
  let commercial=String(type||'').toLowerCase().startsWith('commercial');
  return commercial
    ? `<span class="quote-type-icon commercial" aria-label="Commercial"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V7l8-4v18M12 9h8v12M7 9h2M7 13h2M7 17h2M15 12h2M15 16h2M15 20h2M2 21h20"/></svg></span>`
    : `<span class="quote-type-icon residential" aria-label="Residential"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5M5.5 10.5V21h13V10.5M9 21v-6h6v6"/></svg></span>`;
}


// v7.19.0: customer-selectable cleaning packages, owner approval before Square delivery.
let cleaningOptionByQuote=new Map(),cleaningApprovalsLoading=false;
const cleaningOptionalNames={screens:'Window Screen Cleaning',tracks:'Window Track Detailing',combo:'Screen and Track Detail',hardwater:'Hard-Water Spot Treatment',repellent:'Exterior Glass Water-Repellent Finish'};
function cleaningInt(id){return Math.max(0,Math.floor(Number($(id)?.value)||0))}
function cleaningBaseLines(q){return (Array.isArray(q.additional_services)?q.additional_services:[]).filter(l=>l.kind==='package'||l.name==='Extended Service Area'||/^Additional Standard Window/.test(l.name))}
async function cleaningOptionCall(action,payload={}){
  const{data:{session:s},error:e}=await sb.auth.getSession();if(e||!s?.access_token)throw new Error('Sign in again to manage cleaning quotes.');
  const r=await sb.functions.invoke('cleaning-quote-options',{body:{action,...payload},headers:{Authorization:'Bearer '+s.access_token}});
  if(r.error){let message=r.error.message||'Request failed';try{const details=await r.error.context?.json();message=details?.error||details?.message||message}catch{}throw new Error(message)}
  if(r.data?.error)throw new Error(r.data.error);return r.data;
}
function openCleaningOffer(id){
  const q=(window._cloudQuotes||[]).find(x=>x.id===id);if(!q)return toast('Quote not found');
  const existing=cleaningOptionByQuote.get(id);
  if(existing?.status==='approved')return toast('This customer selection was already marked sent.');
  if(existing&&['processing','draft_ready','draft_error'].includes(existing.status)){
    $('quoteStatusFilter').value='awaiting_cleaning';renderQuoteResults();$('cleaningApprovalPanel')?.scrollIntoView({behavior:'smooth',block:'start'});return;
  }
  if(q.square_invoice_id||q.square_order_id)return toast('This quote already has a Square draft. Review or release it first.');
  const base=cleaningBaseLines(q);if(!base.length)return toast('Save a window cleaning package on this quote first.');
  $('cleaningOfferQuoteId').value=id;$('cleaningOfferEmail').value=q.customer?.email||'';
  $('cleaningOfferBase').innerHTML=base.map(l=>`<div class="summary-line"><span>${esc(l.name)} ${esc(l.variation||'')}</span><strong>${money(careLineTotal(l))}</strong></div>`).join('');
  for(const [key,name] of Object.entries(cleaningOptionalNames)){
    const line=(q.additional_services||[]).find(l=>l.name===name);
    const el=$('cleaningOffer'+key[0].toUpperCase()+key.slice(1));if(el)el.value=line?.qty||0;
  }
  $('cleaningOfferMessage').textContent='';$('cleaningOfferModal').classList.add('show');
}
async function sendCleaningOffer(){
 const btn=$('sendCleaningOffer'),id=$('cleaningOfferQuoteId').value,email=$('cleaningOfferEmail').value.trim();
 const options={};for(const key of Object.keys(cleaningOptionalNames))options[key]=cleaningInt('cleaningOffer'+key[0].toUpperCase()+key.slice(1));
 if(!email.includes('@'))return toast('Enter the customer email address.');
 if(options.combo&&(options.screens||options.tracks))return toast('Use combined screen/track sets OR individual screens/tracks.');
 if(!Object.values(options).some(Boolean))return toast('Offer at least one extra service.');
 btn.disabled=true;btn.textContent='Sending...';
 try{await cleaningOptionCall('send',{quote_id:id,email,options});$('cleaningOfferModal').classList.remove('show');toast('Cleaning options emailed. Customer can select their package.');await loadCleaningApprovals()}
 catch(e){$('cleaningOfferMessage').textContent=e.message||String(e);toast('Email not sent: '+(e.message||'Unknown error'))}
 finally{btn.disabled=false;btn.textContent='Email Both Options to Customer'}
}
function cleaningStatusLabel(row){return row.status==='draft_ready'?'Square draft ready for approval':row.status==='draft_error'?'Square draft needs attention':row.status==='processing'?'Processing customer selection':row.status}
async function loadCleaningApprovals(){
 if(profile?.role!=='owner'||cleaningApprovalsLoading)return;cleaningApprovalsLoading=true;
 try{
  const{data,error}=await sb.from('cleaning_quote_options').select('quote_id,status,selected_keys,selected_lines,selected_total_cents,selected_at,square_invoice_id,square_error,notification_error,recipient_email,quote_snapshot').order('selected_at',{ascending:false,nullsFirst:false});
  if(error)throw error;
  cleaningOptionByQuote=new Map((data||[]).map(x=>[x.quote_id,x]));
  // Customer-selected cleaning draft is also a quote creation milestone.
  for(const row of (data||[]).filter(x=>x.square_invoice_id&&x.status==='draft_ready'&&!squareDraftSyncedQuoteIds.has(x.quote_id))){
    try{await markQuoteAndLeadSent(row.quote_id,{knownInvoiceId:row.square_invoice_id});squareDraftSyncedQuoteIds.add(row.quote_id);
      const q=(window._cloudQuotes||[]).find(x=>x.id===row.quote_id);if(q&&quoteCanAdvanceToSent(q.status))q.status='Quote Sent';
    }catch(e){console.warn('Cleaning draft status sync failed:',row.quote_id,e)}
  }
  const pending=(data||[]).filter(x=>['processing','draft_ready','draft_error'].includes(x.status));
  const panel=$('cleaningApprovalPanel');if(panel){panel.style.display=pending.length?'':'none';$('cleaningApprovalCount').textContent='('+pending.length+')';
   $('cleaningApprovalRows').innerHTML=pending.map(row=>{
    const q=(window._cloudQuotes||[]).find(x=>x.id===row.quote_id);
    const name=[q?.customer?.first_name,q?.customer?.last_name].filter(Boolean).join(' ')||row.quote_snapshot?.customer_name||'Customer';
    const lines=Array.isArray(row.selected_lines)?row.selected_lines:[];
    const total=Number(row.selected_total_cents||0)/100;
    return `<div class="card" style="margin:10px 0;padding:14px"><div class="head"><strong>${esc(name)}</strong><span class="pill">${esc(cleaningStatusLabel(row))}</span></div><div class="muted">${esc(lines.map(l=>l.name+(l.qty>1?' ×'+l.qty:'')).join(' • '))}</div><strong>${money(total)}</strong>${row.square_error?`<div style="color:#d76c55">${esc(row.square_error)}</div>`:''}${row.notification_error?`<div class="muted">Notification warning: ${esc(row.notification_error)}</div>`:''}<div class="actions" style="margin-top:10px">${row.status==='draft_ready'?`<button class="btn primary" data-cleanmark="${row.quote_id}">Mark Sent After Square Review</button>`:''}${row.status==='draft_error'?`<button class="btn warn" data-cleanretry="${row.quote_id}">Retry Square Draft</button>`:''}<button class="btn" data-cleanopen="${row.quote_id}">Open Quote</button></div></div>`;
   }).join('');
   panel.querySelectorAll('[data-cleanmark]').forEach(b=>b.onclick=()=>markCleaningSent(b.dataset.cleanmark,b));
   panel.querySelectorAll('[data-cleanretry]').forEach(b=>b.onclick=()=>retryCleaningSquare(b.dataset.cleanretry,b));
   panel.querySelectorAll('[data-cleanopen]').forEach(b=>b.onclick=()=>openCloudQuote(b.dataset.cleanopen));
  }
  const alert=$('cleaningGlobalAlert');if(alert){alert.style.display=pending.length?'':'none';alert.textContent=pending.length?`${pending.length} cleaning quote selection${pending.length===1?'':'s'} need your review. Tap to open Quotes.`:'';}
  if($('savedQuotes')&&$('quotes')?.classList.contains('active'))renderQuoteResults();
 }catch(e){console.warn('Cleaning quote approval notifications unavailable:',e);const alert=$('cleaningGlobalAlert');if(alert){alert.style.display='';alert.textContent='Cleaning quote alerts could not be checked. Tap to retry.';}}
 finally{cleaningApprovalsLoading=false}
}
async function retryCleaningSquare(id,btn){if(!confirm('Retry automatic Square draft creation? Check Square first to avoid duplicate invoices.'))return;btn.disabled=true;try{await cleaningOptionCall('retry',{quote_id:id});toast('Square draft created. Review before sending.')}catch(e){alert(e.message)}finally{btn.disabled=false;await loadQuotes()}}
async function markCleaningSent(id,btn){
 if(!confirm('Have you reviewed AND sent the invoice in Square? This confirms the cleaning invoice was actually sent.'))return;
 btn.disabled=true;
 try{
  await cleaningOptionCall('mark_sent',{quote_id:id});
  const knownInvoiceId=cleaningOptionByQuote.get(id)?.square_invoice_id||null;
  await markQuoteAndLeadSent(id,{knownInvoiceId});
  squareDraftSyncedQuoteIds.add(id);
  toast('Cleaning approval recorded. Quote and eligible lead are Quote Sent.');
  await loadQuotes();
  if($('leads')?.classList.contains('active'))await loadLeads();
  await dashboard();
 }catch(e){alert(e.message)}finally{btn.disabled=false}
}
if($('sendCleaningOffer'))$('sendCleaningOffer').onclick=sendCleaningOffer;
if($('closeCleaningOffer'))$('closeCleaningOffer').onclick=()=>$('cleaningOfferModal').classList.remove('show');
if($('refreshCleaningApprovals'))$('refreshCleaningApprovals').onclick=loadCleaningApprovals;
if($('cleaningGlobalAlert'))$('cleaningGlobalAlert').onclick=async()=>{await show('quotes');$('quoteStatusFilter').value='awaiting_cleaning';renderQuoteResults();$('cleaningApprovalPanel')?.scrollIntoView({behavior:'smooth',block:'start'});};
setInterval(()=>{if(profile?.role==='owner'&&session)loadCleaningApprovals()},45000);

// Manual pipeline status is independent of the Square draft and saved quote contents.
const QUOTE_MANUAL_STATUSES=['New Lead','Estimate Requested','Quote Sent','Follow-Up Needed','Approved','Deposit Paid','Scheduled','Completed','Lost'];
const QUOTE_LEAD_STATUS_MAP={
  'New Lead':'new','Estimate Requested':'contacted','Quote Sent':'quote_sent',
  'Follow-Up Needed':'follow_up','Approved':'approved','Deposit Paid':'deposit_paid',
  'Scheduled':'scheduled','Completed':'completed','Lost':'lost'
};
async function changeSavedQuoteStatus(quoteId,newStatus,control){
  const current=(window._cloudQuotes||[]).find(q=>String(q.id)===String(quoteId));
  const original=current?.status||'';
  if(!current||!QUOTE_MANUAL_STATUSES.includes(newStatus)){
    if(control)control.value=original;
    return toast('Choose a valid quote status.');
  }
  if(newStatus===original)return;
  if(control)control.disabled=true;
  try{
    const {data:stored,error:lookupError}=await sb.from('quotes')
      .select('id,customer_id,status').eq('id',quoteId).single();
    if(lookupError)throw lookupError;
    if(stored.status!==original)throw new Error('This status changed elsewhere. Refresh Quotes and try again.');
    const now=new Date().toISOString();
    // ONLY these two columns change. A linked Square invoice, saved price and
    // measurements are never written, released or regenerated here.
    const {data:updated,error:quoteError}=await sb.from('quotes')
      .update({status:newStatus,updated_at:now})
      .eq('id',quoteId).eq('status',original).select('id');
    if(quoteError)throw quoteError;
    if(!updated?.length)throw new Error('The quote changed elsewhere. Refresh and try again.');
    current.status=newStatus;
    // Keep the related lead in the same pipeline stage, where one exists.
    // Do not clear a manually scheduled follow-up for a follow-up status.
    let leadWarning='';
    if(stored.customer_id){
      const leadStatus=QUOTE_LEAD_STATUS_MAP[newStatus];
      const leadPayload={status:leadStatus,updated_at:now};
      if(['quote_sent','approved','deposit_paid','scheduled','completed','lost'].includes(leadStatus))leadPayload.next_follow_up_at=null;
      const {error:leadError}=await sb.from('leads').update(leadPayload)
        .eq('customer_id',stored.customer_id);
      if(leadError){console.warn('Manual quote status: linked lead not updated',leadError);leadWarning=' Linked lead could not update: '+leadError.message;}
    }
    // An explicit owner decision must not get replaced by an in-session
    // automatic historical Square-draft reconciliation.
    squareDraftSyncedQuoteIds.add(quoteId);
    renderQuoteResults();
    toast(`Quote status changed to ${newStatus}.${leadWarning}`);
    if($('leads')?.classList.contains('active'))await loadLeads();
    await dashboard();
  }catch(error){
    console.error('Manual quote status update:',error);
    if(control){control.disabled=false;control.value=original;}
    toast('Could not change quote status: '+(error?.message||error));
  }
}
let quoteVisibleLimit=5;
function resetQuoteVisibleLimit(){quoteVisibleLimit=5;renderQuoteResults()}
function renderQuoteResults(){
  let data=window._cloudQuotes||[],
      q=($('quoteSearch')?.value||'').toLowerCase(),
      status=$('quoteStatusFilter')?.value??'',
      filtered=data
        .filter(x=>{let archived=['Completed','Lost'],statusMatch=status==='active'?!archived.includes(x.status):status==='archived'?archived.includes(x.status):status==='awaiting_cleaning'?['processing','draft_ready','draft_error'].includes(cleaningOptionByQuote.get(x.id)?.status):!status||x.status===status;return statusMatch&&JSON.stringify(x).toLowerCase().includes(q)})
        .sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)),
      open=data.filter(x=>!['Completed','Lost'].includes(x.status)),
      value=open.reduce((s,x)=>s+Number(x.ceramic_price||0),0),
      avg=data.length?data.reduce((s,x)=>s+Number(x.ceramic_price||0),0)/data.length:0;

  $('quotePipelineValue').textContent=money(value);
  $('quoteAverage').textContent=money(avg);
  $('quoteCount').textContent=data.length;

  const shown=filtered.slice(0,quoteVisibleLimit);
  if($('quoteVisibleCount'))$('quoteVisibleCount').textContent=`${Math.min(shown.length,filtered.length)} of ${filtered.length}`;
  if($('quoteListProgress'))$('quoteListProgress').textContent=filtered.length>5?`Showing ${shown.length} of ${filtered.length} matching quotes`:'';
  if($('loadMoreQuotes')){const more=filtered.length-shown.length;$('loadMoreQuotes').style.display=more>0?'':'none';$('loadMoreQuotes').textContent=more>0?`Load More Quotes (${Math.min(5,more)} next)`:'';}
  $('savedQuotes').innerHTML=filtered.length?shown.map(q=>{
    let job=Array.isArray(q.jobs)?q.jobs[0]:q.jobs,
        globalIndex=data.indexOf(q),
        actual=Number(q.total_sqft)||0,
        name=((q.customer?.first_name||'')+' '+(q.customer?.last_name||'')).trim()||q.project_name||'Customer',
        phone=String(q.customer?.phone||'').trim(),
        cityOrAddress=q.service_address||q.customer?.service_address||'',
        squareItem=q.square_catalog_item_name||'25% Ceramic Tint Install',
        billed=Math.ceil(actual),
        isCare=/Cleaning$/.test(q.project_type||''),
        savedMinimum=!isCare?shopMinimumFor(actual,Number(q.miles)||0):null,
        cleaningOption=cleaningOptionByQuote.get(q.id),
        squareButton=q.square_invoice_id
          ?`<button class="btn" disabled>Square ${squareInvoiceIsSent(q.square_status)?'Invoice':'Draft'} ${esc(q.square_invoice_number||q.square_status||'Created')}</button>${savedMinimum?`<button class="btn" data-syncsquaredocs="${q.id}">Sync Service Docs</button>`:''}<button class="btn warn" data-releasesquaredraft="${q.id}">Release Square Draft</button>`
          :isCare&&cleaningOption&&['sent','processing','draft_error'].includes(cleaningOption.status)
            ?`<button class="btn" disabled>${cleaningOption.status==='sent'?'Awaiting Customer Selection':'Use Cleaning Approval Panel'}</button>`
            :`<button class="btn primary" data-squaredraft="${q.id}">Create Square Draft</button>`;

    // Manual Square reference only: use the saved customer price, never recalculate it.
    // The displayed discount is the exact dollar difference from the $12/sq ft
    // standard rate, so it matches the saved quote even with cent adjustments.
    const savedQuoteTotal = Number(q.ceramic_price);
    const manualDiscountBase = Math.round(actual * 1200) / 100;
    const manualDiscountCents = Math.round((manualDiscountBase - savedQuoteTotal) * 100);
    const manualDiscount = !isCare && !savedMinimum && actual > 0 && Number.isFinite(savedQuoteTotal)
      && savedQuoteTotal > 0 && manualDiscountCents >= 0 && manualDiscountBase > 0
      ? {
          amount: manualDiscountCents / 100,
          percent: (manualDiscountCents / 100 / manualDiscountBase) * 100,
          base: manualDiscountBase,
          rate: savedQuoteTotal / actual,
        }
      : null;

    return `<details class="quote-index-card" data-quoteindex="${q.id}">
      <summary class="quote-index-summary">
        ${quoteProjectIcon(q.project_type)}
        <span class="quote-index-main">
          <b>${esc(name)}</b>
          <small>${esc(cityOrAddress)}</small>
        </span>
        <span class="quote-index-size">
          <strong>${isCare?'Window care':actual.toFixed(0)+' sq ft'}</strong>
          <small>${q.created_at?new Date(q.created_at).toLocaleDateString():''}</small>
        </span>
        <span class="quote-index-status status-${String(q.status||'').toLowerCase().replaceAll(' ','-')}">${esc(q.status||'')}</span>
        ${phone?`<a class="quote-index-call" href="tel:${esc(phone)}" aria-label="Call ${esc(name)}" onclick="event.stopPropagation()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h3l1.5 4-2 1.5a14 14 0 0 0 6 6l1.5-2L21 14v3c0 2-1 4-4 4C9.3 21 3 14.7 3 7c0-3 2-4 4-4Z"/></svg></a>`:''}
        <span class="quote-index-chevron">⌄</span>
      </summary>

      <div class="quote-index-expanded">
        <div class="quote-index-top-actions">
          ${phone?`<a class="btn primary quote-call-btn" href="tel:${esc(phone)}">Call Customer</a><button class="btn" data-copyquotephone="${esc(phone)}">Copy Phone</button>`:''}
          <button class="btn primary" data-openquote="${q.id}">Open / Edit</button>
          ${isCare?'':`<button class="btn" data-windowmeasurements="${q.id}">Window Measurements</button>`}<button class="btn" data-quickshotdirect="${q.id}">QuickShot</button>
        </div>

        <div class="quote-index-detail">
          <span><b>Project</b>${esc(q.project_name||'Window Film Project')}</span>
          <span><b>${isCare?'Service':'Glass'}</b>${isCare?'Window cleaning':actual.toFixed(2)+' sq ft'}</span>
          <span><b>Price</b>${money(q.ceramic_price)}</span>
          ${savedMinimum?`<div class="quote-shop-minimum-pill" style="grid-column:1/-1"><strong>${savedMinimum.outside?'$350 · Over 35 miles':'$250 · Within 35 miles'} SHOP MINIMUM</strong><small>${actual.toFixed(2)} sq ft · ${Number(q.miles||0).toFixed(1)} mi · Square catalog: ${esc(savedMinimum.squareItem)}. ${Math.abs(savedQuoteTotal-savedMinimum.price)>.009?'Saved price is outdated. Open and save the quote before invoicing.':'Price confirmed.'}</small></div>`:''}
          ${manualDiscount?`<div class="manual-square-discount" style="grid-column:1/-1;border:1px solid rgba(38,218,216,.45);border-radius:14px;padding:14px;background:rgba(23,192,196,.055);display:grid;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong style="color:#32dfdf">Manual Square Discount</strong><small style="opacity:.75">Reference only · does not change invoice</small></div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:12px">
              <span><b style="display:block;opacity:.65;font-size:.75em;text-transform:uppercase">Standard total ($12/sq ft)</b>${money(manualDiscount.base)}</span>
              <span><b style="display:block;opacity:.65;font-size:.75em;text-transform:uppercase">Agreed rate</b>${money(manualDiscount.rate)}/sq ft</span>
              <span><b style="display:block;opacity:.65;font-size:.75em;text-transform:uppercase">Discount to enter</b><strong style="font-size:1.15em;color:#32dfdf">${money(manualDiscount.amount)}</strong></span>
              <span><b style="display:block;opacity:.65;font-size:.75em;text-transform:uppercase">Equivalent percent</b>${manualDiscount.percent.toFixed(2)}%</span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="btn primary" data-copymanualdiscount="${manualDiscount.amount.toFixed(2)}">Copy Discount Amount</button><small style="opacity:.75">Saved customer price: ${money(savedQuoteTotal)}. Use dollar discount for exact cents.</small></div>
          </div>`:''}
          <span><b>Status • editable independently of Square</b><select aria-label="Change quote status for ${esc(name)}" data-manualquotestatus="${q.id}" style="margin-top:4px;min-height:34px;padding:7px 10px;font-size:12px">${QUOTE_MANUAL_STATUSES.map(st=>`<option value="${esc(st)}"${st===q.status?' selected':''}>${esc(st)}</option>`).join('')}</select></span>
          <span><b>${isCare?'Package':'Film'}</b>${esc(isCare?squareItem:squareItem.replace(' Tint Install',''))}</span>
          <span><b>Schedule</b>${job?`${when(job.scheduled_start)} • ${esc(job.status)}`:'Not scheduled'}</span>
        </div>

        <div class="actions quote-index-more-actions">
          ${squareButton}
          ${isCare?`<button class="btn" data-offercleaning="${q.id}">${cleaningOptionByQuote.get(q.id)?.status==='sent'?'Resend Cleaning Options':cleaningOptionByQuote.get(q.id)&&['processing','draft_ready','draft_error','approved'].includes(cleaningOptionByQuote.get(q.id).status)?'View Customer Selection':'Offer Two Cleaning Options'}</button>`:`<button class="btn" data-optimizequote="${q.id}">Optimize Roll</button>`}
          <button class="btn" data-duplicatequote="${q.id}">Duplicate</button>
          <button class="btn" data-schedulequote="${q.id}">${job?'Edit Assignment':'Schedule & Assign'}</button>
          ${job?`<button class="btn warn" data-removeassignment="${q.id}" data-jobid="${job.id}">Remove Assignment</button>`:''}
          <button class="btn" data-copycloud="${globalIndex}">Copy</button>
          <button class="btn danger" data-deletequote="${q.id}">Delete Quote</button>
        </div>
      </div>
    </details>`;
  }).join(''):'<div class="card muted">No matching cloud quotes.</div>';

  $('savedQuotes').querySelectorAll('[data-copymanualdiscount]').forEach(b=>b.onclick=async e=>{
    e.preventDefault();e.stopPropagation();
    const amount=b.dataset.copymanualdiscount||'';
    try{await navigator.clipboard.writeText(amount);toast('Square discount copied: $'+amount);}
    catch{window.prompt('Copy this Square dollar discount:',amount);}
  });
  $('savedQuotes').querySelectorAll('[data-copyquotephone]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();copyPhone(b.dataset.copyquotephone)});
  $('savedQuotes').querySelectorAll('[data-openquote]').forEach(b=>b.onclick=e=>{e.preventDefault();openCloudQuote(b.dataset.openquote)});
  $('savedQuotes').querySelectorAll('[data-squaredraft]').forEach(b=>b.onclick=e=>{e.preventDefault();createSquareDraft(b.dataset.squaredraft,b)});
  $('savedQuotes').querySelectorAll('[data-syncsquaredocs]').forEach(b=>b.onclick=e=>{e.preventDefault();syncSquareMinimumDocuments(b.dataset.syncsquaredocs,b)});
  $('savedQuotes').querySelectorAll('[data-releasesquaredraft]').forEach(b=>b.onclick=e=>{e.preventDefault();releaseSquareDraft(b.dataset.releasesquaredraft)});
  $('savedQuotes').querySelectorAll('[data-offercleaning]').forEach(b=>b.onclick=e=>{e.preventDefault();openCleaningOffer(b.dataset.offercleaning)});
  $('savedQuotes').querySelectorAll('[data-optimizequote]').forEach(b=>b.onclick=e=>{e.preventDefault();openQuoteInOptimizer(b.dataset.optimizequote)});
  $('savedQuotes').querySelectorAll('[data-duplicatequote]').forEach(b=>b.onclick=e=>{e.preventDefault();duplicateCloudQuote(b.dataset.duplicatequote)});
  $('savedQuotes').querySelectorAll('[data-schedulequote]').forEach(b=>b.onclick=e=>{e.preventDefault();openScheduleJob(b.dataset.schedulequote)});
  $('savedQuotes').querySelectorAll('[data-removeassignment]').forEach(b=>b.onclick=e=>{e.preventDefault();removeAssignment(b.dataset.removeassignment,b.dataset.jobid)});
  $('savedQuotes').querySelectorAll('[data-deletequote]').forEach(b=>b.onclick=e=>{e.preventDefault();deleteCloudQuote(b.dataset.deletequote)});
  $('savedQuotes').querySelectorAll('[data-windowmeasurements]').forEach(b=>b.onclick=e=>{e.preventDefault();openWindowMeasurements(b.dataset.windowmeasurements)});
  $('savedQuotes').querySelectorAll('[data-manualquotestatus]').forEach(el=>el.onchange=()=>{
    changeSavedQuoteStatus(el.dataset.manualquotestatus,el.value,el);
  });
  $('savedQuotes').querySelectorAll('[data-quickshotdirect]').forEach(b=>b.onclick=e=>{
    e.preventDefault();e.stopPropagation();
    try{
      const q=data.find(x=>String(x.id)===String(b.dataset.quickshotdirect));
      if(!q)throw new Error('Saved quote not found. Refresh Quotes and try again.');
      quickShotOpenQuote(q);
    }catch(error){console.error('Saved quote QuickShot:',error);alert('QuickShot could not open: '+(error?.message||error));}
  });
  $('savedQuotes').querySelectorAll('[data-copycloud]').forEach(b=>b.onclick=e=>{e.preventDefault();navigator.clipboard.writeText(/Cleaning$/.test(data[Number(b.dataset.copycloud)]?.project_type||'')?careSavedSummary(data[Number(b.dataset.copycloud)]):cloudQuoteText(data[Number(b.dataset.copycloud)])).then(()=>toast('Quote copied'))});
}
let currentWindowMeasurementText='';

function formatWindowDimension(value){
  let n=Number(value)||0;
  return Number.isInteger(n)?String(n):String(Math.round(n*100)/100);
}
function buildWindowMeasurementText(measurements=[]){
  let rows=Array.isArray(measurements)?measurements:[];
  let valid=rows.filter(m=>Number(m?.w)>0&&Number(m?.h)>0);
  if(!valid.length)return '';
  return ['Window Measurements','',...valid.flatMap((m,i)=>{
    let title=String(m.area||`Window ${i+1}`).trim()||`Window ${i+1}`,
        w=formatWindowDimension(m.w),
        h=formatWindowDimension(m.h),
        qty=Math.max(1,Number(m.qty)||1),
        line=`${w}" × ${h}"${qty>1?`  •  Qty ${qty}`:''}`;
    return [title,line,''];
  })].join('\n').trim();
}
async function openWindowMeasurements(quoteId){
  let{data:q,error}=await sb.from('quotes').select('id,measurements').eq('id',quoteId).single();
  if(error)return toast(error.message);
  let measurements=Array.isArray(q?.measurements)?q.measurements:[],
      text=buildWindowMeasurementText(measurements);
  currentWindowMeasurementText=text;
  $('windowMeasurementsBody').innerHTML=measurements.filter(m=>Number(m?.w)>0&&Number(m?.h)>0).map((m,i)=>{
    let title=String(m.area||`Window ${i+1}`).trim()||`Window ${i+1}`,
        w=formatWindowDimension(m.w),h=formatWindowDimension(m.h),
        qty=Math.max(1,Number(m.qty)||1);
    return `<div class="window-measurement-row"><b>${esc(title)}</b><span>${esc(`${w}" × ${h}"${qty>1?` • Qty ${qty}`:''}`)}</span></div>`;
  }).join('')||'<div class="app-empty">No window measurements are stored on this quote.</div>';
  $('copyWindowMeasurements').disabled=!text;
  $('shareWindowMeasurements').disabled=!text;
  $('windowMeasurementsModal').classList.add('show');
}
function closeWindowMeasurementsModal(){
  $('windowMeasurementsModal')?.classList.remove('show');
}
async function copyWindowMeasurements(){
  if(!currentWindowMeasurementText)return;
  try{
    await navigator.clipboard.writeText(currentWindowMeasurementText);
    toast('Window measurements copied.');
  }catch(e){
    toast('Could not copy measurements.');
  }
}
async function shareWindowMeasurements(){
  if(!currentWindowMeasurementText)return;
  try{
    if(navigator.share){
      await navigator.share({title:'Window Measurements',text:currentWindowMeasurementText});
    }else{
      await navigator.clipboard.writeText(currentWindowMeasurementText);
      toast('Sharing is not available here, so the measurements were copied instead.');
    }
  }catch(e){
    if(e?.name!=='AbortError')toast('Could not share measurements.');
  }
}

async function duplicateCloudQuote(id){let{data:q,error}=await sb.from('quotes').select('*,customer:customers(*)').eq('id',id).single();if(error)return toast(error.message);let customer={first_name:q.customer?.first_name||'',last_name:q.customer?.last_name||'',email:q.customer?.email||'',phone:q.customer?.phone||'',service_address:q.customer?.service_address||q.service_address||'',lead_source:q.customer?.lead_source||'',notes:q.customer?.notes||''},{data:newCustomer,error:customerError}=await sb.from('customers').insert(customer).select().single();if(customerError)return toast(customerError.message);let payload={customer_id:newCustomer.id,project_name:(q.project_name||'Project')+' — Copy',project_type:q.project_type,square_catalog_item_name:q.square_catalog_item_name||'25% Ceramic Tint Install',status:'New Lead',service_address:q.service_address,miles:q.miles,total_sqft:q.total_sqft,ceramic_list_price:q.ceramic_list_price,ceramic_price:q.ceramic_price,ceramic_savings:q.ceramic_savings,solar_price:q.solar_price,tax_rate:q.tax_rate,notes:q.notes,measurements:q.measurements,additional_services:q.additional_services||[],additional_services_total:q.additional_services_total||0,assigned_to:null},{error:quoteError}=await sb.from('quotes').insert(payload);if(quoteError)return toast(quoteError.message);toast('Quote duplicated as a new project.');await loadQuotes()}
function calendarActionForJobStatus(status){
  if(status==='Scheduled'||status==='Confirmed')return 'sync';
  if(status==='Canceled')return 'delete';
  return null;
}

async function applyCalendarStatus(jobId,status){
  let action=calendarActionForJobStatus(status);
  if(!action)return {ok:true,skipped:true,status};
  return syncCalendarJob(jobId,action);
}

async function functionErrorDetail(error,fallback='Edge Function failed'){
  try{
    let ctx=error?.context;
    if(ctx&&typeof ctx.clone==='function'){
      let response=ctx.clone();
      try{
        let data=await response.json();
        if(data?.error)return String(data.error);
        if(data?.message)return String(data.message);
        if(data&&typeof data==='object')return JSON.stringify(data);
      }catch{}
      try{
        let text=await ctx.clone().text();
        if(text?.trim())return text.trim().slice(0,1000);
      }catch{}
      if(ctx.status)return `${fallback} (HTTP ${ctx.status})`;
    }
    if(typeof error?.context?.responseBody==='string'&&error.context.responseBody.trim())return error.context.responseBody.trim();
    if(typeof error?.context?.body==='string'&&error.context.body.trim())return error.context.body.trim();
  }catch{}
  return error?.message||fallback;
}

async function syncCalendarJob(jobId,action='sync'){
  let results=[],errors=[],providers=[];
  const checks=await Promise.allSettled([
    sb.functions.invoke('google-calendar-auth',{body:{action:'status'}}),
    sb.functions.invoke('icloud-calendar-auth',{body:{action:'status'}})
  ]);
  const google=checks[0].status==='fulfilled'?checks[0].value:null;
  const icloud=checks[1].status==='fulfilled'?checks[1].value:null;

  if(!google?.error&&google?.data?.ok!==false&&google?.data?.connected&&(google.data.selected_calendars||[]).length){
    providers.push(['google-calendar-sync','Google']);
  }
  let localIcloudSyncIds=getIcloudSyncCalendarIds();
  // The device's explicit SYNC JOBS selection is authoritative.
  // Do not let a transient/stale auth-status response silently skip iCloud
  // when this device has a writable sync calendar selected.
  let localIcloudSyncEnabled=Array.isArray(localIcloudSyncIds)&&localIcloudSyncIds.length>0;
  let remoteIcloudSyncEnabled=localIcloudSyncIds===null
    && !icloud?.error
    && icloud?.data?.ok!==false
    && icloud?.data?.configured
    && (icloud?.data?.selected_calendars||[]).length>0;
  if(localIcloudSyncEnabled||remoteIcloudSyncEnabled){
    providers.push(['icloud-calendar-sync','iCloud']);
  }
  if(!providers.length)return {ok:true,providers:[],skipped:true};

  for(let [fn,label] of providers){
    try{
      let{data,error}=await sb.functions.invoke(fn,{body:{job_id:jobId,action}});
      if(error){
        let detail=await functionErrorDetail(error,`${label} calendar sync failed`);
        throw new Error(detail);
      }
      if(data?.ok===false&&!data?.skipped)throw new Error(data.error||`${label} calendar sync failed`);
      if(label==='iCloud'&&localIcloudSyncEnabled&&data?.skipped){
        throw new Error(data?.error||data?.reason||'iCloud sync was skipped even though SYNC JOBS is enabled.');
      }
      if(!data?.skipped)results.push({provider:label,...data});
    }catch(e){
      let msg=e?.message||String(e);
      if(/not connected|not configured|No calendars are selected|No iCloud calendars selected|Function not found|404/i.test(msg))continue;
      errors.push(`${label}: ${msg}`);
    }
  }
  if(errors.length)throw new Error(errors.join(' | '));
  return {ok:true,providers:results};
}
async function removeAssignment(quoteId,jobId){let q=window._cloudQuotes?.find(x=>x.id===quoteId),name=`${q?.customer?.first_name||''} ${q?.customer?.last_name||''}`.trim()||q?.project_name||'this quote';if(!confirm(`Remove the scheduled assignment for ${name}?\n\nThis will remove the job from the installer dashboard, but it will keep the quote and customer record.`))return;try{await syncCalendarJob(jobId,'delete')}catch(e){console.warn('Calendar delete warning:',e)}let{error:jobError}=await sb.from('jobs').delete().eq('id',jobId);if(jobError)return toast(jobError.message);let{error:quoteError}=await sb.from('quotes').update({assigned_to:null,status:'Approved',updated_at:new Date().toISOString()}).eq('id',quoteId);if(quoteError)return toast('Assignment removed, but quote update failed: '+quoteError.message);await syncQuoteLifecycle(quoteId,'Approved','approved');toast('Assignment removed. Quote remains available.');await loadQuotes();if($('leads')?.classList.contains('active'))await loadLeads();await dashboard()}async function deleteCloudQuote(quoteId){let q=window._cloudQuotes?.find(x=>x.id===quoteId),name=`${q?.customer?.first_name||''} ${q?.customer?.last_name||''}`.trim()||q?.project_name||'this quote';let confirmed=confirm(`Permanently delete the quote for ${name}?\n\nThis will also remove any linked scheduled job and immediately remove it from the installer dashboard. The customer record will remain available for future work.\n\nThis cannot be undone.`);if(!confirmed)return;let{error:jobError}=await sb.from('jobs').delete().eq('quote_id',quoteId);if(jobError)return toast('Quote was not deleted because the linked job could not be removed: '+jobError.message);let{error:quoteError}=await sb.from('quotes').delete().eq('id',quoteId);if(quoteError)return toast(quoteError.message);if(editingQuoteId===quoteId)clearQuoteForm(false);toast('Quote and linked assignment permanently deleted.');await loadQuotes()}
function scheduleRoundMinute(minute){
  let rounded=Math.round(Number(minute||0)/5)*5;
  return rounded>=60?55:Math.max(0,rounded);
}
function scheduleSetPicker(prefix,value){
  let dateEl=$(prefix+'Date'),hourEl=$(prefix+'Hour'),minuteEl=$(prefix+'Minute'),periodEl=$(prefix+'Period'),hidden=$(prefix);
  if(!dateEl||!hourEl||!minuteEl||!periodEl||!hidden)return;
  if(!value){
    dateEl.value='';hourEl.value='9';minuteEl.value='00';periodEl.value='AM';hidden.value='';return;
  }
  let d=new Date(value);
  if(Number.isNaN(d.getTime())){dateEl.value='';hidden.value='';return}
  let y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');
  let h24=d.getHours(),period=h24>=12?'PM':'AM',h12=h24%12||12,minute=scheduleRoundMinute(d.getMinutes());
  dateEl.value=`${y}-${m}-${day}`;hourEl.value=String(h12);minuteEl.value=String(minute).padStart(2,'0');periodEl.value=period;
  scheduleSyncPicker(prefix);
}
function scheduleSyncPicker(prefix){
  let dateEl=$(prefix+'Date'),hourEl=$(prefix+'Hour'),minuteEl=$(prefix+'Minute'),periodEl=$(prefix+'Period'),hidden=$(prefix);
  if(!dateEl||!hourEl||!minuteEl||!periodEl||!hidden)return'';
  if(!dateEl.value){hidden.value='';return''}
  let h=Number(hourEl.value)||12;
  if(periodEl.value==='AM'&&h===12)h=0;
  if(periodEl.value==='PM'&&h!==12)h+=12;
  let minute=String(Number(minuteEl.value)||0).padStart(2,'0');
  hidden.value=`${dateEl.value}T${String(h).padStart(2,'0')}:${minute}`;
  return hidden.value;
}
function scheduleDefaultEnd(){
  const start=scheduleSyncPicker('scheduleStart');
  if(!start)return;
  const endDate=$('scheduleEndDate');
  const modal=$('scheduleJobModal');
  if(!endDate||!modal||modal.dataset.scheduleEndManual==='1')return;
  const next=new Date(start);
  if(Number.isNaN(next.getTime()))return;
  next.setHours(next.getHours()+1);
  scheduleSetPicker('scheduleEnd',next);
}
function scheduleShowMessage(message,isError=false){
  const el=$('scheduleMessage');if(!el)return;
  el.textContent=message;el.style.color=isError?'#dc5353':'';
}
function scheduleBindPickers(){
  ['scheduleStart','scheduleEnd'].forEach(prefix=>{
    ['Date','Hour','Minute','Period'].forEach(suffix=>{
      let el=$(prefix+suffix);if(!el||el.dataset.schedulePickerBound)return;
      el.addEventListener('change',()=>{
        scheduleSyncPicker(prefix);
        if(prefix==='scheduleEnd')$('scheduleJobModal').dataset.scheduleEndManual='1';
        else scheduleDefaultEnd();
      });
      el.dataset.schedulePickerBound='1';
    });
  });
}
function cleaningScheduleNotes(quote){
 const meta=(Array.isArray(quote?.measurements)?quote.measurements:[]).find(x=>x?.service==='window_care')||{};
 const lines=Array.isArray(quote?.additional_services)?quote.additional_services:[];
 const pkg=lines.find(x=>/Residential (Exterior|Interior and Exterior) Window Cleaning/.test(x.name||''));
 const both=/Interior and Exterior/.test(pkg?.name||'')||meta.package_id==='res-both';
 const scope=both?'Interior + Exterior':'Exterior only';
 const count=Number(meta.window_count)||0;
 const details=[`Service: Window Cleaning`, `Cleaning scope: ${scope}`,`Window count: ${count||'Confirm with customer'}`];
 if(meta.visit)details.push(`Visit: ${meta.visit==='return'?'Return / route':'First visit'}`);
 for(const line of lines.filter(x=>x!==pkg))details.push(`${line.name}${line.variation?' ('+line.variation+')':''}: ${line.qty||1}`);
 details.push('Heavy bonded debris / overspray: discuss and obtain approval for a separate price before performing additional work.');
 if(quote?.notes?.trim())details.push(`Job notes: ${quote.notes.trim()}`);
 return details.join('\n');
}
// Lead estimates are appointments, not quotes or installation jobs.
async function openLeadEstimate(leadId, existingId=''){
  const modal=$('leadEstimateModal'),message=$('leadEstimateMessage');
  if(!modal)return toast('Estimate scheduler is unavailable. Refresh the application.');
  message.textContent='Loading team…';modal.classList.add('show');
  const lead=leads.find(l=>l.id===leadId)||(await sb.from('leads').select('*').eq('id',leadId).single()).data;
  if(!lead){message.textContent='Lead not found.';return}
  const [peopleResult,existingResult]=await Promise.all([
    sb.from('profiles').select('id,full_name,email,role,active').eq('active',true).in('role',['installer','manager','owner']).order('full_name'),
    existingId?sb.from('jobs').select('*').eq('id',existingId).eq('lead_id',leadId).maybeSingle():sb.from('jobs').select('*').eq('lead_id',leadId).eq('appointment_type','estimate').neq('status','Canceled').order('created_at',{ascending:false}).limit(1).maybeSingle()
  ]);
  if(peopleResult.error||existingResult.error){message.textContent=(peopleResult.error||existingResult.error).message;return}
  const people=peopleResult.data||[],existing=existingResult.data;
  if(!people.length){message.textContent='No active team members are available.';return}
  modal.dataset.leadId=leadId;modal.dataset.jobId=existing?.id||'';
  const name=[lead.first_name,lead.last_name].filter(Boolean).join(' ')||'Customer';
  $('leadEstimateCustomer').textContent=name+' • '+(lead.service_address||lead.city||'Address not supplied');
  $('leadEstimateTitle').value=existing?.title||'On-site Estimate • '+name;
  $('leadEstimateAddress').value=existing?.service_address||lead.service_address||lead.city||'';
  $('leadEstimateNotes').value=existing?.notes||[lead.service_requested?'Service: '+lead.service_requested:'',lead.phone?'Phone: '+lead.phone:'',lead.email?'Email: '+lead.email:'',lead.notes||lead.message||''].filter(Boolean).join('\n');
  const assigned=existing?.assigned_installers?.length?existing.assigned_installers:(existing?.assigned_to?[existing.assigned_to]:[people.find(p=>p.role==='owner')?.id||people[0].id]);
  $('leadEstimateInstallers').innerHTML=people.map(p=>`<label class="installer-option"><input type="checkbox" value="${esc(p.id)}" ${assigned.includes(p.id)?'checked':''}><span>${esc(p.full_name||p.email)}<small>${esc(p.role)}</small></span></label>`).join('');
  const start=existing?.scheduled_start?new Date(existing.scheduled_start):new Date();
  if(!existing){start.setMinutes(0,0,0);start.setHours(Math.max(9,start.getHours()+1));}
  const end=existing?.scheduled_end?new Date(existing.scheduled_end):new Date(start.getTime()+3600000);
  const local=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  $('leadEstimateStart').value=local(start);$('leadEstimateEnd').value=local(end);
  modal.dataset.endManual=existing?'1':'0';
  $('leadEstimateSave').disabled=false;$('leadEstimateSave').textContent='Save & Schedule Estimate';
  message.textContent=existing?'Update this estimate appointment.':'Choose an appointment time and assign a team member.';
}
function leadEstimateAutoEnd(){
  const modal=$('leadEstimateModal');if(modal?.dataset.endManual==='1')return;
  const start=$('leadEstimateStart')?.value;if(!start)return;
  const date=new Date(start);if(Number.isNaN(date.getTime()))return;
  date.setHours(date.getHours()+1);
  $('leadEstimateEnd').value=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}
async function saveLeadEstimate(){
  const modal=$('leadEstimateModal'),button=$('leadEstimateSave'),message=$('leadEstimateMessage');
  if(button.disabled)return;
  const leadId=modal.dataset.leadId,jobId=modal.dataset.jobId;
  const assigned=[...$('leadEstimateInstallers').querySelectorAll('input:checked')].map(e=>e.value);
  const start=$('leadEstimateStart').value,end=$('leadEstimateEnd').value;
  const title=$('leadEstimateTitle').value.trim();
  if(!assigned.length||!start||!end||!title){message.textContent='Enter a title, appointment date and time, and select at least one team member.';toast('Complete the required estimate fields.');return}
  if(new Date(end)<=new Date(start)){message.textContent='The end time must be after the start time.';toast('Check the appointment end time.');return}
  button.disabled=true;button.textContent='Scheduling…';message.textContent='Saving estimate appointment…';
  try{
    const now=new Date().toISOString();
    const payload={lead_id:leadId,appointment_type:'estimate',quote_id:null,title,service_address:$('leadEstimateAddress').value.trim(),notes:$('leadEstimateNotes').value.trim(),scheduled_start:new Date(start).toISOString(),scheduled_end:new Date(end).toISOString(),assigned_to:assigned[0],assigned_installers:assigned,status:'Scheduled',archived_at:null,updated_at:now};
    const result=jobId?await sb.from('jobs').update(payload).eq('id',jobId).select('id').single():await sb.from('jobs').insert(payload).select('id').single();
    if(result.error)throw result.error;
    const savedId=result.data.id;
    const leadUpdate=await sb.from('leads').update({status:'estimate_scheduled',next_follow_up_at:null,updated_at:now}).eq('id',leadId);
    if(leadUpdate.error)console.warn('Estimate saved, lead status update failed:',leadUpdate.error);
    const activity=await sb.from('lead_activities').insert({lead_id:leadId,activity_type:'estimate_scheduled',notes:`Estimate ${jobId?'updated':'scheduled'} for ${new Date(start).toLocaleString()}. ${title}`});
    if(activity.error)console.warn('Estimate saved, activity log failed:',activity.error);
    let calendarWarning='';
    try{await syncCalendarJob(savedId,'sync')}catch(e){calendarWarning=e?.message||String(e);console.warn('Estimate calendar sync warning:',e)}
    modal.classList.remove('show');toast(calendarWarning?'Estimate scheduled. Calendar sync needs attention.':'Estimate assigned and scheduled successfully.');
    await loadLeads();if($('operations')?.classList.contains('active'))await loadOperations();
    if(calendarWarning)showCalendarSyncDiagnostic(calendarWarning);
  }catch(e){message.textContent='Unable to schedule estimate: '+(e.message||String(e));toast('Estimate scheduling failed.');}
  finally{button.disabled=false;button.textContent='Save & Schedule Estimate';}
}

async function openScheduleJob(quoteId){$('scheduleMessage').textContent='Loading installers…';let quote=window._cloudQuotes?.find(q=>q.id===quoteId);if(!quote){let{data,error}=await sb.from('quotes').select('*,customer:customers(first_name,last_name)').eq('id',quoteId).single();if(error)return toast(error.message);quote=data}let[{data:people,error:peopleError},{data:existing,error:jobError}]=await Promise.all([sb.from('profiles').select('id,full_name,email,role,active').eq('active',true).in('role',['installer','manager','owner']).order('full_name'),sb.from('jobs').select('*').eq('quote_id',quoteId).order('created_at',{ascending:false}).limit(1).maybeSingle()]);if(peopleError||jobError)return toast((peopleError||jobError).message);if(!people?.length)return toast('No active installer accounts were found.');let selected=existing?.assigned_installers?.length?existing.assigned_installers:(existing?.assigned_to?[existing.assigned_to]:[people.find(p=>String(p.role)==='installer')?.id||people[0].id]);$('scheduleInstallers').innerHTML=(people||[]).map(p=>`<label class="installer-option"><input type="checkbox" value="${p.id}" ${selected.includes(p.id)?'checked':''}><span>${esc(p.full_name||p.email)}<small>${esc(String(p.role))}</small></span></label>`).join('');$('scheduleQuoteId').value=quoteId;$('scheduleQuoteName').textContent=`${quote.customer?.first_name||''} ${quote.customer?.last_name||''} • ${quote.project_name||'Project'}`.trim();$('scheduleTitle').value=existing?.title||`${quote.customer?.last_name||quote.customer?.first_name||'Customer'} — ${quote.project_name||(/Cleaning$/.test(quote.project_type||'')?'Window Cleaning':'Window Film Installation')}`;$('scheduleNotes').value=existing?.notes||(/Cleaning$/.test(quote.project_type||'')?cleaningScheduleNotes(quote):quote.notes||'');$('scheduleStatus').value=existing?.status||'Scheduled';scheduleBindPickers();scheduleSetPicker('scheduleStart',existing?.scheduled_start||null);scheduleSetPicker('scheduleEnd',existing?.scheduled_end||null);$('scheduleJobModal').dataset.scheduleEndManual=existing?.scheduled_end?'1':'0';if(!existing?.scheduled_end)scheduleDefaultEnd();$('saveScheduledJob').disabled=false;$('saveScheduledJob').textContent='Save & Assign Job';$('scheduleJobModal').dataset.jobId=existing?.id||'';$('scheduleJobModal').dataset.originalStatus=existing?.status||'Scheduled';$('scheduleMessage').textContent=existing?'This quote already has an assigned job. Saving will update it.':'Choose the crew and appointment time.';$('scheduleJobModal').querySelector('.job-material-card')?.classList.toggle('hidden',/Cleaning$/.test(quote.project_type||''));$('scheduleJobModal').classList.add('show');if(!/Cleaning$/.test(quote.project_type||''))loadScheduleMaterialPlan(quote,existing?.id||'')}function toLocalInput(value){if(!value)return'';let d=new Date(value),off=d.getTimezoneOffset();return new Date(d.getTime()-off*60000).toISOString().slice(0,16)}async function saveScheduledJob(){
  const saveButton=$('saveScheduledJob');
  if(saveButton?.disabled)return;
  scheduleSyncPicker('scheduleStart');scheduleDefaultEnd();scheduleSyncPicker('scheduleEnd');
  let quoteId=$('scheduleQuoteId').value,assigned=[...$('scheduleInstallers').querySelectorAll('input:checked')].map(x=>x.value),start=$('scheduleStart').value,title=$('scheduleTitle').value.trim();
  const endValue=$('scheduleEnd').value;
  if(!quoteId||!assigned.length||!start||!endValue||!title){
    scheduleShowMessage('Select an installer, start date and time, end date and time, and job title.',true);
    toast('Complete the required scheduling fields.');return;
  }
  if(new Date(endValue)<=new Date(start)){
    scheduleShowMessage('End date and time must be after the start.',true);
    toast('End time must be after the start time.');return;
  }
  saveButton.disabled=true;saveButton.textContent='Saving & Assigning…';
  scheduleShowMessage('Saving job and updating schedule…');
  try{
  let quote=window._cloudQuotes?.find(q=>q.id===quoteId);if(!quote){let{data}=await sb.from('quotes').select('*').eq('id',quoteId).single();quote=data}
  let selectedStatus=$('scheduleStatus').value,existingJobId=$('scheduleJobModal').dataset.jobId,originalStatus=$('scheduleJobModal').dataset.originalStatus||'Scheduled',interimStatus=selectedStatus==='Completed'?(originalStatus==='Completed'?'Scheduled':originalStatus):selectedStatus,now=new Date().toISOString();
  let payload={quote_id:quoteId,title,service_address:quote?.service_address||'',scheduled_start:new Date(start).toISOString(),scheduled_end:$('scheduleEnd').value?new Date($('scheduleEnd').value).toISOString():null,status:interimStatus,archived_at:null,notes:$('scheduleNotes').value.trim(),assigned_to:assigned[0],assigned_installers:assigned,updated_at:now},res;
  if(existingJobId)res=await sb.from('jobs').update(payload).eq('id',existingJobId).select('id').single();else res=await sb.from('jobs').insert(payload).select('id').single();
  if(res.error){$('scheduleMessage').textContent=res.error.message;return}
  let jobId=res.data?.id||existingJobId;try{if(!/Cleaning$/.test(quote?.project_type||''))await saveScheduleMaterialPlan(jobId,quote)}catch(e){$('scheduleMessage').textContent='Job saved, but material plan failed: '+e.message;return}
  if(selectedStatus==='Completed'){
    try{
      let actualRaw=$('scheduleMaterialActualFt')?.value??'',
          finalInv=await finalizeScheduledJobInventory(jobId,actualRaw===''?null:Number(actualRaw));
      if(finalInv?.canceled){$('scheduleMessage').textContent='Completion canceled. Enter actual film used to close the job.';return}
    }catch(e){$('scheduleMessage').textContent='Job saved, but final inventory deduction failed: '+e.message;return}
    let r=await sb.from('jobs').update({status:'Completed',archived_at:now,updated_at:now}).eq('id',jobId);
    if(r.error){$('scheduleMessage').textContent='Inventory finalized, but completion failed: '+r.error.message;return}
  }
  let{error:qError}=await sb.from('quotes').update({status:selectedStatus==='Completed'?'Completed':selectedStatus==='Canceled'?'Approved':'Scheduled',assigned_to:assigned[0],updated_at:now}).eq('id',quoteId);if(qError){$('scheduleMessage').textContent='Job saved, but quote status update failed: '+qError.message;return}
  await lifecycleAfterSchedule(quoteId,selectedStatus);
  let calendarAction=calendarActionForJobStatus(selectedStatus),calendarWarning='';
  if(calendarAction){
    try{await applyCalendarStatus(jobId,selectedStatus)}
    catch(e){
      calendarWarning=e?.message||String(e);
      console.warn('Calendar sync warning:',calendarWarning);
    }
  }
  $('scheduleJobModal').classList.remove('show');
  if(calendarWarning){
    toast('Job saved successfully. Calendar sync needs attention.');
  }else{
    toast(calendarAction==='delete'?'Job saved and removed from calendar.':calendarAction==='sync'?'Job saved and calendar updated.':'Job saved. No calendar change for this status.');
  }
  await loadQuotes();await dashboard();
  if($('operations')?.classList.contains('active'))await loadOperations();
  if(calendarWarning)showCalendarSyncDiagnostic(calendarWarning);
  }catch(error){
    scheduleShowMessage(error?.message||'Unable to save job. Please retry.',true);
    toast('Scheduling failed. Please retry.');
  }finally{
    saveButton.disabled=false;saveButton.textContent='Save & Assign Job';
  }
}
async function loadOperations(){
  if(!operationsDefaultsApplied){
    if($('operationView'))$('operationView').value='all';
    if($('operationStatus'))$('operationStatus').value='';
    if($('operationRange'))$('operationRange').value='all';
    operationsDefaultsApplied=true;
  }
  let{data,error}=await sb.from('jobs').select('*,quote:quotes!jobs_quote_id_fkey(id,project_name,total_sqft,measurements,status,notes,square_catalog_item_name,customer:customers(first_name,last_name)),assignee:profiles!jobs_assigned_to_fkey(full_name,email)').order('scheduled_start',{ascending:true});if(error)return toast(error.message);let ids=[...new Set((data||[]).flatMap(j=>j.assigned_installers||[]))],people=[];if(ids.length){let r=await sb.from('profiles').select('id,full_name,email').in('id',ids);people=r.data||[]}let map=Object.fromEntries(people.map(p=>[p.id,p]));let jobs=data||[],jobIds=jobs.map(j=>j.id),plans=[];if(jobIds.length){let pr=await sb.from('job_material_plans').select('job_id,planned_linear_inches,actual_linear_inches,source,product:film_inventory_products(name)').in('job_id',jobIds);plans=pr.data||[]}let planMap=Object.fromEntries(plans.map(p=>[p.job_id,p]));operationsCache=jobs.map(j=>({...j,installer_names:(j.assigned_installers||[]).map(id=>map[id]?.full_name||map[id]?.email).filter(Boolean),material_plan:planMap[j.id]||null}));try{await loadIcloudViewEvents()}catch(e){console.warn('Calendar view refresh warning:',e)}renderOperations()}
async function refreshOperationsSchedule(){
  let b=$('refreshOperations');
  if(b){b.disabled=true;b.classList.add('is-refreshing')}
  try{
    await loadOperations();
    if(operationsSelectedDate)await renderSelectedCalendarDate();
    toast('Schedule refreshed.');
  }catch(e){
    console.error('Schedule refresh failed:',e);
    toast('Schedule refresh failed: '+(e?.message||String(e)));
  }finally{
    if(b){b.disabled=false;b.classList.remove('is-refreshing')}
  }
}
function ensureArchiveControls(){let host=$('operations')?.querySelector('.card');if(!host||$('operationView'))return;let controls=document.createElement('div');controls.className='grid2';controls.style.marginTop='12px';controls.innerHTML=`<div class="field"><label>Board View</label><select id="operationView"><option value="active">Active Jobs</option><option value="archive">Archived Jobs</option></select></div><div class="field"><label>Search Jobs</label><input id="operationSearch" placeholder="Customer, address, installer, project..."></div>`;host.appendChild(controls);$('operationView').onchange=renderOperations;$('operationSearch').oninput=renderOperations}
let operationsCalendarDate=new Date(),operationsSelectedDate=null,operationsDefaultsApplied=false;
let icloudViewEventsCache=[];
async function loadIcloudViewEvents(){
  let ids=getIcloudViewCalendarIds();
  if(!ids.length){icloudViewEventsCache=[];return}

  let range=$('operationRange')?.value||'all',
      selected=operationsSelectedDate,
      now=new Date(),
      rangeStart=null,
      rangeEnd=null;

  if(selected){
    let parts=selected.split('-').map(Number);
    rangeStart=new Date(parts[0],parts[1]-1,parts[2],0,0,0,0);
    rangeEnd=new Date(parts[0],parts[1]-1,parts[2]+1,0,0,0,0);
  }else if(range==='today'){
    rangeStart=new Date(now);rangeStart.setHours(0,0,0,0);
    rangeEnd=new Date(rangeStart.getTime()+86400000);
  }else if(range==='7'){
    rangeStart=new Date(now);rangeStart.setHours(0,0,0,0);
    rangeEnd=new Date(rangeStart.getTime()+7*86400000);
  }else if(range==='30'){
    rangeStart=new Date(now);rangeStart.setHours(0,0,0,0);
    rangeEnd=new Date(rangeStart.getTime()+30*86400000);
  }else if(range==='month'){
    let bounds=operationsMonthBounds();
    rangeStart=bounds.start;
    rangeEnd=bounds.end;
  }else{
    let jobDates=operationsCache.map(operationDisplayDate).filter(Boolean).map(x=>new Date(x)).filter(x=>!Number.isNaN(x.getTime()));
    let earliest=jobDates.length?new Date(Math.min(...jobDates.map(x=>x.getTime()))):new Date(now.getFullYear()-1,now.getMonth(),1);
    let latest=jobDates.length?new Date(Math.max(...jobDates.map(x=>x.getTime()))):now;
    rangeStart=new Date(Math.min(earliest.getTime(),new Date(now.getFullYear()-1,now.getMonth(),1).getTime()));
    rangeStart.setDate(rangeStart.getDate()-31);
    rangeEnd=new Date(Math.max(latest.getTime(),now.getTime()));
    rangeEnd.setFullYear(rangeEnd.getFullYear()+1);
    rangeEnd.setDate(rangeEnd.getDate()+31);
  }

  if(!(rangeStart instanceof Date)||Number.isNaN(rangeStart.getTime())||!(rangeEnd instanceof Date)||Number.isNaN(rangeEnd.getTime())){
    console.warn('Invalid iCloud schedule range.',{range,selected,rangeStart,rangeEnd});
    icloudViewEventsCache=[];
    return;
  }

  try{
    let{data,error}=await sb.functions.invoke('icloud-calendar-events',{body:{
      calendar_ids:ids,
      start:rangeStart.toISOString(),
      end:rangeEnd.toISOString()
    }});
    if(error||data?.ok===false)throw new Error(error?.message||data?.error||'Could not load iCloud view calendars.');
    icloudViewEventsCache=(data.events||[]).map(e=>({...e,_external:true}));
  }catch(e){
    console.warn('View-only iCloud calendar load:',e);
    icloudViewEventsCache=[];
  }
}
async function loadSelectedDayIcloudEvents(dateKey){
  let ids=getIcloudViewCalendarIds();
  if(!ids.length)return [];
  let parts=String(dateKey||'').split('-').map(Number);
  if(!parts[0]||!parts[1]||!parts[2])return [];
  let dayStart=new Date(parts[0],parts[1]-1,parts[2],0,0,0,0),
      dayEnd=new Date(parts[0],parts[1]-1,parts[2]+1,0,0,0,0);
  try{
    let{data,error}=await sb.functions.invoke('icloud-calendar-events',{body:{
      calendar_ids:ids,
      start:dayStart.toISOString(),
      end:dayEnd.toISOString()
    }});
    if(error||data?.ok===false)throw new Error(error?.message||data?.error||'Could not load iCloud events for this date.');
    return (data.events||[]).map(e=>({...e,_external:true}));
  }catch(e){
    console.warn('Selected-day iCloud load:',e);
    return [];
  }
}
function externalCalendarEventMatches(e,{ignoreRange=false}={}){
  let view=$('operationView')?.value||'active',
      status=$('operationStatus')?.value||'',
      range=$('operationRange')?.value||'7',
      search=($('operationSearch')?.value||'').toLowerCase();
  if(view==='archive'||status)return false;
  if(search&&!JSON.stringify(e).toLowerCase().includes(search))return false;
  if(!ignoreRange){
    let now=new Date(),start=new Date(now);start.setHours(0,0,0,0),end=null,d=new Date(e.start);
    if(range==='today')end=new Date(start.getTime()+86400000);
    else if(range==='7')end=new Date(start.getTime()+7*86400000);
    else if(range==='30')end=new Date(start.getTime()+30*86400000);
    else if(range==='month'){let b=operationsMonthBounds();start=b.start;end=b.end}
    if(end&&(d<start||d>=end))return false;
  }
  return true;
}


function operationDisplayDate(j){
  return j.scheduled_start||j.archived_at||j.updated_at||j.created_at||null;
}
function operationLocalDateKey(value){
  if(!value)return '';
  let d=new Date(value);
  if(Number.isNaN(d.getTime()))return '';
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function operationsMonthBounds(){
  let y=operationsCalendarDate.getFullYear(),m=operationsCalendarDate.getMonth();
  return {
    start:new Date(y,m,1,0,0,0,0),
    end:new Date(y,m+1,1,0,0,0,0)
  };
}
function operationMatchesBaseFilters(j,{ignoreRange=false}={}){
  let view=$('operationView')?.value||'active',
      status=$('operationStatus')?.value||'',
      range=$('operationRange')?.value||'7',
      search=($('operationSearch')?.value||'').toLowerCase(),
      archived=j.status==='Completed'||!!j.archived_at;

  if(view==='active'&&archived)return false;
  if(view==='archive'&&!archived)return false;
  if(status&&j.status!==status)return false;
  if(search&&!JSON.stringify(j).toLowerCase().includes(search))return false;

  if(!ignoreRange){
    let now=new Date(),start=new Date(now);start.setHours(0,0,0,0);
    let end=null,dateValue=view==='archive'?(j.archived_at||j.updated_at):j.scheduled_start;
    if(range==='today')end=new Date(start.getTime()+86400000);
    else if(range==='7')end=new Date(start.getTime()+7*86400000);
    else if(range==='30')end=new Date(start.getTime()+30*86400000);
    else if(range==='month'){
      let b=operationsMonthBounds();start=b.start;end=b.end;
    }
    if(end&&(!dateValue||new Date(dateValue)<start||new Date(dateValue)>=end))return false;
  }
  return true;
}

function renderOperationsCalendar(){
  let grid=$('operationsCalendarGrid'),label=$('operationsMonthLabel'),summary=$('operationsMonthSummary');
  if(!grid||!label)return;

  let y=operationsCalendarDate.getFullYear(),m=operationsCalendarDate.getMonth();
  let monthStart=new Date(y,m,1),monthEnd=new Date(y,m+1,1);
  label.textContent=monthStart.toLocaleDateString([],{month:'long',year:'numeric'});

  let filtered=operationsCache.filter(j=>operationMatchesBaseFilters(j,{ignoreRange:true})),
      external=icloudViewEventsCache.filter(e=>externalCalendarEventMatches(e,{ignoreRange:true})),
      byDate={};

  filtered.forEach(j=>{
    let key=operationLocalDateKey(operationDisplayDate(j));if(!key)return;
    (byDate[key]??=[]).push({kind:'job',value:j,date:operationDisplayDate(j)});
  });
  external.forEach(e=>{
    let key=operationLocalDateKey(e.start);if(!key)return;
    (byDate[key]??=[]).push({kind:'external',value:e,date:e.start});
  });

  let monthJobs=filtered.filter(j=>{let d=operationDisplayDate(j);if(!d)return false;d=new Date(d);return d>=monthStart&&d<monthEnd}),
      monthExternal=external.filter(e=>{let d=new Date(e.start);return d>=monthStart&&d<monthEnd}),
      completed=monthJobs.filter(j=>j.status==='Completed'||j.archived_at).length;
  if(summary)summary.textContent=`${monthJobs.length} job${monthJobs.length===1?'':'s'} • ${monthExternal.length} personal/calendar • ${completed} completed`;

  let firstDay=monthStart.getDay(),daysInMonth=new Date(y,m+1,0).getDate(),prevDays=new Date(y,m,0).getDate(),cells=[];
  for(let i=0;i<42;i++){
    let dayNum=i-firstDay+1,cellDate,muted=false;
    if(dayNum<1){cellDate=new Date(y,m-1,prevDays+dayNum);muted=true}
    else if(dayNum>daysInMonth){cellDate=new Date(y,m+1,dayNum-daysInMonth);muted=true}
    else cellDate=new Date(y,m,dayNum);

    let key=operationLocalDateKey(cellDate),
        entries=(byDate[key]||[]).sort((a,b)=>new Date(a.date||0)-new Date(b.date||0)),
        todayKey=operationLocalDateKey(new Date()),selected=operationsSelectedDate===key;

    cells.push(`<button class="operations-day-cell ${muted?'outside-month':''} ${key===todayKey?'is-today':''} ${selected?'is-selected':''}" data-opdate="${key}">
      <span class="day-number">${cellDate.getDate()}</span>
      <span class="day-job-count">${entries.length?`${entries.length} item${entries.length===1?'':'s'}`:''}</span>
      <span class="day-dots">${entries.slice(0,4).map(x=>x.kind==='external'?'<i class="status-dot dot-external"></i>':`<i class="status-dot dot-${String(x.value.status||'Scheduled').toLowerCase().replaceAll(' ','-')}"></i>`).join('')}</span>
      ${entries[0]?`<span class="day-preview">${esc(entries[0].kind==='external'?(entries[0].value.summary||'Calendar Event'):(entries[0].value.title||entries[0].value.quote?.project_name||'Installation'))}</span>`:''}
    </button>`);
  }
  grid.innerHTML=cells.join('');
  grid.querySelectorAll('[data-opdate]').forEach(b=>b.onclick=async()=>{
    operationsSelectedDate=b.dataset.opdate;
    renderOperationsCalendar();
    await renderSelectedCalendarDate();
    setTimeout(()=>$('operationsSelectedDayPanel')?.scrollIntoView({behavior:'smooth',block:'nearest'}),30);
  });
}

async function renderSelectedCalendarDate(){
  let panel=$('operationsSelectedDayPanel'),title=$('operationsSelectedDayTitle'),host=$('operationsSelectedDayItems');
  if(!panel||!host)return;
  if(!operationsSelectedDate){panel.classList.add('hidden');host.innerHTML='';return}

  let [yy,mm,dd]=operationsSelectedDate.split('-').map(Number),d=new Date(yy,mm-1,dd);
  title.textContent=d.toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'});
  panel.classList.remove('hidden');
  host.innerHTML='<div class="app-empty">Loading this date…</div>';

  let jobs=operationsCache.filter(j=>operationLocalDateKey(operationDisplayDate(j))===operationsSelectedDate),
      external=await loadSelectedDayIcloudEvents(operationsSelectedDate),
      entries=[...jobs.map(j=>({kind:'job',date:operationDisplayDate(j),value:j})),...external.map(e=>({kind:'external',date:e.start,value:e}))].sort((a,b)=>new Date(a.date||0)-new Date(b.date||0));

  host.innerHTML=entries.length?entries.map(entry=>{
    if(entry.kind==='external'){
      let e=entry.value,s=e.start?new Date(e.start):null,time=e.all_day?'All Day':s?.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})||'—';
      return `<div class="selected-day-row external">
        <span class="selected-day-time">${esc(time)}</span>
        <div><b>${esc(e.summary||'Calendar Event')}</b><small>${esc(e.calendar_name||'iCloud')} • VIEW ONLY${e.location?' • '+esc(e.location):''}</small>${e.description?`<small class="selected-day-description">${esc(e.description)}</small>`:''}</div>
        <span class="selected-day-type">PERSONAL</span>
      </div>`;
    }
    let j=entry.value,s=j.scheduled_start?new Date(j.scheduled_start):null,time=s?.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})||'—',
        customer=j.quote?.customer?`${j.quote.customer.first_name||''} ${j.quote.customer.last_name||''}`.trim():'';
    return `<div class="selected-day-row">
      <span class="selected-day-time">${esc(time)}</span>
      <div><b>${esc(customer||j.title||j.quote?.project_name||'Installation')}</b><small>${esc(j.service_address||j.title||'Dynamic Tintz Job')}</small></div>
      <span class="selected-day-type job">${esc(j.status||'Scheduled')}</span>
    </div>`;
  }).join(''):'<div class="app-empty">Nothing is scheduled on this date.</div>';
}

function renderUpcomingDynamicTintzJobs(){
  let host=$('operationsUpcomingList'),meta=$('operationsUpcomingMeta');
  if(!host)return;

  let now=new Date(),
      upcoming=operationsCache.filter(j=>{
        if(!j.scheduled_start)return false;
        let d=new Date(j.scheduled_start);
        if(Number.isNaN(d.getTime())||d<now)return false;
        return !['Completed','Canceled'].includes(String(j.status||''));
      }).sort((a,b)=>new Date(a.scheduled_start)-new Date(b.scheduled_start));

  if(meta)meta.textContent=`${upcoming.length} upcoming job${upcoming.length===1?'':'s'}`;

  host.innerHTML=upcoming.length?upcoming.map(j=>{
    let d=new Date(j.scheduled_start),
        day=d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}),
        time=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}),
        customer=j.quote?.customer?`${j.quote.customer.first_name||''} ${j.quote.customer.last_name||''}`.trim():'',
        film=j.material_plan?.product?.name||j.quote?.square_catalog_item_name||'';
    return `<button class="operations-upcoming-row" data-opsupcoming="${j.quote_id||''}">
      <span class="operations-upcoming-date"><small>${esc(day)}</small><b>${esc(time)}</b></span>
      <span class="operations-upcoming-copy">
        <b>${esc(customer||j.title||j.quote?.project_name||'Window Film Installation')}</b>
        <small>${esc(j.service_address||'')}${film?` • ${esc(film.replace(' Tint Install',''))}`:''}</small>
      </span>
      <span class="app-status-pill status-${String(j.status||'Scheduled').toLowerCase().replaceAll(' ','-')}">${esc(j.status||'Scheduled')}</span>
      <span class="app-chevron">›</span>
    </button>`;
  }).join(''):'<div class="app-empty">No upcoming Dynamic Tintz jobs are currently scheduled.</div>';

  host.querySelectorAll('[data-opsupcoming]').forEach(b=>b.onclick=()=>{
    let qid=b.dataset.opsupcoming;
    if(qid)openScheduleJob(qid);
  });
}

function renderOperations(){
  ensureArchiveControls();
  renderUpcomingDynamicTintzJobs();
  renderOperationsCalendar();

  let view=$('operationView')?.value||'active',
      jobs=operationsCache.filter(j=>operationMatchesBaseFilters(j)),
      external=icloudViewEventsCache.filter(e=>externalCalendarEventMatches(e));

  if(operationsSelectedDate){renderSelectedCalendarDate()}else{$('operationsSelectedDayPanel')?.classList.add('hidden')}

  // Completed jobs use their completion timestamp, not the originally scheduled date.
  // Keep the existing chronological order for other schedule views.
  const completedOnly=view==='archive'||$('operationStatus')?.value==='Completed';
  let agenda=[
    ...jobs.map(j=>({
      kind:'job',
      value:j,
      date:completedOnly?(j.archived_at||j.updated_at||j.scheduled_start||j.created_at):operationDisplayDate(j)
    }))
  ];
  agenda.sort((a,b)=>{
    let ad=new Date(a.date||0),bd=new Date(b.date||0);
    return completedOnly?bd-ad:ad-bd;
  });

  let title=$('operationsAgendaTitle'),meta=$('operationsAgendaMeta'),clear=$('operationsClearDate');
  if(title)title.textContent=view==='archive'?'Completed Job Details':view==='all'?'All Dynamic Tintz Job Details':'Filtered Dynamic Tintz Jobs';
  if(meta)meta.textContent=`${jobs.length} Dynamic Tintz job${jobs.length===1?'':'s'}`;
  if(operationsSelectedDate)clear?.classList.remove('hidden');else clear?.classList.add('hidden');

  $('operationsList').innerHTML=agenda.length?agenda.map(entry=>{
    let j=entry.value,archived=j.status==='Completed'||!!j.archived_at,
        start=j.scheduled_start?new Date(j.scheduled_start):null,
        opTime=start?start.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'—',
        opDate=start?start.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}):'',
        customer=j.quote?.customer?`${j.quote.customer.first_name||''} ${j.quote.customer.last_name||''}`.trim():'',
        film=j.material_plan?.product?.name||j.quote?.square_catalog_item_name||'';

    return `<div class="operation-card app-operation-card calendar-agenda-card">
      <div class="app-operation-top">
        ${archived?`<span class="app-time-tile completed-tile">DONE</span>`:`<span class="app-time-tile"><small>${esc(opDate)}</small>${esc(opTime)}</span>`}
        <div class="app-operation-copy">
          <h2>${esc(customer||j.title||j.quote?.project_name||'Installation')}</h2>
          <div class="muted">${esc(j.title||j.quote?.project_name||'Window Film Installation')}<br>${esc(j.service_address||'')}</div>
        </div>
        <span class="app-status-pill status-${String(j.status||'Scheduled').toLowerCase().replaceAll(' ','-')}">${archived?'Completed':esc(j.status||'Scheduled')}</span>
      </div>
      <div class="calendar-job-facts">
        <div><span>Installer</span><b>${esc(j.installer_names?.join(', ')||j.assignee?.full_name||j.assignee?.email||'Unassigned')}</b></div>
        ${j.appointment_type==='estimate'?'<div><span>Type</span><b>On-site Estimate</b></div>':`<div><span>Glass</span><b>${Number(j.quote?.total_sqft||0).toFixed(2)} sq ft</b></div>`}
        ${film?`<div><span>Film</span><b>${esc(film.replace(' Tint Install',''))}</b></div>`:''}
      </div>
      ${j.notes?`<div class="operation-notes"><b>Field Notes:</b> ${esc(j.notes)}</div>`:''}
      ${j.material_plan?`<div class="operation-notes"><b>Film Plan:</b> ${esc(j.material_plan.product?.name||'Film')} • ${invFmt(invFeet(j.material_plan.planned_linear_inches),1)} linear ft planned${j.material_plan.actual_linear_inches!=null?` • ${invFmt(invFeet(j.material_plan.actual_linear_inches),1)} ft actual`:''} • ${esc(j.material_plan.source||'manual')}</div>`:''}
      <div class="actions">
        ${archived?`<button class="btn content-create-btn" data-contentjob="${j.id}">Create Content</button><button class="btn warn" data-restorejob="${j.id}">Restore Job</button>`:
        `<button class="btn primary" data-opsedit="${j.quote_id||''}" data-estimatejob="${j.appointment_type==='estimate'?j.id:''}" data-estimatelead="${j.lead_id||''}">Edit Assignment</button>
         ${j.appointment_type==='estimate'?'':`<button class="btn" data-jobid="${j.id}" data-opsstatus="En Route">En Route</button>`}
         ${j.appointment_type==='estimate'?'':`<button class="btn" data-jobid="${j.id}" data-opsstatus="In Progress">In Progress</button>`}
         ${j.appointment_type==='estimate'?'':`<button class="btn" data-jobid="${j.id}" data-opsstatus="Completed">Complete</button>`}
         <a class="btn" target="_blank" href="https://maps.apple.com/?q=${encodeURIComponent(j.service_address||'')}">Directions</a>`}
      </div>
    </div>`;
  }).join(''):`<div class="app-empty">${view==='archive'?'No completed jobs match these filters.':'No schedule items match the selected filters.'}</div>`;

  $('operationsList').querySelectorAll('[data-opsedit]').forEach(b=>b.onclick=()=>b.dataset.estimatejob?openLeadEstimate(b.dataset.estimatelead,b.dataset.estimatejob):openScheduleJob(b.dataset.opsedit));
  $('operationsList').querySelectorAll('[data-opsstatus]').forEach(b=>b.onclick=()=>ownerUpdateJobStatus(b.dataset.jobid,b.dataset.opsstatus));
  $('operationsList').querySelectorAll('[data-restorejob]').forEach(b=>b.onclick=()=>restoreArchivedJob(b.dataset.restorejob));
  $('operationsList').querySelectorAll('[data-contentjob]').forEach(b=>b.onclick=()=>openContentStudio(b.dataset.contentjob));
}


let contentStudioJob=null,contentStudioPairs=[],contentPostVariant=0;
function contentStudioCity(address=''){
  let parts=String(address).split(',').map(x=>x.trim()).filter(Boolean);
  if(parts.length===1)return /\d/.test(parts[0])?'':parts[0];
  if(parts.length>=4)return parts[parts.length-3];
  if(parts.length>=2)return parts[parts.length-2];
  return '';
}
function contentStudioFilms(j){
  if(j?._contentStandalone)return j?._contentFilm?[String(j._contentFilm)]:[];
  let rows=j?.quote?.measurements||[];
  if(quoteIsMultiFilm(rows)){
    let names=[...new Set(rows.filter(r=>Number(r.w)>0&&Number(r.h)>0).map(r=>String(r.film_name||inventoryProductCache.find(p=>p.id===r.film_product_id)?.name||'').trim()).filter(Boolean))];
    if(names.length)return names;
  }
  return [j?.material_plan?.product?.name||j?.quote?.square_catalog_item_name||'Window Film'];
}
function contentStudioFilm(j){return contentStudioFilms(j).map(n=>String(n).replace(/\s*Tint Install\s*/ig,'').trim()).join(', ')}
function contentStudioProjectType(j){if(j?._contentStandalone)return j?._contentProjectType||'';return j?.quote?.project_type||(/commercial|office|storefront|business/i.test(j?.title||j?.quote?.project_name||'')?'Commercial':'Residential')}
function contentStudioCustomerName(j){return j?.quote?.customer?`${j.quote.customer.first_name||''} ${j.quote.customer.last_name||''}`.trim():''}
function contentStudioAutoFocus(film=''){
  film=String(film).toLowerCase();
  if(/frost|privacy/.test(film))return 'privacy';
  if(/blackout|whiteout|opaque/.test(film))return 'complete';
  if(/decorative|reed|pattern|stained|etched|rice paper|texture/.test(film))return 'decorative';
  if(/ceramic|solar|control|heat/.test(film))return 'solar';
  if(/custom/.test(film))return 'custom';
  return 'solar';
}
function contentStudioFocus(){let selected=$('contentFocus')?.value||'auto';return selected==='auto'&&contentStudioFilms(contentStudioJob).length>1?'mixed':selected==='auto'?contentStudioAutoFocus(contentStudioFilm(contentStudioJob)):selected}
function contentStudioGoal(){return String($('contentGoal')?.value||'').trim()}
function contentStudioFocusHint(){let film=contentStudioFilm(contentStudioJob),focus=contentStudioFocus(),hints={mixed:'This job used more than one film. The post will describe each film accurately, without treating privacy film like solar tint.',solar:'Post will focus on heat reduction, glare control, UV protection and comfort.',privacy:'Post will focus on privacy while preserving soft, beautiful natural light.',decorative:'Post will focus on the visual transformation, design and privacy. Add a quick goal above for the best result.',complete:'Post will focus on blocking visibility and creating complete privacy.',custom:'Tell Content Studio what this film accomplished and the post will build around that goal.'};if($('contentFocusHint'))$('contentFocusHint').textContent=`${film}: ${hints[focus]||''}`}
function contentStudioHashtags(j){
  let city=contentStudioCity(j?.service_address||j?.quote?.service_address||''),film=contentStudioFilm(j),type=contentStudioProjectType(j),focus=contentStudioFocus();
  let tags=[];
  if(focus==='mixed')tags=['#WindowFilm',/ceramic|solar/i.test(film)?'#CeramicWindowFilm':'#PrivacyWindowFilm'];
  else if(focus==='privacy')tags=['#PrivacyWindowFilm','#FrostedWindowFilm'];
  else if(focus==='decorative')tags=['#DecorativeWindowFilm','#PrivacyWindowFilm'];
  else if(focus==='complete')tags=['#PrivacyWindowFilm','#WindowFilm'];
  else if(/ceramic/i.test(film))tags=['#WindowTinting','#CeramicWindowFilm'];
  else tags=['#WindowTinting','#WindowFilm'];
  tags.push(city?'#'+city.replace(/[^a-z0-9]/gi,'')+'TX':'#DFW',type==='Commercial'?'#CommercialWindowTinting':'#DFWHomes','#DynamicTintz');
  return tags.slice(0,5).join(' ');
}
function contentStudioPostText(j,variant=0){
  let city=contentStudioCity(j?.service_address||j?.quote?.service_address||''),film=contentStudioFilm(j),type=contentStudioProjectType(j),home=type==='Commercial'?'business':'home',focus=contentStudioFocus(),goal=contentStudioGoal(),i=variant%3;
  let place=city?` in ${city}`:'',filmLabel=film||'window film';
  let intro='',detail='',close='';
  if(focus==='mixed'){
    let groups=quoteFilmBreakdown(j?.quote?.measurements||[]);
    let pieces=groups.map(b=>{let name=String(b.film_name||'window film').replace(/\s*Tint Install\s*/ig,'').trim();let area=b.areas.filter(Boolean).slice(0,2).join(' and ');return `${name}${area?' on the '+area:''}`});
    let installed=pieces.length>1?pieces.slice(0,-1).join(', ')+(pieces.length>2?', and ':' and ')+pieces.at(-1):(pieces[0]||filmLabel);
    intro=[`This is why I don't recommend the same film for every window in a ${home}.`,`We just finished a ${home}${place} that needed a few different film types.`,`Not every window has the same job to do. This project${place} is a good example.`][i];
    detail=`We installed ${installed}.`;
    let ceramic=groups.some(g=>/ceramic|solar/i.test(g.film_name)),privacy=groups.some(g=>/frost|privacy/i.test(g.film_name)),opaque=groups.some(g=>/blackout|whiteout/i.test(g.film_name));
    detail+=' '+(ceramic&&privacy?'Ceramic helps manage the heat and glare. Frost gives you privacy in the spots that need it without taking away the natural light.':ceramic&&opaque?'Ceramic helps with heat and glare where you still want the view. The opaque film handles the areas where blocking visibility is the priority.':privacy?'The privacy film obscures the view through the glass while still letting soft daylight into those spaces.':ceramic?'We chose the shades for each set of windows instead of forcing one look across the whole property.':'Different glass, different goals. The film should match what you actually need from each window.');
    close=[`If you're dealing with a couple different window issues in the same place, send me some photos. I'll help you figure out what makes sense.`,`It's not about selling the same film for every piece of glass. It's about choosing the right one for the job.`,`If you've got a project like this, reach out. We can go through the windows and figure out the best fit.`][i];
  }else if(focus==='privacy'){
    intro=[`A little privacy can make a huge difference without changing the whole room.`,`Finished up a privacy film project${place}.`,`Here's a good example of getting more privacy without covering up the windows.`][i];
    detail=[`We installed ${filmLabel} to obscure the view through the glass while still letting soft natural light into the space.`,`This is ${filmLabel}. It's a clean way to make glass more private without replacing it or keeping the blinds closed all day.`,`We used ${filmLabel} where the priority was privacy, but we still wanted the daylight coming through.`][i];
    close=[`Bathrooms, sidelights, doors, interior glass. If you've got a spot like that, send me a picture and I'll tell you what I'd recommend.`,`Sometimes you don't need new glass. You just need the right film.`,`If you're trying to solve a privacy issue, send me a couple photos and we'll go over your options.`][i];
  }else if(focus==='decorative'){
    intro=[`This one was all about the finished look.`,`Sometimes the glass itself is the detail that pulls a space together.`,`Another custom glass project${place} finished up.`][i];
    detail=[`We installed ${filmLabel} to give the glass a more intentional, finished appearance.`,`We used ${filmLabel} to change the look of the glass without having to replace it.`,`A decorative film like ${filmLabel} can completely change the character of a door, window, or interior glass panel.`][i];
    close=[`If you have a specific look in mind, send me a reference photo. We can see what film gets us closest.`,`The details matter on projects like this. That's what we focus on.`,`If you've got a glass design idea, I'd be glad to take a look.`][i];
  }else if(focus==='complete'){
    intro=[`Some windows need privacy, period.`,`Not every window needs to keep a view through it.`,`Finished a specialty privacy film installation${place}.`][i];
    detail=[`We installed ${filmLabel} where blocking visibility through the glass was the goal.`,`This is ${filmLabel}, used when you want the view through the glass blocked and a clean finished appearance.`,`We used ${filmLabel} to give this glass a consistent, opaque finish instead of leaving it see-through.`][i];
    close=[`If you've got a window or door where privacy comes first, send me a photo and we'll talk through it.`,`There are different ways to handle privacy. The right one depends on what you need the glass to do.`,`Need a more complete privacy solution? Send me a few details and I'll point you in the right direction.`][i];
  }else if(focus==='custom'&&goal){
    intro=[`Every job's a little different. This one had a specific goal.`,`A custom film project${place} we just wrapped up.`,`This is why I like figuring out what a customer actually needs before picking a film.`][i];
    detail=`We installed ${filmLabel} with one thing in mind: ${goal.replace(/[.!]+$/,'')}.`;
    close=[`If you've got something similar in mind, send me a few pictures and we'll see what makes sense.`,`The right result starts with choosing the right film for the glass.`,`If you're not sure which film would accomplish what you want, that's exactly what I can help with.`][i];
  }else{
    intro=[`Just finished a ${home}${place} with ${filmLabel}.`,`Here's a look at a recent ${filmLabel} installation${place}.`,`A good window film installation isn't just about how dark the glass looks.`][i];
    detail=[`Ceramic and solar control film can help with the Texas heat and glare without making every room feel closed off. The right shade depends on the windows and how much light you want to keep.`,`We used ${filmLabel} to help manage the sun coming through the glass. The goal is a more comfortable space while keeping the finished look clean.`,`With ${filmLabel}, we're looking at how the glass performs, not just how it looks. Heat, glare, natural light, and the finished appearance all matter.`][i];
    close=[`If you've got a room that's getting hammered by the sun, send me a few pictures and dimensions. I'll help you figure out what film makes sense.`,`No need to guess at film shades. Tell me what you're trying to fix and we can go through the options.`,`If you're considering tint for your home or business, reach out. I'll walk you through the films and what each one actually does.`][i];
  }
  if(goal&&focus!=='custom'&&focus!=='mixed')detail+=` The specific goal here was ${goal.replace(/[.!]+$/,'')}.`;
  if(goal&&focus==='mixed')detail+=` The goal was ${goal.replace(/[.!]+$/,'')}.`;
  return `${intro}\n\n${detail}\n\n${close}\n\nDynamicTintz.com\n\n${contentStudioHashtags(j)}`;
}

function contentPairMarkup(pair,index){return `<div class="content-pair" data-content-pair="${pair.id}"><div class="content-pair-top"><b>Pair ${index+1}</b>${contentStudioPairs.length>1?`<button class="btn mini danger" data-content-remove="${pair.id}">Remove</button>`:''}</div><div class="content-upload-grid"><label class="content-upload ${pair.beforeUrl?'has-image':''}" data-upload-wrap="before"><input type="file" accept="image/*" data-content-file="before" data-pair-id="${pair.id}"><img src="${pair.beforeUrl||''}" alt="Before preview"><span class="content-upload-label"><b>BEFORE</b><span>Tap to choose photo</span></span></label><label class="content-upload ${pair.afterUrl?'has-image':''}" data-upload-wrap="after"><input type="file" accept="image/*" data-content-file="after" data-pair-id="${pair.id}"><img src="${pair.afterUrl||''}" alt="After preview"><span class="content-upload-label"><b>AFTER</b><span>Tap to choose photo</span></span></label></div><div class="content-output">${pair.outputUrl?`<img src="${pair.outputUrl}" alt="Finished before and after"><div class="content-studio-actions" style="margin-top:8px"><button class="btn primary mini" data-content-download="${pair.id}">Save Image</button><button class="btn mini" data-content-share-image="${pair.id}">Share Image</button></div>`:`<div class="content-preview-empty">Add both photos and DT OS will build the finished before and after.</div>`}</div></div>`}
function renderContentPairs(){let box=$('contentPairs');if(!box)return;box.innerHTML=contentStudioPairs.map(contentPairMarkup).join('');box.querySelectorAll('[data-content-file]').forEach(inp=>inp.onchange=e=>contentStudioFileSelected(e.target));box.querySelectorAll('[data-content-remove]').forEach(b=>b.onclick=()=>removeContentPair(b.dataset.contentRemove));box.querySelectorAll('[data-content-download]').forEach(b=>b.onclick=()=>downloadContentImage(b.dataset.contentDownload));box.querySelectorAll('[data-content-share-image]').forEach(b=>b.onclick=()=>shareContentImage(b.dataset.contentShareImage));}
function addContentPair(){contentStudioPairs.push({id:String(Date.now())+Math.random().toString(16).slice(2),beforeFile:null,afterFile:null,beforeUrl:'',afterUrl:'',blob:null,outputUrl:''});renderContentPairs()}
function removeContentPair(id){let p=contentStudioPairs.find(x=>x.id===id);[p?.beforeUrl,p?.afterUrl,p?.outputUrl].forEach(u=>{if(u)URL.revokeObjectURL(u)});contentStudioPairs=contentStudioPairs.filter(x=>x.id!==id);renderContentPairs()}
async function contentStudioFileSelected(input){let p=contentStudioPairs.find(x=>x.id===input.dataset.pairId),side=input.dataset.contentFile,file=input.files?.[0];if(!p||!file)return;let key=side+'Url';if(p[key])URL.revokeObjectURL(p[key]);p[side+'File']=file;p[key]=URL.createObjectURL(file);renderContentPairs();if(p.beforeFile&&p.afterFile)await generateContentPair(p.id)}
function loadContentImage(file){return new Promise((resolve,reject)=>{let img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=URL.createObjectURL(file)})}
function drawContentCover(ctx,img,x,y,w,h){let scale=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/scale,sh=h/scale,sx=(img.naturalWidth-sw)/2,sy=(img.naturalHeight-sh)/2;ctx.drawImage(img,sx,sy,sw,sh,x,y,w,h)}
async function generateContentPair(id){let p=contentStudioPairs.find(x=>x.id===id);if(!p?.beforeFile||!p?.afterFile)return;try{let [before,after]=await Promise.all([loadContentImage(p.beforeFile),loadContentImage(p.afterFile)]),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),W=1600,H=1000,photoH=870;canvas.width=W;canvas.height=H;ctx.fillStyle='#071315';ctx.fillRect(0,0,W,H);drawContentCover(ctx,before,0,0,W/2,photoH);drawContentCover(ctx,after,W/2,0,W/2,photoH);ctx.fillStyle='rgba(0,0,0,.62)';ctx.fillRect(0,0,220,70);ctx.fillRect(W/2,0,220,70);ctx.fillStyle='#fff';ctx.font='bold 32px Arial';ctx.fillText('BEFORE',28,47);ctx.fillText('AFTER',W/2+28,47);ctx.fillStyle='#18d6d1';ctx.fillRect(W/2-3,0,6,photoH);let logo=new Image();logo.src='dynamic-tintz-mark.png';await new Promise(r=>{logo.onload=r;logo.onerror=r});if(logo.naturalWidth)ctx.drawImage(logo,35,892,76,76);ctx.fillStyle='#fff';ctx.font='bold 31px Arial';ctx.fillText('DYNAMIC TINTZ',130,925);let meta=[contentStudioCity(contentStudioJob?.service_address||''),contentStudioFilm(contentStudioJob)].filter(Boolean).join('  •  ');if(meta){ctx.fillStyle='#9eb4ba';ctx.font='22px Arial';ctx.fillText(meta,130,958,1080)}ctx.textAlign='right';ctx.fillStyle='#18d6d1';ctx.font='bold 23px Arial';ctx.fillText('DynamicTintz.com',W-38,940);ctx.textAlign='left';let blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.92));if(p.outputUrl)URL.revokeObjectURL(p.outputUrl);p.blob=blob;p.outputUrl=URL.createObjectURL(blob);renderContentPairs()}catch(e){toast('Could not create image: '+e.message)}}
function contentImageFilename(id){let i=contentStudioPairs.findIndex(x=>x.id===id)+1,city=contentStudioCity(contentStudioJob?.service_address||'');return `Dynamic-Tintz-${city?city.replace(/[^a-z0-9]/gi,'-')+'-':''}Before-After-${i}.jpg`}
async function downloadContentImage(id){let p=contentStudioPairs.find(x=>x.id===id);if(!p?.outputUrl)return;let mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||navigator.maxTouchPoints>1,file=p.blob?new File([p.blob],contentImageFilename(id),{type:'image/jpeg'}):null;try{if(mobile&&file&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Dynamic Tintz Before & After'});return}}catch(e){if(e.name==='AbortError')return}let a=document.createElement('a');a.href=p.outputUrl;a.download=contentImageFilename(id);document.body.appendChild(a);a.click();a.remove()}
async function shareContentImage(id){let p=contentStudioPairs.find(x=>x.id===id);if(!p?.blob)return;let file=new File([p.blob],contentImageFilename(id),{type:'image/jpeg'});try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'Dynamic Tintz Before & After'});else downloadContentImage(id)}catch(e){if(e.name!=='AbortError')downloadContentImage(id)}}
function generateContentPost(regen=false){if(!contentStudioJob)return;if(regen)contentPostVariant++;contentStudioFocusHint();$('contentSocialPost').value=contentStudioPostText(contentStudioJob,contentPostVariant)}
async function copyContentPost(){let t=$('contentSocialPost')?.value||'';if(!t)return toast('Generate the post first.');await navigator.clipboard.writeText(t);toast('Social post copied.')}
async function shareContentPost(){let t=$('contentSocialPost')?.value||'';if(!t)return toast('Generate the post first.');try{if(navigator.share)await navigator.share({title:'Dynamic Tintz Post',text:t});else await copyContentPost()}catch(e){if(e.name!=='AbortError')await copyContentPost()}}
let contentStudioLinkedJobs=[];
async function loadContentStudioPage(){
  if(!owner())return;
  const sel=$('contentJobLink');
  if(!sel)return;
  const previous=sel.value;
  sel.innerHTML='<option value="">Loading jobs...</option>';
  // Content Studio must load its own jobs. The Operations cache may be empty
  // when this page is opened directly after login.
  const {data:jobRows,error:jobError}=await sb.from('jobs').select('*');
  if(jobError){
    console.warn('Content Studio job loading failed:',jobError);
    sel.innerHTML='<option value="">Could not load jobs</option>';
    toast('Could not load jobs: '+jobError.message);
    return;
  }
  const jobs=jobRows||[];
  const quoteIds=[...new Set(jobs.map(j=>j.quote_id).filter(Boolean))];
  let quotes=[];
  if(quoteIds.length){
    const result=await sb.from('quotes').select('id,project_name,project_type,measurements,square_catalog_item_name,service_address,customer_id').in('id',quoteIds);
    if(result.error)console.warn('Content Studio quote details unavailable:',result.error);
    else quotes=result.data||[];
  }
  const customerIds=[...new Set(quotes.map(q=>q.customer_id).filter(Boolean))];
  let customers=[];
  if(customerIds.length){
    const result=await sb.from('customers').select('id,first_name,last_name').in('id',customerIds);
    if(result.error)console.warn('Content Studio customer names unavailable:',result.error);
    else customers=result.data||[];
  }
  let plans=[];
  if(jobs.length){
    const result=await sb.from('job_material_plans').select('job_id,product:film_inventory_products(name)').in('job_id',jobs.map(j=>j.id));
    if(result.error)console.warn('Content Studio film plan details unavailable:',result.error);
    else plans=result.data||[];
  }
  const quoteMap=new Map(quotes.map(q=>[q.id,q]));
  const customerMap=new Map(customers.map(c=>[c.id,c]));
  const planMap=new Map(plans.map(p=>[p.job_id,p]));
  contentStudioLinkedJobs=jobs.map(j=>{
    const cached=operationsCache.find(o=>String(o.id)===String(j.id));
    const quote=quoteMap.get(j.quote_id)||cached?.quote||null;
    return {...(cached||{}),...j,quote:quote?{...quote,customer:customerMap.get(quote.customer_id)||quote.customer||null}:null,material_plan:planMap.get(j.id)||cached?.material_plan||null};
  }).sort((a,b)=>new Date(b.scheduled_start||b.created_at||0)-new Date(a.scheduled_start||a.created_at||0));
  sel.innerHTML='<option value="">'+(contentStudioLinkedJobs.length?'Select a job...':'No jobs found')+'</option>'+contentStudioLinkedJobs.map(j=>{
    const customer=contentStudioCustomerName(j)||j.title||j.quote?.project_name||'Job';
    const city=contentStudioCity(j.service_address||j.quote?.service_address||'');
    const date=j.scheduled_start?new Date(j.scheduled_start).toLocaleDateString():'';
    return `<option value="${esc(j.id)}">${esc([customer,city,date].filter(Boolean).join(' • '))}</option>`;
  }).join('');
  if([...sel.options].some(o=>o.value===previous))sel.value=previous;
}
function openStandaloneContentStudio(){
  let city=String($('contentManualCity')?.value||'').trim(),film=String($('contentManualFilm')?.value||'').trim(),type=String($('contentManualProject')?.value||'').trim();
  contentStudioJob={_contentStandalone:true,_contentFilm:film,_contentProjectType:type,service_address:city,title:'Standalone Content'};
  contentStudioPairs=[];contentPostVariant=0;
  $('contentStudioCustomer').textContent='Standalone Content';
  let meta=[city&&['City',city],film&&['Film',film],type&&['Project',type]].filter(Boolean);
  $('contentStudioMeta').innerHTML=meta.length?meta.map(x=>`<div><span>${x[0]}</span><b>${esc(x[1])}</b></div>`).join(''):'<div class="content-meta-empty"><b>Branded only</b><span>No job details entered. Your image will keep the same Dynamic Tintz layout without city or film.</span></div>';
  if($('contentFocus'))$('contentFocus').value='auto';if($('contentGoal'))$('contentGoal').value='';contentStudioFocusHint();
  $('contentSocialPost').value='';$('contentStudioModal').classList.add('show');addContentPair();
}
function linkContentStudioJob(){let id=$('contentJobLink')?.value;if(!id)return toast('Choose a job to link first.');openContentStudio(id)}
function closeContentStudio(){contentStudioPairs.forEach(p=>[p.beforeUrl,p.afterUrl,p.outputUrl].forEach(u=>{if(u)URL.revokeObjectURL(u)}));contentStudioPairs=[];contentStudioJob=null;$('contentStudioModal')?.classList.remove('show')}
function openContentStudio(jobId){let j=contentStudioLinkedJobs.find(x=>String(x.id)===String(jobId))||operationsCache.find(x=>String(x.id)===String(jobId));if(!j)return toast('Completed job not found.');contentStudioJob=j;contentStudioPairs=[];contentPostVariant=0;let customer=contentStudioCustomerName(j),city=contentStudioCity(j.service_address||j.quote?.service_address||''),film=contentStudioFilm(j),type=contentStudioProjectType(j);$('contentStudioCustomer').textContent=customer||j.title||j.quote?.project_name||'Completed Job';$('contentStudioMeta').innerHTML=`<div><span>City</span><b>${esc(city||'Not found')}</b></div><div><span>Film</span><b>${esc(film)}</b></div><div><span>Project</span><b>${esc(type)}</b></div>`;if($('contentFocus'))$('contentFocus').value='auto';if($('contentGoal'))$('contentGoal').value='';contentStudioFocusHint();$('contentSocialPost').value=contentStudioPostText(j,0);$('contentStudioModal').classList.add('show');addContentPair()}

async function ownerUpdateJobStatus(jobId,status){let j=operationsCache.find(x=>x.id===jobId);if(!j)return toast('Job not found.');if(status==='Completed'){if(!confirm('Mark this job completed and move it to the archive?\n\nYou will confirm the actual film used before inventory is finalized.'))return;try{let f=await finalizeScheduledJobInventory(j.id);if(f?.canceled)return toast('Completion canceled. Inventory was not changed.')}catch(e){return toast('Inventory finalization failed: '+e.message)}}let now=new Date().toISOString(),{error}=await sb.from('jobs').update({status,archived_at:status==='Completed'?now:null,updated_at:now}).eq('id',j.id);if(error)return toast(error.message);if(j.quote_id)await sb.from('quotes').update({status:status==='Completed'?'Completed':'Scheduled',updated_at:now}).eq('id',j.quote_id);let calendarAction=calendarActionForJobStatus(status);if(calendarAction){try{await applyCalendarStatus(j.id,status)}catch(e){console.warn('Calendar sync warning:',e)}}toast(status==='Completed'?'Job completed and archived.':status==='Canceled'?'Job canceled and removed from calendar.':`Job marked ${status}.`);await loadOperations();dashboard()}
async function restoreArchivedJob(jobId){let j=operationsCache.find(x=>x.id===jobId);if(!j)return toast('Archived job not found.');if(!confirm('Restore this job to the active Operations board?'))return;let now=new Date().toISOString(),{error}=await sb.from('jobs').update({status:'Scheduled',archived_at:null,updated_at:now}).eq('id',jobId);if(error)return toast(error.message);if(j.quote_id)await sb.from('quotes').update({status:'Scheduled',updated_at:now}).eq('id',j.quote_id);toast('Job restored to Active Jobs.');await loadOperations();dashboard()}
async function openCloudQuote(id,options={}){$('quoteBuilderPanel')?.setAttribute('open','');let{data:q,error}=await sb.from('quotes').select('*,customer:customers(*)').eq('id',id).single();if(error)return toast(error.message);if(/Cleaning$/.test(q.project_type||''))return openCareQuote(id);$('careBuilderPanel').open=false;editingQuoteId=q.id;editingCustomerId=q.customer_id;$('qFirst').value=q.customer?.first_name||'';$('qLast').value=q.customer?.last_name||'';$('qEmail').value=q.customer?.email||'';$('qPhone').value=q.customer?.phone||'';$('qAddress').value=q.service_address||'';$('qProject').value=q.project_name||'';$('qType').value=q.project_type||'Residential';if($('qSquareItem')){
  let canonical=q.square_catalog_item_name||'25% Ceramic Tint Install';
  try{
    let products=inventoryProductCache.length?inventoryProductCache:await inventoryProducts(),
        product=resolveInventoryProduct(products,q,{});
    if(product)canonical=product.name;
  }catch{}
  $('qSquareItem').value=[...$('qSquareItem').options].some(o=>o.value===canonical)?canonical:'25% Ceramic Tint Install';
}quoteAddons=normalizeAddons(q.additional_services||[]);renderQuoteAddons();$('qStatus').value=q.status||'New Lead';$('qMiles').value=q.miles||0;quoteMilesManual=true;setMileageAutoStatus('Stored mileage from this quote');$('qLead').value=q.customer?.lead_source||'Other';$('qNotes').value=q.notes||'';measures=await loadPropertyWindows(q.customer_id,q.service_address,Array.isArray(q.measurements)?q.measurements:[{id:1,area:'',w:0,h:0,qty:1}]);quoteMasterRows=measures;scopeRevisionPending=false;const activeKeys=new Set((q.measurements||[]).map(r=>[r.id,r.area,r.w,r.h,r.qty].join('|')));measures.forEach(r=>r.included=activeKeys.has([r.id,r.area,r.w,r.h,r.qty].join('|')));multiFilmEnabled=quoteIsMultiFilm(measures);if($('qMultiFilm'))$('qMultiFilm').value=multiFilmEnabled?'yes':'no';if($('qMultiFilmHint'))$('qMultiFilmHint').textContent=multiFilmEnabled?'Select the inventory film beneath each room. Measurements and pricing stay the same.':'No changes to your normal single-film quote.';if(multiFilmEnabled&&!inventoryProductCache.length)inventoryProducts().then(renderMeasures).catch(()=>{});nextMeasure=Math.max(0,...measures.map(x=>Number(x.id)||0))+1;renderMeasures();calculateQuote();saveQuoteDraftLocal();
  if(options.jumpToMeasurements!==false){
    setTimeout(()=>{
      let target=$('quoteMeasurementsCard')||$('qSqft');
      target?.scrollIntoView({behavior:'smooth',block:'start'});
    },120);
    toast('Quote loaded — jumped to measurements.');
  }}
let shortcutResponseMode='standard';
function shortcutInMode(s){
  const category=s.category||'Custom';
  if(shortcutResponseMode==='ayala')return category.startsWith('Nick Ayala | ');
  if(shortcutResponseMode==='menus')return category.startsWith('Service Menu | ');
  return !category.startsWith('Nick Ayala | ')&&!category.startsWith('Service Menu | ');
}
function shortcutCategories(){return ['All',...new Set(shortcutData.filter(shortcutInMode).map(s=>s.category||'Custom'))]}
function populateShortcutCategories(){
  let select=$('shortcutCategoryFilter');
  if(!select)return;
  let current=select.value||'All';
  select.innerHTML=shortcutCategories().map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  select.value=shortcutCategories().includes(current)?current:'All';
}
function renderShortcuts(){
  document.querySelectorAll('[data-response-mode]').forEach(b=>b.classList.toggle('primary',b.dataset.responseMode===shortcutResponseMode));
  const modeNote=$('shortcutModeNote');
  if(modeNote){
    modeNote.textContent=shortcutResponseMode==='ayala'
      ?'Value-focused Dynamic Tintz scripts inspired by negotiation principles, not direct Nick Ayala quotations.'
      :shortcutResponseMode==='menus'
        ?'Upfront pricing menus for tinting and window cleaning. Choose a category, copy, and send. Photos help confirm the final quote.'
        :'';
    modeNote.style.display=shortcutResponseMode==='standard'?'none':'';
  }
  populateShortcutCategories();
  let q=($('shortcutSearch')?.value||'').toLowerCase().trim(),category=$('shortcutCategoryFilter')?.value||'All';
  let filtered=shortcutData.filter(s=>shortcutInMode(s)&&(category==='All'||(s.category||'Custom')===category)&&(s.key.toLowerCase().includes(q)||(s.category||'').toLowerCase().includes(q)||s.text.toLowerCase().includes(q)));
  $('shortcutCountLabel').textContent=`${filtered.length} response${filtered.length===1?'':'s'}`;
  $('shortcutList').innerHTML=filtered.length?filtered.map(s=>{let i=shortcutData.indexOf(s);return `<div class="item shortcut-card"><div class="head"><div><h2>/${esc(s.key)}</h2><span class="pill">${esc(s.category||'Custom')}</span></div><div class="actions"><button class="btn primary" data-copyshortcut="${i}">Copy</button><button class="btn" data-editshortcut="${i}">Edit</button></div></div><div class="shortcut-message">${esc(s.text)}</div></div>`}).join(''):'<div class="card muted">No matching responses.</div>';
  $('shortcutList').querySelectorAll('[data-copyshortcut]').forEach(b=>b.onclick=()=>navigator.clipboard.writeText(shortcutData[Number(b.dataset.copyshortcut)].text).then(()=>toast('Response copied')));
  $('shortcutList').querySelectorAll('[data-editshortcut]').forEach(b=>b.onclick=()=>openShortcut(Number(b.dataset.editshortcut)));
}
function setResponseMode(mode){shortcutResponseMode=['standard','ayala','menus'].includes(mode)?mode:'standard';if($('shortcutSearch'))$('shortcutSearch').value='';if($('shortcutCategoryFilter'))$('shortcutCategoryFilter').value='All';renderShortcuts()}
function openShortcut(i=null){
  $('shortcutIndex').value=i===null?'':i;
  $('shortcutModalTitle').textContent=i===null?'Add Shortcut':'Edit Shortcut';
  $('shortcutKey').value=i===null?'':shortcutData[i].key;
  $('shortcutText').value=i===null?'':shortcutData[i].text;
  $('shortcutCategory').value=i===null?'Custom':(shortcutData[i].category||'Custom');
  $('shortcutModal').classList.add('show');
}
function saveShortcut(){
  let i=$('shortcutIndex').value,x={key:$('shortcutKey').value.trim().toLowerCase().replace(/^\/+/,''),category:$('shortcutCategory').value.trim()||'Custom',text:$('shortcutText').value.trim(),builtin:false};
  if(!x.key||!x.text)return toast('Keyword and message are required.');
  if(i==='')shortcutData.push(x);else shortcutData[Number(i)]={...shortcutData[Number(i)],...x};
  localStorage.setItem('dt.cloud.shortcuts',JSON.stringify(shortcutData));
  $('shortcutModal').classList.remove('show');
  renderShortcuts();
  toast('Shortcut saved');
}
function refreshBuiltInShortcuts(){
  if(!confirm('Refresh the built-in Dynamic Tintz responses? Your custom shortcuts will be preserved.'))return;
  let custom=shortcutData.filter(s=>!s.builtin&&!defaultShortcuts.some(d=>d.key===s.key));
  shortcutData=[...defaultShortcuts,...custom];
  localStorage.setItem('dt.cloud.shortcuts',JSON.stringify(shortcutData));
  localStorage.setItem('dt.cloud.shortcuts.version',SHORTCUT_LIBRARY_VERSION);
  renderShortcuts();
  toast('Built-in responses refreshed');
}


function setupEmployeeAdmin(){
  if(!owner()||$('employeeAdminCard'))return;
  let account=$('account');
  if(!account)return;
  let card=document.createElement('div');
  card.id='employeeAdminCard';
  card.className='card';
  card.innerHTML=`
    <div class="head">
      <div>
        <h2>Employee Access</h2>
        <div class="muted">Create accounts, assign roles, change temporary passwords, and disable access.</div>
      </div>
      <button class="btn primary" id="addEmployeeAccount">Add Employee</button>
    </div>
    <div id="employeeAdminMessage" class="muted" style="margin:12px 0"></div>
    <div id="employeeAdminList"><div class="muted">Open Account to load employees.</div></div>`;
  account.appendChild(card);
  $('addEmployeeAccount').onclick=()=>openEmployeeEditor();
}
async function callUserAdmin(action,payload={}){
  // Keep the existing manage-users API contract. The server may return a useful
  // error JSON response with non-2xx statuses; Supabase's default message hides it.
  const {data,error}=await sb.functions.invoke('manage-users',{body:{action,...payload}});
  if(error){
    const detail=String(await functionErrorDetail(error,'Employee management request failed')||'').trim();
    const status=Number(error?.context?.status)||0;
    const generic=/^Edge Function returned a non-2xx status code$/i.test(detail);
    let message=generic?'Employee management request was rejected by the server.':detail;
    if(status&&!message.includes(`HTTP ${status}`))message+=` (HTTP ${status})`;
    if(generic)message+=' Check Supabase → Edge Functions → manage-users → Logs for the server-side reason.';
    throw new Error(message||'Employee management request failed.');
  }
  if(data?.error||data?.ok===false){
    const reason=data?.error;
    const detail=typeof reason==='string'?reason:reason?.message||data?.message||'Employee management request was not successful.';
    throw new Error(String(detail));
  }
  return data||{};
}
async function loadEmployeeAdmin(){
  if(!owner()||!$('employeeAdminList'))return;
  $('employeeAdminMessage').textContent='Loading employee accounts…';
  try{
    let result=await callUserAdmin('list');
    let users=result.users||[];
    $('employeeAdminMessage').textContent=`${users.length} account${users.length===1?'':'s'}`;
    $('employeeAdminList').innerHTML=users.length?users.map(u=>`
      <div class="item">
        <div class="head">
          <div>
            <h2>${esc(u.full_name||u.email||'Employee')}</h2>
            <div class="muted">${esc(u.email||'')} ${u.username?`• @${esc(u.username)}`:''}</div>
          </div>
          <span class="pill">${u.active===false?'Disabled':esc(u.role||'installer')}</span>
        </div>
        <div class="actions">
          <button class="btn" data-useredit="${u.id}">Manage</button>
          <button class="btn" data-userpassword="${u.id}">Set Temporary Password</button>
          <button class="btn ${u.active===false?'primary':'danger'}" data-useractive="${u.id}" data-active="${u.active===false?'true':'false'}">${u.active===false?'Reactivate':'Disable'}</button>
        </div>
      </div>`).join(''):'<div class="muted">No employee accounts found.</div>';
    window._adminUsers=users;
    $('employeeAdminList').querySelectorAll('[data-useredit]').forEach(b=>b.onclick=()=>openEmployeeEditor(window._adminUsers.find(u=>u.id===b.dataset.useredit)));
    $('employeeAdminList').querySelectorAll('[data-userpassword]').forEach(b=>b.onclick=()=>setEmployeePassword(b.dataset.userpassword));
    $('employeeAdminList').querySelectorAll('[data-useractive]').forEach(b=>b.onclick=()=>setEmployeeActive(b.dataset.useractive,b.dataset.active==='true'));
  }catch(e){
    $('employeeAdminMessage').textContent=e.message||'Could not load employee accounts.';
  }
}
function ensureEmployeeModal(){
  if($('employeeAdminModal'))return;
  let modal=document.createElement('div');
  modal.id='employeeAdminModal';
  modal.className='modal';
  modal.innerHTML=`<div class="modal-card">
    <div class="head"><h2 id="employeeAdminModalTitle">Add Employee</h2><button class="btn" id="closeEmployeeAdminModal">Close</button></div>
    <input id="employeeAdminId" type="hidden">
    <label>Full Name<input id="employeeAdminName" autocomplete="off"></label>
    <label>Email<input id="employeeAdminEmail" type="email" autocomplete="off"></label>
    <label>Username<input id="employeeAdminUsername" autocomplete="off" placeholder="justin"></label>
    <label>Role<select id="employeeAdminRole"><option value="installer">Installer</option><option value="office">Office</option><option value="sales">Sales Rep</option><option value="manager">Manager</option><option value="owner">Owner</option></select></label>
    <label id="employeePasswordLabel">Temporary Password<input id="employeeAdminPassword" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label>
    <div class="actions"><button class="btn primary" id="saveEmployeeAdmin">Save Employee</button></div>
    <div id="employeeAdminModalMessage" class="muted" style="margin-top:10px"></div>
  </div>`;
  document.body.appendChild(modal);
  $('closeEmployeeAdminModal').onclick=()=>modal.classList.remove('show');
  $('saveEmployeeAdmin').onclick=saveEmployeeAdmin;
}
function openEmployeeEditor(user=null){
  ensureEmployeeModal();
  $('employeeAdminId').value=user?.id||'';
  $('employeeAdminName').value=user?.full_name||'';
  $('employeeAdminEmail').value=user?.email||'';
  $('employeeAdminUsername').value=user?.username||'';
  $('employeeAdminRole').value=user?.role||'installer';
  $('employeeAdminPassword').value='';
  $('employeeAdminEmail').disabled=!!user;
  $('employeePasswordLabel').style.display=user?'none':'block';
  $('employeeAdminModalTitle').textContent=user?'Manage Employee':'Add Employee';
  $('employeeAdminModalMessage').textContent='';
  $('employeeAdminModal').classList.add('show');
}
async function saveEmployeeAdmin(){
  const button=$('saveEmployeeAdmin');
  if(button.disabled)return; // Prevent double-submitting an Auth user creation.
  const id=$('employeeAdminId').value;
  const name=$('employeeAdminName').value.trim();
  const email=$('employeeAdminEmail').value.trim();
  const username=$('employeeAdminUsername').value.trim().toLowerCase();
  const role=$('employeeAdminRole').value;
  const password=$('employeeAdminPassword').value;
  const message=$('employeeAdminModalMessage');
  if(!name||!email||!username){message.textContent='Name, email, and username are required.';return}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){message.textContent='Enter a valid employee email address.';return}
  if(!id&&password.length<8){message.textContent='Temporary password must be at least 8 characters.';return}
  button.disabled=true;
  button.textContent=id?'Saving…':'Creating account…';
  message.textContent=id?'Updating employee…':'Creating employee account…';
  try{
    if(id)await callUserAdmin('update_profile',{user_id:id,full_name:name,username,role});
    else await callUserAdmin('create',{full_name:name,email,username,role,password});
    $('employeeAdminModal').classList.remove('show');
    toast(id?'Employee updated.':'Employee account created.');
    await loadEmployeeAdmin();
  }catch(e){
    message.textContent=e?.message||'Employee creation failed. Check the manage-users function logs.';
    // A server error can occur *after* Auth created an account. Refresh the list
    // before suggesting another attempt so an existing record is not duplicated.
    if(!id){
      try{
        await loadEmployeeAdmin();
        const found=(window._adminUsers||[]).find(u=>(u.email||'').toLowerCase()===email.toLowerCase());
        if(found)message.textContent+=' This email already appears in Employee Access. Close this dialog and use Manage instead of creating it again.';
      }catch{}
    }
  }finally{
    button.disabled=false;
    button.textContent='Save Employee';
  }
}
async function setEmployeePassword(userId){
  let user=window._adminUsers?.find(u=>u.id===userId);
  let password=prompt(`Enter a new temporary password for ${user?.full_name||user?.email||'this employee'}.\n\nUse at least 8 characters.`);
  if(password===null)return;
  if(password.length<8)return toast('Password must be at least 8 characters.');
  try{await callUserAdmin('set_password',{user_id:userId,password});toast('Temporary password updated.')}catch(e){toast(e.message)}
}
async function setEmployeeActive(userId,active){
  let user=window._adminUsers?.find(u=>u.id===userId);
  if(!confirm(`${active?'Reactivate':'Disable'} access for ${user?.full_name||user?.email||'this employee'}?`))return;
  try{await callUserAdmin('set_active',{user_id:userId,active});toast(active?'Employee reactivated.':'Employee access disabled.');await loadEmployeeAdmin()}catch(e){toast(e.message)}
}


/* ============================================================
   Dynamic Tintz Roll Optimization Engine
   Strip-packing heuristic with multi-start pattern comparison.
   Objective order: linear footage, waste, cutter changes, workflow.
   ============================================================ */
let rollOptimizerResult=null;
let rollOptimizerQuoteId=null;

function optimizerEsc(value){return esc(String(value??''))}
function optimizerRound(value,digits=2){let p=10**digits;return Math.round((Number(value)||0)*p)/p}
function optimizerFeet(inches){return `${optimizerRound(inches/12,2)} ft`}
function optimizerInches(inches){return `${optimizerRound(inches,2)}"`}

function parseOptimizerInput(text){
  const lines=String(text||'').replace(/[×X]/g,'x').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const pieces=[];
  let pendingLabel='';
  let pendingDimension=null;

  const push=(label,w,h,qty=1)=>{
    w=Number(w);h=Number(h);qty=Math.max(1,Math.round(Number(qty)||1));
    if(w>0&&h>0)pieces.push({label:label||`Piece ${pieces.length+1}`,w,h,qty,rotatable:true});
  };

  for(let i=0;i<lines.length;i++){
    let line=lines[i];

    // Dynamic Tintz OS generated format:
    // "Windows bottom pane: 4 @ 34x39"
    let labeledQty=line.match(/^\s*(.*?)\s*:\s*(\d+)\s*@\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*$/i);
    if(labeledQty){
      push(labeledQty[1].trim(),labeledQty[3],labeledQty[4],labeledQty[2]);
      pendingDimension=null;
      continue;
    }

    // Quantity-first pasted format:
    // "4 @ 34x39 Bedroom"
    let direct=line.match(/^\s*(\d+)\s*(?:@|pcs?\s*@?|pieces?\s*@?)\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*(.*))?$/i);
    if(direct){
      push((direct[4]||pendingLabel).trim(),direct[2],direct[3],direct[1]);
      pendingDimension=null;
      continue;
    }

    let qtyTail=line.match(/^(.+?)\s+qty\s*[:=]?\s*(\d+)\s*$/i);
    if(qtyTail&&pendingDimension){
      push(pendingLabel,pendingDimension.w,pendingDimension.h,qtyTail[2]);
      pendingDimension=null;
      continue;
    }

    let dimension=line.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s|$)/i);
    if(dimension){
      let before=line.slice(0,dimension.index).replace(/[-:]+$/,'').trim();

      // Recognize a quantity immediately before @ even when a room label precedes it:
      // "Bedroom: 4 @ 34x39"
      let embeddedQty=before.match(/^(.*?)\s*:?\s*(\d+)\s*@\s*$/i);
      let qtyBefore=line.match(/^\s*(\d+)\s*(?:@|pcs?|pieces?)\s*/i);
      let qtyAfter=line.match(/(?:qty|quantity)\s*[:=]?\s*(\d+)/i);

      let qty=embeddedQty?.[2]||qtyBefore?.[1]||qtyAfter?.[1]||1;
      let label=embeddedQty
        ? embeddedQty[1].replace(/:$/,'').trim()
        : before.replace(/^\d+\s*(?:@|pcs?|pieces?)\s*/i,'').trim()||pendingLabel;

      let next=lines[i+1]||'';
      let nextQty=next.match(/^qty\s*[:=]?\s*(\d+)$/i);
      if(nextQty){qty=nextQty[1];i++}

      push(label,dimension[1],dimension[2],qty);
      pendingDimension=null;
      continue;
    }

    let qtyOnly=line.match(/^qty\s*[:=]?\s*(\d+)$/i);
    if(qtyOnly&&pendingDimension){
      push(pendingLabel,pendingDimension.w,pendingDimension.h,qtyOnly[1]);
      pendingDimension=null;
      continue;
    }

    pendingLabel=line.replace(/:$/,'').trim();
  }

  return pieces;
}

function quoteOptimizerPieces(quote){
  const raw=Array.isArray(quote?.measurements)?quote.measurements:[];
  return raw.filter(x=>Number(x.w)>0&&Number(x.h)>0&&Number(x.qty||1)>0).map((x,i)=>({
    label:x.area||`Window ${i+1}`,w:Number(x.w),h:Number(x.h),qty:Number(x.qty)||1,rotatable:x.rotatable!==false
  }));
}
function optimizerShadeKey(value){
  const name=String(value||'').trim().toLowerCase();
  const match=name.match(/(?:^|\D)(25|35|45)\s*%/);
  return match?match[1]+'%':name||'';
}
function optimizerRowShade(row,quote){
  return optimizerShadeKey(row.film_name||inventoryProductCache.find(p=>p.id===row.film_product_id)?.name||quote?.square_catalog_item_name||'');
}
function optimizerQuoteShadeChoices(quote){
  const rows=Array.isArray(quote?.measurements)?quote.measurements:[];
  return [...new Set(rows.filter(r=>Number(r.w)>0&&Number(r.h)>0).map(r=>optimizerRowShade(r,quote)).filter(Boolean))];
}
function optimizerSyncShadeChoices(quote){
  const select=$('optimizerFilmShade');if(!select)return;
  const current=select.value,choices=optimizerQuoteShadeChoices(quote);
  for(const shade of choices){if(![...select.options].some(o=>o.value===shade))select.add(new Option(shade,shade));}
  if(choices.length===1)select.value=choices[0];
  else if(choices.length>1&&!choices.includes(current))select.value='';
}
function optimizerPiecesForShade(quote,shade){
  const rows=Array.isArray(quote?.measurements)?quote.measurements:[];
  return rows.filter(r=>Number(r.w)>0&&Number(r.h)>0&&Number(r.qty||1)>0&&optimizerRowShade(r,quote)===shade).map((r,i)=>({label:r.area||`Window ${i+1}`,w:Number(r.w),h:Number(r.h),qty:Number(r.qty)||1,rotatable:r.rotatable!==false}));
}
function optimizerPiecesToText(pieces){
  return pieces.map(p=>`${p.label?`${p.label}: `:''}${p.qty} @ ${optimizerRound(p.w,3)}x${optimizerRound(p.h,3)}`).join('\n');
}
async function loadRollOptimizer(){
  let select=$('optimizerQuote');
  if(!select)return;
  let quotes=window._cloudQuotes||[];
  if(!quotes.length){
    let{data,error}=await sb.from('quotes').select('id,project_name,service_address,measurements,square_catalog_item_name,customer:customers(first_name,last_name)').order('created_at',{ascending:false});
    if(!error)quotes=data||[];
  }
  window._optimizerQuotes=quotes;
  let current=select.value;
  select.innerHTML='<option value="">Manual / pasted measurements</option>'+quotes.map(q=>`<option value="${q.id}">${optimizerEsc(`${q.customer?.first_name||''} ${q.customer?.last_name||''}`.trim()||q.project_name||'Quote')} — ${optimizerEsc(q.project_name||'Project')}</option>`).join('');
  if(current&&quotes.some(q=>q.id===current))select.value=current;
}
function openQuoteInOptimizer(id){
  rollOptimizerQuoteId=id;
  show('optimizer');
  setTimeout(()=>{if($('optimizerQuote')){$('optimizerQuote').value=id;loadSelectedOptimizerQuote()}},0);
}
function loadSelectedOptimizerQuote(){
  let id=$('optimizerQuote')?.value||'';
  let q=(window._optimizerQuotes||window._cloudQuotes||[]).find(x=>x.id===id);
  if(!q){rollOptimizerQuoteId=null;return toast('Select a saved quote first.')}
  optimizerSyncShadeChoices(q);
  let shades=optimizerQuoteShadeChoices(q),selected=$('optimizerFilmShade')?.value||'';
  if(shades.length>1&&!shades.includes(selected)){
    $('optimizerInput').value='';
    $('optimizerMessage').textContent='This quote contains multiple film shades. Select the shade for the roll, then load the quote.';
    return;
  }
  let pieces=selected?optimizerPiecesForShade(q,selected):quoteOptimizerPieces(q);
  if(!pieces.length)return toast('No usable windows assigned to the selected film shade.');
  rollOptimizerQuoteId=id;
  $('optimizerInput').value=optimizerPiecesToText(pieces);
  $('optimizerMessage').textContent=`Loaded ${pieces.reduce((s,p)=>s+p.qty,0)} ${selected||''} pieces from ${q.project_name||'saved quote'}.`;
  applyInventoryToOptimizer(q);
}


function scrapFitsPiece(scrap,piece,allowRotation=true){
  let sw=Number(scrap.width_inches),sh=Number(scrap.height_inches),pw=Number(piece.w),ph=Number(piece.h);
  let normal=sw>=pw&&sh>=ph,rotated=allowRotation&&sw>=ph&&sh>=pw;
  if(!normal&&!rotated)return null;
  return {rotated:!normal&&rotated,wasteArea:sw*sh-pw*ph};
}

function rebuildGroupsAfterScrap(groups,matches){
  let used={};
  matches.forEach(m=>used[m.group]=(used[m.group]||0)+1);
  return groups.map((g,i)=>({...g,qty:Math.max(0,Number(g.qty||1)-(used[i]||0))})).filter(g=>g.qty>0);
}

async function optimizerScrapFirst(groups,quote,settings){
  if(!quote||$('optimizerUseScrap')?.checked===false)return {groups,matches:[],diagnostics:null};
  let filmName=String(quote.square_catalog_item_name||'').trim();
  if(!filmName)return {groups,matches:[],diagnostics:{reason:'Quote has no film type selected.'}};

  let{data:product,error:productError}=await sb.from('film_inventory_products').select('id,name').eq('name',filmName).maybeSingle();
  if(productError||!product)return {groups,matches:[],diagnostics:{reason:'No matching inventory film record.',filmName}};

  let{data:scraps,error}=await sb.from('film_scrap_inventory')
    .select('id,product_id,width_inches,height_inches,square_feet,status,reserved_quote_id,product:film_inventory_products(name)')
    .eq('product_id',product.id)
    .in('status',['available','reserved'])
    .order('square_feet',{ascending:true});
  if(error)return {groups,matches:[],diagnostics:{reason:error.message}};

  // A scrap already reserved to THIS quote is still eligible when the optimizer is rerun.
  // Scraps reserved to another quote are excluded.
  let eligible=(scraps||[]).filter(s=>s.status==='available'||(s.status==='reserved'&&s.reserved_quote_id===quote.id));

  let instances=expandOptimizerPieces(groups);

  // Most constrained / largest windows first. This prevents a small window from
  // consuming a large cutoff that is the only possible fit for a larger window.
  instances.sort((a,b)=>{
    let aFits=eligible.filter(s=>scrapFitsPiece(s,a,settings.allowRotation)).length;
    let bFits=eligible.filter(s=>scrapFitsPiece(s,b,settings.allowRotation)).length;
    return aFits-bFits || (b.w*b.h)-(a.w*a.h) || Math.max(b.w,b.h)-Math.max(a.w,a.h);
  });

  let available=[...eligible],matches=[];
  for(let piece of instances){
    let candidates=available
      .map(scrap=>({scrap,fit:scrapFitsPiece(scrap,piece,settings.allowRotation)}))
      .filter(x=>x.fit)
      .sort((a,b)=>
        a.fit.wasteArea-b.fit.wasteArea ||
        Math.abs(Number(a.scrap.width_inches)-Number(piece.w))-Math.abs(Number(b.scrap.width_inches)-Number(piece.w)) ||
        Math.abs(Number(a.scrap.height_inches)-Number(piece.h))-Math.abs(Number(b.scrap.height_inches)-Number(piece.h)) ||
        String(a.scrap.id).localeCompare(String(b.scrap.id))
      );
    if(!candidates.length)continue;

    let best=candidates[0];
    matches.push({
      scrap_id:best.scrap.id,
      scrap_width:Number(best.scrap.width_inches),
      scrap_height:Number(best.scrap.height_inches),
      scrap_sqft:Number(best.scrap.square_feet),
      scrap_status:best.scrap.status,
      piece_id:piece.id,
      group:piece.group,
      label:piece.label,
      piece_width:piece.w,
      piece_height:piece.h,
      piece_sqft:piece.w*piece.h/144,
      rotated:best.fit.rotated,
      leftover_scrap_sqft:Math.max(0,best.fit.wasteArea/144),
      film_name:filmName
    });
    available=available.filter(s=>s.id!==best.scrap.id);
  }

  return {
    groups:rebuildGroupsAfterScrap(groups,matches),
    matches,
    diagnostics:{
      filmName,
      totalPieces:instances.length,
      scrapRecordsFound:(scraps||[]).length,
      eligibleScraps:eligible.length,
      matched:matches.length,
      unmatched:Math.max(0,instances.length-matches.length),
      excludedReserved:(scraps||[]).filter(s=>s.status==='reserved'&&s.reserved_quote_id!==quote.id).length
    }
  };
}

function emptyOptimizerResult(groups,settings){
  return {patterns:[],linear:0,totalArea:0,wasteArea:0,distinct:0,changes:0,groups,settings,instances:[],trials:0,remaining:settings.rollLength,efficiency:100,wastePct:0};
}

function expandOptimizerPieces(groups){
  let out=[],n=1;
  groups.forEach((g,gi)=>{for(let i=0;i<g.qty;i++)out.push({id:`p${n++}`,group:gi,label:g.label||`Piece ${gi+1}`,w:Number(g.w),h:Number(g.h),rotatable:g.rotatable!==false})});
  return out;
}
function orientationsFor(piece,rollWidth,allowRotation,kerf){
  let options=[];
  const add=(across,length,rotated)=>{
    if(across+kerf<=rollWidth+1e-7&&!options.some(o=>Math.abs(o.across-across)<1e-7&&Math.abs(o.length-length)<1e-7))
      options.push({piece,across,length,rotated});
  };
  add(piece.w,piece.h,false);
  if(allowRotation&&piece.rotatable)add(piece.h,piece.w,true);
  return options;
}
function patternSignature(lanes){
  return lanes.map(x=>optimizerRound(x.across,3)).sort((a,b)=>b-a).join('|');
}
function normalizePattern(lanes,rollWidth,kerf){
  lanes=[...lanes].sort((a,b)=>b.across-a.across||b.length-a.length);
  let used=lanes.reduce((s,x)=>s+x.across+kerf,0),pull=Math.max(...lanes.map(x=>x.length)),area=lanes.reduce((s,x)=>s+x.piece.w*x.piece.h,0);
  return {lanes,pull,usedWidth:used,stripWaste:Math.max(0,rollWidth-used),wasteArea:rollWidth*pull-area,signature:patternSignature(lanes)};
}
function candidatePatterns(anchor,remaining,settings,rng,strategy){
  const {rollWidth,maxLanes,allowRotation,kerf}=settings;
  let patterns=[];
  let anchorOptions=orientationsFor(anchor,rollWidth,allowRotation,kerf);
  const pool=remaining.filter(x=>x.id!==anchor.id);
  for(const a of anchorOptions){
    patterns.push(normalizePattern([a],rollWidth,kerf));
    if(maxLanes<2)continue;
    let ranked=pool.map(p=>({p,opts:orientationsFor(p,rollWidth,allowRotation,kerf)})).filter(x=>x.opts.length);
    ranked.sort((x,y)=>{
      const ax=x.p.w*x.p.h,ay=y.p.w*y.p.h;
      if(strategy==='width')return Math.max(y.p.w,y.p.h)-Math.max(x.p.w,x.p.h);
      if(strategy==='length')return Math.max(y.p.w,y.p.h)-Math.max(x.p.w,x.p.h);
      if(strategy==='random')return rng()-.5;
      return ay-ax;
    });
    ranked=ranked.slice(0,Math.min(18,ranked.length));
    for(let i=0;i<ranked.length;i++)for(const b of ranked[i].opts){
      if(a.across+b.across+2*kerf>rollWidth+1e-7)continue;
      patterns.push(normalizePattern([a,b],rollWidth,kerf));
      if(maxLanes<3)continue;
      for(let j=i+1;j<ranked.length;j++)for(const c of ranked[j].opts){
        if(new Set([a.piece.id,b.piece.id,c.piece.id]).size<3)continue;
        if(a.across+b.across+c.across+3*kerf>rollWidth+1e-7)continue;
        patterns.push(normalizePattern([a,b,c],rollWidth,kerf));
      }
    }
  }
  const unique=new Map();
  patterns.forEach(p=>{
    let key=p.lanes.map(x=>`${x.piece.id}:${x.across}:${x.length}`).sort().join(',');
    if(!unique.has(key)||unique.get(key).wasteArea>p.wasteArea)unique.set(key,p);
  });
  return [...unique.values()];
}
function seededRandom(seed){
  let x=(seed||123456789)>>>0;
  return ()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296}
}
function buildOptimizerPlan(instances,settings,trial){
  let rng=seededRandom(911+trial*7919),remaining=[...instances],patterns=[],lastSig='';
  const strategies=['area','width','length','random'];
  let strategy=strategies[trial%strategies.length];
  while(remaining.length){
    remaining.sort((a,b)=>{
      if(strategy==='random')return rng()-.5;
      if(strategy==='width')return Math.max(b.w,b.h)-Math.max(a.w,a.h)||b.w*b.h-a.w*a.h;
      if(strategy==='length')return Math.max(b.w,b.h)-Math.max(a.w,a.h)||b.w*b.h-a.w*a.h;
      return b.w*b.h-a.w*a.h||Math.max(b.w,b.h)-Math.max(a.w,a.h);
    });
    let anchor=remaining[0];
    let candidates=candidatePatterns(anchor,remaining,settings,rng,strategy);
    let best=null,bestScore=Infinity;
    for(const p of candidates){
      let setupPenalty=p.signature===lastSig?0:settings.setupWeight;
      let laneBonus=(p.lanes.length-1)*settings.laneReward;
      let score=p.pull*100000+p.wasteArea*10+setupPenalty-laneBonus+rng()*settings.randomness;
      // Reward similar-length lanes because they minimize lane-end scrap.
      let minLen=Math.min(...p.lanes.map(x=>x.length));
      score+=(p.pull-minLen)*p.lanes.length*20;
      if(score<bestScore){bestScore=score;best=p}
    }
    patterns.push(best);
    let used=new Set(best.lanes.map(x=>x.piece.id));
    remaining=remaining.filter(x=>!used.has(x.id));
    lastSig=best.signature;
  }
  // Group identical cutter setups to minimize adjustments.
  let grouped=new Map();
  patterns.forEach(p=>{if(!grouped.has(p.signature))grouped.set(p.signature,[]);grouped.get(p.signature).push(p)});
  let ordered=[...grouped.entries()].sort((a,b)=>{
    let la=a[1].reduce((s,p)=>s+p.pull,0),lb=b[1].reduce((s,p)=>s+p.pull,0);
    return lb-la;
  }).flatMap(x=>x[1]);
  let linear=ordered.reduce((s,p)=>s+p.pull,0);
  let totalArea=instances.reduce((s,p)=>s+p.w*p.h,0);
  let wasteArea=settings.rollWidth*linear-totalArea;
  let changes=0;for(let i=1;i<ordered.length;i++)if(ordered[i].signature!==ordered[i-1].signature)changes++;
  let distinct=new Set(ordered.map(p=>p.signature)).size;
  return {patterns:ordered,linear,totalArea,wasteArea,changes,distinct};
}
function compareOptimizerPlans(a,b){
  const eps=.001;
  if(Math.abs(a.linear-b.linear)>eps)return a.linear-b.linear;
  if(Math.abs(a.wasteArea-b.wasteArea)>eps)return a.wasteArea-b.wasteArea;
  if(a.changes!==b.changes)return a.changes-b.changes;
  if(a.distinct!==b.distinct)return a.distinct-b.distinct;
  return a.patterns.length-b.patterns.length;
}
function optimizeFilmRoll(groups,settings){
  const instances=expandOptimizerPieces(groups);
  for(const p of instances){
    if(!orientationsFor(p,settings.rollWidth,settings.allowRotation,settings.kerf).length)
      throw new Error(`${p.label} (${p.w}" × ${p.h}") cannot fit across a ${settings.rollWidth}" roll in any allowed orientation.`);
  }
  let trials=settings.depth==='deep'?240:settings.depth==='fast'?35:110;
  let best=null;
  for(let t=0;t<trials;t++){
    let plan=buildOptimizerPlan(instances,{...settings,setupWeight:t%5===0?5000:1200,laneReward:t%3===0?900:350,randomness:t<4?0:450},t);
    if(!best||compareOptimizerPlans(plan,best)<0)best=plan;
  }
  best.groups=groups;best.settings=settings;best.instances=instances;best.trials=trials;
  best.remaining=settings.rollLength-best.linear;
  best.efficiency=best.linear?best.totalArea/(settings.rollWidth*best.linear)*100:0;
  best.wastePct=100-best.efficiency;
  return best;
}
function optimizerSetupText(pattern,rollWidth,kerf=0){
  let widths=pattern.lanes.map(x=>optimizerRound(x.across,3));
  let positions=[],sum=0;
  widths.forEach(w=>{
    sum+=w;
    let bladePosition=sum+0.5;
    if(bladePosition<=rollWidth+1e-7)positions.push(optimizerRound(bladePosition,3));
    sum+=kerf;
  });
  let remainder=Math.max(0,rollWidth-widths.reduce((s,w)=>s+w,0)-kerf*widths.length);
  return {widths,positions,remainder};
}
function consolidateOptimizerPulls(patterns){
  let out=[];
  patterns.forEach((p,i)=>{
    let setup=optimizerSetupText(p,p._rollWidth||72,p._kerf||0),last=out[out.length-1];
    let pieceKey=p.lanes.map(x=>`${x.piece.label}|${x.across}|${x.length}|${x.rotated}`).sort().join(';;');
    if(last&&last.signature===p.signature&&last.pull===p.pull&&last.pieceKey===pieceKey){
      last.repeat++;
      last.patterns.push(p);
    }else out.push({signature:p.signature,pull:p.pull,pieceKey,repeat:1,patterns:[p],setup});
  });
  return out;
}
function renderOptimizerResult(result,title='Manual Job'){
  let scrapMatches=result.scrapMatches||[],scrapCovered=scrapMatches.reduce((s,m)=>s+Number(m.piece_sqft||0),0),originalGlass=Number(result.originalTotalArea||result.totalArea)/144;
  let scrapHtml=scrapMatches.length?`<div class="card optimizer-scrap-match-card">
    <div class="head" style="margin-top:0"><div><h3>♻ SCRAP FIRST — ${scrapMatches.length} Match${scrapMatches.length===1?'':'es'} Found</h3><div class="muted">These windows do not need fresh roll film.</div></div><span class="pill">${optimizerRound(scrapCovered,2)} sq ft glass covered</span></div>
    ${scrapMatches.map(m=>`<div class="optimizer-scrap-match"><div><b>${optimizerEsc(m.label)}</b><div class="muted">Window ${optimizerInches(m.piece_width)} × ${optimizerInches(m.piece_height)}</div></div><div><b>USE SCRAP ${optimizerInches(m.scrap_width)} × ${optimizerInches(m.scrap_height)}</b><div class="muted">${optimizerEsc(m.film_name)}${m.rotated?' • rotate scrap':''}</div></div><span class="pill">SAVE ROLL CUT</span></div>`).join('')}
    <div class="optimizer-command"><b>Installer command:</b> Pull these scrap pieces before cutting the roll. Saving this optimization reserves them so another job does not claim the same cutoff.</div>
  </div>`:'';
  let {settings}=result;
  result.patterns.forEach(p=>{p._rollWidth=settings.rollWidth;p._kerf=settings.kerf});
  let pulls=consolidateOptimizerPulls(result.patterns);
  let setupGroups=[],last=null;
  result.patterns.forEach((p,index)=>{
    if(!last||last.signature!==p.signature){
      last={signature:p.signature,start:index+1,end:index+1,setup:optimizerSetupText(p,settings.rollWidth,settings.kerf)};
      setupGroups.push(last);
    }else last.end=index+1;
  });
  let totalPieces=result.instances.length,remainingOk=result.remaining>=-1e-7;
  let pieceRows=result.groups.map(g=>`<tr><td>${optimizerEsc(g.label)}</td><td>${g.qty}</td><td>${optimizerInches(g.w)} × ${optimizerInches(g.h)}</td><td>${optimizerRound(g.w*g.h*g.qty/144,2)} sq ft</td></tr>`).join('');
  let pullHtml=pulls.map((g,gi)=>{
    let p=g.patterns[0],setup=optimizerSetupText(p,settings.rollWidth,settings.kerf);
    let lanes=p.lanes.map((x,li)=>{let endScrap=Math.max(0,p.pull-x.length);return `<li><b>Lane ${li+1}:</b> ${optimizerEsc(x.piece.label)} — cut ${optimizerInches(x.across)} across × ${optimizerInches(x.length)} pull length ${x.rotated?'<span class="pill warn">Rotated</span>':''}${endScrap>.01?` <small>• lane-end scrap ${optimizerInches(endScrap)}</small>`:''}</li>`}).join('');
    let strip=setup.remainder>0.01?`<div class="optimizer-scrap">Unused width on this pull: ${optimizerInches(setup.remainder)}</div>`:'';
    return `<div class="optimizer-pull">
      <div class="head"><h3>Pull ${gi+1}${g.repeat>1?` — Repeat ${g.repeat} times`:''}</h3><span class="pill">${optimizerInches(g.pull)}</span></div>
      <div><b>Cutter lanes:</b> ${setup.widths.map(optimizerInches).join(' | ')}</div>
      <div class="muted"><b>Blade positions from left edge (+½"):</b> ${setup.positions.length?setup.positions.map(optimizerInches).join(' | '):'No internal blade needed'}</div>
      <ol>${lanes}</ol>${strip}
      <div class="optimizer-command"><b>Installer command:</b> Pull ${optimizerInches(g.pull)}, cross-cut, ${g.repeat>1?`repeat ${g.repeat} total pulls`:'continue to next instruction'}.</div>
    </div>`;
  }).join('');
  let setupHtml=setupGroups.map((s,i)=>`<div class="optimizer-setup">
    <b>Setup ${i+1}</b>
    <span>Lane widths: ${s.setup.widths.map(optimizerInches).join(' | ')}</span>
    <span>Blade positions (+½"): ${s.setup.positions.length?s.setup.positions.map(optimizerInches).join(' | '):'No internal blade needed'}</span>
    <small>Use for pulls ${s.start}${s.end!==s.start?`–${s.end}`:''}</small>
  </div>`).join('');
  $('optimizerResultTitle').textContent=title;
  $('optimizerOutput').innerHTML=`
    ${scrapHtml}
    <div class="grid3 optimizer-metrics">
      <div class="mini-stat"><b>${optimizerInches(settings.rollWidth)}</b><span>Roll Width</span></div>
      <div class="mini-stat"><b>${optimizerFeet(settings.rollLength)}</b><span>Available Length</span></div>
      <div class="mini-stat"><b>${optimizerRound(originalGlass,2)}</b><span>Total Job Glass</span></div>
      <div class="mini-stat"><b>${optimizerInches(result.linear)}</b><span>Linear Inches Required</span></div>
      <div class="mini-stat ${remainingOk?'':'optimizer-danger'}"><b>${remainingOk?optimizerFeet(result.remaining):'SHORT'}</b><span>Remaining Roll</span></div>
      <div class="mini-stat"><b>${optimizerRound(result.efficiency,1)}%</b><span>Material Efficiency</span></div>
    </div>
    ${remainingOk?'':`<div class="card optimizer-alert"><b>Insufficient inventory:</b> This plan requires ${optimizerFeet(result.linear-settings.rollLength)} more film than the entered roll length.</div>`}
    <div class="card"><div class="head" style="margin-top:0"><h3>Roll Summary</h3><span class="pill">${totalPieces} pieces</span></div>
      <div class="optimizer-summary-grid">
        <div><span>Total job glass</span><b>${optimizerRound(originalGlass,2)} sq ft</b></div>
        <div><span>Glass covered from scraps</span><b>${optimizerRound(scrapCovered,2)} sq ft</b></div>
        <div><span>Glass requiring fresh roll</span><b>${optimizerRound(result.totalArea/144,2)} sq ft</b></div>
        <div><span>Total roll material pulled</span><b>${optimizerRound(settings.rollWidth*result.linear/144,2)} sq ft</b></div>
        <div><span>Calculated job waste</span><b>${optimizerRound(result.wasteArea/144,2)} sq ft</b></div>
        <div><span>Linear footage pulled</span><b>${optimizerFeet(result.linear)}</b></div>
        <div><span>Waste percentage</span><b>${optimizerRound(result.wastePct,1)}%</b></div>
        <div><span>Efficiency percentage</span><b>${optimizerRound(result.efficiency,1)}%</b></div>
        <div><span>Cutter setups</span><b>${result.distinct}</b></div>
        <div><span>Head changes</span><b>${result.changes}</b></div>
      </div>
    </div>
    <div class="card"><div class="head" style="margin-top:0"><h3>Cutter Setup</h3><span class="pill">${settings.maxLanes} heads available</span></div>${setupHtml}
      <div class="muted" style="margin-top:10px">The plan minimizes linear footage first. Equal-footage layouts are ranked by waste, cutter changes, then workflow simplicity. ${result.trials} candidate layouts were compared.</div>
    </div>
    <div class="card"><h3>Pull Sequence & Piece Schedule</h3>${pullHtml}</div>
    <div class="card"><h3>Fresh Roll Piece Schedule</h3><div class="table-wrap"><table class="optimizer-table"><thead><tr><th>Area</th><th>Qty</th><th>Size</th><th>Area</th></tr></thead><tbody>${pieceRows}</tbody></table></div></div>
    <div class="card"><h3>Waste Report</h3>
      <div class="optimizer-summary-grid">
        <div><span>Total unused film area</span><b>${optimizerRound(result.wasteArea/144,2)} sq ft</b></div>
        <div><span>Width/length waste</span><b>${optimizerRound(result.wastePct,1)}%</b></div>
        <div><span>Usable roll remaining</span><b>${remainingOk?optimizerFeet(result.remaining):'None — inventory short'}</b></div>
        <div><span>Future use</span><b>${result.remaining>=12?'Retain remaining roll for future jobs':'Small remnants only'}</b></div>
      </div>
      <div class="optimizer-inventory-deduction"><b>Inventory deduction:</b> ${optimizerRound(settings.rollWidth*result.linear/144,2)} sq ft total will be reserved/deducted for this job. That total already includes ${optimizerRound(result.wasteArea/144,2)} sq ft of calculated cutting waste.</div>
      <p class="muted">Long continuous remainder stays on the roll and remains fully usable. Short lane-end scraps and narrow strips are counted as job waste unless you intentionally retain and track them as a separate usable remnant.</p>
    </div>
    <div class="card"><h3>Optimization Notes</h3>
      <p>Selected the lowest-linear-footage solution found across ${result.trials} internally compared layouts. Rotation was ${settings.allowRotation?'enabled':'disabled'}. The plan uses no more than ${settings.maxLanes} simultaneous lanes and prioritizes repeated setups where linear footage remains equal.</p>
    </div>`;
  $('optimizerResults').classList.remove('hidden');
}
async function runRollOptimizer(){
  let message=$('optimizerMessage');
  try{
    let groups=parseOptimizerInput($('optimizerInput').value);
    if(!groups.length)throw new Error('Enter or load at least one valid window dimension.');
    let settings={
      rollWidth:Number($('optimizerRollWidth').value)||72,
      rollLength:(Number($('optimizerRollLength').value)||0)*12,
      maxLanes:Math.max(1,Math.round(Number($('optimizerHeads').value)||3)),
      kerf:Math.max(0,Number($('optimizerKerf').value)||0),
      allowRotation:$('optimizerRotation').value==='yes',
      depth:$('optimizerDepth').value
    };
    if(settings.rollWidth<=0)throw new Error('Roll width must be greater than zero.');
    let q=(window._optimizerQuotes||window._cloudQuotes||[]).find(x=>x.id===rollOptimizerQuoteId);
    const shade=$('optimizerFilmShade')?.value||'';
    if(!shade)throw new Error('Choose the film shade for this roll before optimizing.');
    if(q){
      const choices=optimizerQuoteShadeChoices(q);
      if(choices.length>1&&!choices.includes(shade))throw new Error('This shade is not assigned to the loaded quote.');
    }
    message.textContent='Checking scrap inventory before cutting fresh roll…';
    // Scrap matching must use the selected shade, never a different primary quote shade.
    const scrapQuote=q?{...q,square_catalog_item_name:(Array.isArray(q.measurements)?q.measurements:[]).find(r=>optimizerRowShade(r,q)===shade)?.film_name||((optimizerShadeKey(q.square_catalog_item_name)===shade)?q.square_catalog_item_name:'')}:null;
    let scrapPlan=await optimizerScrapFirst(groups,scrapQuote,settings);
    let sd=scrapPlan.diagnostics;
    message.textContent=scrapPlan.matches.length
      ?`${scrapPlan.matches.length} scrap match${scrapPlan.matches.length===1?'':'es'} found from ${sd?.eligibleScraps??'?'} eligible cutoff${(sd?.eligibleScraps??0)===1?'':'s'}. Optimizing remaining fresh-roll cuts…`
      :`No usable scrap matches${sd?` (${sd.eligibleScraps} eligible scraps checked for ${sd.totalPieces} pieces)`:''}. Comparing fresh-roll cutting layouts…`;
    await new Promise(r=>setTimeout(r,30));

    let originalTotalArea=groups.reduce((s,g)=>s+Number(g.w)*Number(g.h)*Number(g.qty||1),0);
    let result=scrapPlan.groups.length?optimizeFilmRoll(scrapPlan.groups,settings):emptyOptimizerResult([],settings);
    result.scrapMatches=scrapPlan.matches;
    result.originalGroups=groups;
    result.originalTotalArea=originalTotalArea;
    result.scrapCoveredArea=scrapPlan.matches.reduce((s,m)=>s+Number(m.piece_width)*Number(m.piece_height),0);
    rollOptimizerResult=result;
    renderOptimizerResult(result,q?.project_name||`${q?.customer?.first_name||''} ${q?.customer?.last_name||''}`.trim()||'Manual Job');
    message.textContent=scrapPlan.matches.length?`Optimization complete. ${scrapPlan.matches.length} window${scrapPlan.matches.length===1?'':'s'} assigned to scrap before fresh-roll cutting.`:`Optimization complete. ${result.trials} layouts compared.`;
    $('optimizerResults').scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){message.textContent=e.message}
}

async function saveRollOptimizerPlan(){
  if(!rollOptimizerResult)return toast('Run the optimizer first.');
  let payload={
    quote_id:rollOptimizerQuoteId||null,
    roll_width:rollOptimizerResult.settings.rollWidth,
    roll_length_available:rollOptimizerResult.settings.rollLength,
    linear_inches_required:rollOptimizerResult.linear,
    efficiency_percentage:rollOptimizerResult.efficiency,
    waste_percentage:rollOptimizerResult.wastePct,
    input_data:rollOptimizerResult.groups,
    result_data:rollOptimizerResult,
    created_by:session?.user?.id||null
  };
  let{error}=await sb.from('roll_optimization_plans').insert(payload);
  if(error){
    if(String(error.message).includes('roll_optimization_plans'))return toast('Run ROLL-OPTIMIZER-MIGRATION.sql before saving plans.');
    return toast(error.message);
  }
  let matches=rollOptimizerResult.scrapMatches||[];
  if(matches.length&&rollOptimizerQuoteId){
    let ids=[...new Set(matches.map(m=>m.scrap_id))];
    let{error:scrapError}=await sb.from('film_scrap_inventory').update({
      status:'reserved',reserved_quote_id:rollOptimizerQuoteId,reserved_at:new Date().toISOString()
    }).in('id',ids);
    if(scrapError)return toast('Plan saved, but scrap reservation failed: '+scrapError.message);
  }
  toast(matches.length?`Optimization saved and ${matches.length} scrap piece${matches.length===1?'':'s'} reserved.`:'Optimization plan saved to cloud.');
}
function printRollOptimizer(){
  if(!rollOptimizerResult)return toast('Run the optimizer first.');
  window.print();
}
function clearRollOptimizer(){
  $('optimizerInput').value='';$('optimizerQuote').value='';$('optimizerMessage').textContent='';$('optimizerResults').classList.add('hidden');$('optimizerOutput').innerHTML='';rollOptimizerResult=null;rollOptimizerQuoteId=null;
}

function bindOwnerCommandCenter(){
  const wire=(metricId,action)=>{
    const metric=$(metricId),card=metric?.closest('.card.metric');
    if(!card||card.dataset.commandCenterBound==='true')return;
    card.dataset.commandCenterBound='true';
    card.setAttribute('role','button');
    card.setAttribute('tabindex','0');
    card.onclick=action;
    card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();action()}};
  };
  wire('newLeads',()=>{let filter=$('leadStatusFilter');if(filter)filter.value='new';show('leads')});
  wire('dueLeads',()=>show('followups'));
  wire('clocked',()=>show('team'));
  wire('pendingQuotes',()=>{let filter=$('quoteStatusFilter');if(filter)filter.value='';show('quotes')});
  wire('scheduledJobs',()=>{let status=$('operationStatus'),range=$('operationRange');if(status)status.value='';if(range)range.value='all';show('operations')});
  wire('completedMonth',()=>{let status=$('operationStatus'),range=$('operationRange');if(status)status.value='';if(range)range.value='30';show('operations');setTimeout(()=>{if($('operationView')){$('operationView').value='archive';renderOperations()}},0)});
}

function bind(id,event,handler){let el=$(id);if(el)el[event]=handler}


function icloudViewCalendarKey(){return `dt.icloudViewCalendars.${session?.user?.id||'guest'}`}
function getIcloudViewCalendarIds(){
  try{let v=JSON.parse(localStorage.getItem(icloudViewCalendarKey())||'[]');return Array.isArray(v)?v:[]}catch{return []}
}
function setIcloudViewCalendarIds(ids){
  localStorage.setItem(icloudViewCalendarKey(),JSON.stringify([...new Set(ids||[])]));
}
function icloudSyncCalendarKey(){return `dt.icloud.syncCalendars.${session?.user?.id||'guest'}`}
function getIcloudSyncCalendarIds(){
  try{
    let raw=localStorage.getItem(icloudSyncCalendarKey());
    if(raw===null)return null;
    let v=JSON.parse(raw);
    return Array.isArray(v)?v:[];
  }catch{return []}
}
function setIcloudSyncCalendarIds(ids){
  localStorage.setItem(icloudSyncCalendarKey(),JSON.stringify([...new Set(ids||[])]));
}
async function loadIcloudCalendarStatus(){
  let st=$('icloudCalendarStatus'),m=$('icloudCalendarMessage'),wrap=$('icloudCalendarPickerWrap'),test=$('testIcloudCalendar');
  if(!st)return;
  let{data,error}=await sb.functions.invoke('icloud-calendar-auth',{body:{action:'status'}});
  if(error||data?.ok===false){st.textContent='Needs setup';m.textContent=error?.message||data?.error||'Add the iCloud secrets and deploy the iCloud functions.';wrap?.classList.add('hidden');if(test)test.disabled=true;return}
  if(!data.configured){st.textContent='Not configured';m.textContent='Add ICLOUD_APPLE_ID and ICLOUD_APP_SPECIFIC_PASSWORD in Supabase Edge Function secrets.';wrap?.classList.add('hidden');if(test)test.disabled=true;return}
  let remoteSyncSelected=data.selected_calendars||[],
      localSyncIds=getIcloudSyncCalendarIds(),
      syncSelected=localSyncIds===null?remoteSyncSelected:remoteSyncSelected.filter(c=>localSyncIds.includes(c.id)),
      viewIds=getIcloudViewCalendarIds();
  st.textContent=`${viewIds.length} View • ${localSyncIds===null?syncSelected.length:localSyncIds.length} Sync`;
  m.textContent='VIEW calendars appear read-only on the Operations schedule. SYNC JOBS calendars are the only calendars Dynamic Tintz may create, update, or remove job events on.';
  wrap?.classList.remove('hidden');if(test)test.disabled=(localSyncIds===null?!syncSelected.length:!localSyncIds.length);
  await loadIcloudCalendarChoices(syncSelected);
}
async function loadIcloudCalendarChoices(syncSelected=[]){
  let picker=$('icloudCalendarPicker'),m=$('icloudCalendarMessage');if(!picker)return;
  picker.innerHTML='<div class="muted">Loading iCloud calendars…</div>';
  let{data,error}=await sb.functions.invoke('icloud-calendar-auth',{body:{action:'calendars'}});
  if(error||data?.ok===false){picker.innerHTML='';m.textContent=error?.message||data?.error||'Could not load iCloud calendars.';return}
  let syncIds=new Set((syncSelected.length?syncSelected:data.selected_calendars||[]).map(c=>c.id)),
      viewIds=new Set(getIcloudViewCalendarIds());
  picker.innerHTML=(data.calendars||[]).map(c=>`<div class="icloud-calendar-row">
    <div class="icloud-calendar-name">
      <b>${esc(c.name)}</b>
      <small>${c.writable?'Writable calendar':'Read-only calendar'}</small>
    </div>
    <label class="calendar-permission-toggle">
      <input type="checkbox" data-icloudview value="${esc(c.id)}" ${viewIds.has(c.id)?'checked':''}>
      <span><b>VIEW</b><small>Show events in Operations</small></span>
    </label>
    <label class="calendar-permission-toggle ${c.writable?'':'calendar-readonly'}">
      <input type="checkbox" data-icloudsync value="${esc(c.id)}" ${syncIds.has(c.id)?'checked':''} ${c.writable?'':'disabled'}>
      <span><b>SYNC JOBS</b><small>${c.writable?'Allow Dynamic Tintz job writes':'Not writable'}</small></span>
    </label>
  </div>`).join('')||'<div class="muted">No iCloud calendars were found.</div>';
}
async function saveIcloudCalendarSelection(){
  let picker=$('icloudCalendarPicker'),b=$('saveIcloudCalendarSelection'),m=$('icloudCalendarMessage');
  let viewIds=[...picker.querySelectorAll('[data-icloudview]:checked')].map(x=>x.value),
      syncIds=[...picker.querySelectorAll('[data-icloudsync]:checked')].map(x=>x.value);
  setIcloudViewCalendarIds(viewIds);
  setIcloudSyncCalendarIds(syncIds);
  b.disabled=true;m.textContent='Saving iCloud calendar permissions…';
  if(syncIds.length){
    let{data,error}=await sb.functions.invoke('icloud-calendar-auth',{body:{action:'select',calendar_ids:syncIds}});
    if(error||data?.ok===false){b.disabled=false;m.textContent=error?.message||data?.error||'View calendars were saved locally, but Sync Jobs selection could not be saved.';return}
  }else{
    // Explicit local zero means VIEW ONLY. Do not allow stale remote selections
    // to cause job writes from this PWA.
    m.textContent='View calendars saved. iCloud job syncing is OFF for this device.';
  }
  b.disabled=false;
  toast(`${viewIds.length} view-only calendar${viewIds.length===1?'':'s'} • ${syncIds.length} job-sync calendar${syncIds.length===1?'':'s'}.`);
  await loadIcloudCalendarStatus();
  if($('operations')?.classList.contains('active'))await loadOperations();
}
async function testIcloudCalendarConnection(){
  let b=$('testIcloudCalendar'),m=$('icloudCalendarMessage'),st=$('icloudCalendarStatus');
  let localSyncIds=getIcloudSyncCalendarIds();
  if(localSyncIds!==null&&!localSyncIds.length){m.textContent='iCloud is configured as VIEW ONLY. No calendars are allowed to receive Dynamic Tintz jobs.';return}
  b.disabled=true;m.textContent='Testing calendars allowed to receive Dynamic Tintz jobs…';
  let{data,error}=await sb.functions.invoke('icloud-calendar-sync',{body:{test:true}});b.disabled=false;
  if(error||data?.ok===false){
    st.textContent='Needs attention';
    m.textContent=error?await functionErrorDetail(error,'iCloud job-sync calendar test failed.'):data?.error||'iCloud job-sync calendar test failed.';
    return
  }
  let viewCount=getIcloudViewCalendarIds().length;
  st.textContent=`${viewCount} View • ${data.calendars.length} Sync`;
  m.textContent=`Job sync connected to ${data.calendars.join(', ')}. View-only calendars remain read-only.`;
}


async function loadGoogleLsaStatus(){
  let st=$('googleLsaStatus'),msg=$('googleLsaMessage'),meta=$('googleLsaMeta'),sync=$('syncGoogleLsa'),connect=$('connectGoogleLsa');
  if(!st)return;
  st.textContent='Checking…';
  let {data,error}=await sb.from('google_lsa_integrations').select('customer_id,connected_email,connected_at,last_sync_at,last_sync_status,last_sync_error').eq('user_id',session.user.id).maybeSingle();
  if(error){st.textContent='Needs attention';msg.textContent=error.message;meta.innerHTML='';return}
  let connected=!!data?.connected_at;
  st.textContent=connected?'Connected':'Not connected';
  st.classList.toggle('lsa-connected',connected);
  connect.textContent=connected?'Reconnect Google LSA':'Connect Google LSA';
  sync.disabled=!connected;
  if(!data){msg.textContent='Google Local Services has not been connected for this account.';meta.innerHTML='';return}
  let last=data.last_sync_at?when(data.last_sync_at):'Waiting for first sync';
  let status=data.last_sync_status||'Connected';
  meta.innerHTML=`<div><span>Google Ads account</span><b>${esc(data.customer_id||'1717104115')}</b></div><div><span>Connected account</span><b>${esc(data.connected_email||'Google account')}</b></div><div><span>Last sync</span><b>${esc(last)}</b></div><div><span>Sync status</span><b>${esc(status)}</b></div>`;
  msg.textContent=data.last_sync_error?`Last sync error: ${data.last_sync_error}`:'Google Local Services is checked automatically every minute. New leads flow directly into Leads.';
}
async function syncGoogleLsaNow(){
  let b=$('syncGoogleLsa'),msg=$('googleLsaMessage');if(!b)return;
  b.disabled=true;b.textContent='Syncing…';msg.textContent='Checking Google Local Services for new leads…';
  try{
    let {data,error}=await sb.functions.invoke('google-lsa-sync',{body:{}});
    if(error)throw error;if(data?.ok===false)throw new Error(data.error||'Google LSA sync failed.');
    let imported=Number(data?.imported||0),fetched=Number(data?.fetched||0);
    toast(imported?`${imported} new Google LSA lead${imported===1?'':'s'} imported.`:`Google LSA checked • ${fetched} lead${fetched===1?'':'s'} found • nothing new.`);
    await Promise.all([loadGoogleLsaStatus(),loadLeads()]);
  }catch(e){msg.textContent=e?.message||String(e);toast('Google LSA sync failed.')}
  finally{b.disabled=false;b.textContent='Sync Now'}
}
async function connectGoogleLsa(){
  let b=$('connectGoogleLsa'),msg=$('googleLsaMessage');if(!b)return;
  b.disabled=true;msg.textContent='Opening Google authorization…';
  try{
    let {data,error}=await sb.functions.invoke('google-lsa-auth',{body:{action:'start'}});
    if(error)throw error;let url=data?.authorization_url||data?.auth_url;if(!url)throw new Error(data?.error||'Could not start Google LSA authorization.');
    let popup=window.open(url,'dynamicTintzGoogleLsa','width=620,height=760');
    if(!popup){location.href=url;return}
    let checks=0,timer=setInterval(async()=>{checks++;if(popup.closed||checks>90){clearInterval(timer);await loadGoogleLsaStatus()}},2000);
  }catch(e){msg.textContent=e?.message||String(e)}
  finally{b.disabled=false}
}
async function loadCalendarStatus(){let st=$('calendarStatus'),m=$('calendarMessage'),connect=$('connectCalendar'),disconnect=$('disconnectCalendar'),test=$('testCalendar'),wrap=$('calendarPickerWrap'),refresh=$('refreshCalendars');if(!st)return;let{data,error}=await sb.functions.invoke('google-calendar-auth',{body:{action:'status'}});if(error||data?.ok===false){st.textContent='Needs setup';m.textContent=error?.message||data?.error||'Could not read calendar connection status.';connect?.classList.remove('hidden');disconnect?.classList.add('hidden');refresh?.classList.add('hidden');wrap?.classList.add('hidden');test.disabled=true;return}if(data.connected){let selected=data.selected_calendars||[];st.textContent=selected.length?`${selected.length} Selected`:'Connected';m.textContent=`${data.email||'Google account connected'}${selected.length?' • '+selected.map(c=>c.name).join(', '):' • Choose calendars below'}`;connect?.classList.add('hidden');disconnect?.classList.remove('hidden');refresh?.classList.remove('hidden');wrap?.classList.remove('hidden');test.disabled=!selected.length;await loadCalendarChoices(selected)}else{st.textContent='Not connected';m.textContent='Connect dynamictintzllc@gmail.com to choose which calendars receive scheduled jobs.';connect?.classList.remove('hidden');disconnect?.classList.add('hidden');refresh?.classList.add('hidden');wrap?.classList.add('hidden');test.disabled=true}}
async function loadCalendarChoices(selected=[]){let picker=$('calendarPicker'),m=$('calendarMessage');if(!picker)return;picker.innerHTML='<div class="muted">Loading calendars…</div>';let{data,error}=await sb.functions.invoke('google-calendar-auth',{body:{action:'calendars'}});if(error||data?.ok===false){picker.innerHTML='';m.textContent=error?.message||data?.error||'Could not load calendars.';return}let selectedIds=new Set((selected.length?selected:data.selected_calendars||[]).map(c=>c.id));picker.innerHTML=(data.calendars||[]).map(c=>`<label class="installer-option ${c.writable?'':'calendar-readonly'}"><input type="checkbox" value="${esc(c.id)}" ${selectedIds.has(c.id)?'checked':''} ${c.writable?'':'disabled'}><span>${esc(c.name)}${c.primary?' <b>Primary</b>':''}<small>${c.writable?'Can sync jobs':`Read only • ${esc(c.access_role)}`}</small></span></label>`).join('')||'<div class="muted">No Google calendars were found.</div>'}
async function saveCalendarSelection(){let ids=[...$('calendarPicker').querySelectorAll('input:checked')].map(x=>x.value),b=$('saveCalendarSelection'),m=$('calendarMessage');if(!ids.length){m.textContent='Choose at least one calendar you can edit.';return}b.disabled=true;m.textContent='Saving calendar selection…';let{data,error}=await sb.functions.invoke('google-calendar-auth',{body:{action:'select',calendar_ids:ids}});b.disabled=false;if(error||data?.ok===false){m.textContent=error?.message||data?.error||'Could not save calendar selection.';return}toast(`${data.selected_calendars.length} calendar${data.selected_calendars.length===1?'':'s'} selected.`);await loadCalendarStatus()}
async function connectGoogleCalendar(){let b=$('connectCalendar'),m=$('calendarMessage');b.disabled=true;m.textContent='Opening Google sign-in…';let{data,error}=await sb.functions.invoke('google-calendar-auth',{body:{action:'start'}});b.disabled=false;if(error||data?.ok===false||!data?.auth_url){m.textContent=error?.message||data?.error||'Could not start Google connection.';return}let popup=window.open(data.auth_url,'dynamicTintzGoogleCalendar','width=620,height=760');if(!popup){location.href=data.auth_url;return}let checks=0,timer=setInterval(async()=>{checks++;if(popup.closed||checks>60){clearInterval(timer);await loadCalendarStatus()}},2000)}
async function disconnectGoogleCalendar(){if(!confirm('Disconnect Google Calendar? Existing calendar events will stay in Google, but future job changes will stop syncing.'))return;let{data,error}=await sb.functions.invoke('google-calendar-auth',{body:{action:'disconnect'}});if(error||data?.ok===false)return toast(error?.message||data?.error||'Could not disconnect calendar.');toast('Google Calendar disconnected.');await loadCalendarStatus()}
async function testCalendarConnection(){let b=$('testCalendar'),m=$('calendarMessage'),st=$('calendarStatus');b.disabled=true;m.textContent='Testing selected calendars…';let{data,error}=await sb.functions.invoke('google-calendar-sync',{body:{test:true}});b.disabled=false;if(error||data?.ok===false){st.textContent='Needs attention';m.textContent=error?.message||data?.error||'Calendar test failed.';return}st.textContent=`${data.calendars.length} Selected`;m.textContent=`Connected to ${data.calendars.join(', ')}.`}
if($('inventoryRollReceivedDate'))$('inventoryRollReceivedDate').value=new Date().toISOString().slice(0,10);if($('inventoryBackfillFrom'))$('inventoryBackfillFrom').value=new Date(new Date().setMonth(new Date().getMonth()-6)).toISOString().slice(0,10);bind('inventoryAddProduct','onclick',addInventoryProduct);bind('inventoryAddRoll','onclick',addInventoryRoll);bind('saveManualFilmPull','onclick',saveManualFilmPull);bind('scrapQuickAdd','onclick',addScrapFromQuickEntry);bind('scrapManualAdd','onclick',addScrapManual);bind('scrapRefresh','onclick',loadScrapInventory);bind('markSelectedScrapsUsed','onclick',markSelectedScrapsUsed);bind('clearSelectedScraps','onclick',clearScrapSelection);bind('mobileMenuBrand','onclick',openMoreMenu);bind('closeMoreMenu','onclick',closeMoreMenu);$('moreMenu')?.querySelector('.more-sheet-backdrop')?.addEventListener('click',closeMoreMenu);bind('inventoryRefresh','onclick',loadInventory);bind('inventoryQuickAddRoll','onclick',()=>openAddRollModal());bind('inventoryQuickAddFilm','onclick',openAddFilmTypeModal);bind('metricAddRoll','onclick',metricEditorAddRoll);bind('metricPullFilm','onclick',openPullFromMetricFilm);bind('metricAddFilmType','onclick',openAddFilmTypeModal);bind('saveInventoryMetricEditor','onclick',saveInventoryMetricEditor);bind('metricEditorAddRoll','onclick',metricEditorAddRoll);bind('inventoryLoadBackfill','onclick',loadInventoryBackfill);bind('inventoryAutoBackfill','onclick',autoBackfillCompletedJobs);bind('scheduleMaterialLinearFt','oninput',()=>{$('scheduleMaterialLinearFt').dataset.source='manual';$('scheduleMaterialLinearFt').dataset.optimizerPlanId='';$('scheduleMaterialLinearFt').dataset.rollWidth='';updateScheduleMaterialProjection()});bind('scheduleFilmProduct','onchange',updateScheduleMaterialProjection);bind('optimizerLoadQuote','onclick',loadSelectedOptimizerQuote);bind('optimizerRun','onclick',runRollOptimizer);bind('optimizerClear','onclick',clearRollOptimizer);bind('optimizerSavePlan','onclick',saveRollOptimizerPlan);bind('optimizerPrint','onclick',printRollOptimizer);bind('saveInstallerJobUpdate','onclick',saveInstallerJobUpdate);bind('saveScheduledJob','onclick',saveScheduledJob);bind('leadEstimateSave','onclick',saveLeadEstimate);bind('leadEstimateStart','onchange',leadEstimateAutoEnd);bind('leadEstimateEnd','onchange',()=>{$('leadEstimateModal').dataset.endManual='1'});bind('quickShotQuote','onclick',quickShotPrefill);bind('closeQuickShotPicker','onclick',closeQuickShotPicker);bind('quickShotSearch','oninput',renderQuickShotPicker);bind('closeQuickShot','onclick',closeQuickShot);bind('previewQuickShot','onclick',previewQuickShot);bind('shareQuickShot','onclick',shareQuickShot);['qsSqft','qsStandardRate','qsRate','qsMiles','qsAddress'].forEach(id=>{let el=$(id);if(el)el.addEventListener('input',updateQuickShotSummary)});bind('newQuote','onclick',()=>{saveQuoteDraftLocal();clearQuoteForm(false);updateQuoteAutosaveIndicator('New quote ready • previous draft kept in history','saved')});bind('recoverPreviousQuote','onclick',recoverPreviousQuoteDraft);$('quoteBuilderPanel')?.addEventListener('toggle',()=>{const button=$('newQuoteTop'),opened=$('quoteBuilderPanel').open;if(button){button.setAttribute('aria-expanded',String(opened));button.textContent=opened?'Close Fast Quote Builder':'+ Fast Quote Builder'}});bind('newQuoteTop','onclick',()=>{const panel=$('quoteBuilderPanel');if(!panel)return;if(panel.open){panel.open=false;return}panel.open=true;clearQuoteForm(false);panel.scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>$('qFirst')?.focus({preventScroll:true}),350)});bind('qMultiFilm','onchange',()=>setQuoteMultiFilm($('qMultiFilm').value==='yes'));bind('addMeasure','onclick',()=>addMeasure());bind('duplicateLastMeasure','onclick',duplicateLastMeasure);bind('mobileAddWindow','onclick',()=>addMeasure());bind('mobileSaveQuote','onclick',saveCloudQuote);['qFirst','qLast','qEmail','qPhone','qAddress','qProject','qType','qSquareItem','qStatus','qMiles','qLead','qNotes'].forEach(id=>{
  let el=$(id);if(!el)return;
  el.addEventListener(el.tagName==='SELECT'?'change':'input',scheduleQuoteAutosave);
});
window.addEventListener('beforeunload',()=>{if(!quoteAutosaveMuted)saveQuoteDraftLocal()});
window.addEventListener('pagehide',()=>{if(!quoteAutosaveMuted)saveQuoteDraftLocal()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&!quoteAutosaveMuted)saveQuoteDraftLocal()});
// Capture changes from dynamically rendered measurement rows and add-on controls.
document.getElementById('quotes')?.addEventListener('input',e=>{if(e.target.closest('#quoteBuilderPanel'))scheduleQuoteAutosave()},true);
document.getElementById('quotes')?.addEventListener('change',e=>{if(e.target.closest('#quoteBuilderPanel'))scheduleQuoteAutosave()},true);
setInterval(()=>{if($('quotes')?.classList.contains('active')&&!quoteAutosaveMuted)saveQuoteDraftLocal()},10000);
bind('addQuoteAddon','onclick',addQuoteAddon);bind('quoteBackToTop','onclick',scrollToCurrentQuoteTop);bind('saveQuote','onclick',saveCloudQuote);bind('quoteSaveDockButton','onclick',saveCloudQuote);bind('copyQuote','onclick',()=>navigator.clipboard.writeText(currentQuoteText()).then(()=>toast('Quote copied')));bind('emailQuote','onclick',()=>location.href=`mailto:${encodeURIComponent($('qEmail').value)}?subject=${encodeURIComponent('Your Window Film Proposal — '+($('qProject').value||$('qFirst').value))}&body=${encodeURIComponent(currentQuoteText())}`);bind('clearQuote','onclick',()=>clearQuoteForm(true));bind('qMiles','oninput',()=>{quoteMilesManual=true;setMileageAutoStatus('Manual mileage');calculateQuote()});bind('qAddress','oninput',scheduleQuoteMileageAutofill);bind('qAddress','onblur',()=>autoFillQuoteMiles($('qAddress').value));bind('addShortcut','onclick',()=>openShortcut());bind('saveShortcut','onclick',saveShortcut);bind('shortcutSearch','oninput',renderShortcuts);bind('shortcutCategoryFilter','onchange',renderShortcuts);bind('refreshShortcuts','onclick',refreshBuiltInShortcuts);
bindOwnerCommandCenter();
document.querySelectorAll('[data-homequick="quote"]').forEach(b=>b.onclick=()=>{clearQuoteForm(false);show('quotes');$('quoteBuilderPanel')?.setAttribute('open','');setTimeout(()=>$('qFirst')?.focus(),80)});document.querySelectorAll('[data-homequick="lead"]').forEach(b=>b.onclick=()=>openNewLeadQuote('Organic'));bind('saveOrganicLeadBtn','onclick',saveOrganicLead);$('autoReferralForm')?.addEventListener('input',autoReferralUpdate);$('autoReferralForm')?.addEventListener('change',autoReferralUpdate);$('autoReferralForm')?.addEventListener('submit',e=>e.preventDefault());bind('arRate','onchange',autoReferralRateChanged);bind('arFilm','onchange',autoReferralFilmChanged);bind('arPrice','oninput',autoReferralPriceChanged);bind('arTravel','oninput',()=>{if($('arPrice')?.dataset.priceMode!=='manual')autoReferralRecalculate();else autoReferralUpdate()});document.querySelectorAll('#autoReferralForm input[name="arExtra"]').forEach(input=>input.addEventListener('change',()=>{autoReferralSyncExtras();if($('arPrice')?.dataset.priceMode!=='manual')autoReferralRecalculate();else autoReferralUpdate()}));bind('arRecalculate','onclick',autoReferralRecalculate);bind('arCopy','onclick',autoReferralCopy);bind('arShare','onclick',autoReferralShare);bind('arClear','onclick',()=>autoReferralClear());bind('leadSearch','oninput',renderLeadResults);bind('leadStatusFilter','onchange',renderLeadResults);bind('openAngiCreditReport','onclick',openAngiCreditReport);bind('angiCycleSelect','onchange',()=>{});document.querySelectorAll('[data-leadquick]').forEach(b=>b.onclick=()=>{let f=$('leadStatusFilter');if(!f)return;let v=b.dataset.leadquick;if(v==='attention'){if(![...f.options].some(o=>o.value==='attention'))f.add(new Option('Needs Attention','attention'),1);f.value='attention'}else f.value=v;renderLeadResults()});bind('quoteSearch','oninput',resetQuoteVisibleLimit);bind('quoteStatusFilter','onchange',resetQuoteVisibleLimit);bind('loadMoreQuotes','onclick',()=>{quoteVisibleLimit+=5;renderQuoteResults()});bind('operationView','onchange',async()=>{
  operationsSelectedDate=null;
  if($('operationView').value==='all'){
    if($('operationStatus'))$('operationStatus').value='';
    if($('operationRange'))$('operationRange').value='all';
  }
  await loadIcloudViewEvents();
  renderOperations();
});bind('operationSearch','oninput',renderOperations);bind('operationStatus','onchange',async()=>{
  operationsSelectedDate=null;
  if($('operationStatus').value){
    if($('operationView'))$('operationView').value='all';
    if($('operationRange'))$('operationRange').value='all';
  }
  await loadIcloudViewEvents();
  renderOperations();
});bind('operationRange','onchange',async()=>{
  operationsSelectedDate=null;
  await loadIcloudViewEvents();
  renderOperations();
});bind('operationsPrevMonth','onclick',()=>{operationsCalendarDate=new Date(operationsCalendarDate.getFullYear(),operationsCalendarDate.getMonth()-1,1);operationsSelectedDate=null;loadIcloudViewEvents().then(renderOperations)});
bind('operationsNextMonth','onclick',()=>{operationsCalendarDate=new Date(operationsCalendarDate.getFullYear(),operationsCalendarDate.getMonth()+1,1);operationsSelectedDate=null;loadIcloudViewEvents().then(renderOperations)});
bind('operationsToday','onclick',async()=>{operationsCalendarDate=new Date();operationsSelectedDate=operationLocalDateKey(new Date());renderOperationsCalendar();await renderSelectedCalendarDate();});
bind('operationsClearDate','onclick',()=>{operationsSelectedDate=null;renderOperationsCalendar();renderOperations()});
bind('contentOpenStandalone','onclick',openStandaloneContentStudio);bind('contentOpenLinked','onclick',linkContentStudioJob);bind('operationsSelectedDayClose','onclick',()=>{operationsSelectedDate=null;renderOperationsCalendar();renderOperations()});bind('refreshOperations','onclick',refreshOperationsSchedule);bind('closeContentStudio','onclick',closeContentStudio);bind('contentAddPair','onclick',addContentPair);bind('contentGeneratePost','onclick',()=>generateContentPost(false));bind('contentFocus','onchange',()=>{contentStudioFocusHint();generateContentPost(false)});bind('contentGoal','oninput',()=>contentStudioFocusHint());bind('contentRegeneratePost','onclick',()=>generateContentPost(true));bind('contentCopyPost','onclick',copyContentPost);bind('contentSharePost','onclick',shareContentPost);bind('windowMeasurementsCloseX','onclick',closeWindowMeasurementsModal);bind('copyWindowMeasurements','onclick',copyWindowMeasurements);bind('shareWindowMeasurements','onclick',shareWindowMeasurements);bind('enablePushNotifications','onclick',enablePushNotifications);bind('disablePushNotifications','onclick',disablePushNotifications);bind('testPushNotification','onclick',testPushNotification);bind('notifyNewLeads','onchange',savePushPreferences);bind('notifyFollowups','onchange',savePushPreferences);bind('notifyAssignments','onchange',savePushPreferences);bind('notifyJobTomorrow','onchange',savePushPreferences);bind('notifyJobSoon','onchange',savePushPreferences);bind('notifyScheduleChanges','onchange',savePushPreferences);bind('notifyLowInventory','onchange',savePushPreferences);bind('refreshIcloudCalendars','onclick',()=>loadIcloudCalendarStatus());bind('saveIcloudCalendarSelection','onclick',saveIcloudCalendarSelection);bind('testIcloudCalendar','onclick',testIcloudCalendarConnection);bind('connectGoogleLsa','onclick',connectGoogleLsa);bind('syncGoogleLsa','onclick',syncGoogleLsaNow);bind('refreshGoogleLsa','onclick',loadGoogleLsaStatus);bind('connectCalendar','onclick',connectGoogleCalendar);bind('disconnectCalendar','onclick',disconnectGoogleCalendar);bind('testCalendar','onclick',testCalendarConnection);bind('refreshCalendars','onclick',()=>loadCalendarStatus());bind('saveCalendarSelection','onclick',saveCalendarSelection);bind('exportTimeCsv','onclick',exportTimeCsv);document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>show(b.dataset.go));document.addEventListener('click',e=>{
  let navButton=e.target.closest('#nav [data-v]');
  if(navButton){
    e.preventDefault();
    navButton.dataset.v==='more'?openMoreMenu():show(navButton.dataset.v);
    return;
  }
  let moreButton=e.target.closest('#moreMenu [data-more-go]');
  if(moreButton){
    e.preventDefault();
    show(moreButton.dataset.moreGo);
    return;
  }
  let goButton=e.target.closest('[data-go]');
  if(goButton){
    e.preventDefault();
    show(goButton.dataset.go);
  }
});
bind('angiCreditReasonSave','onclick',saveAngiCreditReason);bind('angiCreditReasonCancel','onclick',closeAngiCreditReason);bind('angiCreditReasonClose','onclick',closeAngiCreditReason);bind('login','onclick',login);bind('reset','onclick',reset);bind('logout','onclick',()=>sb.auth.signOut());bind('addLead','onclick',openNewServiceQuote);bind('newTintQuoteChoice','onclick',startNewTintQuote);bind('newCleaningQuoteChoice','onclick',startNewCleaningQuote);bind('saveLead','onclick',saveLead);bind('saveActivity','onclick',saveActivity);document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close)?.classList.remove('show'));sb.auth.onAuthStateChange(async(_,s)=>{session=s;if(s){try{await enter()}catch(e){$('message').textContent=e.message}}else{autoReferralClear(false);$('app').classList.add('hidden');$('auth').classList.remove('hidden')}});session=(await sb.auth.getSession()).data.session;if(session){try{await enter()}catch(e){$('message').textContent=e.message}}if('serviceWorker'in navigator)navigator.serviceWorker.register('./service-worker.js');

function routePushTarget(target){
  let raw=typeof target==='string'?target:(target?.url||'./'),
      hash=String(raw).includes('#')?String(raw).split('#')[1]:'',
      route=hash.split('?')[0]||'home',
      params=new URLSearchParams(hash.includes('?')?hash.split('?').slice(1).join('?'):'');
  let allowed=['home','leads','followups','operations','inventory','quotes','account'];
  if(!allowed.includes(route))route='home';
  show(route);
  // Keep the entity identifiers available for detail routing as those views evolve.
  window.dynamicTintzPushContext={
    route,
    lead_id:params.get('lead_id')||target?.lead_id||null,
    job_id:params.get('job_id')||target?.job_id||null,
    product_id:params.get('product_id')||target?.product_id||null
  };
  if(route==='leads'&&typeof loadLeads==='function')loadLeads();
  if(route==='followups'&&typeof loadFollowups==='function')loadFollowups();
  if(route==='operations'&&typeof loadOperations==='function')loadOperations();
  if(route==='inventory'&&typeof loadInventory==='function')loadInventory();
}
navigator.serviceWorker?.addEventListener?.('message',e=>{
  if(e.data?.type==='OPEN_PUSH_TARGET')routePushTarget(e.data);
});
function routeInitialPushHash(){
  let h=location.hash||'';
  if(/^#(leads|followups|operations|inventory|quotes|account)(\?|$)/.test(h)){
    setTimeout(()=>routePushTarget('./'+h),250);
  }
}
window.addEventListener('hashchange',routeInitialPushHash);


window.addEventListener('load',routeInitialPushHash);

document.addEventListener('click',e=>{
  if(e.target?.id==='windowMeasurementsModal')closeWindowMeasurementsModal();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('windowMeasurementsModal')?.classList.contains('show'))closeWindowMeasurementsModal();
});

function scrollToCurrentQuoteTop(){
  // Hard-reset every possible scroll container. Smooth scrolling can be
  // interrupted by quote re-render/layout work, so saves use an instant reset.
  const reset=()=>{
    try{window.scrollTo(0,0)}catch{}
    const scrollers=[document.scrollingElement,document.documentElement,document.body,$('quotes'),$('quoteBuilderPanel')].filter(Boolean);
    scrollers.forEach(el=>{
      try{if(typeof el.scrollTo==='function')el.scrollTo(0,0);else el.scrollTop=0}catch{}
      try{el.scrollTop=0}catch{}
    });
  };
  reset();
  requestAnimationFrame(()=>{reset();requestAnimationFrame(reset)});
  [80,180,350,650].forEach(ms=>setTimeout(reset,ms));
}
function updateQuoteBackToTop(){let b=$('quoteBackToTop'),v=$('quotes'),e=$('quoteBuilderPanel');if(b&&v)b.classList.toggle('hidden',!(v.classList.contains('active')&&e?.open&&window.scrollY>450))}

window.addEventListener('scroll',updateQuoteBackToTop,{passive:true});


function showCalendarSyncDiagnostic(error){
  const existing=document.getElementById('calendarSyncDiagnostic');
  if(existing) existing.remove();
  const message=(error&&error.message)?error.message:String(error||'Unknown calendar sync error');
  const box=document.createElement('div');
  box.id='calendarSyncDiagnostic';
  box.className='calendar-sync-diagnostic';
  box.innerHTML=`<div class="calendar-sync-diagnostic-title">Job saved, but calendar sync failed</div>
    <div class="calendar-sync-diagnostic-label">Calendar error:</div>
    <div class="calendar-sync-diagnostic-message"></div>
    <button type="button" class="calendar-sync-diagnostic-close">Dismiss</button>`;
  box.querySelector('.calendar-sync-diagnostic-message').textContent=message;
  box.querySelector('.calendar-sync-diagnostic-close').onclick=()=>box.remove();
  document.body.appendChild(box);
}


$('quickShotModal')?.addEventListener('click',e=>{if(e.target?.id==='quickShotModal')closeQuickShot()});$('quickShotPicker')?.addEventListener('click',e=>{if(e.target?.id==='quickShotPicker')closeQuickShotPicker()});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('quickShotModal')?.classList.contains('show'))closeQuickShot();else if($('quickShotPicker')?.classList.contains('show'))closeQuickShotPicker()});

document.querySelectorAll("[data-response-mode]").forEach(b=>b.addEventListener("click",()=>setResponseMode(b.dataset.responseMode)));

// DT OS 2.0 window scope controls
bind('selectAllWindows','onclick',()=>setAllWindowSelections(true));
bind('clearWindowSelection','onclick',()=>setAllWindowSelections(false));
bind('saveQuoteOption','onclick',()=>saveQuoteAsOption().catch(e=>toast(e.message)));


// Standalone purchasing forecast. Deliberately independent of Roll Optimizer state and logic.
// Restored from Dynamic-Tintz-Film-Calculator-Patch(1).zip.
// Standalone roll area tool; no optimizer engine, quote or inventory changes.
function filmRollAreaSqft(widthIn,lengthFt){
  const w=Number(widthIn),l=Number(lengthFt);
  return Number.isFinite(w)&&Number.isFinite(l)&&w>0&&l>0?w*l/12:null;
}
function renderRollCalculator(){
  const w=Number($('quickRollWidth')?.value),l=Number($('quickRollLength')?.value);
  const sqft=filmRollAreaSqft(w,l),output=$('quickRollSqft'),formula=$('quickRollFormula');
  if(output)output.textContent=sqft===null?'Enter valid dimensions':`${Math.round(sqft*100)/100} sq ft`;
  if(formula)formula.textContent=sqft===null?'Width and length must be greater than zero.':`${w} in × ${l} ft ÷ 12`;
  const button=$('quickRollToPlanner');if(button)button.disabled=sqft===null;
}
function filmUseRollInPlanner(){
  const w=Number($('quickRollWidth')?.value),l=Number($('quickRollLength')?.value);
  if(filmRollAreaSqft(w,l)===null)return;
  if($('optimizerFilmShade'))$('optimizerFilmShade').value=$('quickRollShade')?.value||'';
  if($('optimizerRollWidth'))$('optimizerRollWidth').value=w;
  if($('optimizerRollLength'))$('optimizerRollLength').value=l;
  show('optimizer');
  $('optimizerInput')?.scrollIntoView({behavior:'smooth',block:'center'});
}
$('optimizerFilmShade')?.addEventListener('change',()=>{
  if($('optimizerQuote')?.value)loadSelectedOptimizerQuote();
});
$('quickRollShade')?.addEventListener('change',()=>{
  const selected=$('quickRollShade')?.value||'';
  if($('optimizerFilmShade'))$('optimizerFilmShade').value=selected;
});
$('quickRollWidth')?.addEventListener('input',renderRollCalculator);
$('quickRollLength')?.addEventListener('input',renderRollCalculator);
$('quickRollToPlanner')?.addEventListener('click',filmUseRollInPlanner);
$('filmOpenCuttingPlanner')?.addEventListener('click',filmUseRollInPlanner);
renderRollCalculator();
