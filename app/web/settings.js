// Settings is a React page on @ezinputs/ui (react/SettingsPage.jsx); this
// module is its place in app.js's router.
let unmount = null;

export async function show(el) {
  const { mountPage } = await import('./dist/react.js');
  unmount = mountPage('settings', el);
}

export function leave() {
  if (unmount) unmount();
  unmount = null;
}
