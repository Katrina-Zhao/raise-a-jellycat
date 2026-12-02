import catalog from '/catalog.js';

const galleryOnly = document.documentElement.hasAttribute('data-gallery-only');
const $ = id => document.getElementById(id);
const dialog = $('setup');
const form = $('setup-form');
const byId = new Map(catalog.map(toy => [toy.id,toy]));
const categories = ['All','Bunnies','Bears','Animal friends','Dragons & fantasy','Amuseables'];
const actions = {feed:['🥕','Feed','gave it a snack'],hug:['💙','Cuddle','gave it a cuddle'],play:['🧸','Play','played with it'],sleep:['🌙','Tuck in','tucked it in']};
const dt = new Intl.DateTimeFormat('en-US',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const giftDialog = $('gift-card');
const inviteFromLink = () => location.hash.match(/^#invite=([A-F0-9]{20})$/i)?.[1];
const storageKey = 'jelly-rooms-v1';
let sessions = [];
try { if (!galleryOnly) sessions = JSON.parse(localStorage.getItem(storageKey)) || []; } catch {}
if (!Array.isArray(sessions)) sessions = [];
sessions = sessions.filter(item => item?.id && item?.key);
let current;
let chosen;
let category = 'All';
let limit = 12;
let room;
let toastTimer;
let loading = false;
let writing = false;
const noteDrafts = new Map();

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}
function button(label, className, callback) {
  const node = element('button',className,label);
  node.type = 'button';
  node.addEventListener('click',callback);
  return node;
}
function photo(toy, lazy = true) {
  const image = element('img');
  image.src = toy.image;
  image.alt = toy.name;
  image.loading = lazy ? 'lazy' : 'eager';
  return image;
}
function notify(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; },4500);
}
for (const [index,id] of ['bashful-beige-bunny','bartholomew-bear','amuseables-croissant'].entries()) {
  const image = photo(byId.get(id),false);
  image.className = 'toy-' + index;
  image.alt = '';
  $('hero-toys').append(image);
}
for (const name of categories) {
  $('filters').append(button(name,'',() => {
    category = name;
    limit = 12;
    renderCatalog();
  }));
}
function renderCatalog() {
  const query = $('search').value.trim().toLowerCase();
  const matches = catalog.filter(toy => (category === 'All' || toy.category === category) &&
    toy.name.toLowerCase().includes(query));
  for (const item of $('filters').children) item.setAttribute('aria-pressed',String(item.textContent === category));
  $('count').textContent = matches.length ? matches.length + (matches.length === 1 ? ' plush' : ' plushies') : 'No plushies found. Try another search.';
  $('grid').replaceChildren(...matches.slice(0,limit).map((toy,index) => {
    const card = galleryOnly ? element('article','card') : button('','card',() => openSetup(toy));
    const frame = element('span','photo');
    frame.append(photo(toy,index >= 4));
    const caption = element('span','cardtext');
    caption.append(element('strong','',toy.name),element('small','',toy.category));
    card.append(frame,caption);
    return card;
  }));
  $('more').hidden = matches.length <= limit;
}
$('search').addEventListener('input',() => { limit = 12; renderCatalog(); });
$('more').addEventListener('click',() => { limit += 12; renderCatalog(); });
renderCatalog();

