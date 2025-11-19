/**
 * Generate stable CSS selectors for elements
 * Priority: data-testid > id > class + text > tag + position
 */
export function generateSelector(element: any): string {
  // Prefer data-testid attribute
  if (element.getAttribute('data-testid')) {
    return `[data-testid="${element.getAttribute('data-testid')}"]`;
  }

  // Use id if available and unique
  if (element.id) {
    return `#${element.id}`;
  }

  // Use name attribute for form elements
  if (element.name && ['input', 'select', 'textarea'].includes(element.tagName.toLowerCase())) {
    return `${element.tagName.toLowerCase()}[name="${element.name}"]`;
  }

  // Combine tag + classes + text content
  const tag = element.tagName.toLowerCase();
  const classes = element.className ? `.${element.className.split(' ').filter(Boolean).join('.')}` : '';
  const text = element.textContent?.trim().slice(0, 20);

  if (classes && text) {
    return `${tag}${classes}:contains("${text}")`;
  } else if (classes) {
    return `${tag}${classes}`;
  }

  return tag;
}

/**
 * Get all relevant attributes for an element
 */
export function getElementAttributes(element: any): Record<string, string> {
  const attrs: Record<string, string> = {};
  const relevantAttrs = ['id', 'class', 'name', 'type', 'placeholder', 'href', 'data-testid', 'aria-label', 'role'];

  for (const attr of relevantAttrs) {
    const value = element.getAttribute(attr);
    if (value) {
      attrs[attr] = value;
    }
  }

  return attrs;
}
