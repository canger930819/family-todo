const el=id=>document.getElementById(id);
let tasks=[],who='',key='',mode='all',editing=null;
let completedExpanded=false;
let statusMode='all',requestNumber=0,saving=false;
let settingsMode=false,settingsPage='home';
let calendarMode=false,selectedDay='',month=new Date(Date.now()+8*3600000).toISOString().slice(0,7);
const APP_VERSION='1.16.0';
let userPreferences={"theme":"forest","rev":0,"notifications":{"enabled":true,"digestEnabled":true,"digestHour":10,"hourlyEnabled":true,"importantEnabled":true,"importantHour":22,"collaborationEnabled":true}},preferencesDirty=false,preferencesBusy=false;
const priorities={normal:'普通',important:'重要',urgent:'重要'};
const dateLabel=d=>d?d+' 星期'+'日一二三四五六'[new Date(d+'T00:00:00Z').getUTCDay()]:'日期待定';
let feedbackTimer;
function msg(s){clearTimeout(feedbackTimer);const box=el('feedback');box.classList.remove('success-feedback');box.textContent=s;if(s){if(box.showPopover&&!box.matches(':popover-open'))box.showPopover();feedbackTimer=setTimeout(()=>{box.textContent='';if(box.hidePopover)box.hidePopover()},3000)}else if(box.hidePopover)box.hidePopover()}
async function api(path,data){
 const storageKey='family-todo:session:'+location.pathname.split('/')[1];
 const headers={};
 const session=localStorage.getItem(storageKey);
 if(session)headers.Authorization='Bearer '+session;
 if(data)headers['Content-Type']='application/json';
 const res=await fetch('https://family-list-6dfe5a7c34.pages.dev/api/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined,credentials:'omit'});
 const v=await res.json();
 if(v.session)localStorage.setItem(storageKey,v.session);
 if(res.status===401)localStorage.removeItem(storageKey);
 if(res.status===401){el('app').hidden=true;el('add').hidden=true;el('login').hidden=false}
 if(!res.ok)throw Error(v.error||'网络请求失败');return v;
}
function viewMonth(){return calendarMode?month:new Date(Date.parse(today()+'T00:00:00Z')+14*86400000).toISOString().slice(0,7)}
function applySnapshot(v){if(who&&who!==v.who)preferencesDirty=false;tasks=v.tasks;who=v.who;key=v.publicKey;if(v.preferences&&!preferencesBusy){userPreferences=v.preferences;applyTheme(userPreferences.theme)}el('appTitle').textContent=v.title;document.title=v.title;el('rename').hidden=false;el('login').hidden=true;el('app').hidden=false;el('add').hidden=false;render()}
async function refresh(){
 if(saving)return;
 const request=++requestNumber,v=await api('list?month='+viewMonth());if(request!==requestNumber||saving)return;applySnapshot(v);
}
const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function render(){
 el('settingsPanel').hidden=!settingsMode;el('settingsView').setAttribute('aria-pressed',settingsMode);el('add').hidden=settingsMode;el('rename').hidden=settingsMode;
 if(settingsMode){el('calendar').hidden=true;el('listHome').hidden=true;el('filters').hidden=true;el('notificationSettings').hidden=false;el('listView').setAttribute('aria-pressed',false);el('calendarView').setAttribute('aria-pressed',false);el('settingsIdentity').textContent=memberName(who)+'的个人设置 · 不影响另一人';renderSettingsPage();return}
 const list=el('list');list.replaceChildren();
 el('ownerFilter').value=mode;el('statusFilter').value=statusMode;
 const ownerMatch=t=>mode==='mine'?t.owner.includes(who):mode==='other'?t.owner===(who==='1'?'2':'1'):mode==='together'?t.owner==='12':true;
 const filtered=tasks.filter(t=>calendarMode||(statusMode==='all'||(statusMode==='done'?!!t.done:!t.done))&&ownerMatch(t));
 renderCalendar(filtered);
 if(calendarMode&&!selectedDay)return;
 const horizon=new Date(Date.parse(today()+'T00:00:00Z')+14*86400000).toISOString().slice(0,10);
 const rows=filtered.filter(t=>calendarMode?(t.date?.startsWith(month)&&(!selectedDay||t.date===selectedDay)):(t.done||!t.date||t.date<=horizon)).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||((a.hour??24)-(b.hour??24)));
 const groups=new Map();
 for(const t of rows){const group=t.done?'已完成':!t.date?'待安排':t.date<today()?'待改期':t.date===today()?'今天':'接下来（近14天内）';if(!groups.has(group))groups.set(group,[]);groups.get(group).push(t)}
 for(const group of ['今天','接下来（近14天内）','待安排','待改期','已完成']){const items=groups.get(group);if(!items)continue;let container=list;
 if(group==='已完成'&&!calendarMode){const fold=document.createElement('details');fold.className='completed-group';fold.open=completedExpanded||statusMode==='done';const summary=document.createElement('summary');summary.textContent='已完成（'+items.length+'）';fold.append(summary);fold.ontoggle=()=>{completedExpanded=fold.open};list.append(fold);container=fold}else{const h=document.createElement('h2');h.textContent=calendarMode?(group==='已完成'?'已完成':'待完成'):group;list.append(h)}

 for(const t of items){const card=document.createElement('article'),info=document.createElement('div'),name=document.createElement('strong'),note=document.createElement('small');name.textContent=t.title;
 note.textContent=[t.privateTo?'仅我可见':'',dateLabel(t.date),t.hour==null?'':String(t.hour).padStart(2,'0')+':00',t.owner==='12'?'小张和小彭':t.owner==='1'?'小张':'小彭',t.individual?'打卡 '+(t.checked||'').length+'/2':'',t.repeat==='months'?'完成后每两个月':t.repeat==='weekly'?'每周 '+t.days.map(d=>'日一二三四五六'[d]).join('、'):t.repeat==='monthly'?'每月':t.repeat==='yearly'?'每年':t.repeat==='custom'?'每 '+t.interval+' 天':''].filter(Boolean).join(' · ');
 if(group==='待改期')note.className='due';const badge=document.createElement('span');badge.className='badge '+(t.priority||'normal');badge.textContent=priorities[t.priority||'normal'];info.append(name,note,badge);info.className='task-info';info.tabIndex=0;info.setAttribute('role','button');info.setAttribute('aria-label','查看 '+t.title+' 的详情与日志');info.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openDetails(t)}};const hint=document.createElement('span');hint.className='view-hint';hint.textContent='查看 ›';info.append(hint);card.append(info);
 if(!t.done){ const finish=document.createElement('button');finish.textContent=t.individual?'打卡':'完成';finish.disabled=t.individual&&t.checked?.includes(who);finish.onclick=()=>completeTask(t,card,finish);card.append(finish)}container.append(swipeRow(card,t))}}
 if(!rows.length){const p=document.createElement('p');p.textContent=calendarMode?'这一天还没有安排，留点空白也很好。':'这里还没有事项';list.append(p)}
}
el('ownerFilter').onchange=e=>{mode=e.target.value;render()};
el('statusFilter').onchange=e=>{statusMode=e.target.value;render()};
el('signin').onsubmit=async e=>{e.preventDefault();try{await api('login',{code:el('code').value});el('code').value='';msg('');await refresh()}catch(e){msg(e.message)}};
for(const [i,d] of [...'日一二三四五六'].entries()){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=i;l.append(c,d);el('days').append(l)}
function fields(){
 const repeat=el('repeat').value,days=[...el('days').querySelectorAll('input')].filter(c=>c.checked).map(c=>+c.value).sort();
 const changed=!!editing&&(repeat!==editing.repeat||(repeat==='custom'&&Number(el('interval').value)!==editing.interval)||(repeat==='weekly'&&JSON.stringify(days)!==JSON.stringify([...(editing.days||[])].sort())));
 el('repeat').disabled=false;el('repeat').querySelector('[value=weekly]').disabled=false;el('interval').disabled=false;
 el('scopeLabel').hidden=!editing||(editing.repeat==='once'&&!changed);el('editScope').querySelector('[value=single]').disabled=changed;if(changed)el('editScope').value='future';
 el('cycleHint').hidden=repeat==='once'&&!changed;el('cycleHint').textContent=changed?(repeat==='once'?'保存后仅保留本次事项，后续未完成的循环将停止；已完成记录保留。':'保存后，本次及以后的未完成事项按新规则安排；已完成记录保留。'):'改期或自动延期后，后续未完成事项会同步调整，保持循环周期；每周的星期也会随之顺移。';
 el('owner').disabled=el('privateTask').checked;if(el('privateTask').checked){el('owner').value=who;el('individual').checked=false}
 el('intervalLabel').hidden=repeat!=='custom';el('split').hidden=el('owner').value!=='12';el('days').hidden=repeat!=='weekly';
}
el('privateTask').onchange=el('repeat').onchange=el('owner').onchange=el('editScope').onchange=el('interval').onchange=el('days').onchange=fields;
function openForm(t){editing=t;el('hour').value=t?.hour==null?'':String(t.hour);el('privateTask').checked=!!t?.privateTo;el('interval').value=t?.interval||1;el('repeat').querySelector('[value=months]').hidden=t?.repeat!=='months';el('editScope').value='single';el('scopeLabel').hidden=!t||t.repeat==='once';el('formError').textContent='';el('heading').textContent=t?(t.repeat!=='once'?'编辑循环事项':'编辑事项'):'新建事项';
 el('priority').value=t?.priority==='urgent'?'important':t?.priority||'normal';el('titleField').value=t?.title||'';el('date').value=t?.date||(calendarMode?selectedDay:'');el('owner').value=t?.owner||who;el('repeat').value=t?.repeat||'once';el('repeat').disabled=!!t?.series;el('repeat').querySelector('[value=weekly]').disabled=!!t&&!t.series;
 el('individual').checked=!!t?.individual;for(const c of el('days').querySelectorAll('input'))c.checked=t?.days.includes(+c.value)||false;fields();el('dialog').showModal()}