function openSetup(toy) {
  chosen = toy;
  form.reset();
  $('dialog-kicker').textContent = toy ? 'CREATE A ROOM' : 'ACTIVATE A GIFT';
  $('dialog-title').textContent = toy ? 'Make it a home' : 'Join a shared room';
  $('dialog-note').textContent = toy ? 'Create a room, then write the activation code on your gift card.' : 'Enter the code from your gift card to care for the plush together.';
  $('chosen').hidden = !toy;
  if (toy) $('chosen').replaceChildren(photo(toy,false),element('span','',toy.name));
  $('code-field').hidden = Boolean(toy);
  form.elements.code.required = !toy;
  $('pet-field').hidden = !toy;
  $('problem').hidden = true;
  $('submit').textContent = toy ? 'Create room and get code' : 'Activate and join';
  if (!toy) form.elements.code.value = inviteFromLink()?.match(/.{4}/g).join('-') || '';
  dialog.showModal();
}
document.querySelectorAll('[data-join]').forEach(node => node.addEventListener('click',() => openSetup()));
dialog.querySelector('.close').addEventListener('click',() => dialog.close());
dialog.addEventListener('cancel',event => { if ($('submit').disabled) event.preventDefault(); });
async function api(path, data, key) {
  const headers = new Headers();
  if (data) headers.set('Content-Type','application/json');
  if (key) headers.set('Authorization','Bearer ' + key);
  let res;
  try {
    res = await fetch('/api/' + path,{method:data ? 'POST' : 'GET',headers,body:data ? JSON.stringify(data) : undefined});
  } catch { throw new Error('Could not connect. Check your internet connection and try again.'); }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.room) throw new Error(payload.error || 'The room is temporarily unavailable. Please try again shortly.');
  return payload;
}
form.addEventListener('submit',async event => {
  event.preventDefault();
  const submit = $('submit');
  if (submit.disabled) return;
  const values = Object.fromEntries(new FormData(form));
  submit.disabled = true;
  $('problem').hidden = true;
  try {
    const payload = await api(chosen ? 'create' : 'join',chosen ? {...values,toy:chosen.id} : values);
    current = {id:payload.room.id,key:payload.key,label:payload.room.petName};
    sessions = [current,...sessions.filter(s => s.id !== current.id)];
    try { localStorage.setItem(storageKey,JSON.stringify(sessions)); }
    catch { notify('Browser storage is unavailable. You may lose access if you close this page.'); }
    room = payload.room;
    renderRoom();
    dialog.close();
    if (inviteFromLink()) history.replaceState(null,'',location.pathname + location.search);
    $('room').scrollIntoView();
  } catch (error) {
    $('problem').textContent = error.message;
    $('problem').hidden = false;
  } finally { submit.disabled = false; }
});

function showGiftCard(code) {
  $('gift-photo').replaceChildren(photo(byId.get(room.toy),false));
  $('gift-plush').textContent = room.petName;
  $('gift-address').textContent = location.host;
  $('gift-code').textContent = code;
  giftDialog.showModal();
}
$('close-gift').addEventListener('click',() => giftDialog.close());
$('print-gift').addEventListener('click',() => window.print());

