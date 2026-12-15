(() => {
  let openChoice;

  function enhance(select) {
    const name = select.id;
    const label = select.labels[0];
    const title = select.getAttribute('aria-label') ||
      [...label.childNodes].filter(n => n !== select).map(n => n.textContent).join(' ').trim();
    const button = document.createElement('button');
    const list = document.createElement('div');
    list.id = name + '-options';
    list.className = 'choices';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', title);
    list.hidden = true;
    button.className = 'choice';
    button.type = 'button';
    button.id = name + '-choice';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-label', title);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', list.id);
    button.setAttribute('aria-haspopup', 'listbox');
    button.innerHTML = '<span></span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    if (label) label.htmlFor = button.id;
    select.after(button);
    select.hidden = true;
    document.body.append(list);

    let active = -1, typed = '', lastKey = 0;
    const enabled = index => select.options[index] && !select.options[index].disabled;

    function sync() {
      button.disabled = select.disabled || !select.length;
      button.firstChild.textContent = select.selectedOptions[0]?.label || '';
      if (!list.hidden) close();
    }

    function position() {
      const rect = button.getBoundingClientRect();
      const gap = 6, margin = 12;
      const below = innerHeight - rect.bottom - margin - gap;
      const above = rect.top - margin - gap;
      if (rect.bottom < 0 || rect.top > innerHeight || !rect.width) return close();
      const up = below < Math.min(302, list.scrollHeight) && above > below;
      list.style.minWidth = Math.min(innerWidth - 2 * margin, rect.width) + 'px';
      list.style.maxHeight = Math.min(320, up ? above : below) + 'px';
      list.style.left = Math.max(margin, Math.min(rect.left, innerWidth - list.offsetWidth - margin)) + 'px';
      list.style.top = (up ? rect.top - gap - list.offsetHeight : rect.bottom + gap) + 'px';
    }

    function highlight(index) {
      if (!enabled(index)) return;
      list.children[active]?.classList.remove('current');
      active = index;
      const row = list.children[index];
      row.classList.add('current');
      button.setAttribute('aria-activedescendant', row.id);
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }

    function close() {
      list.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      button.removeAttribute('aria-activedescendant');
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      openChoice = null;
      typed = '';
    }

    function open() {
      openChoice?.close();
      list.replaceChildren(...Array.from(select.options, (option, i) => {
        const row = document.createElement('div');
        row.id = list.id + '-' + i;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', option.selected);
        if (option.disabled) row.setAttribute('aria-disabled', 'true');
        row.textContent = option.label;
        row.onclick = () => choose(i);
        return row;
      }));
      openChoice = {button, list, close};
      list.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      position();
      highlight(select.selectedIndex);
      window.addEventListener('resize', position);
      window.addEventListener('scroll', position, true);
    }

    function choose(index) {
      if (!enabled(index)) return;
      close();
      button.focus({preventScroll:true});
      if (select.selectedIndex === index) return;
      select.selectedIndex = index;
      select.dispatchEvent(new Event('input', {bubbles:true}));
      select.dispatchEvent(new Event('change', {bubbles:true}));
    }

    button.onclick = () => list.hidden ? open() : close();
    button.onkeydown = event => {
      const {key} = event;
      if (key === 'Tab' && !list.hidden) return choose(active);
      if (key === 'Escape' && !list.hidden) {
        event.preventDefault();
        return close();
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        return list.hidden ? open() : choose(active);
      }
      const step = {ArrowDown:1, ArrowUp:-1, Home:1, End:-1}[key];
      if (!step && key.length !== 1) return;
      event.preventDefault();
      if (list.hidden) open();
      if (step) {
        let i = key === 'Home' ? 0 : key === 'End' ? select.length - 1 : active + step;
        while (select.options[i] && !enabled(i)) i += step;
        return highlight(i);
      }
      const now = performance.now();
      typed = (now - lastKey < 600 ? typed : '') + key.toLowerCase();
      lastKey = now;
      for (let i = 1; i <= select.length; i++) {
        const index = (active + i) % select.length;
        if (enabled(index) && select.options[index].label.toLowerCase().startsWith(typed))
          return highlight(index);
      }
    };
    list.onmousedown = e => e.preventDefault();
    select.addEventListener('input', sync);
    select.addEventListener('change', sync);
    new MutationObserver(sync).observe(select, {childList:true, subtree:true, attributes:true});
    window.addEventListener('pageshow', sync);
    sync();
  }

  function dismiss(event) {
    if (openChoice && !openChoice.button.contains(event.target) && !openChoice.list.contains(event.target))
      openChoice.close();
  }
  document.addEventListener('pointerdown', dismiss, true);
  document.addEventListener('focusin', dismiss);
  document.querySelectorAll('select:not([multiple])').forEach(enhance);
})();
