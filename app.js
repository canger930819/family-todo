const el=id=>document.getElementById(id);
let tasks=[],who='',key='',mode='all',editing=null;
let statusMode='all',requestNumber=0,saving=false;
let calendarMode=false,selectedDay='',month=new Date(Date.now()+8*3600000).toISOString().slice(0,7);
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
function applySnapshot(v){tasks=v.tasks;who=v.who;key=v.publicKey;el('appTitle').textContent=v.title;document.title=v.title;el('rename').hidden=false;el('login').hidden=true;el('app').hidden=false;el('add').hidden=false;render()}
async function refresh(){
 if(saving)return;
 const request=++requestNumber,v=await api('list?month='+viewMonth());if(request!==requestNumber||saving)return;applySnapshot(v);
}
const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function render(){
 const list=el('list');list.replaceChildren();
 el('ownerFilter').value=mode;el('statusFilter').value=statusMode;
 const ownerMatch=t=>mode==='mine'?t.owner.includes(who):mode==='other'?t.owner===(who==='1'?'2':'1'):mode==='together'?t.owner==='12':true;
 const filtered=tasks.filter(t=>(statusMode==='all'||(statusMode==='done'?!!t.done:!t.done))&&ownerMatch(t));
 renderCalendar(filtered);
 const horizon=new Date(Date.parse(today()+'T00:00:00Z')+14*86400000).toISOString().slice(0,10);
 const rows=filtered.filter(t=>calendarMode?(t.date?.startsWith(month)&&(!selectedDay||t.date===selectedDay)):(t.done||!t.date||t.date<=horizon)).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||((a.hour??24)-(b.hour??24)));
 const groups=new Map();
 for(const t of rows){const group=t.done?'已完成':!t.date?'待安排':t.date<today()?'待改期':t.date===today()?'今天':'接下来（近14天内）';if(!groups.has(group))groups.set(group,[]);groups.get(group).push(t)}
 for(const [group,items] of groups){const h=document.createElement('h2');h.textContent=group;list.append(h);
 for(const t of items){const card=document.createElement('article'),info=document.createElement('div'),name=document.createElement('strong'),note=document.createElement('small');name.textContent=t.title;
 note.textContent=[t.privateTo?'仅我可见':'',dateLabel(t.date),t.hour==null?'':String(t.hour).padStart(2,'0')+':00',t.owner==='12'?'小张和小彭':t.owner==='1'?'小张':'小彭',t.individual?'打卡 '+(t.checked||'').length+'/2':'',t.repeat==='months'?'完成后每两个月':t.repeat==='weekly'?'每周 '+t.days.map(d=>'日一二三四五六'[d]).join('、'):t.repeat==='monthly'?'每月':t.repeat==='yearly'?'每年':t.repeat==='custom'?'每 '+t.interval+' 天':''].filter(Boolean).join(' · ');
 if(group==='待改期')note.className='due';const badge=document.createElement('span');badge.className='badge '+(t.priority||'normal');badge.textContent=priorities[t.priority||'normal'];info.append(name,note,badge);card.append(info);
 if(!t.done){ const finish=document.createElement('button');finish.textContent=t.individual?'打卡':'完成';finish.disabled=t.individual&&t.checked?.includes(who);finish.onclick=()=>completeTask(t,card,finish);card.append(finish)}list.append(swipeRow(card,t))}}
 if(!rows.length){const p=document.createElement('p');p.textContent='这里还没有事项';list.append(p)}
}
el('ownerFilter').onchange=e=>{mode=e.target.value;render()};
el('statusFilter').onchange=e=>{statusMode=e.target.value;render()};
el('signin').onsubmit=async e=>{e.preventDefault();try{await api('login',{code:el('code').value});el('code').value='';msg('');await refresh()}catch(e){msg(e.message)}};
for(const [i,d] of [...'日一二三四五六'].entries()){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=i;l.append(c,d);el('days').append(l)}
function fields(){el('cycleHint').hidden=el('repeat').value==='once';el('owner').disabled=el('privateTask').checked;if(el('privateTask').checked){el('owner').value=who;el('individual').checked=false}el('intervalLabel').hidden=el('repeat').value!=='custom';el('interval').disabled=!!editing&&el('editScope').value!=='future';const future=el('editScope').value==='future';el('repeat').disabled=!!editing&&el('editScope').value!=='future';el('repeat').querySelector('[value=weekly]').disabled=!!editing&&!future;el('split').hidden=el('owner').value!=='12';el('days').hidden=el('repeat').value!=='weekly'||(!!editing&&!future)}
el('privateTask').onchange=el('repeat').onchange=el('owner').onchange=el('editScope').onchange=fields;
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
setTimeout(()=>{el('splash').hidden=true},6000);setInterval(()=>{if(!document.hidden&&el('login').hidden&&!document.querySelector('.swipe-row.revealed')&&!el('dialog').open)refresh().catch(e=>msg(e.message))},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&who)refresh().catch(e=>msg(e.message))});

