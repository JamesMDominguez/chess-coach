// "See all" lists in a modal: the kit's Dialog (react/ListModal.jsx).
// title, icon (an icons.js name, for the head's tile), sub ("30 games"); items: [{html, text}] (text is what the search
// matches); placeholder for the search box; footer: {href, label} or null.
export async function listModal(opts) {
  const { listModal: open } = await import('./dist/react.js');
  return open(opts);
}