el('add').onclick=()=>openForm(null);el('cancel').onclick=()=>el('dialog').close();
el('edit').onsubmit=async e=>{e.preventDefault();if(saving)return;const current=editing;const v={hour:el('hour').value===''?null:Number(el('hour').value),private:el('privateTask').checked,interval:Number(el('interval').value),scope:el('editScope').value,priority:el('priority').value,title:el('titleField').value,date:el('date').value,owner:el('owner').value,repeat:el('repeat').value,individual:el('individual').checked,days:[...el('days').querySelectorAll(':checked')].map(c=>+c.value)};
 saving=true;++requestNumber;
 const controls=[...el('edit').querySelectorAll('input,select,button')].map(node=>[node,node.disabled]);for(const [node] of controls)node.disabled=true;el('saveTask').textContent='正在保存…';
 try{
  const result=await api(current?'edit':'create',{...v,id:current?.id,rev:current?.rev,viewMonth:viewMonth()});
  ++requestNumber;saving=false;
  if(result.snapshot)applySnapshot(result.snapshot);
  el('dialog').close();msg(current?(current.series&&v.date!==current.date?'已改期，后续周期已同步更新':'已修改'):'已添加');
  if(!result.snapshot)try{await refresh()}catch{msg('已保存，刷新列表时连接失败，请下拉刷新')}
 }catch(e){msg(e.message)}finally{saving=false;for(const [node,disabled] of controls)node.disabled=disabled;el('saveTask').textContent='保存'}
};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>msg(e.message));
function pushKey(){return Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))}
async function connectNotifications(){
 if(!('PushManager' in window)||!('Notification' in window))throw Error('请从 iPhone 主屏幕打开此清单');
 if(await Notification.requestPermission()!=='granted')throw Error('请在系统设置中允许通知');
 if(!key)await refresh();
 const reg=await navigator.serviceWorker.ready,expected=pushKey();
 let sub=await reg.pushManager.getSubscription();
 if(sub?.options?.applicationServerKey){const old=new Uint8Array(sub.options.applicationServerKey);if(old.length!==expected.length||old.some((v,i)=>v!==expected[i])){await sub.unsubscribe();sub=null}}
 if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:expected});
 await api('subscribe',{subscription:sub.toJSON()});return sub;
}
el('notify').onclick=async()=>{el('notify').disabled=true;try{await connectNotifications();msg('已开启通知')}catch(e){msg(e.message)}finally{el('notify').disabled=false}};
el('test').onclick=async()=>{el('test').disabled=true;try{let sub=await connectNotifications();try{await api('test',{endpoint:sub.endpoint})}catch(e){if(!e.message.includes('订阅已失效'))throw e;await sub.unsubscribe();sub=await connectNotifications();await api('test',{endpoint:sub.endpoint})}msg('Apple 已接收测试通知，请查看通知中心')}catch(e){msg(e.message)}finally{el('test').disabled=false}};
const splashStarted=Date.now();
refresh().catch(e=>{if(el('login').hidden)msg(e.message)}).finally(()=>setTimeout(()=>{el('splash').hidden=true},Math.max(0,900-(Date.now()-splashStarted))));
setTimeout(()=>{el('splash').hidden=true},6000);setInterval(()=>{if(!document.hidden&&el('login').hidden&&!document.querySelector('.swipe-row.revealed')&&!el('dialog').open&&!el('taskDialog').open&&!el('dayDialog').open&&!settingsMode)refresh().catch(e=>msg(e.message))},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&who)refresh().catch(e=>msg(e.message))});

