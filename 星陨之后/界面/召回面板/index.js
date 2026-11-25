
import { 挂历史界面 } from '../../共用/历史界面.ts'; // @inline
挂历史界面(function(){
try {if(localStorage.getItem('xy-pact-theme') === 'silk') {document.body.classList.add('theme-silk');setTimeout(function(){ document.getElementById('themeBtn').textContent = '[ 暗红 ]'; }, 50);}} catch(e) {}
window.toggleTheme = function() {var body = document.body;var btn = document.getElementById('themeBtn');if (body.classList.contains('theme-silk')) {body.classList.remove('theme-silk');btn.textContent = '[ 绯纱 ]';try{ localStorage.setItem('xy-pact-theme', 'ink'); }catch(e){}} else {body.classList.add('theme-silk');btn.textContent = '[ 暗红 ]';try{ localStorage.setItem('xy-pact-theme', 'silk'); }catch(e){}}};
window.copyUserInput = function() {var contentEl = document.getElementById('userInputContent');var btn = document.getElementById('copyBtn');if (!contentEl || !btn) return;var textToCopy = contentEl.innerText || contentEl.textContent;if (textToCopy === '（未留下诉求）') return;function showFeedback(text, isSuccess) {btn.textContent = text;if(isSuccess) btn.classList.add('active');setTimeout(function() { btn.textContent = '[ 誊写 ]'; btn.classList.remove('active'); }, 2000);}function fallbackCopy() {try {var textArea = document.createElement("textarea");textArea.value = textToCopy;textArea.style.position = "fixed";document.body.appendChild(textArea);textArea.focus();textArea.select();var successful = document.execCommand('copy');document.body.removeChild(textArea);if (successful) showFeedback('[ 已誊 ]', true);else showFeedback('[ 失败 ]', false);} catch (err) {showFeedback('[ 阻断 ]', false);}}if (navigator.clipboard && window.isSecureContext) {navigator.clipboard.writeText(textToCopy).then(function(){ showFeedback('[ 已誊 ]', true); }).catch(function(){ fallbackCopy(); });} else {fallbackCopy();}};
var rawDataEl=document.getElementById("rawData");if(!rawDataEl)return;var rawContent=rawDataEl.textContent||"";
// @include 召回文本解析.js
// @include 展开与文本呈现.js
// @include 数据库读取.js
// @include 渲染.js
