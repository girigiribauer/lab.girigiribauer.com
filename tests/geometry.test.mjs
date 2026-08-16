import {
  COLUMN,
  GRID,
  PATCH,
  ROW,
  STEP,
  cellCenter,
  gridDomain,
  periodVectors,
} from '../src/compose.mjs';
import { assert, report, t } from './harness.mjs';

const ORIGIN = cellCenter({ q: 0, r: 0 }).x;

const hitTest = (p, cols, rows, items) => {
  const mod = (a, b) => ((a % b) + b) % b;
  const q = Math.round((p.x - ORIGIN) / COLUMN);
  const r = Math.round((p.y - ORIGIN) / ROW - q / 2);
  const c = { x: ORIGIN + COLUMN * q, y: ORIGIN + ROW * (r + q / 2) };
  const half = PATCH / 2;
  let hit = items.find((it) => it.q === mod(q, cols) && it.r === mod(r, rows)) || null;
  if (hit && (Math.abs(p.x - c.x) > half || Math.abs(p.y - c.y) > half)) hit = null;
  return { hit, x: c.x, y: c.y };
};

t('cellCenter と hitTest の式が一致する（千鳥のずれを含む）', () => {
  for (let q = -3; q <= 3; q += 1) {
    for (let r = -3; r <= 3; r += 1) {
      const c = cellCenter({ q, r });
      const back = hitTest(c, 99, 99, []);
      assert(back.x === c.x && back.y === c.y, `q=${q} r=${r} で往復しない`);
    }
  }
});

t('当て紙の内側は当たり、外側は当たらない', () => {
  const items = [{ q: 2, r: 2, slug: 'a' }];
  const c = cellCenter({ q: 2, r: 2 });
  const edge = PATCH / 2;
  assert(hitTest(c, 9, 9, items).hit, '中心が当たらない');
  assert(hitTest({ x: c.x + edge - 1, y: c.y + edge - 1 }, 9, 9, items).hit, '隅の内側が当たらない');
  assert(!hitTest({ x: c.x + edge + 1, y: c.y }, 9, 9, items).hit, '右の外が当たる');
  assert(!hitTest({ x: c.x, y: c.y + edge + 1 }, 9, 9, items).hit, '下の外が当たる');
});

t('マスの間隔ぶん離れた位置は当たらない（上下3マスまで拾わない）', () => {
  const items = [{ q: 2, r: 2, slug: 'a' }];
  const c = cellCenter({ q: 2, r: 2 });
  for (const dy of [ROW / 2, ROW, -ROW / 2, -ROW]) {
    assert(!hitTest({ x: c.x, y: c.y + dy }, 9, 9, items).hit, `${dy} 離れた位置が当たる`);
  }
});

t('周期は方眼の刻みの整数倍（複製の継ぎ目で目がずれない）', () => {
  const { cols, rows } = gridDomain(6);
  const [t1, t2] = periodVectors(cols, rows);
  for (const v of [t1.x, t1.y, t2.x, t2.y]) {
    assert(Number.isInteger(v / STEP), `${v} が ${STEP} の倍数ではない`);
  }
});

t('周期をまたいだ複製でも同じアイテムに行き着く', () => {
  const { cols, rows } = gridDomain(6);
  const [t1, t2] = periodVectors(cols, rows);
  const items = [{ q: 2, r: 3, slug: 'a' }];
  const c = cellCenter({ q: 2, r: 3 });
  const at = (dx, dy) => hitTest({ x: c.x + dx, y: c.y + dy }, cols, rows, items).hit;
  assert(at(0, 0), '原本が当たらない');
  assert(at(t1.x, t1.y), '横の複製が当たらない');
  assert(at(0, t2.y), '縦の複製が当たらない');
  assert(at(-t1.x, -t1.y), '逆向きの複製が当たらない');
});

t('コンテンツは方眼の内側にちょうど収まる', () => {
  assert(PATCH === GRID.cell * 6 + GRID.rule * 5, 'マス6つと罫線5本になっていない');
  assert(COLUMN - PATCH === GRID.cell + GRID.rule * 2, '横の空きが1マスと両側の罫線ではない');
  assert(ROW / 2 - PATCH === GRID.rule, '斜め隣との空きが罫線1本ではない');
});

t('同じ距離なら下のマスを先に取る', () => {
  const { cells } = gridDomain(6);
  const placed = cells.filter((c) => c.at !== null).sort((a, b) => a.at - b.at);
  const home = cellCenter(placed[0]);
  const last = cellCenter(placed[placed.length - 1]);
  assert(last.y > home.y, '最後のアイテムが中央より上にある');
  assert(last.x === home.x, '最後のアイテムが真下にいない');
});

report();
