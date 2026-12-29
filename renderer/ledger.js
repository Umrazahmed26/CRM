{
  const $ = (id) => document.getElementById(id);
  const form = $('ledger-form');
  const filters = $('ledger-filters');

  const run = (action) => ui.run($('ledger-error'), action);

  const resetForm = () => {
    form.reset();
    form.elements.entry_date.value = new Date().toLocaleDateString('en-CA'); // local yyyy-mm-dd
  };

  // Refills a dropdown, keeping the current choice.
  function fill(select, blankLabel, items) {
    const selected = select.value;
    select.replaceChildren(new Option(blankLabel, ''), ...items.map((item) => new Option(item.name, item.id)));
    select.value = selected;
  }

  async function loadEntries() {
    const entries = await window.api.ledger.list(Object.fromEntries(new FormData(filters)));
    $('ledger-rows').replaceChildren(...entries.map((e) => ui.row([
      e.entry_date, e.entry_type, e.amount.toFixed(2), e.party_name, e.project_name, e.category,
      e.payment_mode, e.reference_no, e.notes, e.running_balance?.toFixed(2),
    ], ui.button('View Voucher', () => run(() => window.api.ledger.viewVoucher(e.id))))));
  }

  async function load() {
    const [parties, projects] = await Promise.all([window.api.parties.list(), window.api.projects.list()]);
    fill(form.elements.party_id, 'Choose a party', parties);
    fill(form.elements.project_id, 'No project', projects);
    fill(filters.elements.party_id, 'All parties', parties);
    fill(filters.elements.project_id, 'All projects', projects);
    await loadEntries();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const save = $('ledger-save');
    save.disabled = true; // a double click must not record the payment twice
    await run(async () => {
      const warning = await window.api.ledger.add(Object.fromEntries(new FormData(form)));
      resetForm();
      await loadEntries();
      if (warning) $('ledger-error').textContent = warning;
    });
    save.disabled = false;
  });
  filters.addEventListener('change', () => run(loadEntries));
  $('nav-ledger').addEventListener('click', () => {
    ui.show('ledger');
    run(load);
  });
  resetForm();
}
