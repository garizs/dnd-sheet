// Isolated same-origin test surface. Resizing the child viewport leaves both
// the phone profile and the actual application DOM unchanged.
export const insets={top:60,bottom:48,keys:302};
export async function keyboardFrame(surface) {
  const pathname="/__qa_browser_frame__";
  const html='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<style>body{margin:0;height:100dvh;display:flex;flex-direction:column;background:#20253b;color:#d5cefa;font:13px system-ui;text-align:center}iframe{flex:auto;width:100%;min-height:0;border:0}.bar{flex:none;align-content:center}</style>'+
    '<body><div class="bar" hidden style="height:'+insets.top+'px">Мобильная симуляция · панель 60 px</div><iframe title="Личный лист" src="/"></iframe>'+
    '<div class="bar" hidden style="height:'+insets.keys+'px;background:#333657">Зона клавиатуры · 302 px</div><div class="bar" hidden style="height:'+insets.bottom+'px">Панель браузера · 48 px</div></body>';
  await surface.route("**"+pathname,r=>r.fulfill({contentType:"text/html; charset=utf-8",body:html}));
  await surface.goto(pathname);
  const app=surface.frames().find(f=>f.parentFrame()===surface.mainFrame());
  await app.locator(".bottomnav").waitFor();
  return app;
}

export async function showKeyboard(surface,open) {
  await surface.evaluate(visible=>{
    for(const panel of document.querySelectorAll(".bar"))panel.hidden=!visible;
  },open);
}

export function framedPage(surface,app) {
  return {screenshot:options=>surface.screenshot(options),evaluate:fn=>app.evaluate(fn)};
}
