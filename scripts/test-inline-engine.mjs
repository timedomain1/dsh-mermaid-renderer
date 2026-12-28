/**
 * Prove the inline engine in the built bundle actually initializes.
 *
 * Extract and invoke the generated INLINE_ENGINE function with browser stubs.
 * Keeping the function boundary matches how the client boots the offline engine.
 *
 * Usage: node scripts/test-inline-engine.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLIENT = join(HERE, '..', 'lib', 'client.js');
const source = readFileSync(CLIENT, 'utf8');

const REGION = '//#region INLINE_ENGINE';
const OPENER = 'function INLINE_ENGINE() {';
const END = '//#endregion INLINE_ENGINE';

const regionAt = source.indexOf(REGION);
const openAt = regionAt < 0 ? -1 : source.indexOf(OPENER, regionAt);
const endAt = openAt < 0 ? -1 : source.indexOf(END, openAt);
if (endAt < 0) {
  console.error('缺少完整的 INLINE_ENGINE 区块');
  process.exit(1);
}

const inlineFunction = source.slice(openAt, endAt).trimEnd();
console.log(`内联引擎函数长度 : ${(Buffer.byteLength(inlineFunction) / 1048576).toFixed(2)} MB`);

// ---- minimal browser sandbox; window IS globalThis ----
// Some globals (navigator, location) are getter-only accessors in modern Node,
// so define them through defineProperty instead of plain assignment.
function define(name, value) {
  try {
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true, enumerable: true });
  } catch (error) {
    console.warn(`  (跳过 ${name}: ${error.message})`);
  }
}

const g = globalThis;
const fakeElement = () => ({
  style: {}, attributes: {},
  setAttribute() {}, getAttribute: () => null,
  appendChild() {}, removeChild() {}, insertBefore() {},
  addEventListener() {}, removeEventListener() {},
  querySelector: () => null, querySelectorAll: () => [],
  children: [], classList: { add() {}, remove() {}, contains: () => false },
});
define('window', g);
define('self', g);
define('document', {
  head: fakeElement(), body: fakeElement(), documentElement: fakeElement(),
  createElement: fakeElement, createElementNS: fakeElement,
  querySelector: () => null, querySelectorAll: () => [],
  getElementById: () => null,
  addEventListener() {}, removeEventListener() {},
  readyState: 'complete', currentScript: null,
});
define('navigator', { userAgent: 'node', language: 'zh-CN', languages: ['zh-CN'] });
define('location', { href: 'http://localhost/', protocol: 'http:' });
define('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
define('requestAnimationFrame', (fn) => setTimeout(fn, 0));
define('cancelAnimationFrame', (id) => clearTimeout(id));
define('getComputedStyle', () => ({ getPropertyValue: () => '' }));
define('addEventListener', () => {});
define('removeEventListener', () => {});
define('dispatchEvent', () => true);
define('HTMLIFrameElement', function HTMLIFrameElement() {});
define('DOMParser', class DOMParser {
  parseFromString() {
    return { documentElement: fakeElement(), querySelector: () => null, querySelectorAll: () => [] };
  }
});

console.log('\n执行引擎…');
try {
  const vm = await import('node:vm');
  const engine = vm.runInThisContext(`(${inlineFunction})()`, { filename: 'inline-mermaid-engine.js' });
  if (typeof engine?.initialize !== 'function' || typeof engine.render !== 'function') {
    console.error('❌ INLINE_ENGINE() 未返回可用的 Mermaid 引擎');
    process.exit(1);
  }
  engine.initialize({ startOnLoad: false, securityLevel: 'strict' });
  console.log('✅ INLINE_ENGINE() 返回 Mermaid，engine.initialize() 调用成功');
} catch (error) {
  console.error(`❌ 引擎执行抛错: ${error.message}`);
  const frame = String(error.stack ?? '').split('\n')[1] ?? '';
  console.error(`   ${frame.trim()}`);
  process.exit(1);
}