function renderCalendar(rows){
 el('listHome').append(el('list'));el('listHome').hidden=calendarMode;el('filters').hidden=calendarMode;el('notificationSettings').hidden=true;
 if(calendarMode&&selectedDay){el('dayListSlot').append(el('list'));el('dayTitle').textContent=dateLabel(selectedDay);const items=rows.filter(t=>t.date===selectedDay);el('daySummary').textContent=items.filter(t=>!t.done).length+' 项待完成 · '+items.filter(t=>t.done).length+' 项已完成'}
 el('calendar').hidden=!calendarMode;
 el('listView').setAttribute('aria-pressed',!calendarMode);
 el('calendarView').setAttribute('aria-pressed',calendarMode);
 if(!calendarMode)return;
 el('monthLabel').textContent=month.replace('-',' 年 ')+' 月';
 el('dayLabel').textContent='点击日期，查看当天事项';
 const grid=el('calendarGrid');grid.replaceChildren();
 for(const day of '一二三四五六日'){const text=document.createElement('span');text.textContent=day;grid.append(text)}
 const first=new Date(month+'-01T00:00:00Z');
 for(let i=0;i<(first.getUTCDay()+6)%7;i++)grid.append(document.createElement('span'));
 const last=new Date(first);last.setUTCMonth(last.getUTCMonth()+1,0);
 for(let i=1;i<=last.getUTCDate();i++){
  const date=month+'-'+String(i).padStart(2,'0'),button=document.createElement('button');
  button.textContent=String(i);button.className=date===today()?'current':'';
  button.setAttribute('aria-pressed',selectedDay===date);button.setAttribute('aria-expanded',selectedDay===date);if(selectedDay===date)button.setAttribute('aria-controls','dayDialog');
  const items=rows.filter(t=>t.date===date);
  button.setAttribute('aria-label',dateLabel(date)+'，'+items.length+'项');
  for(const t of items.slice(0,2)){const line=document.createElement('span');line.className='event '+(t.priority||'normal');line.textContent=(t.done?'✓ ':'')+(t.hour==null?'':t.hour+'时 ')+t.title;line.title=t.title;button.append(line)}
  if(items.length>2){const more=document.createElement('small');more.className='day-more';more.textContent='还有 '+(items.length-2)+' 项';button.append(more)}
  button.onclick=()=>openDay(date);grid.append(button);
 }
}
async function changeMonth(offset){
 const date=new Date(month+'-01T00:00:00Z');date.setUTCMonth(date.getUTCMonth()+offset);
 const next=date.toISOString().slice(0,7),previous=month;month=next;selectedDay='';
 try{await refresh();msg('')}catch(e){month=previous;msg(e.message)}
}
el('calendarView').onclick=()=>{settingsMode=false;calendarMode=true;selectedDay='';render();window.scrollTo?.({top:0,behavior:'auto'});refresh().catch(e=>msg(e.message))};
el('listView').onclick=()=>{settingsMode=false;if(el('dayDialog').open)el('dayDialog').close();calendarMode=false;selectedDay='';render()};
el('prevMonth').onclick=()=>changeMonth(-1);el('nextMonth').onclick=()=>changeMonth(1);
el('thisMonth').onclick=()=>{month=today().slice(0,7);selectedDay='';refresh().catch(e=>msg(e.message))};
function openDay(date){selectedDay=date;render();el('dayDialog').showModal()}
function closeDay(){el('dayDialog').close();selectedDay='';render()}
el('closeDay').onclick=closeDay;el('dayDialog').addEventListener('cancel',e=>{e.preventDefault();closeDay()});
el('addDayTask').onclick=()=>openForm(null);
el('rename').onclick=()=>{el('newTitle').value=el('appTitle').textContent;el('titleError').textContent='';el('titleDialog').showModal()};
el('cancelTitle').onclick=()=>el('titleDialog').close();
el('titleForm').onsubmit=async e=>{e.preventDefault();try{await api('settings',{title:el('newTitle').value});el('titleDialog').close();await refresh()}catch(e){msg(e.message)}};

