function initUserInput(){var container=document.getElementById('userInputContent');var trimmed=rawUserInput.replace(/^\s+|\s+$/g,'');container.innerHTML=trimmed?escapeHtml(trimmed):'<span style="color:var(--mute);font-style:italic;">（未留下诉求）</span>';}
async function loadMemories() {
  const container = document.getElementById('memoryList');
  const badge = document.getElementById('memoryBadge');
  const statsMemory = document.getElementById('statsMemory');
  const recalls = parseRecallEntries(rawAmList);
  if (badge) badge.textContent = '唤醒 ' + recalls.length;
  if (!recalls.length) {
    if (container) container.innerHTML = '<div style="color:var(--mute);text-align:center;padding:30px;letter-spacing:2px;">契约尚未唤醒任何记忆</div>';
    if (statsMemory) statsMemory.textContent = '0';
    updateIframeHeight();
    return;
  }

  const api = getAutoCardAPI();
  let tables = null;
  if (api) {
    try {
      const jsonData = api.exportTableAsJson();
      if (jsonData) tables = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;
    } catch (error) {
      console.error(error);
    }
  }

  if (container) container.innerHTML = '<div class="memory-layout"><div class="memory-sidebar" id="memSidebar"></div><div class="memory-content-area" id="memContentArea"></div></div>';
  const sidebar = document.getElementById('memSidebar');
  const contentArea = document.getElementById('memContentArea');
  if (!sidebar || !contentArea) return;

  let foundCount = 0;
  let sidebarHtml = '';
  let contentHtml = '';
  recalls.forEach(({ code, reason }, index) => {
    const entry = tables
      ? findMemoryInTable(tables, code, '纪要表') || findMemoryInTable(tables, code, '总结表')
      : {
          code,
          title: '未连通的印记',
          content: '没有连上数据库，只能看到编码。确认数据库插件已启用、纪要表里有这一行。',
          source: '未知',
          rowIndex: 1,
        };

    if (entry) foundCount++;
    const active = index === 0 ? ' active' : '';
    sidebarHtml += '<div class="memory-btn' + active + '" onclick="switchMemory(' + index + ')" id="btn-mem-' + index + '">' + escapeHtml(code) + '</div>';
    contentHtml += '<div class="memory-detail' + active + '" id="detail-mem-' + index + '">';
    contentHtml += entry
      ? renderMemoryItem(entry, reason)
      : '<div class="item-box" style="margin-bottom:0;"><div class="item-header"><span class="item-id">' + escapeHtml(code) + '</span><span class="item-title" style="color:var(--accent)">印记湮灭</span></div><div class="item-body" style="color:var(--mute)">纪要表里找不到这个编码。</div></div>';
    contentHtml += '</div>';
  });

  sidebar.innerHTML = sidebarHtml;
  contentArea.innerHTML = contentHtml;
  if (statsMemory) statsMemory.textContent = foundCount + ' / ' + recalls.length;
  window.switchMemory = function (index) {
    recalls.forEach((_, i) => {
      document.getElementById('btn-mem-' + i)?.classList.toggle('active', i === index);
      document.getElementById('detail-mem-' + i)?.classList.toggle('active', i === index);
    });
    updateIframeHeight();
  };
  updateIframeHeight();
}
function loadSupplements(){var container=document.getElementById('supplementList');var badge=document.getElementById('supplementBadge');var statsSupplement=document.getElementById('statsSupplement');var items=parseSupplementItems(rawSupplement);if(badge)badge.textContent='条款 '+items.length;if(statsSupplement)statsSupplement.textContent=items.length;if(items.length===0){if(container)container.innerHTML='<div style="color:var(--mute);text-align:center;padding:30px;letter-spacing:1px;">没有附加条款</div>';return;}var html='';for(var i=0;i<items.length;i++) html+=renderSupplementItem(items[i]);if(container)container.innerHTML=html;}
initUserInput();loadSupplements();loadMemories();updateIframeHeight();
});
