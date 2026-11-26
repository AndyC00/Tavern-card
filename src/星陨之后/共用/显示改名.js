  const 显名 = (el, 表) => {
    if (!el || !表 || !表.length) return;
    const w = el.ownerDocument.createTreeWalker(el, 4), 节 = [];
    while (w.nextNode()) 节.push(w.currentNode);
    节.forEach(n => { const v = 换名(n.nodeValue, 表); if (v !== n.nodeValue) n.nodeValue = v; });
  };
