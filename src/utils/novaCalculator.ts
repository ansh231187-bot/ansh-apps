/**
 * Safe, zero-eval local mathematical expression parser for NOVA.
 * Supports +, -, *, /, ^, %, parentheses, unary signs, decimals,
 * and common natural-language arithmetic phrasing.
 */

export type NovaMathResult =
  | {matched: false}
  | {matched: true; ok: true; expression: string; value: number; formatted: string}
  | {matched: true; ok: false; expression: string; error: string};

type Token =
  | {type: 'num'; value: number}
  | {type: 'op'; value: '+' | '-' | '*' | '/' | '^'}
  | {type: 'pct'}
  | {type: 'lparen'}
  | {type: 'rparen'};

const MAX_EXPRESSION_LEN = 120;
const MAX_TOKENS = 64;

function tokenize(expr: string): {tokens: Token[]; error?: string} {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let raw = '';
      let dots = 0;
      while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        if (expr[i] === '.') dots += 1;
        if (dots > 1) return {tokens: [], error: 'Invalid decimal number format.'};
        raw += expr[i];
        i += 1;
      }
      if (raw === '.') return {tokens: [], error: 'Invalid decimal point.'};
      const value = Number(raw);
      if (!Number.isFinite(value)) return {tokens: [], error: 'Number is out of supported range.'};
      tokens.push({type: 'num', value});
      if (tokens.length > MAX_TOKENS) return {tokens: [], error: 'Expression is too long.'};
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({type: 'op', value: ch});
      i += 1;
      continue;
    }
    if (ch === '%') {
      tokens.push({type: 'pct'});
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({type: 'lparen'});
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({type: 'rparen'});
      i += 1;
      continue;
    }
    return {tokens: [], error: `Unsupported symbol "${ch}".`};
  }
  return {tokens};
}

class Parser {
  private pos = 0;
  private divByZero = false;
  private error: string | null = null;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token | undefined {
    const t = this.tokens[this.pos];
    this.pos += 1;
    return t;
  }

  parse(): {ok: true; value: number} | {ok: false; error: string} {
    if (this.tokens.length === 0) {
      return {ok: false, error: 'Empty mathematical expression.'};
    }
    const value = this.parseExpression();
    if (this.error) return {ok: false, error: this.error};
    if (this.divByZero) {
      return {
        ok: false,
        error: 'Cannot divide by zero. Division by zero is mathematically undefined.',
      };
    }
    if (this.pos < this.tokens.length) {
      return {ok: false, error: 'Unexpected token in mathematical expression.'};
    }
    if (!Number.isFinite(value)) {
      return {ok: false, error: 'The result is not a finite number.'};
    }
    return {ok: true, value};
  }

  private parseExpression(): number {
    let left = this.parseTerm();
    while (!this.error && !this.divByZero) {
      const tok = this.peek();
      if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        this.consume();
        const rightTokStart = this.pos;
        const right = this.parseTerm();
        // Handle idiomatic "base + 10%" / "base - 10%"
        const isTrailingPct =
          this.tokens[this.pos - 1]?.type === 'pct' &&
          this.tokens[rightTokStart]?.type === 'num' &&
          this.pos - rightTokStart === 2;
        const adjustedRight = isTrailingPct ? left * right : right;
        left = tok.value === '+' ? left + adjustedRight : left - adjustedRight;
      } else {
        break;
      }
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parsePower();
    while (!this.error && !this.divByZero) {
      const tok = this.peek();
      if (tok && tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        this.consume();
        const right = this.parsePower();
        if (tok.value === '/') {
          if (right === 0) {
            this.divByZero = true;
            return 0;
          }
          left = left / right;
        } else {
          left = left * right;
        }
      } else if (tok && tok.type === 'lparen') {
        // Implicit multiplication: 2(3+4)
        left = left * this.parsePower();
      } else {
        break;
      }
    }
    return left;
  }

  private parsePower(): number {
    const base = this.parseUnary();
    const tok = this.peek();
    if (tok && tok.type === 'op' && tok.value === '^') {
      this.consume();
      const exp = this.parsePower();
      if (Math.abs(exp) > 1000) {
        this.error = 'Exponent is too large to compute safely.';
        return 0;
      }
      return Math.pow(base, exp);
    }
    return base;
  }