function swipeRow(card,task){
 const row=document.createElement('div');row.className='swipe-row';
 const actions=document.createElement('div');actions.className='swipe-actions';
 if(!task.done){const edit=document.createElement('button');edit.textContent='编辑';edit.onclick=()=>{row.classList.remove('revealed');openForm(task)};actions.append(edit)}
 const remove=document.createElement('button');remove.className='delete-action';remove.textContent='删除';
 remove.onclick=async()=>{
  if(task.repeat!=='once'&&!task.done){deleting=task;el('deleteError').textContent='';el('deleteSingle').textContent=task.repeat==='months'?'跳过本次，两个月后再提醒':'仅删除本次';el('deleteFuture').textContent=task.repeat==='months'?'删除并停止循环':'删除本次及以后';el('deleteDialog').showModal();return}
  try{await deleteTask(task,'single')}catch(e){msg(e.message)}
 };
 actions.append(remove);row.append(actions,card);
 let start=null,suppressClickUntil=0;
 card.onclick=e=>{if(e.target.closest('button')||Date.now()<suppressClickUntil)return;openDetails(task)};
 if(calendarMode){row.classList.add('day-task');const view=document.createElement('button');view.textContent='查看';view.onclick=()=>openDetails(task);actions.prepend(view);return row}
 card.style.touchAction='pan-y';
 card.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;start={x:e.clientX,y:e.clientY}});
 card.addEventListener('pointerup',e=>{
  if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;
  if(Math.abs(dx)>8||Math.abs(dy)>8)suppressClickUntil=Date.now()+500;
  if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3){
   for(const other of document.querySelectorAll('.swipe-row.revealed'))if(other!==row)other.classList.remove('revealed');
   row.classList.toggle('revealed',dx<0);
  }
 });
 card.addEventListener('pointercancel',()=>{start=null});
 const more=document.createElement('button');more.className='swipe-toggle';more.textContent='•••';more.setAttribute('aria-label','编辑或删除 '+task.title);more.onclick=()=>row.classList.toggle('revealed');card.append(more);
 return row;
}

