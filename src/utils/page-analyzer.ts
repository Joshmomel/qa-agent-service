import type { Page } from 'playwright';
import type { PageElement } from '../types';

/**
 * Extract interactive elements from the page
 */
export async function extractPageElements(page: Page): Promise<PageElement[]> {
  // Use evaluateHandle with a string to avoid esbuild/tsx transpilation issues
  const elements = await page.evaluate(`
    (() => {
      const doc = document;
      const win = window;

      const interactiveSelectors = [
        'button',
        'a[href]',
        'input',
        'textarea',
        'select',
        '[role="button"]',
        '[onclick]',
        'form',
      ];

      const results = [];
      const selector = interactiveSelectors.join(', ');
      const allElements = doc.querySelectorAll(selector);

      for (let index = 0; index < allElements.length; index++) {
        const element = allElements[index];

        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        const computedStyle = win.getComputedStyle(element);
        if (computedStyle.display === 'none' || computedStyle.visibility === 'hidden') continue;

        const tagName = element.tagName.toLowerCase();
        const roleAttr = element.getAttribute('role');
        let type = 'other';

        // More precise type detection
        if (tagName === 'button' || roleAttr === 'button') {
          type = 'button';
        } else if (tagName === 'a' && element.hasAttribute('href')) {
          type = 'link';
        } else if (tagName === 'input') {
          const inputType = element.getAttribute('type') || 'text';
          type = 'input-' + inputType; // More specific: input-text, input-checkbox, etc.
        } else if (tagName === 'textarea') {
          type = 'textarea';
        } else if (tagName === 'select') {
          type = 'select';
        } else if (tagName === 'form') {
          type = 'form';
        } else if (roleAttr) {
          // Capture other semantic roles
          type = 'role-' + roleAttr;
        }

        const generateSelector = (el, idx) => {
          if (el.id) return '#' + el.id;

          const testId = el.getAttribute('data-testid');
          if (testId) return '[data-testid="' + testId + '"]';

          const elName = el.getAttribute('name');
          if (elName) return '[name="' + elName + '"]';

          const classes = el.className;
          if (classes && typeof classes === 'string') {
            const classParts = classes.split(' ').filter(c => c.length > 0).slice(0, 3);
            if (classParts.length > 0) {
              return tagName + '.' + classParts.join('.');
            }
          }

          return tagName + ':nth-of-type(' + (idx + 1) + ')';
        };

        const attributes = {};
        const attrNames = ['id', 'class', 'name', 'type', 'placeholder', 'href', 'data-testid', 'aria-label', 'role', 'value'];
        for (let i = 0; i < attrNames.length; i++) {
          const attr = attrNames[i];
          const value = element.getAttribute(attr);
          if (value) attributes[attr] = value;
        }

        results.push({
          type: type,
          tagName: tagName, // Include actual HTML tag
          selector: generateSelector(element, index),
          text: element.textContent ? element.textContent.trim().slice(0, 100) : '',
          attributes: attributes,
          position: {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          },
        });
      }

      return results;
    })()
  `);

  return elements as unknown as PageElement[];
}

/**
 * Get simplified DOM structure
 */
export async function getSimplifiedDOM(page: Page): Promise<string> {
  const domStructure = await page.evaluate(`
    (() => {
      const doc = document;
      const win = window;

      const simplifyNode = (node, depth) => {
        if (depth > 4) return '';

        const tag = node.tagName.toLowerCase();
        const id = node.id ? '#' + node.id : '';
        const classes = node.className && typeof node.className === 'string'
          ? '.' + node.className.split(' ').slice(0, 2).join('.')
          : '';

        let result = '  '.repeat(depth) + '<' + tag + id + classes + '>';

        if (['button', 'a', 'h1', 'h2', 'h3', 'label', 'span'].includes(tag)) {
          const childNodes = Array.from(node.childNodes);
          const textParts = [];
          for (let i = 0; i < childNodes.length; i++) {
            const n = childNodes[i];
            if (n.nodeType === 3 && n.textContent) {
              const trimmed = n.textContent.trim();
              if (trimmed) textParts.push(trimmed);
            }
          }
          const text = textParts.join(' ').slice(0, 50);
          if (text) result += ' "' + text + '"';
        }

        result += '\\n';

        const allChildren = Array.from(node.children);
        const importantChildren = [];
        for (let i = 0; i < allChildren.length; i++) {
          const child = allChildren[i];
          const style = win.getComputedStyle(child);
          if (style.display !== 'none') {
            importantChildren.push(child);
          }
        }

        const childCount = Math.min(importantChildren.length, 10);
        for (let i = 0; i < childCount; i++) {
          result += simplifyNode(importantChildren[i], depth + 1);
        }

        return result;
      };

      return simplifyNode(doc.body, 0);
    })()
  `);

  return domStructure as string;
}
