const $ = selector => document.querySelector(selector);
const modal = $('#modal');
const paths = {
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  folder:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2z',
  bookmark:'M6 3h12q1 0 1 1v17l-7-5-7 5V4q0-1 1-1z',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  tag:'M3 4v8l9 9 9-9-9-9H4q-1 0-1 1M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  plus:'M12 4v16M4 12h16',down:'m6 9 6 6 6-6',close:'M5 5l14 14M5 19 19 5',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M8 12l3 3 5-6'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
document.querySelectorAll('i[data-icon]').forEach(i => i.outerHTML=icon(i.dataset.icon));
const esc = value => String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const options = (values,current) => values.map(v=>`<option ${v===current?'selected':''}>${esc(v)}</option>`).join('');
const pages = {all:'Мероприятия',mine:'Мои мероприятия',saved:'Избранное',admin:'Панель администратора'};
let state, page='all', view=localStorage.getItem('view')==='list'?'list':'grid';
let timer, photos=[], uploading=false;
function notify(message){
  clearTimeout(timer);
  $('#notice').textContent=message;
  $('#notice').hidden=false;
  timer=setTimeout(()=>$('#notice').hidden=true,3300);
}
function report(err){
  if(modal.open && $('.error')) $('.error').textContent=err.message;
  else notify(err.message);
}
async function request(path,body){
  const res=await fetch('/'+path,body?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  }:{});
  const data=await res.json();
  if(!res.ok) throw new Error(data.error);
  return data;
}
async function refresh(){
  state=await request('api');
  if(!state.user || (page==='admin'&&!state.user.admin)) page='all';
  const cities=[...new Set(state.events.map(e=>e.city))].sort((a,b)=>a.localeCompare(b,'ru'));
  for(const [key,items,title] of [['category',state.categories,'Все категории'],['city',cities,'Все города']]){
    const el=$('#'+key);
    el.innerHTML=`<option value="">${title}</option>`+options(items,el.value);
  }
  render();
}
function render(){
  const u=state.user;
  const tabs=[['all','calendar'],['mine','folder'],['saved','bookmark']];
  if(u?.admin) tabs.push(['admin','shield']);
  $('#nav').innerHTML=tabs.map(([key,symbol])=>`<button data-act="${key}" class="${page===key?'current':''}">${icon(symbol)}${key==='admin'?'Управление':pages[key]}</button>`).join('');
  $('#account').innerHTML=u?`<button data-act="profile" title="Личный кабинет"><b class="avatar">${esc(u.name[0].toUpperCase())}</b><span>${esc(u.name)}</span>${icon('down')}</button>`:
    `<button data-act="login" class="login">${icon('user')}Войти</button>`;
  $('#page').textContent=pages[page];
  $('#cards').className=view;
  $('.tools').hidden=page==='admin';
  document.querySelectorAll('.views button').forEach(b=>b.classList.toggle('active',b.dataset.act===view));
  showResults();
}
function eventById(id){return state.events.find(e=>e.id===id)}
function dateText(e){
  const date=new Date(e.start);
  return date.toLocaleDateString('ru',{day:'numeric',month:'long',year:'numeric'}).replace(' г.','')+'  ·  '+e.start.slice(11);
}
function cover(e){
  return e.photos.length?`<img src="/photo/${e.photos[0]}" alt="">`:'<div class="fallback"><img src="/logo.svg" alt=""></div>';
}
function favorite(e){
  const name=e.favorite?'Убрать из избранного':'В избранное';
  return `<button type="button" class="star ${e.favorite?'marked':''}" data-act="fav" data-id="${e.id}" aria-label="${name}" title="${name}">${icon('bookmark')}</button>`;
}
function badge(e){
  return `<span class="badge c${state.categories.indexOf(e.category)}">${esc(e.category)}</span>`;
}
function card(e){
  return `<article>
    <div class="cover">${cover(e)}${badge(e)}</div>
    <div class="info"><div class="date">${icon('calendar')}${dateText(e)}</div>
    <h2><button data-act="detail" data-id="${e.id}">${esc(e.title)}</button></h2>
    <div class="place">${icon('pin')}<span>${esc(e.city)}, ${esc(e.place)}</span></div></div>
    ${favorite(e)}</article>`;
}
function matchesDate(e){
  const day=new Date(e.start), now=new Date();
  switch($('#period').value){
    case 'Сегодня': return day.toDateString()===now.toDateString();
    case 'На неделе': {
      now.setHours(0,0,0,0);
      now.setDate(now.getDate()-(now.getDay()+6)%7);
      const end=new Date(now);
      end.setDate(end.getDate()+7);
      return day>=now && day<end;
    }
    case 'В этом месяце':return day.getMonth()===now.getMonth() && day.getFullYear()===now.getFullYear();
    case 'Предстоящие':return day>=now;
    case 'Прошедшие':return day<now;
    default:return true;
  }
}
function reset(){
  $('#query').value='';
  document.querySelectorAll('.filter select').forEach(el=>el.value='');
}
function showResults(){
  const results=$('#results'), cards=$('#cards');
  results.innerHTML='';
  if(page==='admin'){
    cards.className='admin';
    cards.innerHTML=`<section><h2>Пользователи · ${state.users.length}</h2>${state.users.map(u=>
      `<div class="row"><div><strong>${esc(u.name)}</strong><small>${esc(u.email)} · ${u.admin?'Администратор':'Пользователь'}</small></div>
      ${u.id===state.user.id?'Вы':`<button data-act="role" data-id="${u.id}">${u.admin?'Снять права':'Назначить администратором'}</button>`}</div>`).join('')}</section>
      <section><h2>Мероприятия · ${state.events.length}</h2>${state.events.map(e=>`<div class="row"><div>${esc(e.title)}<small>${esc(state.users.find(u=>u.id===e.owner)?.name||'Демо')} · ${dateText(e)}</small></div>
      <button data-act="edit" data-id="${e.id}">Изменить</button><button class="danger" data-act="delete" data-id="${e.id}">Удалить</button></div>`).join('')}</section>`;
    return;
  }
  document.querySelectorAll('.filter').forEach(label=>{
    const select=label.querySelector('select');
    label.querySelector('span').textContent=select.selectedOptions[0].textContent;
    label.classList.toggle('chosen',!!select.value);
  });
  const q=$('#query').value.trim().toLowerCase(), category=$('#category').value, city=$('#city').value;
  const items=state.events.filter(e=>
    (page!=='mine'||e.owner===state.user.id) && (page!=='saved'||e.favorite) &&
    (!category||e.category===category)&&(!city||e.city===city)&&matchesDate(e)&&
    [e.title,e.city,e.place,e.organizer,e.description,e.category].join(' ').toLowerCase().includes(q));
  const now=new Date();
  const upcoming=items.filter(e=>new Date(e.start)>=now);
  const past=items.filter(e=>new Date(e.start)<now).reverse();
  const filtered=q||category||city||$('#period').value;
  if(filtered) results.innerHTML=`Найдено: ${items.length}<button data-act="reset">Сбросить фильтры</button>`;
  cards.innerHTML=upcoming.map(card).join('')+(past.length?'<h2 class="past">Прошедшие мероприятия</h2>'+past.map(card).join(''):'');
  if(!items.length) cards.innerHTML=`<div class="empty">${filtered?'Мероприятия не найдены':page==='saved'?'Нажмите на закладку, чтобы добавить мероприятие в избранное.':'Здесь пока нет мероприятий.'}</div>`;
}
function dialog(title,content){
  modal.innerHTML=`<div class="modalhead"><h2>${esc(title)}</h2><button type="button" data-act="close" aria-label="Закрыть">${icon('close')}</button></div>
    ${content}<div class="error" role="alert"></div>`;
  if(!modal.open) modal.showModal();
  modal.scrollTop=0;
}
function field(key,label,value='',max=100,type='text',required=true){
  return `<label>${label}<input type="${type}" name="${key}" value="${esc(value)}" maxlength="${max}" ${required?'required':''}></label>`;
}
function auth(register=false){
  dialog(register?'Регистрация':'Вход в MeetCloud',`<form id="${register?'register':'login'}">
    ${register?field('name','Имя','',60):''}${field('email','Электронная почта','',150,'email')}
    <label>Пароль<input required type="password" minlength="8" maxlength="128" name="password" placeholder="Минимум 8 символов" autocomplete="${register?'new':'current'}-password"></label>
    ${state.first?'<small>Первый зарегистрированный пользователь получит права администратора.</small>':''}
    <button class="primary">${register?'Зарегистрироваться':'Войти'}</button>
    <button type="button" class="link" data-act="${register?'login':'register'}">${register?'Уже есть аккаунт? Войти':'Создать аккаунт'}</button></form>`);
}
function profile(){
  const u=state.user;
  dialog('Личный кабинет',`<form id="profile"><div>${esc(u.email)}<small>${u.admin?'Администратор':'Пользователь'}</small></div>
    ${field('name','Имя',u.name,60)}<button class="primary">Сохранить</button></form>
    <div class="actions"><button data-act="mine">Мои мероприятия (${state.events.filter(e=>e.owner===u.id).length})</button>
    <button class="danger" data-act="logout">Выйти</button></div>`);
}
function detail(e){
  const canEdit=state.user&&(state.user.admin||e.owner===state.user.id);
  dialog('Досье мероприятия',`<div class="hero cover">${cover(e)}${badge(e)}${favorite(e)}</div>
    ${e.photos.length>1?`<div class="thumbs">${e.photos.map(p=>`<button data-act="photo" data-id="${p}"><img alt="Открыть фотографию" src="/photo/${p}"></button>`).join('')}</div>`:''}
    <h2 class="title">${esc(e.title)}</h2><div class="date">${icon('calendar')}${dateText(e)}</div>
    <div class="place">${icon('pin')}${esc(e.city)}, ${esc(e.place)}</div>
    ${e.organizer?`<p>Организатор: ${esc(e.organizer)}</p>`:''}<p>${esc(e.description)}</p>
    ${canEdit?`<div class="actions"><button class="primary" data-act="edit" data-id="${e.id}">Редактировать</button><button class="danger" data-act="delete" data-id="${e.id}">Удалить</button></div>`:''}`);
}
function edit(e={}){
  photos=[...(e.photos||[])];
  dialog(e.id?'Редактировать мероприятие':'Новое мероприятие',`<form id="save" data-id="${e.id||''}">
    ${field('title','Название',e.title)}
    <div class="pair"><label>Категория<select name="category">${options(state.categories,e.category)}</select></label>
    ${field('start','Дата и время',e.start,16,'datetime-local')}</div>
    <div class="pair">${field('city','Город',e.city,60)}${field('place','Площадка или адрес',e.place,120)}</div>
    ${field('organizer','Организатор',e.organizer,100,'text',false)}
    <label>Описание и итоги<textarea name="description" rows="3" maxlength="5000">${esc(e.description)}</textarea></label>
    <label>Фотографии (до 6, первая — обложка)<input type="file" id="files" accept="image/jpeg,image/png,image/webp" multiple></label>
    <div class="thumbs"></div><button class="primary">Сохранить</button></form>`);
  previews();
  $('#files').onchange=upload;
}
function previews(){
  $('.thumbs').innerHTML=photos.map((p,i)=>`<button type="button" data-act="remove" data-id="${i}" title="Убрать фотографию"><img alt="Убрать фотографию" src="${typeof p==='number'?'/photo/'+p:p}">${icon('close')}</button>`).join('');
}
async function upload(){
  const input=$('#files'), files=[...input.files], submit=$('#save .primary');
  input.value='';
  $('.error').textContent='';
  try{
    if(photos.length+files.length>6) throw new Error('В досье помещается до шести фотографий.');
    uploading=input.disabled=submit.disabled=true;
    const added=[];
    for(const file of files){
      if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>15000000) throw new Error('Выберите JPEG, PNG или WebP до 15 МБ.');
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement('canvas'), scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,bitmap.width*scale);
      canvas.height=Math.max(1,bitmap.height*scale);
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      added.push(canvas.toDataURL('image/jpeg',0.85));
    }
    if(input.isConnected){photos.push(...added);previews()}
  }catch(err){report(err)}
  finally{uploading=input.disabled=submit.disabled=false}
}

