export function stateCss(cell, fadeMs, paperDim) {
  if (!cell) {
    return (
      '.paper{opacity:1}\n' +
      '.cell .art{opacity:1}\n' +
      '.back{opacity:0;pointer-events:none}\n' +
      '.stage-item{display:none}'
    );
  }

  return (
    '.paper{opacity:' + paperDim + '}\n' +
    '.cell{pointer-events:none}\n' +
    '.cell .art{opacity:0}\n' +
    '.cell .patch{opacity:0}\n' +
    '.c-' + cell.key + ' .art{opacity:1}\n' +
    '.c-' + cell.key + ' .patch{opacity:1}\n' +
    '.c-' + cell.key + ' .still{display:none}\n' +
    '.stage-item.c-' + cell.key + '{display:inline}\n' +
    '.back{opacity:1;pointer-events:auto;transition-delay:' + fadeMs + 'ms}'
  );
}
