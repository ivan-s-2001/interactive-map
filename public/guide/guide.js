const tabs=[...document.querySelectorAll('[role=tab]')];
function activate(role,focus=false){
 if(!['master','player'].includes(role))role='master';
 for(const tab of tabs){const selected=tab.getAttribute('aria-controls')===role;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;document.getElementById(tab.getAttribute('aria-controls')).hidden=!selected;if(selected&&focus)tab.focus();}
}
for(const tab of tabs){
 tab.addEventListener('click',()=>{const role=tab.getAttribute('aria-controls');history.replaceState(null,'','#'+role);activate(role);});
 tab.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):tabs[(tabs.indexOf(tab)+1)%tabs.length];const role=next.getAttribute('aria-controls');history.replaceState(null,'','#'+role);activate(role,true);}});
}
function fromHash(){activate(location.hash.startsWith('#player')?'player':'master');}
window.addEventListener('hashchange',fromHash);fromHash();
const dialog=document.getElementById('zoom');
for(const button of document.querySelectorAll('[data-zoom]'))button.addEventListener('click',()=>{
 const article=document.getElementById(button.dataset.zoom),shot=article.querySelector('.shot').cloneNode(true);
 shot.querySelector('img').loading='eager';
 dialog.querySelector('.zoom-body').replaceChildren(shot);document.getElementById('zoom-title').textContent=article.querySelector('h3').textContent;dialog.showModal();document.getElementById('zoom-close').focus();
});
document.getElementById('zoom-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
