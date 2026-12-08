// Stellt internen Links und Bildern in Markdown-Texten ("/dokumente/x.pdf") den Basispfad voran.
export default function rehypeBase({ base = '' } = {}) {
  const prefix = base.replace(/\/$/, '');
  return (tree) => {
    if (!prefix) return;
    const visit = (node) => {
      if (node.type === 'element') {
        for (const attr of ['href', 'src']) {
          const v = node.properties?.[attr];
          if (typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && !v.startsWith(prefix + '/')) {
            node.properties[attr] = prefix + v;
          }
        }
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}
