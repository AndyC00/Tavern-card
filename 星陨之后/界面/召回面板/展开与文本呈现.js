function toggleSection(id){var section=document.getElementById(id);if(section)section.classList.toggle('collapsed');updateIframeHeight();}
window.toggleSection=toggleSection;
function updateIframeHeight(){setTimeout(function(){var bodyHeight=document.body.scrollHeight;if(window.parent&&window.parent!==window) window.parent.postMessage({type:'resizeIframe',height:bodyHeight},'*');},50);}
function escapeHtml(text){var div=document.createElement('div');div.textContent=text;return div.innerHTML;}
function parseRecallEntries(raw) {
  const entries = [];
  const seen = new Set();
  const entryLine = /^(?:(?:[-*+•]|\d+[.)、])\s*)?(AM[0-9]{4})(?:\s*(?:\((.*)\)|（(.*)）))?(?:\s*\[(?:场景|角色|事件|伏笔)\])?$/i;
  for (const line of raw.split(/\r\n?|\n/)) {
    const match = line.trim().match(entryLine);
    if (!match) continue;
    const code = match[1].toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    entries.push({ code, reason: (match[2] ?? match[3] ?? '').trim() });
  }
  return entries;
}
function parseSupplementItems(raw){var lines=raw.split('\n');var items=[];var currentItem=null;for(var i=0;i<lines.length;i++){var line=lines[i];var tagMatch=line.match(/^\s*(?:[-*•]\s*)?\[([^\]]+)\]\s*(.*)/);if(tagMatch){if(currentItem)items.push(currentItem);currentItem={tag:tagMatch[1].trim(),content:tagMatch[2].trim()};}else if(currentItem&&line.trim()){currentItem.content+='\n'+line.trim();}}if(currentItem)items.push(currentItem);return items;}