  private parseUnary(): number {
    const tok = this.peek();
    if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.consume();
      const val = this.parseUnary();
      return tok.value === '-' ? -val : val;
    }
    return this.parsePostfix();
  }

  private parsePostfix(): number {
    let val = this.parsePrimary();
    while (this.peek()?.type === 'pct') {
      this.consume();
      val = val / 100;
    }
    return val;
  }

  private parsePrimary(): number {
    const tok = this.consume();
    if (!tok) {
      this.error = 'Incomplete mathematical expression.';
      return 0;
    }
    if (tok.type === 'num') return tok.value;
    if (tok.type === 'lparen') {
      const val = this.parseExpression();
      const close = this.consume();
      if (!close || close.type !== 'rparen') {
        this.error = 'Missing closing parenthesis ")".';
        return 0;
      }
      return val;
    }
    this.error = 'Invalid mathematical expression.';
    return 0;
  }
}

function formatNumber(n: number): string {
  if (Object.is(n, -0)) return '0';
  const cleaned = Number(n.toPrecision(12));
  if (Number.isInteger(cleaned) && Math.abs(cleaned) < 1e15) {
    return cleaned.toString();
  }
  return cleaned.toString();
}

function normalizeNaturalMath(raw: string): string | null {
  let s = raw.trim().toLowerCase();

  // Strip common question prefixes & trailing punctuation
  s = s
    .replace(/^(?:hey\s+)?nova[,:\s]+/i, '')
    .replace(/^(?:please\s+)?(?:what\s+is|what's|whats|calculate|compute|solve|evaluate|find(?:\s+the\s+value\s+of)?|tell\s+me)\s+/i, '')
    .replace(/[?!.]+$/g, '')
    .replace(/,/g, '')
    .trim();

  if (!s || s.length > MAX_EXPRESSION_LEN) return null;

  // Handle "divide X by Y"
  const divByMatch = s.match(/^divide\s+(-?\d+(?:\.\d+)?)\s+by\s+(-?\d+(?:\.\d+)?)$/);
  if (divByMatch) {
    return `${divByMatch[1]} / ${divByMatch[2]}`;
  }

  // Handle "multiply X by Y"
  const mulByMatch = s.match(/^multiply\s+(-?\d+(?:\.\d+)?)\s+(?:by|and)\s+(-?\d+(?:\.\d+)?)$/);
  if (mulByMatch) {
    return `${mulByMatch[1]} * ${mulByMatch[2]}`;
  }

  // Handle "X percent of Y" / "X% of Y"
  s = s.replace(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+/g, '($1/100)*');
  s = s.replace(/\bpercent\b/g, '%');

  // Replace unicode & English operators
  s = s
    .replace(/[×✕⋅]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/\bmultiplied\s+by\b/g, '*')
    .replace(/\bdivided\s+by\b/g, '/')
    .replace(/\btimes\b/g, '*')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\bover\b/g, '/')
    .replace(/\bto\s+the\s+power\s+of\b/g, '^')
    .replace(/\bpower\b/g, '^')
    .replace(/(\d)\s+x\s+(\d)/g, '$1 * $2')
    .replace(/(\d)x(\d)/g, '$1 * $2')
    .trim();

  // Reject anything containing non-math letters
  if (/[a-z]/i.test(s)) return null;
  if (!/\d/.test(s)) return null;

  // Must contain an operator or % or parens to be treated as arithmetic
  if (!/[+\-*/^%()]/.test(s)) return null;

  return s;
}

export function evaluateNovaMath(rawInput: string): NovaMathResult {
  const q = rawInput.trim().toLowerCase();

  // Conceptual division-by-zero questions
  if (
    /\bdivid(?:e|ing|ed)?\s+(?:anything|a\s+number|numbers|something|\d+)?\s*by\s+(?:zero|0)\b/.test(q) ||
    /\bdivision\s+by\s+(?:zero|0)\b/.test(q)
  ) {
    return {
      matched: true,
      ok: false,
      expression: rawInput.trim(),
      error: 'Cannot divide by zero. Division by zero is mathematically undefined because no finite number multiplied by 0 gives a non-zero result.',
    };
  }

  const expr = normalizeNaturalMath(rawInput);
  if (!expr) return {matched: false};

  const {tokens, error: tokError} = tokenize(expr);
  if (tokError) {
    return {matched: true, ok: false, expression: expr, error: tokError};
  }

  const parsed = new Parser(tokens).parse();
  if (!parsed.ok) {
    return {matched: true, ok: false, expression: expr, error: parsed.error};
  }

  return {
    matched: true,
    ok: true,
    expression: expr,
    value: parsed.value,
    formatted: formatNumber(parsed.value),
  };
}
