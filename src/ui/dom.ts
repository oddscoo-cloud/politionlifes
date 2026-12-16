export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...content: (string | Node)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const item of content) {
    node.append(typeof item === 'string' ? document.createTextNode(item) : item);
  }
  return node;
}

export function actionButton(
  label: string,
  onClick: () => void,
  className = 'button',
): HTMLButtonElement {
  const button = el('button', className, label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

export function setText(node: HTMLElement, value: string): void {
  node.textContent = value;
}
