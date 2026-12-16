import icons from '../vendor/icons.js';
import paths from './trace.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const svg = key => '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[key] + '</svg>';
$$('[data-icon]').forEach(node => { node.outerHTML = svg(node.dataset.icon); });
const pages = $$('article');
const navigation = $$('.navigation a');
const menu = $('#menu'), menuButton = $('#open-menu');
const dialog = $('#search'), query = $('#query'), hits = $('#results');
const header = $('header'), main = $('main');
const index = [];
const titleOf = node => node.querySelector('h1').textContent;
const categoryOf = page => {
  let prev = navigation[pages.indexOf(page)].previousElementSibling;
  while (prev.tagName !== 'P') prev = prev.previousElementSibling;
  return prev.textContent;
};

// Build a text index directly from the articles so headings and examples stay in sync.
for (const page of pages) {
  let item;
  for (const child of page.querySelectorAll(':scope > :not(.front), :scope > .front > :not(.plate)')) {
    if (child.matches('h1,h2')) {
      const primary = child.tagName === 'H1';
      item = {id: primary ? page.id : child.id, title: child.textContent,
              group: primary ? categoryOf(page) : titleOf(page), primary, text:''};
      index.push(item);
    } else item.text += ' ' + child.textContent;
  }
}
function setMenu(open) {
  const visible = open && matchMedia('(max-width:850px)').matches;
  document.body.classList.toggle('menu-open', visible);
  menuButton.setAttribute('aria-expanded', visible);
  menuButton.setAttribute('aria-label', visible ? 'Close documentation menu' : 'Open documentation menu');
  $('.shade').hidden = !visible;
  main.inert = visible;
  if (visible) $('.navigation a[aria-current]')?.focus({preventScroll:true});
}
menuButton.onclick = () => setMenu(!document.body.classList.contains('menu-open'));
$('.shade').onclick = () => { setMenu(false); menuButton.focus(); };
window.addEventListener('resize', () => {
  if (innerWidth > 850) setMenu(false);
});

let headings = [], contents = [];
function highlight() {
  let i = 0;
  headings.forEach((head, n) => { if (head.getBoundingClientRect().top <= header.offsetHeight + 60) i = n; });
  if (Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight && scrollY > 50) i = headings.length-1;
  contents.forEach((node, n) => {
    if (n === i) node.setAttribute('aria-current','location');
    else node.removeAttribute('aria-current');
  });
}
function link(target, text) {
  const a = document.createElement('a');
  a.href = '#' + target;
  a.textContent = text;
  return a;
}
function jumpPage(fragment, focus=false) {
  if (fragment === '#content') {
    main.focus();
    window.scrollTo(0,0);
    return;
  }
  const target = document.getElementById(fragment.slice(1));
  const page = target?.closest('article') || pages[0];
  const number = pages.indexOf(page);
  setMenu(false);
  pages.forEach((p, i) => {
    p.hidden = p !== page;
    if (p === page) navigation[i].setAttribute('aria-current','page');
    else navigation[i].removeAttribute('aria-current');
  });
  const title = titleOf(page);
  document.title = title + ' · Grokagora Docs';
  $('#crumb').innerHTML = '<span>' + String(number+1).padStart(2,'0') + ' / ' + pages.length + '</span>' + svg('chevron-right') + categoryOf(page);
  headings = [...page.querySelectorAll('h2')];
  contents = headings.map(h => link(h.id, h.firstChild.textContent));
  const label = document.createElement('p');
  label.textContent = 'On this page';
  $('#toc').replaceChildren(label,...contents);
  $('#pager').replaceChildren();
  for (const dir of [-1,1]) {
    const other = pages[number+dir];
    if (!other) continue;
    const a=link(other.id,'');
    a.className = dir > 0 ? 'next' : 'previous';
    const name='<span><small>' + (dir>0 ? 'Next' : 'Previous') + '</small>' + titleOf(other) + '</span>';
    a.innerHTML = dir > 0 ? name+svg('chevron-right') : svg('chevron-left')+name;
    $('#pager').append(a);
  }
  if (focus) main.focus({preventScroll:true});
  if (target?.tagName === 'H2') target.scrollIntoView({block:'start'});
  else window.scrollTo(0,0);
  const a = navigation[number];
  if (a.offsetTop < menu.scrollTop || a.offsetTop + a.offsetHeight > menu.scrollTop + menu.clientHeight) {
    menu.scrollTop = Math.max(0, a.offsetTop - 94);
  }
  highlight();
}
for (const h of $$('article h2')) {
  const a=link(h.id,'#');
  a.className='permalink';
  a.setAttribute('aria-label','Link to ' + h.textContent);
  h.append(a);
}
document.addEventListener('click', event => {
  const a=event.target.closest('a[href^="#"]');
  if (!a || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button!==0) return;
  event.preventDefault();
  if (dialog.open) dialog.close();
  if (a.hash === '#top') return jumpPage('#content', true);
  if (location.hash!==a.hash) history.pushState(null,'',a.hash);
  jumpPage(a.hash, true);
});
window.addEventListener('hashchange',()=>jumpPage(location.hash));
window.addEventListener('scroll',highlight,{passive:true});
history.scrollRestoration='manual';

