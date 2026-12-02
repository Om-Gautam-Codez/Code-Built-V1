function parseIndentedTree(text) {
  const lines = text.split('\n').map(l => l.replace(/\r$/, '')).filter(l => l.trim() !== '');
  if (lines.length === 0) return [];

  const hasTreeChars = lines.some(l => /[├└┌]/.test(l) || /│/.test(l));

  const parsed = [];
  for (const line of lines) {
    const stripped = line.replace(/^[│\s]+/, '');
    const prefixLen = line.length - stripped.length;

    const branchMatch = stripped.match(/^[├└┌]─+\s*/);
    let depth, name;

    if (branchMatch) {
      const afterMarker = stripped.slice(branchMatch[0].length);
      if (afterMarker.trim() === '') continue;
      depth = Math.floor(prefixLen / 4) + 1;
      name = afterMarker.trim();
    } else if (hasTreeChars && stripped.trim() === '') {
      continue;
    } else {
      depth = prefixLen;
      name = stripped.trim();
    }

    if (!name) continue;
    const isFolder = name.endsWith('/') || !name.includes('.');
    name = name.replace(/\/$/, '');
    if (!name) continue;
    parsed.push({ name, type: isFolder ? 'folder' : 'file', depth });
  }

  const root = [];
  const stack = [{ depth: -1, children: root }];

  for (const item of parsed) {
    while (stack.length > 1 && stack[stack.length - 1].depth >= item.depth) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    const node = {
      name: item.name,
      type: item.type,
      children: item.type === 'folder' ? [] : undefined,
      content: item.type === 'file' ? '' : undefined
    };
    parent.children.push(node);
    if (item.type === 'folder') {
      stack.push({ depth: item.depth, children: node.children });
    }
  }
  return root;
}

function parseJSONTree(text) {
  const obj = JSON.parse(text);
  return jsonToTree(obj);
}

function jsonToTree(obj) {
  const result = [];
  for (const key in obj) {
    const value = obj[key];
    if (typeof value === 'string') {
      result.push({ name: key, type: 'file', content: value });
    } else if (typeof value === 'object' && value !== null) {
      result.push({ name: key, type: 'folder', children: jsonToTree(value) });
    }
  }
  return result;
}

module.exports = { parseIndentedTree, parseJSONTree };