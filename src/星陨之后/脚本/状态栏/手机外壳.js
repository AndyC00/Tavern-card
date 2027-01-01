import { 读取卡内资源 } from '../../共用/卡内资源.ts'; // @inline
  // ---------- 外壳 ----------
  const 宿主 = 宿.createElement('div');
  宿主.id = '星陨手机宿主';
  宿主.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:99990;';
  宿.body.appendChild(宿主);
  const 根 = 宿主.attachShadow({ mode: 'open' });
  根.innerHTML = `<style>
// @include ../../界面/随身手机/style.css
</style>
// @include ../../界面/随身手机/外壳.html
`;
  const 选 = s => 根.querySelector(s);
  const 球 = 选('#ball'), 机 = 选('#phone');


  const 装饰 = 宿.createElement('style');
  根.append(装饰);
  function 装入手机装饰() {
    if (装饰.textContent) return;
    try {
      const { wallpaper, stamps } = 读取卡内资源();
      机.style.setProperty('--night', 'url("' + wallpaper + '")');
      装饰.textContent = stamps;
    } catch (error) {
      console.warn('[星陨之后] 手机装饰暂不可用，重新打开时重试', error);
    }
  }