function snapshot(name) {
  const p = paths[name];
  for (const b of $$('[data-track]')) b.setAttribute('aria-pressed', b.dataset.track===name);
  $('#travel').setAttribute('d',p.path);
  $('#landed').setAttribute('transform','translate('+p.end.join(',')+')');
  const description = (p.clean ? 'Clean' : 'Missed') + ' · ' + p.error.toFixed(3) + ' cm error';
  $('#outcome').textContent = description;
  $('#graph-detail').textContent = $('#trace [aria-pressed=true]').textContent + '. ' + description;
}
$$('[data-track]').forEach(b=>b.onclick=()=>snapshot(b.dataset.track));
snapshot('adapted');
$('#trace').hidden=false;

async function copyCode(code) {
  try {
    await navigator.clipboard.writeText(code.textContent);
    return true;
  } catch {
    const range=document.createRange(),selection=window.getSelection();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    let ok=false;
    try{ok=document.execCommand('copy');}catch{}
    if (ok) selection.removeAllRanges();
    return ok;
  }
}
for (const pre of $$('pre')) {
  const box=document.createElement('div'), head=document.createElement('div'), button=document.createElement('button');
  box.className='snippet';
  head.textContent=pre.dataset.lang;
  button.type='button';
  button.className='inline-copy';
  button.innerHTML=svg('copy')+'Copy';
  button.setAttribute('aria-live','polite');
  let reset;
  button.addEventListener('click',async()=>{
    clearTimeout(reset);
    if(await copyCode(pre.querySelector('code'))) button.innerHTML=svg('check')+'Copied';
    else button.textContent='Selected · copy manually';
    reset=setTimeout(()=>{button.innerHTML=svg('copy')+'Copy';},2300);
  });
  pre.before(box);
  head.append(button);
  box.append(head,pre);
}

function results() {
  const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const items = index.map(entry => {
    const title = entry.title.toLowerCase();
    const search = (title+' '+entry.group+' '+entry.text).toLowerCase();
    const score = terms.reduce((n,t)=>n+(title.startsWith(t)?12:title.includes(t)?6:1), entry.primary?1:0);
    return {...entry, score:terms.every(t=>search.includes(t))?score:-1};
  }).filter(item=>terms.length?item.score>0:item.primary).sort((a,b)=>b.score-a.score);
  $('#count').textContent=terms.length ? items.length ? items.length+' result'+(items.length===1?'':'s') : 'No matches. Try “divider”, “seed” or “booking”.' : 'Guides';
  hits.replaceChildren(...items.map(item => {
    const a=link(item.id,'');
    const words=document.createElement('span'), small=document.createElement('small');
    words.textContent=item.title;
    small.textContent=item.group;
    words.append(small);
    a.append(words);
    a.insertAdjacentHTML('beforeend',svg('chevron-right'));
    return a;
  }));
  $('.matches').scrollTop=0;
}
function startSearch() {
  setMenu(false);
  query.value='';
  results();
  dialog.showModal();
  query.focus();
}
$('#open-search').onclick=startSearch;
$('#dismiss-search').onclick=()=>dialog.close();
dialog.addEventListener('click',event=>{
  if (event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) dialog.close();
});
query.addEventListener('input',results);
dialog.addEventListener('keydown',e=>{
  if (e.key==='Enter' && e.target===query) {e.preventDefault();hits.firstElementChild?.click();return;}
  if (!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();
  const links=[query,...hits.querySelectorAll('a')],i=links.indexOf(document.activeElement);
  links[(Math.max(i,0)+(e.key==='ArrowDown'?1:-1)+links.length)%links.length].focus();
});
document.addEventListener('keydown',e=>{
  if (dialog.open)return;
  if (e.key==='Escape' && document.body.classList.contains('menu-open')) {setMenu(false);menuButton.focus();return;}
  if ((e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey) || (e.key.toLowerCase()==='k' && (e.metaKey||e.ctrlKey))) {
    e.preventDefault();startSearch();
  }
});
jumpPage(location.hash);