let pending;
async function act(button){
  const action=button.dataset.act, id=Number(button.dataset.id), e=eventById(id);
  if(!state.user && ['mine','saved','create','fav'].includes(action)){
    pending=button;
    return auth(state.first);
  }
  if(Object.hasOwn(pages,action)){
    page=action;
    reset();
    modal.close();
    render();
    window.scrollTo(0,0);
    return;
  }
  switch(action){
    case 'grid':case 'list':
      view=action;localStorage.setItem('view',view);render();break;
    case 'reset':reset();showResults();break;
    case 'profile':profile();break;
    case 'close':modal.close();break;
    case 'register':auth(true);break;
    case 'login':auth();break;
    case 'create':edit();break;
    case 'edit':edit(e);break;
    case 'detail':detail(e);break;
    case 'photo':$('.hero img').src='/photo/'+id;break;
    case 'remove':photos.splice(id,1);previews();break;
    case 'fav':
      await request('favorite',{id,on:!e.favorite});
      e.favorite=!e.favorite;
      showResults();
      if(modal.open) $('.hero .star').outerHTML=favorite(e);
      break;
    case 'logout':
      await request('logout',{});
      modal.close();page='all';reset();await refresh();break;
    case 'role':{
      const u=state.users.find(u=>u.id===id);
      dialog('Изменить права?',`<p>${u.admin?'Снять права администратора у пользователя':'Назначить администратором пользователя'} ${esc(u.email)}?</p><form id="role" data-id="${id}"><button class="primary">Подтвердить</button></form>`);
      break;
    }
    case 'delete':
      dialog('Удалить мероприятие?',`<p>Досье «${esc(e.title)}» и все его фотографии будут удалены.</p>
        <form id="delete" data-id="${id}"><button class="danger">Удалить безвозвратно</button><button type="button" data-act="close">Отмена</button></form>`);
      break;
  }
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('button[data-act]');
  if(!button || uploading) return;
  button.disabled=true;
  try{await act(button)}catch(err){report(err)}
  finally{button.disabled=false}
});
modal.addEventListener('cancel',event=>{if(uploading) event.preventDefault()});
modal.addEventListener('close',()=>{pending=null});
modal.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target;
  const body=Object.fromEntries(new FormData(form));
  if(form.dataset.id){
    body.id=Number(form.dataset.id);
    if(form.id!=='role') body.version=eventById(body.id).version;
  }
  if(form.id==='save') body.photos=photos;
  const submit=event.submitter;
  if(submit) submit.disabled=true;
  try{
    const result=await request(form.id,body);
    const next=pending;
    pending=null;
    modal.close();
    if(form.id==='save') reset();
    await refresh();
    if(form.id==='save') detail(eventById(result.id));
    if(form.id==='delete') notify('Мероприятие удалено');
    if(form.id==='profile') notify('Профиль обновлён');
    if(next) await act(next);
  }catch(err){report(err)}
  finally{if(submit) submit.disabled=false}
});
$('#query').oninput=showResults;
document.querySelectorAll('.filter select').forEach(el=>el.onchange=showResults);
refresh().catch(report);

