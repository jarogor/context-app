if (!document.getElementById('viewer')) {
  const status = document.createElement('div');
  status.id = 'status';
  const viewer = document.createElement('div');
  viewer.id = 'viewer';
  const chapters = document.createElement('div');
  chapters.id = 'chapters';
  viewer.append(chapters);
  document.body.append(viewer, status);
}
