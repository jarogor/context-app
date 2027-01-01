if (!document.getElementById('viewer')) {
  const status = document.createElement('div');
  status.id = 'status';
  const viewer = document.createElement('div');
  viewer.id = 'viewer';
  const pages = document.createElement('div');
  pages.id = 'pages';
  viewer.append(pages);
  document.body.append(viewer, status);
}
