// The small script of every site. Everything can be read and used without it.
export const SITE_JS = `(function(){
'use strict';
var d=document;d.documentElement.classList.add('js');
var b=d.querySelector('.menu-button'),n=d.getElementById('menu');
if(b&&n){b.addEventListener('click',function(){var o=n.classList.toggle('open');b.setAttribute('aria-expanded',o)});
d.addEventListener('keydown',function(e){if(e.key==='Escape'&&n.classList.contains('open')){n.classList.remove('open');b.setAttribute('aria-expanded','false');b.focus()}})}
var f=d.querySelector('form.enquiry');
if(f){var said=f.querySelector('.said');
var fault=function(k,t){var i=f.elements[k],e=d.getElementById('f-'+k+'-e');if(!i||!e)return;e.textContent=t||'';e.hidden=!t;if(t)i.setAttribute('aria-invalid','true');else i.removeAttribute('aria-invalid')};
var check=function(i){var v=i.type==='checkbox'?(i.checked?'x':''):i.value.trim();if(i.required&&!v)return i.type==='checkbox'?'Please tick this box so that we may answer you.':'Please fill this in.';if(v&&i.type==='email'&&!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(v))return'This address does not look right.';if(v&&i.type==='tel'&&!/^[+()\\d][\\d ()\\-]{6,20}$/.test(v))return'This number does not look right.';return''};
f.addEventListener('submit',function(e){e.preventDefault();var first=null;
Array.prototype.forEach.call(f.elements,function(i){if(!i.name||i.name==='company_website')return;var t=check(i);fault(i.name,t);if(t&&!first)first=i});
if(first){said.textContent='Please correct the marked fields.';first.focus();return}
if(f.hasAttribute('data-test')){said.textContent='Test only. Nothing was sent.';return}
var s=f.querySelector('button[type=submit]');s.disabled=true;said.textContent='Sending ...';
fetch(f.action,{method:'POST',body:new FormData(f),headers:{Accept:'application/json'}}).then(function(r){return r.json()}).then(function(r){
if(r.ok){f.reset();said.textContent=r.message}else{Object.keys(r.faults||{}).forEach(function(k){fault(k,r.faults[k])});said.textContent=r.message||f.getAttribute('data-fault')}
}).catch(function(){said.textContent=f.getAttribute('data-fault')}).then(function(){s.disabled=false})})}
})();
`;
