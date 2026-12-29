{
  const COLUMNS = ['name', 'type', 'category', 'phone', 'whatsapp_number', 'email', 'gstin', 'address', 'notes'];
  const section = document.getElementById('parties');
  const form = document.getElementById('party-form');
  const rows = document.getElementById('party-rows');
  const heading = document.getElementById('party-heading');
  const errorBox = document.getElementById('party-error');
  let editingId = null;

  function resetForm() {
    editingId = null;
    form.reset();
    heading.textContent = 'Add party';
  }

  function edit(party) {
    resetForm();
    editingId = party.id;
    for (const column of COLUMNS) form.elements[column].value = party[column] ?? '';
    heading.textContent = `Edit party: ${party.name}`;
    form.elements.name.focus();
  }

  // Runs an action, then reloads the table; shows any failure above it.
  async function run(action) {
    errorBox.textContent = '';
    try {
      await action();
      render(await window.api.parties.list());
    } catch (err) {
      errorBox.textContent = err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    }
  }

  function button(text, onClick) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.addEventListener('click', onClick);
    return element;
  }

  // textContent only: party data must never be parsed as HTML.
  function render(parties) {
    rows.replaceChildren(...parties.map((party) => {
      const row = document.createElement('tr');
      for (const column of COLUMNS) row.insertCell().textContent = party[column] ?? '';
      row.insertCell().append(
        button('Edit', () => edit(party)),
        button('Delete', () => run(async () => {
          await window.api.parties.remove(party.id);
          if (editingId === party.id) resetForm();
        })),
      );
      return row;
    }));
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      await window.api.parties.save(editingId, Object.fromEntries(new FormData(form)));
      resetForm();
    });
  });
  document.getElementById('party-cancel').addEventListener('click', resetForm);
  document.getElementById('nav-parties').addEventListener('click', () => {
    section.hidden = false;
    run(() => {});
  });
}
