export function byId(id) {
  return document.getElementById(id);
}

export function element(tag, properties = {}, children = []) {
  const node = document.createElement(tag);
  Object.assign(node, properties);
  node.append(...children);
  return node;
}

export function askWithDialog(id) {
  const dialog = byId(id);
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), { once: true });
  });
}

export function askRating(name) {
  byId("rate-name").textContent = name;
  return askWithDialog("rate-dialog");
}