let deleting=null;
async function deleteTask(task,scope){await api('delete',{id:task.id,rev:task.rev,scope});await refresh();msg('已删除事项')}
el('deleteSingle').onclick=async()=>{try{
 if(deleting.repeat==='months'){await api('delete',{id:deleting.id,rev:deleting.rev,scope:'single'});msg('本次已跳过，下次从今天起计算');await refresh()}
 else await deleteTask(deleting,'single');
 el('deleteDialog').close();
}catch(e){msg(e.message)}};
el('deleteFuture').onclick=async()=>{try{await deleteTask(deleting,'future');el('deleteDialog').close()}catch(e){msg(e.message)}};
el('cancelDelete').onclick=()=>el('deleteDialog').close();

let pullStart=null,pullDistance=0,pullBusy=false;
document.addEventListener('touchstart',e=>{
 if(pullBusy||window.scrollY>0||document.querySelector('dialog[open]')||el('app').hidden||e.touches.length!==1)return;
 pullStart={x:e.touches[0].clientX,y:e.touches[0].clientY};pullDistance=0;
},{passive:true});
document.addEventListener('touchmove',e=>{
 if(!pullStart||e.touches.length!==1)return;
 const dx=e.touches[0].clientX-pullStart.x,dy=e.touches[0].clientY-pullStart.y;
 if(Math.abs(dx)>Math.abs(dy)||dy<=0){pullStart=null;el('pullStatus').hidden=true;return}
 if(window.scrollY>0)return;
 pullDistance=Math.min(dy,110);el('pullStatus').hidden=false;
 el('pullStatus').textContent=pullDistance>=70?'松开刷新':'下拉刷新';
 if(e.cancelable)e.preventDefault();
},{passive:false});
async function finishPull(){
 const ready=pullStart&&pullDistance>=70;pullStart=null;pullDistance=0;
 if(!ready){el('pullStatus').hidden=true;return}
 pullBusy=true;el('pullStatus').textContent='正在刷新…';
 try{await refresh();msg('已刷新')}catch(e){msg('刷新失败：'+e.message)}
 finally{pullBusy=false;el('pullStatus').hidden=true}
}
document.addEventListener('touchend',finishPull,{passive:true});
document.addEventListener('touchcancel',()=>{pullStart=null;pullDistance=0;el('pullStatus').hidden=true},{passive:true});

let celebrationTimer,celebrationLayer;
function celebrate(task,fullyDone){
 const lines=task.owner==='12'?(fullyDone?['默契 +1！这件事一起搞定啦。','一起完成，一起为今天鼓掌！']:['你的打卡完成啦！今天也在认真坚持。','属于你的这一份，完成得很棒！']):['又搞定一件，给自己一个赞！','说到做到！今天的努力，算数。','小小的完成，也是实实在在的进步。','这件事，拿下！给认真的自己鼓鼓掌。'];
 msg('✓ '+lines[Math.floor(Math.random()*lines.length)]);el('feedback').classList.add('success-feedback');
 clearTimeout(celebrationTimer);celebrationLayer?.remove();
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 celebrationLayer=document.createElement('div');celebrationLayer.className='celebration';celebrationLayer.setAttribute('aria-hidden','true');
 const colors=['#4caa8a','#f5bc59','#8b83da','#ee8f9f','#75b9d6'];
 for(let i=0;i<24;i++){const bit=document.createElement('i');bit.style.setProperty('--x',(Math.random()*90+5)+'vw');bit.style.setProperty('--drift',(Math.random()*160-80)+'px');bit.style.setProperty('--delay',(Math.random()*180)+'ms');bit.style.setProperty('--spin',(Math.random()*600-300)+'deg');bit.style.background=colors[i%colors.length];celebrationLayer.append(bit)}
 document.body.append(celebrationLayer);celebrationTimer=setTimeout(()=>{celebrationLayer?.remove();celebrationLayer=null},1600);
}
async function completeTask(task,card,button){
 button.disabled=true;button.textContent='正在完成…';
 try{await api('done',{id:task.id,rev:task.rev})}catch(e){button.disabled=false;button.textContent=task.individual?'打卡':'完成';msg(e.message);return}
 const fullyDone=!task.individual||[...task.owner].every(id=>id===who||task.checked?.includes(id));
 card.classList.add('completion-success');button.textContent=fullyDone?'✓ 已完成':'✓ 已打卡';
 celebrate(task,fullyDone);
 if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,500));
 try{await refresh()}catch{msg('已完成，列表暂未刷新，请下拉刷新')}
}


