// Relay for the Android app's technique videos. See yt.html.
(function () {
  var id = new URLSearchParams(location.search).get('v') || '';
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
    document.body.innerHTML = '<p>Video not found.</p>';
    return;
  }
  var f = document.createElement('iframe');
  f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0';
  f.title = 'Technique video';
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true;
  document.body.appendChild(f);
})();
