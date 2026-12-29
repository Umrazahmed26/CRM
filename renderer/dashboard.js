{
  const $ = (id) => document.getElementById(id);
  const money = (value) => value?.toFixed(2);

  const duesRows = (rows) => rows.map((r) => ui.row(
    [r.name, money(r.agreed) ?? 'Not set', money(r.settled), money(r.outstanding) ?? 'Unknown'],
  ));

  async function load() {
    const { cash, clients, vendors, projects } = await window.api.dashboard.summary();
    $('dashboard-cash').textContent = money(cash);
    $('dashboard-clients').replaceChildren(...duesRows(clients));
    $('dashboard-vendors').replaceChildren(...duesRows(vendors));
    $('dashboard-projects').replaceChildren(...projects.map((p) => ui.row(
      [p.name ?? 'No project', money(p.received), money(p.paid), money(p.net)],
    )));
  }

  function open() {
    ui.show('dashboard');
    ui.run($('dashboard-error'), load);
  }

  $('nav-dashboard').addEventListener('click', open);
  open(); // start screen
}