let detailTask=null,detailRequest=0,noteSaving=false,noteClientId=null;
const memberName=id=>id==='1'?'小张':id==='2'?'小彭':id==='12'?'小张和小彭':'系统';
const historyTime=time=>new Date(time+8*3600000).toISOString().slice(0,19).replace('T',' ');
function fieldValue(field,value){
 if(field==='owner')return memberName(value);
 if(field==='priority')return priorities[value]||'普通';
 if(field==='hour')return value==null?'未指定':String(value).padStart(2,'0')+':00';
 if(field==='privateTo')return value?'仅'+memberName(value)+'可见':'两人可见';
 if(field==='individual')return value?'各自打卡':'任一人完成即可';
 if(field==='days')return value?.length?value.map(d=>'星期'+'日一二三四五六'[d]).join('、'):'未指定';
 if(field==='repeat')return {once:'不重复',weekly:'每周',monthly:'每月',yearly:'每年',custom:'自定义天数',months:'完成后每两个月'}[value]||'未指定';
 return value==null||value===''?'未指定':String(value);
}
function renderDetailFacts(t){
 el('detailTitle').textContent=t.title;const box=el('detailFacts');box.replaceChildren();
 const pairs=[['待干人',memberName(t.owner)],['日期',dateLabel(t.date)],['时间',fieldValue('hour',t.hour)],['重要程度',priorities[t.priority||'normal']],['重复',fieldValue('repeat',t.repeat)+(t.repeat==='weekly'?' · '+fieldValue('days',t.days):t.repeat==='custom'?' · 每 '+t.interval+' 天':'')],['可见范围',fieldValue('privateTo',t.privateTo)],['状态',t.done?'已完成':t.individual?'已打卡：'+((t.checked||'').split('').map(memberName).join('、')||'暂无'):'待完成']];
 for(const [label,value] of pairs){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;box.append(dt,dd)}
}
function renderTaskHistory(data){
 detailTask=data.task;renderDetailFacts(data.task);el('historyLegacy').hidden=!data.historyIncomplete;el('detailLoading').hidden=true;el('detailRetry').hidden=true;
 const list=el('taskHistory');list.replaceChildren();const labels={created:'创建了事项',createdSeries:'建立了循环事项',generated:'按循环规则生成事项',edited:'修改了事项',ruleChanged:'调整了后续循环',rescheduled:'调整了日期',postponed:'自动延期',completed:'完成了事项',checkedIn:'完成了自己的打卡',note:'添加了备注',deleted:'删除了事项',replaced:'替换了后续循环'};
 const fields={title:'事项名称',owner:'待干人',date:'日期',hour:'时间',priority:'重要程度',repeat:'重复方式',interval:'间隔天数',days:'星期',individual:'完成方式',privateTo:'可见范围'};
 for(const event of [...data.history].reverse()){
  const item=document.createElement('li'),head=document.createElement('strong'),time=document.createElement('time');head.textContent=memberName(event.actor)+' '+(labels[event.action]||'更新了事项');time.textContent=historyTime(event.at)+'（北京时间）';item.append(head,time);
  for(const change of event.changes||[]){const line=document.createElement('p');line.textContent=(fields[change.field]||change.field)+'：'+fieldValue(change.field,change.from)+' → '+fieldValue(change.field,change.to);item.append(line)}
  if(event.note){const note=document.createElement('p');note.className='history-note';note.textContent=event.note;item.append(note)}list.append(item);
 }
 if(!data.history.length){const empty=document.createElement('li');empty.textContent='还没有可查看的操作记录';list.append(empty)}
 el('noteText').disabled=false;el('saveNote').disabled=false;
}
async function loadDetail(){
 const id=detailTask.id,request=++detailRequest;el('detailLoading').hidden=false;el('detailLoading').textContent='正在加载记录…';el('detailRetry').hidden=true;el('saveNote').disabled=true;el('noteText').disabled=true;
 try{const data=await api('detail?id='+encodeURIComponent(id));if(request===detailRequest&&el('taskDialog').open)renderTaskHistory(data)}catch(e){if(request!==detailRequest)return;el('detailLoading').textContent='记录加载失败，请重试';el('detailRetry').hidden=false;msg(e.message)}
}
function openDetails(task){if(noteSaving)return;detailTask=task;noteClientId=null;el('noteText').value='';el('taskHistory').replaceChildren();el('historyLegacy').hidden=true;renderDetailFacts(task);el('taskDialog').showModal();loadDetail()}
el('closeDetail').onclick=()=>{if(noteSaving)return;++detailRequest;el('taskDialog').close()};
el('taskDialog').addEventListener('cancel',e=>{if(noteSaving)e.preventDefault();else ++detailRequest});
el('detailRetry').onclick=loadDetail;
el('noteText').oninput=()=>{noteClientId=null};
el('noteForm').onsubmit=async e=>{
 e.preventDefault();if(noteSaving||!detailTask)return;const note=el('noteText').value.trim();if(!note){msg('请先填写备注');return}
 noteSaving=true;noteClientId=noteClientId||crypto.randomUUID();el('saveNote').disabled=true;el('noteText').disabled=true;el('closeDetail').disabled=true;el('saveNote').textContent='正在保存…';
 try{const data=await api('note',{id:detailTask.id,note,clientId:noteClientId});renderTaskHistory(data);el('noteText').value='';noteClientId=null;msg('备注已添加')}catch(e){msg(e.message)}finally{noteSaving=false;el('saveNote').disabled=false;el('noteText').disabled=false;el('closeDetail').disabled=false;el('saveNote').textContent='添加备注'}
};

