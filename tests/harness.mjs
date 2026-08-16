let ok = 0;
let ng = 0;

export const t = (name, fn) => {
  try {
    fn();
    console.log('  OK  ' + name);
    ok += 1;
  } catch (e) {
    console.log('  NG  ' + name + '  → ' + e.message);
    ng += 1;
  }
};

export const assert = (c, m) => {
  if (!c) throw new Error(m);
};

export const report = () => {
  console.log(`\n${ok} 件成功 / ${ng} 件失敗`);
  if (ng) process.exitCode = 1;
};
