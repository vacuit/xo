(function () {
  const target = 'index.html' + window.location.search + window.location.hash;
  const fallback = document.getElementById('fallback-link');
  if (fallback) fallback.setAttribute('href', target);
  window.location.replace(target);
})();
