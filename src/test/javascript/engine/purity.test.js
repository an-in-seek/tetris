// 엔진 순수성 정적 검사 (PRD §1.3, §11.2): engine/ 안에서 금지 API를 쓰지 않는지 확인한다.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const engineDir = new URL('../../../main/resources/static/js/engine/', import.meta.url);

const FORBIDDEN = [
  /\bwindow\b/,
  /\bdocument\b/,
  /\bglobalThis\b/,
  /\bself\b/,
  /\brequestAnimationFrame\b/,
  /\bperformance\b/,
  /\bDate\b/,
  /\bMath\.random\b/,
  /\bcrypto\b/,
  /\bsetTimeout\b/,
  /\bsetInterval\b/,
  /\blocalStorage\b/,
  /\bfetch\b/,
];

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('엔진 순수성', () => {
  const files = readdirSync(engineDir).filter((name) => name.endsWith('.js'));

  it('engine/ 모듈이 있다', () => {
    assert.ok(files.length >= 6);
  });

  for (const file of files) {
    it(`${file}: 금지 API를 쓰지 않고 engine/ 밖을 import하지 않는다`, () => {
      const source = stripComments(readFileSync(new URL(file, engineDir), 'utf8'));
      for (const pattern of FORBIDDEN) {
        assert.doesNotMatch(source, pattern, `${file}에서 ${pattern} 사용`);
      }
      for (const match of source.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
        assert.match(match[1], /^\.\/[\w-]+\.js$/, `${file}의 import ${match[1]}`);
      }
    });
  }
});