function renderCalendar(rows){
 el('listHome').append(el('list'));
 el('calendar').hidden=!calendarMode;
 el('listView').setAttribute('aria-pressed',!calendarMode);
 el('calendarView').setAttribute('aria-pressed',calendarMode);
 if(!calendarMode)return;
 el('monthLabel').textContent=month.replace('-',' 年 ')+' 月';
 el('dayLabel').textContent=selectedDay?dateLabel(selectedDay):'点日期查看当天事项';
 el('clearDay').hidden=!selectedDay;
 const grid=el('calendarGrid');grid.replaceChildren();
 for(const day of '一二三四五六日'){const text=document.createElement('span');text.textContent=day;grid.append(text)}
 const first=new Date(month+'-01T00:00:00Z');
 for(let i=0;i<(first.getUTCDay()+6)%7;i++)grid.append(document.createElement('span'));
 const last=new Date(first);last.setUTCMonth(last.getUTCMonth()+1,0);
 for(let i=1;i<=last.getUTCDate();i++){
  const date=month+'-'+String(i).padStart(2,'0'),button=document.createElement('button');
  button.textContent=String(i);button.className=date===today()?'current':'';
  button.setAttribute('aria-pressed',selectedDay===date);button.setAttribute('aria-expanded',selectedDay===date);if(selectedDay===date)button.setAttribute('aria-controls','selectedAgenda');
  const items=rows.filter(t=>t.date===date);
  button.setAttribute('aria-label',dateLabel(date)+'，'+items.length+'项');
  for(const t of items.slice(0,2)){const line=document.createElement('span');line.className='event '+(t.priority||'normal');line.textContent=(t.done?'✓ ':'')+(t.hour==null?'':t.hour+'时 ')+t.title;line.title=t.title;button.append(line)}
  if(items.length>2){const more=document.createElement('small');more.className='day-more';more.textContent='还有 '+(items.length-2)+' 项';button.append(more)}
  button.onclick=()=>{selectedDay=selectedDay===date?'':date;render();el('selectedAgenda')?.scrollIntoView?.({behavior:'smooth',block:'nearest'})};grid.append(button);
  const offset=(first.getUTCDay()+6)%7;
  if(selectedDay&&Math.floor((Number(selectedDay.slice(-2))-1+offset)/7)===Math.floor((i-1+offset)/7)&&((i+offset)%7===0||i===last.getUTCDate())){
   const panel=document.createElement('section');panel.id='selectedAgenda';panel.className='day-expansion';panel.setAttribute('aria-label',dateLabel(selectedDay)+'的事项');
   const header=document.createElement('div');header.className='agenda-heading';const title=document.createElement('strong');title.textContent=dateLabel(selectedDay);const close=document.createElement('button');close.textContent='收起';close.onclick=()=>{selectedDay='';render()};header.append(title,close);panel.append(header);
   const count=document.createElement('small');count.textContent='共 '+rows.filter(t=>t.date===selectedDay).length+' 项 · 按时间排列';panel.append(count,el('list'));grid.append(panel);
  }
 }
}
async function changeMonth(offset){
 const date=new Date(month+'-01T00:00:00Z');date.setUTCMonth(date.getUTCMonth()+offset);
 const next=date.toISOString().slice(0,7),previous=month;month=next;selectedDay='';
 try{await refresh();msg('')}catch(e){month=previous;msg(e.message)}
}
el('calendarView').onclick=()=>{calendarMode=true;selectedDay='';render()};
el('listView').onclick=()=>{calendarMode=false;selectedDay='';render()};
el('prevMonth').onclick=()=>changeMonth(-1);el('nextMonth').onclick=()=>changeMonth(1);
el('thisMonth').onclick=()=>{month=today().slice(0,7);selectedDay='';refresh().catch(e=>msg(e.message))};
el('clearDay').onclick=()=>{selectedDay='';render()};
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
 let start=null;
 card.style.touchAction='pan-y';
 card.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;start={x:e.clientX,y:e.clientY}});
 card.addEventListener('pointerup',e=>{
  if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;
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