const themeChoices=[['forest','苔绿','#42795f','#f3f7f2','#dfece0'],['ocean','晴空','#347ca3','#f0f7fc','#dceef9'],['lavender','雾紫','#7762b8','#f6f3fc','#e9e1f7'],['apricot','暖杏','#b16c3d','#fff7ed','#f7e5cf'],['night','夜色','#9bc8ab','#151e1c','#293b34']];
const preferenceFields={enabled:'notifyEnabled',digestEnabled:'digestEnabled',digestHour:'digestHour',hourlyEnabled:'hourlyEnabled',importantEnabled:'importantEnabled',importantHour:'importantHour',collaborationEnabled:'collaborationEnabled'};
function applyTheme(theme){const id=themeChoices?.some(t=>t[0]===theme)?theme:'forest';document.documentElement.dataset.theme=id;const colors={forest:'#42795f',ocean:'#347ca3',lavender:'#7762b8',apricot:'#b16c3d',night:'#151e1c'};document.querySelector('meta[name="theme-color"]')?.setAttribute('content',colors[id]);try{if(who)localStorage.setItem('family-todo:theme:'+who,id)}catch{}}
function renderThemes(){const box=el('themeChoices');box.replaceChildren();for(const [id,name,accent,page,soft] of themeChoices){const button=document.createElement('button');button.type='button';button.className='theme-choice';button.disabled=preferencesBusy;button.setAttribute('aria-pressed',document.documentElement.dataset.theme===id);const preview=document.createElement('span');preview.className='theme-preview';preview.style.background=page;for(const color of [accent,soft,accent]){const swatch=document.createElement('i');swatch.style.background=color;preview.append(swatch)}const label=document.createElement('span');label.textContent=name;button.append(preview,label);button.onclick=()=>chooseTheme(id);box.append(button)}}
async function chooseTheme(theme){if(preferencesBusy)return;preferencesBusy=true;const previous=userPreferences.theme;applyTheme(theme);renderThemes();el('savePreferences').disabled=true;
 try{const result=await api('preferences',{rev:userPreferences.rev,theme});userPreferences=result.preferences;msg('已切换为'+themeChoices.find(t=>t[0]===theme)[1]+'主题')}catch(e){applyTheme(previous);msg(e.message)}finally{preferencesBusy=false;el('savePreferences').disabled=false;renderThemes()}}
