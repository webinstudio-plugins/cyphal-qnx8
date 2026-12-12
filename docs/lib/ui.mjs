import { icon } from './icons.mjs';
export {icon};
export const repo = 'https://github.com/webinstudio-plugins/cyphal-qnx8';
export const $ = selector => document.querySelector(selector);
export const $$ = selector => Array.from(document.querySelectorAll(selector));
export const format = n => n.toLocaleString('en-US');
export const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const coloredLabel = (label, kind='good', symbol='verified') =>
  `<span class="badge ${kind}">${icon(symbol,15)}${label}</span>`;
export const button = (action, label, symbol, cls='button') =>
  `<button data-act="${action}" class="${cls}">${icon(symbol,16)}${label}</button>`;

const code = new Map();
function colorLine(line, isC) {
  if ((!isC && line.trimStart().startsWith('#')) || line.trimStart().startsWith('//')) {
    return '<span class="comment">' + escape(line) + '</span>';
  }
  const parts = line.split(/(\/\/.*$|"(?:[^"\\]|\\.)*"|\$\([^)]+\)|\$\{[^}]+\}|\b[A-Za-z_]\w*\b|\b\d+\b|\?=|:=|\+=|=)/g);
  return parts.map((token,i) => {
    if (i%2===0) return escape(token);
    let kind='';
    if (token.startsWith('//')) kind = 'comment';
    else if (token.startsWith('"')) kind='literal';
    else if (/^(bool|static|enum|return|const|int|void|if|endif|else|ifdef|ifndef|include|define|case|switch|break|foreach|endfor|endforeach|set|exit|esac|allow|allow_attach|type|nonroot|unlock)$/.test(token)) kind='keyword';
    else if (token.startsWith('$') || /^[A-Z][A-Z0-9_]+$/.test(token)) kind='variable';
    else if (/^\d+$/.test(token) || token.endsWith('=')) kind='number';
    else if (parts[i+1]?.startsWith('(')) kind='function';
    return kind ? '<span class="' + kind + '">' + escape(token) + '</span>' : escape(token);
  }).join('');
}

export function editor(key, text, path, mark = '') {
  const el = $('#' + key);
  code.set(key,{text,path});
  const lines=text.replace(/\n$/,'').split('\n');
  el.innerHTML = '<pre>' + lines.map((line,i) =>
    `<span class="line${mark && line.includes(mark) ? ' marked':''}"><span class="ln" aria-hidden="true">${i+1}</span><code>${colorLine(line, /\.[ch]$/.test(path))}</code></span>`).join('') + '</pre>';
  el.scrollTop = 0;
  el.scrollLeft = 0;
  const selected = el.querySelector('.marked');
  if (selected) {
    const position = () => {
      if (selected.isConnected && el.clientHeight)
        el.scrollTop = selected.offsetTop - Math.min(130, el.clientHeight / 3);
    };
    position();
    document.fonts.ready.then(position);
    new ResizeObserver((_,obs) => {
      if (selected.isConnected) position();
      else obs.disconnect();
    }).observe(el);
  }
}

export function dialog(title, html, wide=false) {
  const el=$('#detail');
  el.classList.toggle('wide',wide);
  $('#dialog-title').textContent=title;
  $('#dialog-body').innerHTML=html;
  if (!el.open) el.showModal();
}
export function notify(message) {
  const el=$('#notice');
  el.textContent=message;
  el.classList.add('show');
  clearTimeout(notify.timer);
  notify.timer=setTimeout(() => el.classList.remove('show'),2600);
}
export function saveJSON(filename, text) {
  const url=URL.createObjectURL(new Blob([text], {type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
async function copy(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    const old=button.innerHTML;
    button.innerHTML=icon('check',16)+'Copied';
    button.disabled=true;
    setTimeout(()=>{button.innerHTML=old; button.disabled=false},1500);
  } catch {
    const field = document.createElement('textarea');
    field.readOnly=true;
    field.value=text;
    dialog('Select and copy the source','<div class="manual-copy"></div>');
    $('.manual-copy').append(field);
    field.focus();
    field.select();
  }
}
export function setupUI() {
  for (const node of $$('[data-icon]')) node.outerHTML = icon(node.dataset.icon);
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if (!b) return;
    const {copy:key,expand}=b.dataset;
    if ('close' in b.dataset) $('#detail').close();
    if (key) copy(b,code.get(key).text);
    if (expand) {
      const {path,text} = code.get(expand);
      dialog(path,`<div class="expanded"><div class="editor" tabindex="0" id="expanded"></div>
        <button class="button" data-copy="expanded">${icon('copy',16)}Copy</button></div>`,true);
      editor('expanded',text,path);
    }
  });
  $('#detail').addEventListener('click', e => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.target === e.currentTarget && (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom))
      e.currentTarget.close();
  });
}
