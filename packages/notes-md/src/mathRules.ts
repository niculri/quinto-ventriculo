// The Markdown of formulas: `$…$` in a line and `$$…$$` on its own lines. Every `$` that is neither is an error,
// and so is a formula KaTeX cannot draw; a literal one is `\$`.
import type { Env, MarkdownIt, StateBlock, StateInline } from 'markdown-it';
import { decimalCommas, drawMath, mathText } from '@qv/math';
import { escapeAttribute } from './text';

/** What the rules report to: the note's errors, which stop its publication, and its warnings. */
export interface MathReports extends Env {
  errors: string[];
  warnings: string[];
}

const DOLLAR = 0x24;
/** Its opening `$` has no space after it; its closing one, no space before nor digit after. */
const INLINE = /\$(?![\s$])((?:\\[\s\S]|[^\\$])*?(?:\\[\s\S]|[^\\$\s]))\$(?!\d)/y;

/** Whether it can be drawn; one that cannot stays in the note as code, so that nothing reads it as a formula. */
function check(tex: string, block: boolean, env: Env): boolean {
  const reports = env as MathReports;
  try {
    if (!tex) throw new Error('está vacía');
    // The index and the search read it too.
    mathText(tex);
    const html = drawMath(tex, block);
    if (tex.includes('\\begin{aligned}') && !html.includes('"math-step"')) {
      reports.warnings.push(`Desarrollo que no se pudo separar en pasos: «${tex}»`);
    }
    return true;
  } catch (e) {
    reports.errors.push(`Fórmula que no se puede dibujar: «${tex}» (${(e as Error).message})`);
    return false;
  }
}

function inlineMath(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== DOLLAR) return false;
  INLINE.lastIndex = state.pos;
  const found = INLINE.exec(state.src);
  if (!found) {
    if (!silent) {
      const near = state.src.slice(state.pos, state.pos + 60);
      (state.env as MathReports).errors.push(
        `Un «$» que no abre ni cierra una fórmula (un peso se escribe «\\$»): «${near}»`,
      );
    }
    return false;
  }
  if (!silent) {
    const tex = decimalCommas(found[1]!);
    const token = state.push(check(tex, false, state.env) ? 'math_inline' : 'code_inline', '', 0);
    token.content = tex;
  }
  state.pos = INLINE.lastIndex;
  return true;
}

function blockMath(state: StateBlock, startLine: number, endLine: number, silent: boolean) {
  const line = (n: number) => state.getLines(n, n + 1, state.blkIndent, false).trim();
  if (state.sCount[startLine]! - state.blkIndent >= 4 || !line(startLine).startsWith('$$')) {
    return false;
  }
  let last = startLine;
  let text = line(startLine).slice(2);
  // It ends with its list item or its callout, as a paragraph does.
  const goesOn = (n: number) => n < endLine && !!line(n) && state.sCount[n]! >= state.blkIndent;
  while (!text.endsWith('$$') && goesOn(last + 1)) {
    last++;
    text += `\n${line(last)}`;
  }
  if (!text.endsWith('$$')) return false;
  if (silent) return true;
  const tex = decimalCommas(text.slice(0, -2).trim());
  const token = state.push(check(tex, true, state.env) ? 'math_block' : 'code_block', '', 0);
  token.block = true;
  token.map = [startLine, last + 1];
  token.content = tex;
  state.line = last + 1;
  return true;
}

export function mathRules(md: MarkdownIt): void {
  md.inline.ruler.before('escape', 'math_inline', inlineMath);
  md.block.ruler.before('fence', 'math_block', blockMath, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
  // Raw HTML skips the rules: a formula in it would be published as it is written, or drawn without being checked.
  md.core.ruler.push('math_in_html', (state) => {
    for (const token of state.tokens.flatMap((t) => [t, ...(t.children ?? [])])) {
      const html = token.type === 'html_block' || token.type === 'html_inline';
      if (!html) continue;
      const visible = token.content.replace(/<!--[\s\S]*?-->/g, '');
      if (!/\$|\bmath-/.test(visible)) continue;
      (state.env as MathReports).errors.push(
        `Fórmula o «$» dentro de HTML, que no se lee: «${token.content.trim().slice(0, 140)}»`,
      );
      token.content = '';
    }
  });
  md.renderer.rules.math_inline = (tokens, i) =>
    `<span class="math-inline">${escapeAttribute(tokens[i]!.content)}</span>`;
  md.renderer.rules.math_block = (tokens, i) =>
    `<div class="math-block">${escapeAttribute(tokens[i]!.content)}</div>\n`;
}
