{
  const COLUMNS = ['name', 'type', 'category', 'phone', 'whatsapp_number', 'email', 'gstin', 'address', 'notes'];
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

  // Runs an action, then reloads the table.
  const run = (action) => ui.run(errorBox, async () => {
    await action();
    render(await window.api.parties.list());
  });

  function render(parties) {
    rows.replaceChildren(...parties.map((party) => ui.row(
      COLUMNS.map((column) => party[column]),
      ui.button('Edit', () => edit(party)),
      ui.button('Delete', () => run(async () => {
        await window.api.parties.remove(party.id);
        if (editingId === party.id) resetForm();
      })),
    )));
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
    ui.show('parties');
    run(() => {});
  });
}
