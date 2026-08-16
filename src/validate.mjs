import { parseXml } from '@rgrove/parse-xml';

const SYMBOLS = /[0-9.,\-+()[\]{}<>=×÷%:;/\\|@#*~^_\s]/g;
const UNITS = /^(?:ms|s|px|deg|fps)*$/;

class ValidationError extends Error {}

function walk(node, visit) {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

function textOf(element) {
  let out = '';
  walk(element, (node) => {
    if (node.type === 'text' || node.type === 'cdata') out += node.text;
  });
  return out;
}

function checkWellFormed(source, label) {
  try {
    return parseXml(source);
  } catch (error) {
    throw new ValidationError(`${label}: XML として不正です — ${error.message}`);
  }
}

function checkNoExternalImages(doc, label) {
  walk(doc, (node) => {
    if (node.type !== 'element' || node.name !== 'image') return;
    const href = node.attributes.href ?? node.attributes['xlink:href'] ?? '';
    if (href.startsWith('data:')) return;
    throw new ValidationError(
      `${label}: <image href="${href}"> で外部参照しています。` +
        'WebKit で内側のアニメーションが停止するため、ビルド時にインライン展開してください',
    );
  });
}

function checkCanvasIsTextFree(doc, label) {
  walk(doc, (node) => {
    if (node.type !== 'element' || node.name !== 'text') return;
    const raw = textOf(node);
    const residue = raw.replace(SYMBOLS, '');
    if (!UNITS.test(residue)) {
      throw new ValidationError(
        `${label}: キャンバス上に文章が出ています — <text>${raw.trim()}</text>。` +
          '散文は <title> / <desc> へ逃がしてください',
      );
    }
  });
}

function checkUniqueIds(doc, label) {
  const seen = new Set();
  walk(doc, (node) => {
    if (node.type !== 'element') return;
    const id = node.attributes.id;
    if (id === undefined) return;
    if (seen.has(id)) {
      throw new ValidationError(
        `${label}: id="${id}" が重複しています。配置ごとに prefixIds を通してください`,
      );
    }
    seen.add(id);
  });
}

function checkHasLabels(doc, label) {
  const root = doc.children.find((node) => node.type === 'element' && node.name === 'svg');
  if (!root) throw new ValidationError(`${label}: ルート要素が <svg> ではありません`);
  const named = (root.children ?? []).some(
    (node) => node.type === 'element' && node.name === 'title',
  );
  if (!named) throw new ValidationError(`${label}: ルート <svg> 直下に <title> がありません`);
}

export function validate(source, label) {
  const doc = checkWellFormed(source, label);
  checkNoExternalImages(doc, label);
  checkUniqueIds(doc, label);
  checkCanvasIsTextFree(doc, label);
  checkHasLabels(doc, label);
}

export { ValidationError };
