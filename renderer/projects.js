{
  const COLUMNS = ['name', 'site_address', 'start_date', 'end_date', 'budget', 'contract_value', 'status'];
  const $ = (id) => document.getElementById(id);
  const form = $('project-form');
  const linkForm = $('link-form');
  const detail = $('project-detail');
  let editingId = null;
  let openId = null;

  const run = (action) => ui.run($('project-error'), action);
  const runLink = (action) => ui.run($('link-error'), action);

  function resetForm() {
    editingId = null;
    form.reset();
    $('project-heading').textContent = 'Add project';
  }

  function edit(project) {
    resetForm();
    editingId = project.id;
    for (const column of COLUMNS) form.elements[column].value = project[column] ?? '';
    $('project-heading').textContent = `Edit project: ${project.name}`;
    form.elements.name.focus();
  }

  async function loadProjects() {
    const projects = await window.api.projects.list();
    $('project-rows').replaceChildren(...projects.map((project) => ui.row(
      COLUMNS.map((column) => project[column]),
      ui.button('Edit', () => edit(project)),
      ui.button('Parties', () => open(project)),
    )));
  }

  async function loadLinks() {
    const projectId = openId;
    const links = await window.api.projects.parties(projectId);
    if (projectId !== openId) return; // another project was opened while loading
    $('link-rows').replaceChildren(...links.map((link) => ui.row(
      [link.name, link.type, link.role, link.agreed_rate],
      ui.button('Remove', () => runLink(async () => {
        await window.api.projects.removeParty(link.id);
        await loadLinks();
      })),
    )));
  }

  function open(project) {
    openId = project.id;
    linkForm.reset();
    $('link-rows').replaceChildren();
    $('project-detail-heading').textContent = `Parties on ${project.name}`;
    detail.hidden = false;
    runLink(async () => {
      const parties = await window.api.parties.list();
      linkForm.elements.party_id.replaceChildren(
        new Option('Choose a party', ''),
        ...parties.map((party) => new Option(`${party.name} (${party.type})`, party.id)),
      );
      await loadLinks();
    });
    detail.scrollIntoView();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      await window.api.projects.save(editingId, Object.fromEntries(new FormData(form)));
      resetForm();
      detail.hidden = true; // its heading may now be stale
      await loadProjects();
    });
  });
  linkForm.addEventListener('submit', (event) => {
    event.preventDefault();
    runLink(async () => {
      await window.api.projects.addParty(openId, Object.fromEntries(new FormData(linkForm)));
      linkForm.reset();
      await loadLinks();
    });
  });
  $('project-cancel').addEventListener('click', resetForm);
  $('nav-projects').addEventListener('click', () => {
    ui.show('projects');
    detail.hidden = true;
    run(loadProjects);
  });
}
