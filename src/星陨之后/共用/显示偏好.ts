// @inline-module
const 存储键 = '星陨之后·显示偏好·v1';
const 模块名 = ['生存', '实力', '五维', '装备', '衣着', '技能'];
const 页名 = ['记住上次', '人物', '战斗', '修炼', '背包', '同伴', '攻城', '库存', '地图'];
const 范围 = ['同场', '主角', '严重', '关闭'];
const 预设 = (精简: boolean) => 精简 ? [] : 模块名.slice(0, 5);
function 规范偏好(值: any) {
  const 精简 = 值?.精简 === true;
  return { 精简, 防剧透: 值?.防剧透 !== false,
    首屏: 页名.includes(值?.首屏) ? 值.首屏 : 页名[0],
    预警: 范围.includes(值?.预警) ? 值.预警 : 范围[0],
    展开: Array.isArray(值?.展开) ? 模块名.filter(名 => 值.展开.includes(名)) : 预设(精简) };
}

export function 挂显示偏好(入口: HTMLButtonElement, 刷新: () => void) {
  const 文档 = 入口.ownerDocument;
  const 宿 = window.parent as Window & { [存储键]?: ReturnType<typeof 规范偏好> };
  let 临时 = false;
  function 读取() {
    try { return 规范偏好(JSON.parse(宿.localStorage.getItem(存储键) || '{}')); }
    catch { 临时 = true; return 规范偏好({}); }
  }
  const 值 = 宿[存储键] ??= 读取();
  const 对话 = 文档.createElement('dialog');
  对话.className = 'star-prefs';
  const 选项 = (列: string[]) => 列.map(项 => `<option>${项}</option>`).join('');
  对话.innerHTML = `<style>
    dialog.star-prefs{position:fixed;inset:0;margin:auto;width:min(352px,94vw);max-height:90vh;box-sizing:border-box;padding:18px;border:1px solid #aa966d;border-radius:14px;background:#fff8e9;color:#30382e;font:14px/1.5 system-ui;overflow:auto;overscroll-behavior:contain;text-align:left}
    .star-prefs::backdrop{background:#151e20a8}
    .star-prefs label,.star-prefs footer{display:flex;align-items:center;gap:6px;min-height:44px}
    .star-prefs select{margin-left:auto}.star-prefs :is(select,button){background:#eee4cc;color:#344833;border:1px solid #ad9b78;padding:5px 9px;border-radius:7px;min-height:44px;font:inherit;cursor:pointer}
    .star-prefs input{appearance:auto;width:18px;height:18px;accent-color:#47634a}
    .star-prefs fieldset{display:grid;grid-template-columns:repeat(3,1fr);padding:4px;border:1px solid #b7ac97;margin:8px 0}
    .star-prefs button:last-child{background:#3e5949;color:white}.star-prefs footer{justify-content:space-between;margin-top:10px}
  </style><form><strong>显示设置</strong>
    <label>底栏布局<select name="mode">${选项(['标准','精简'])}</select></label>
    <label>新底栏默认页<select name="tab">${选项(页名)}</select></label>
    <label>生存预警<select name="alerts">${选项(范围)}</select></label>
    <label><input type="checkbox" name="safe">隐藏失散人物的幕后信息</label>
    <fieldset><legend>人物页默认展开</legend>${模块名.map(名 => `<label><input type="checkbox" name="module" value="${名}">${名}</label>`).join('')}</fieldset>
    <small>仅影响本设备的显示。切换布局会重设默认展开项。</small>
    <footer><button type="button">恢复默认</button><button type="button">取消</button><button type="submit">保存</button></footer></form>`;
  入口.after(对话);
  const 输入 = (名: string) => 对话.querySelector<HTMLInputElement>(`[name="${名}"]`)!;
  const 模块 = Array.from(对话.querySelectorAll<HTMLInputElement>('[name=module]'));
  const 勾选 = (列: string[]) => 模块.forEach(项 => { 项.checked = 列.includes(项.value); });
  function 填表(设置: typeof 值) {
    输入('mode').value = 设置.精简 ? '精简' : '标准';
    输入('tab').value = 设置.首屏;
    输入('alerts').value = 设置.预警;
    输入('safe').checked = 设置.防剧透;
    勾选(设置.展开);
  }
  输入('mode').onchange = () => 勾选(预设(输入('mode').value === '精简'));
  const [默认, 取消] = 对话.querySelectorAll('button');
  默认.onclick = () => 填表(规范偏好({}));
  取消.onclick = () => 对话.close();
  入口.onclick = () => { 填表(值); 对话.showModal(); };
  对话.querySelector('form')!.onsubmit = e => {
    e.preventDefault();
    Object.assign(值, 规范偏好({ 精简: 输入('mode').value === '精简', 首屏: 输入('tab').value,
      预警: 输入('alerts').value, 防剧透: 输入('safe').checked, 展开: 模块.filter(项 => 项.checked).map(项 => 项.value) }));
    try { 宿.localStorage.setItem(存储键, JSON.stringify(值)); 临时 = false; }
    catch { 临时 = true; }
    const 标签 = 临时 ? '设置（临时）' : '显示设置';
    if (入口.matches('[aria-label]')) {
      入口.title = 标签;
      入口.setAttribute('aria-label', 标签);
    } else 入口.textContent = 标签;
    对话.close();
    宿.document.dispatchEvent(new CustomEvent(存储键));
  };
  宿.document.addEventListener(存储键, 刷新);
  return { 值, 销毁() { 宿.document.removeEventListener(存储键, 刷新); 对话.remove(); } };
}
