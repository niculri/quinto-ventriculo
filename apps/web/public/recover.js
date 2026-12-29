// Brings back a page whose app never started: one the browser kept from an older version asks for a file that is no
// longer there. It loads again by itself, once; if that was not it, it says so instead of staying blank.
(function () {
  // The same mark as shared/lib/oldVersion.ts, which does this for the parts of an app that did start.
  var KEY = 'qv-reloaded-at';
  var AGAIN_AFTER_MS = 60000;

  function emptyRoot() {
    var root = document.getElementById('root');
    return root && !root.firstChild ? root : null;
  }

  function reloadOnce() {
    try {
      var last = Number(sessionStorage.getItem(KEY));
      if (!navigator.onLine || Date.now() - last <= AGAIN_AFTER_MS) return false;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return false;
    }
    location.reload();
    return true;
  }

  function add(parent, tag, text, css) {
    var element = document.createElement(tag);
    element.textContent = text;
    element.style.cssText = css;
    parent.append(element);
    return element;
  }

  // Styled here: the site's styles may be what did not load. React replaces it if the app starts after all.
  function say() {
    var root = emptyRoot();
    if (!root) return;
    var box = add(
      root,
      'div',
      '',
      'max-width:32rem;margin:0 auto;padding:4rem 1rem;font:1rem/1.5 system-ui',
    );
    box.setAttribute('role', 'alert');
    add(box, 'h1', 'No se pudo cargar la página', 'font-size:1.25rem;font-weight:600;margin:0');
    add(
      box,
      'p',
      'Revisa tu conexión y vuelve a cargar. Si sigue igual, tu navegador puede ser muy antiguo: actualízalo o prueba con otro.',
      'margin:.5rem 0 1rem',
    );
    add(
      box,
      'button',
      'Recargar',
      'font:inherit;color:inherit;background:none;border:1px solid;border-radius:.5rem;padding:.5rem 1rem;cursor:pointer',
    ).addEventListener('click', function () {
      location.reload();
    });
  }

  window.addEventListener(
    'error',
    function (e) {
      var t = e.target;
      var entry = t && t.tagName === 'SCRIPT' && t.type === 'module';
      if (entry && emptyRoot() && !reloadOnce()) say();
    },
    true,
  );

  // The files came and the app still did not start: an error in it, or a browser that cannot read it.
  window.addEventListener('load', function () {
    setTimeout(say, 8000);
  });
})();
