const el=id=>document.getElementById(id);
let tasks=[],who='',key='',mode='all',editing=null;
const msg=s=>el('feedback').textContent=s;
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
async function refresh(){
 const v=await api('list');tasks=v.tasks;who=v.who;key=v.publicKey;el('login').hidden=true;el('app').hidden=false;el('add').hidden=false;render();
}
const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function render(){
 const list=el('list');list.replaceChildren();
 for(const m of ['all','mine','history'])el(m).setAttribute('aria-pressed',m===mode);
 const rows=tasks.filter(t=>mode==='history'?t.done:!t.done&&(mode!=='mine'||t.owner.includes(who))).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
 const groups=new Map();
 for(const t of rows){const group=t.done?'已完成':!t.date?'待安排':t.date<today()?'待改期':t.date===today()?'今天':'接下来';if(!groups.has(group))groups.set(group,[]);groups.get(group).push(t)}
 for(const [group,items] of groups){const h=document.createElement('h2');h.textContent=group;list.append(h);
 for(const t of items){const card=document.createElement('article'),info=document.createElement('div'),name=document.createElement('strong'),note=document.createElement('small');name.textContent=t.title;
 note.textContent=[t.date||'日期待定',t.owner==='12'?'小张和小彭':t.owner==='1'?'小张':'小彭',t.individual?'打卡 '+(t.checked||'').length+'/2':'',t.repeat==='months'?'每两个月':''].filter(Boolean).join(' · ');
 if(group==='待改期')note.className='due';info.append(name,note);card.append(info);
 if(!t.done){const edit=document.createElement('button');edit.textContent=group==='待改期'?'改期':'编辑';edit.onclick=()=>openForm(t);card.append(edit);
 const finish=document.createElement('button');finish.textContent=t.individual?'打卡':'完成';finish.disabled=t.individual&&t.checked?.includes(who);finish.onclick=async()=>{finish.disabled=true;try{await api('done',{id:t.id,rev:t.rev});await refresh()}catch(e){msg(e.message);await refresh()}};card.append(finish)}list.append(card)}}
 if(!rows.length){const p=document.createElement('p');p.textContent='这里还没有事项';list.append(p)}
}
for(const m of ['all','mine','history'])el(m).onclick=()=>{mode=m;render()};
el('signin').onsubmit=async e=>{e.preventDefault();try{await api('login',{code:el('code').value});el('code').value='';msg('');await refresh()}catch(e){msg(e.message)}};
for(const [i,d] of [...'日一二三四五六'].entries()){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=i;l.append(c,d);el('days').append(l)}
function fields(){el('split').hidden=el('owner').value!=='12';el('days').hidden=el('repeat').value!=='weekly'||!!editing}
el('repeat').onchange=el('owner').onchange=fields;
function openForm(t){editing=t;el('formError').textContent='';el('heading').textContent=t?(t.series?'编辑本次训练':'编辑事项'):'新建事项';
 el('titleField').value=t?.title||'';el('date').value=t?.date||'';el('owner').value=t?.owner||who;el('repeat').value=t?.repeat||'once';el('repeat').disabled=!!t?.series;el('repeat').querySelector('[value=weekly]').disabled=!!t&&!t.series;
 el('individual').checked=!!t?.individual;for(const c of el('days').querySelectorAll('input'))c.checked=t?.days.includes(+c.value)||false;fields();el('dialog').showModal()}
el('add').onclick=()=>openForm(null);el('cancel').onclick=()=>el('dialog').close();
el('edit').onsubmit=async e=>{e.preventDefault();const v={title:el('titleField').value,date:el('date').value,owner:el('owner').value,repeat:el('repeat').value,individual:el('individual').checked,days:[...el('days').querySelectorAll(':checked')].map(c=>+c.value)};
 try{await api(editing?'edit':'create',{...v,id:editing?.id,rev:editing?.rev});el('dialog').close();await refresh()}catch(e){el('formError').textContent=e.message}};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>msg(e.message));
el('notify').onclick=async()=>{try{if(!('PushManager' in window)||!('Notification' in window))throw Error('请从 iPhone 主屏幕打开此清单');
 if(await Notification.requestPermission()!=='granted')throw Error('请在系统设置中允许通知');
 const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))});await api('subscribe',{subscription:sub.toJSON()});msg('已开启通知')}catch(e){msg(e.message)}};
el('test').onclick=async()=>{try{await api('test',{});msg('测试通知已提交给 Apple')}catch(e){msg(e.message)}};
refresh().catch(e=>{if(el('login').hidden)msg(e.message)});setInterval(()=>{if(!document.hidden&&el('login').hidden)refresh().catch(e=>msg(e.message))},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&who)refresh().catch(e=>msg(e.message))});
