const AdmZip = require('adm-zip');

function generateZipBuffer(tree) {
  const zip = new AdmZip();
  addTreeToZip(zip, tree, '');
  return zip.toBuffer();
}

function addTreeToZip(zip, nodes, currentPath) {
  for (const node of nodes) {
    const fullPath = currentPath ? `${currentPath}/${node.name}` : node.name;
    if (node.type === 'folder') {
      zip.addFile(fullPath + '/', Buffer.alloc(0));
      if (node.children) addTreeToZip(zip, node.children, fullPath);
    } else {
      zip.addFile(fullPath, Buffer.from(node.content || '', 'utf8'));
    }
  }
}

module.exports = { generateZipBuffer, addTreeToZip };
