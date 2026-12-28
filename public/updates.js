(() => {
  const release = decodeURIComponent(document.currentScript.dataset.release);
  const dirty = new Set();
  let checking = false, pending = "", reloading = false;
  function edited({target}) {
    if (target.form || target.isContentEditable) dirty.add(target.form || target);
  }
  document.addEventListener("input",edited,true);
  document.addEventListener("change",edited,true);

  function apply() {
    if(!pending || reloading || document.hidden || !navigator.onLine) return;
    for(const element of dirty) if(!element.isConnected || element.closest("dialog:not([open])")) dirty.delete(element);
    if(dirty.size || document.querySelector("dialog[open],form button[type=submit]:disabled") ||
      /^#pago(?:\/|$)/.test(location.hash) || typeof activeWrites==="undefined" || activeWrites>0) return;
    try {
      const key="ltn-reload:"+pending;
      if(Date.now()-Number(sessionStorage.getItem(key))<60000) return;
      sessionStorage.setItem(key,String(Date.now()));
    } catch {}
    reloading=true;
    location.reload();
  }
  async function check() {
    if(checking || reloading || document.hidden || !navigator.onLine) return;
    checking=true;
    try {
      const response=await fetch("/version.json",{cache:"no-store",signal:AbortSignal.timeout(8000)});
      if(!response.ok) return;
      const data=await response.json();
      if(typeof data.release!=="string" || !data.release) return;
      pending=data.release!==release ? data.release : "";
      apply();
    } catch {
      // Una interrupción de red no debe provocar una recarga.
    } finally {checking=false;}
  }
  setInterval(check,30000);
  document.addEventListener("visibilitychange",check);
  window.addEventListener("online",check);
  window.addEventListener("pageshow",e=>{if(e.persisted)check()});
  window.addEventListener("hashchange",()=>{if(pending)check()});
  document.addEventListener("close",()=>{if(pending)check()},true);
})();