function fillPreferences(){for(const [name,id] of Object.entries(preferenceFields)){if(name.endsWith('Hour'))el(id).value=String(userPreferences.notifications[name]);else el(id).checked=userPreferences.notifications[name]}updateNotificationControls()}
function notificationDraft(){const result={};for(const [name,id] of Object.entries(preferenceFields))result[name]=name.endsWith('Hour')?Number(el(id).value):el(id).checked;return result}
function updateNotificationControls(){const p=notificationDraft();el('notificationOptions').disabled=!p.enabled;el('digestHour').disabled=!p.digestEnabled;el('importantHour').disabled=!p.importantEnabled;const parts=[];if(p.digestEnabled)parts.push('每天 '+String(p.digestHour).padStart(2,'0')+':00 汇总');if(p.hourlyEnabled)parts.push('事项整点提醒');if(p.importantEnabled)parts.push('重要事项前一天 '+String(p.importantHour).padStart(2,'0')+':00 提醒');if(p.collaborationEnabled)parts.push('共同事项变更提醒');el('notificationPreview').textContent=p.enabled?(parts.length?parts.join('；'):'已关闭所有自动提醒类型'):'已暂停你的全部自动提醒；手动测试仍可使用'}
for(const id of ['digestHour','importantHour']){el(id).replaceChildren();for(let h=0;h<24;h++){const option=document.createElement('option');option.value=String(h);option.textContent=String(h).padStart(2,'0')+':00';el(id).append(option)}}
for(const id of Object.values(preferenceFields))el(id).onchange=()=>{preferencesDirty=true;updateNotificationControls()};
el('preferencesForm').onsubmit=async e=>{e.preventDefault();if(preferencesBusy)return;const notifications=notificationDraft();preferencesBusy=true;el('savePreferences').disabled=true;el('savePreferences').textContent='正在保存…';
 const controls=[...el('preferencesForm').querySelectorAll('input,select')].map(node=>[node,node.disabled]);for(const [node] of controls)node.disabled=true;
 try{const result=await api('preferences',{rev:userPreferences.rev,notifications});userPreferences=result.preferences;preferencesDirty=false;msg('你的通知设置已保存')}catch(e){msg(e.message)}finally{preferencesBusy=false;for(const [node,disabled] of controls)node.disabled=disabled;el('savePreferences').disabled=false;el('savePreferences').textContent='保存通知设置';updateNotificationControls();renderThemes()}
};
let versionsLoaded=false,versionsLoading=false;
async function loadVersions(){if(versionsLoaded||versionsLoading)return;versionsLoading=true;el('versionStatus').textContent='正在加载更新记录…';el('retryVersions').hidden=true;
 try{const r=await fetch('./releases.json?v='+APP_VERSION,{cache:'no-cache'});if(!r.ok)throw Error('更新记录加载失败');const releases=await r.json();if(!Array.isArray(releases))throw Error('更新记录暂不可用');const list=el('versionHistory');list.replaceChildren();for(const release of releases){const entry=document.createElement('details');entry.className='version-entry';entry.open=release.version===APP_VERSION;const summary=document.createElement('summary');summary.textContent='v'+release.version+' · '+release.date+(release.version===APP_VERSION?' · 当前版本':'');const title=document.createElement('p');title.textContent=release.title;const changes=document.createElement('ul');for(const text of release.changes){const item=document.createElement('li');item.textContent=text;changes.append(item)}entry.append(summary,title,changes);list.append(entry)}versionsLoaded=true;el('versionStatus').textContent='早期版本未正式编号，历史编号按已有发布记录补齐。'}catch(e){el('versionStatus').textContent=e.message;el('retryVersions').hidden=false}finally{versionsLoading=false}}
el('retryVersions').onclick=loadVersions;
el('settingsView').onclick=()=>{settingsPage='home';settingsMode=true;calendarMode=false;selectedDay='';render();window.scrollTo?.({top:0,behavior:'auto'});refresh().catch(e=>msg(e.message))};


function renderSettingsPage(){
 el('settingsHome').hidden=settingsPage!=='home';el('settingsBack').hidden=settingsPage==='home';el('settingsIdentity').hidden=settingsPage!=='home';
 const pages={theme:['settingsThemePage','外观主题'],notifications:['settingsNotificationsPage','通知设置'],versions:['settingsVersionsPage','版本与更新']};
 el('settingsTitle').textContent=settingsPage==='home'?'设置':pages[settingsPage][1];
 for(const [page,[id]] of Object.entries(pages))el(id).hidden=settingsPage!==page;
 el('themeSummary').textContent=themeChoices.find(t=>t[0]===userPreferences.theme)?.[1]||'苔绿';
 el('notificationsSummary').textContent=preferencesDirty?'有未保存的更改':userPreferences.notifications.enabled?'自定义提醒时间与方式':'自动提醒已关闭';
 if(settingsPage==='theme')renderThemes();
 if(settingsPage==='notifications'&&!preferencesDirty&&!preferencesBusy)fillPreferences();
 if(settingsPage==='versions')loadVersions();
}
function openSettingsPage(page){settingsPage=page;renderSettingsPage();window.scrollTo?.({top:0,behavior:'auto'})}
el('openThemeSettings').onclick=()=>openSettingsPage('theme');
el('openNotificationSettings').onclick=()=>openSettingsPage('notifications');
el('openVersionSettings').onclick=()=>openSettingsPage('versions');
el('settingsBack').onclick=()=>openSettingsPage('home');