function renderRoom() {
  const target = $('room');
  $('my-room').hidden = !sessions.length;
  target.hidden = false;
  const title = element('h2','',room.petName + '’s room');
  const caption = element('p','eyebrow','SHARED ROOM');
  const layout = element('div','room-layout');
  const picture = element('div','photo');
  picture.append(photo(byId.get(room.toy),false));
  const panel = element('div','panel');
  const memberLine = room.giver + ' (gift giver) · ' + (room.guest ? room.guest + ' (gift recipient)' : 'Waiting for the recipient');
  panel.append(element('h3','','Room members'),element('p','',memberLine));
  if (room.invite) {
    const card = element('div','invite');
    const code = room.invite.match(/.{4}/g).join('-');
    const share = element('div','row');
    const inviteLink = new URL(location.pathname,location.origin);
    inviteLink.hash = 'invite=' + room.invite;
    const link = element('input','invite-link');
    link.type = 'url';
    link.readOnly = true;
    link.value = inviteLink.href;
    link.setAttribute('aria-label','Invite link');
    link.addEventListener('focus',() => link.select());
    share.append(button('Print gift card','primary',() => showGiftCard(code)),
      button('Copy invite link','outline',async () => {
        try { await navigator.clipboard.writeText(inviteLink.href); notify('Invite link copied.'); }
        catch { link.focus(); notify('Copy the selected invite link.'); }
      }));
    card.append(element('strong','','Gift activation code'),element('code','',code),link,share);
    panel.append(card);
  }
  const controls = element('div','row');
  for (const [kind,[icon,label]] of Object.entries(actions)) {
    controls.append(button(icon + ' ' + label + ' · ' + (room.totals[kind] || 0),'outline',() => care(kind)));
  }
  panel.append(controls,element('h3','history-title','Care journal'));
  if (!room.events.length) panel.append(element('p','','The journal is empty. Start with a cuddle!'));
  for (const item of room.events) {
    const line = element('div','event');
    const who = item.actor === 'giver' ? room.giver : room.guest;
    const time = element('time','',dt.format(item.created_at));
    time.dateTime = new Date(item.created_at).toISOString();
    line.append(element('span','',who + ' ' + actions[item.kind][2]),time);
    panel.append(line);
  }
  layout.append(picture,panel);
  target.replaceChildren(caption,title);
  if (sessions.length > 1) {
    const select = element('select');
    select.setAttribute('aria-label','Switch shared room');
    for (const saved of sessions) {
      const option = element('option','',saved.label);
      option.value = saved.id;
      option.selected = saved.id === current.id;
      select.append(option);
    }
    select.addEventListener('change',() => refresh(sessions.find(s => s.id === select.value),true));
    target.append(select);
  }
  target.append(layout,renderNotes(room));
}
function renderNotes(sharedRoom) {
  const section = element('section','panel notes-panel');
  section.append(element('h3','','Leave a little note'),
    element('p','','Notes are visible to both people in this room.'));
  const composer = element('form','note-form');
  const label = element('label','','Your note');
  const input = element('textarea');
  input.name = 'message';
  input.required = true;
  input.maxLength = 240;
  input.rows = 3;
  input.value = noteDrafts.get(sharedRoom.id) || '';
  input.placeholder = 'What made you smile today?';
  input.addEventListener('input',() => noteDrafts.set(sharedRoom.id,input.value));
  label.append(input);
  const submit = element('button','primary','Post note');
  submit.type = 'submit';
  const feedback = element('p','problem');
  feedback.setAttribute('role','alert');
  composer.append(label,submit,feedback);
  composer.addEventListener('submit',async event => {
    event.preventDefault();
    if (writing || current?.id !== sharedRoom.id) return;
    const message = input.value.trim();
    if (!message) { feedback.textContent = 'Write something before posting.'; return; }
    const session = current;
    writing = true;
    submit.disabled = input.disabled = true;
    feedback.textContent = '';
    try {
      const payload = await api('rooms/' + session.id + '/notes',{message,eventId:crypto.randomUUID()},session.key);
      noteDrafts.delete(session.id);
      if (current === session) {
        room = payload.room;
        renderRoom();
        $('room').querySelector('textarea').focus({preventScroll:true});
        notify('Note shared.');
      }
    } catch (error) { feedback.textContent = error.message; }
    finally { writing = false; submit.disabled = input.disabled = false; }
  });
  section.append(composer);
  const history = element('ul','note-list');
  for (const item of sharedRoom.notes || []) {
    const entry = element('li');
    const who = item.actor === 'giver' ? sharedRoom.giver : sharedRoom.guest;
    const time = element('time','',dt.format(item.created_at));
    time.dateTime = new Date(item.created_at).toISOString();
    entry.append(element('strong','',who),time,element('p','',item.message));
    history.append(entry);
  }
  if (history.children.length) section.append(history);
  return section;
}

async function refresh(session = current, manual = false) {
  if (!session || writing || (loading && !manual)) return;
  if (!manual && document.activeElement?.closest('.note-form')) return;
  loading = true;
  try {
    const payload = await api('rooms/' + session.id,undefined,session.key);
    if (!manual && (current !== session || writing || document.activeElement?.closest('.note-form'))) return;
    current = session;
    const changed = JSON.stringify(room) !== JSON.stringify(payload.room);
    room = payload.room;
    if (changed) renderRoom();
    if (manual) $('room').scrollIntoView();
  } catch (error) { if (manual) notify(error.message); }
  finally { loading = false; }
}
async function care(kind) {
  if (writing) return;
  const session = current;
  writing = true;
  const buttons = [...$('room').querySelectorAll('.row button')];
  buttons.forEach(node => { node.disabled = true; });
  try {
    const payload = await api('rooms/' + session.id + '/care',{kind,eventId:crypto.randomUUID()},session.key);
    if (current === session) {
      room = payload.room;
      renderRoom();
      notify('Care activity saved.');
    }
  } catch (error) { notify(error.message); }
  finally {
    writing = false;
    buttons.forEach(node => { node.disabled = false; });
  }
}
current = sessions[0];
$('my-room').hidden = !current;
$('my-room').addEventListener('click',() => refresh(current,true));
if (current) refresh();
setInterval(() => { if (!document.hidden) refresh(); },5000);
document.addEventListener('visibilitychange',() => { if (!document.hidden) refresh(); });

if (!galleryOnly && inviteFromLink()) openSetup();
window.addEventListener('hashchange',() => {
  if (!galleryOnly && inviteFromLink() && !dialog.open && !giftDialog.open) openSetup();
});
