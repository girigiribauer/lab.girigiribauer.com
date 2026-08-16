
import { parseXml } from '@rgrove/parse-xml';

const MAX_DEPTH = 8;

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function serialize(node) {
  switch (node.type) {
    case 'document':
      return node.children.map(serialize).join('');
    case 'text':
      return escText(node.text);
    case 'cdata':
      return `<![CDATA[${node.text}]]>`;
    case 'comment':
      return `<!--${node.content}-->`;
    case 'element': {
      const attrs = Object.entries(node.attributes)
        .map(([k, v]) => ` ${k}="${escAttr(v)}"`)
        .join('');
      if (!node.children.length) return `<${node.name}${attrs}/>`;
      return `<${node.name}${attrs}>${node.children.map(serialize).join('')}</${node.name}>`;
    }
    default:
      return '';
  }
}

function walk(node, visit) {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

function elements(root) {
  const out = [];
  walk(root, (n) => {
    if (n.type === 'element') out.push(n);
  });
  return out;
}

function clone(node) {
  if (node.type === 'element') {
    const copy = {
      type: 'element',
      name: node.name,
      attributes: { ...node.attributes },
      children: node.children.map(clone),
    };
    for (const c of copy.children) c.parent = copy;
    return copy;
  }
  return { ...node };
}

const REF_ATTRS = ['href', 'xlink:href', 'clip-path', 'mask', 'fill', 'stroke', 'filter', 'marker-start', 'marker-mid', 'marker-end'];

function renameIds(root, suffix) {
  const map = new Map();
  for (const el of elements(root)) {
    const id = el.attributes.id;
    if (id) {
      const next = `${id}-${suffix}`;
      map.set(id, next);
      el.attributes.id = next;
    }
  }
  if (!map.size) return;

  for (const el of elements(root)) {
    for (const attr of REF_ATTRS) {
      const v = el.attributes[attr];
      if (!v) continue;
      el.attributes[attr] = v.replace(/#([A-Za-z_][\w.:-]*)/g, (m, id) =>
        map.has(id) ? `#${map.get(id)}` : m,
      );
    }
    if (el.attributes.style) {
      el.attributes.style = el.attributes.style.replace(/#([A-Za-z_][\w.:-]*)/g, (m, id) =>
        map.has(id) ? `#${map.get(id)}` : m,
      );
    }
  }
  walk(root, (n) => {
    if (n.type === 'text' || n.type === 'cdata') {
      n.text = n.text.replace(/#([A-Za-z_][\w.:-]*)/g, (m, id) =>
        map.has(id) ? `#${map.get(id)}` : m,
      );
    }
  });
}

function hrefOf(el) {
  return el.attributes.href ?? el.attributes['xlink:href'] ?? '';
}

function expand(useEl, byId, counter, label) {
  const href = hrefOf(useEl);
  if (!href.startsWith('#')) {
    throw new Error(
      `${label}: <use href="${href}"> は外部参照です。展開できないので、書き出し時に埋め込んでください`,
    );
  }

  const target = byId.get(href.slice(1));
  if (!target) throw new Error(`${label}: <use href="${href}"> の参照先が見つかりません`);

  for (let p = useEl; p; p = p.parent) {
    if (p === target) throw new Error(`${label}: <use href="${href}"> が自分自身を含んでいます`);
  }

  const copy = clone(target);
  renameIds(copy, `u${counter}`);

  const { x, y, width, height, transform } = useEl.attributes;
  const shifts = [];
  if (transform) shifts.push(transform);
  if ((x && x !== '0') || (y && y !== '0')) shifts.push(`translate(${x || 0} ${y || 0})`);

  if (copy.name === 'symbol' || copy.name === 'svg') {
    copy.name = 'svg';
    if (width) copy.attributes.width = width;
    if (height) copy.attributes.height = height;
    if (x) copy.attributes.x = x;
    if (y) copy.attributes.y = y;
    delete copy.attributes.id;
    if (transform) {
      const g = { type: 'element', name: 'g', attributes: { transform }, children: [copy] };
      copy.parent = g;
      return g;
    }
    return copy;
  }

  delete copy.attributes.id;
  if (!shifts.length) return copy;

  const g = { type: 'element', name: 'g', attributes: { transform: shifts.join(' ') }, children: [copy] };
  copy.parent = g;
  return g;
}

export function inlineUses(source, label = 'svg') {
  if (!/<use\b/.test(source)) return source;

  const doc = parseXml(source, { includeOffsets: false });
  let counter = 0;

  for (let round = 0; round < MAX_DEPTH; round += 1) {
    const all = elements(doc);
    const uses = all.filter((el) => el.name === 'use');
    if (!uses.length) {
      return serialize(doc);
    }

    const byId = new Map();
    for (const el of all) if (el.attributes.id) byId.set(el.attributes.id, el);

    for (const useEl of uses) {
      counter += 1;
      const replacement = expand(useEl, byId, counter, label);
      const siblings = useEl.parent.children;
      const at = siblings.indexOf(useEl);
      replacement.parent = useEl.parent;
      siblings.splice(at, 1, replacement);
    }
  }

  throw new Error(`${label}: <use> の入れ子が深すぎます（${MAX_DEPTH} 段で打ち切り）`);
}
