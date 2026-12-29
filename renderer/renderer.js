window.api.dbStatus().then(({ path, tables }) => {
  document.getElementById('db-status').textContent = `DB ready: ${tables} tables, ${path}`;
});
