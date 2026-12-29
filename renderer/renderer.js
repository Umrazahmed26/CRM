window.api.dbStatus().then(({ path, tables }) => {
  document.getElementById('db-status').textContent = `DB ready: ${tables} tables, ${path}`;
});

// Helpers shared by the screens.
window.ui = {
  show(id) {
    for (const section of document.querySelectorAll('main > section')) section.hidden = section.id !== id;
  },
  button(text, onClick) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.addEventListener('click', onClick);
    return element;
  },
  // textContent only: stored data must never be parsed as HTML.
  row(values, ...buttons) {
    const row = document.createElement('tr');
    for (const value of values) row.insertCell().textContent = value ?? '';
    if (buttons.length) row.insertCell().append(...buttons);
    return row;
  },
  // Runs an async action and shows any failure in errorBox.
  async run(errorBox, action) {
    errorBox.textContent = '';
    try {
      await action();
    } catch (err) {
      errorBox.textContent = err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    }
  },
};
