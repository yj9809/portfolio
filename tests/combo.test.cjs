'use strict';

// Run from the repository root: node tests/combo.test.cjs
// Exercise the page's controller and its section renderer calls, without loading game footage.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const html = readFileSync('bladez/index.html', 'utf8');
const start = html.indexOf('const comboNodes =');
const end = html.indexOf('function makeMotionRenderer(', start);
assert.ok(start >= 0 && end > start, 'Combo controller missing from BladeZ');
const controller = html.slice(start, end) + '\nmountCombo(render);';
const light = 'attack-light', heavy = 'attack-heavy', demo = 'combo-example';
const route = ['L_1', 'LL_2', 'LLR_3'];

function lab() {
  const elements = new Map(), frames = new Map(), shown = [];
  let now = 0, nextFrame = 0;
  function element() {
    const listeners = {};
    return {
      textContent: '', dataset: {}, style: { setProperty() {} },
      addEventListener(type, handler) { listeners[type] = handler; },
      fire(type, extra = {}) { listeners[type]({ target: this, preventDefault() {}, ...extra }); },
      getBoundingClientRect: () => ({ top: 100, bottom: 300, width: 400, height: 200 }),
    };
  }
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) elements.set(id, element());
  const get = id => elements.get(id);
  const document = { ...element(), getElementById: get, documentElement: { clientHeight: 800 } };
  runInNewContext(controller, {
    document, window: { ...element(), innerHeight: 800 }, performance: { now: () => now },
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
    render(section) { if (section !== 'idle' && shown.at(-1) !== section) shown.push(section); }
  });
  return {
    document, shown,
    assist(checked) {
      get('combo-assist').checked = checked;
      get('combo-assist').fire('change');
    },
    pending: () => frames.size,
    read: id => get(id).textContent,
    click(id, ms = now) {
      assert.ok(ms >= now);
      now = ms;
      get(id).fire('click');
    },
    frame(ms) {
      assert.ok(ms >= now);
      now = ms;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(fn => fn(now));
    },
    done(expected) {
      assert.equal(frames.size, 0, 'Playback did not stop');
      assert.equal(get('combo-sections').textContent, expected.join(' → '));
      assert.equal(get('combo-history').textContent, expected.map(s => s.includes('R') ? '강' : '약').join(' → '));
    }
  };
}

test('자동 시연은 두 번째 약공격을 재생하고 강공격으로 연결한다', () => {
  const c = lab();
  c.click(demo);
  for (let ms = 0; ms <= 6000; ms += 100) c.frame(ms);
  c.done(route);
  assert.deepEqual(c.shown, route);
});

test('프레임이 두 번의 분기 시점을 한꺼번에 지나도 단계가 누락되지 않는다', () => {
  const c = lab();
  c.click(demo);
  c.frame(8000);
  c.done(route);
});

// Relative montage seconds from AM_Attack, converted at the manual lab speed.
function manual(presses) {
  const c = lab();
  c.click(light);
  for (const [seconds, input] of presses) {
    c.frame(seconds * 1600);
    c.click(input);
  }
  c.frame(22000);
  return c;
}

test('같은 창의 마지막 입력만 소비하며, 첫 타에서 강공격으로 건너뛰지 않는다', () => {
  manual([[.7, light], [.9, heavy]]).done(['L_1']);
  manual([[.7, light], [2.2, light], [2.4, heavy]]).done(route);
});

test('약약강 직접 입력은 두 번의 콤보 체크에서 한 섹션씩 전환한다', () => {
  const c = lab();
  c.click(light);
  c.frame(1200); c.click(light);
  c.frame(2406); assert.equal(c.read('combo-sections'), 'L_1');
  c.frame(2407); assert.equal(c.read('combo-sections'), 'L_1 → LL_2');
  c.frame(3600); c.click(heavy);
  c.frame(4449); assert.equal(c.read('combo-sections'), 'L_1 → LL_2');
  c.frame(4450); assert.equal(c.read('combo-sections'), 'L_1 → LL_2 → LLR_3');
  c.frame(8000); c.done(route);
  assert.deepEqual(c.shown, route);
});

test('창 밖 입력은 무시하고 이전 예약을 보존한다', () => {
  manual([[.49, light], [1.01, light]]).done(['L_1']);
  manual([[.51, light], [1.01, heavy], [2.06, heavy], [2.58, heavy]]).done(route.slice(0, 2));
  manual([[1.00, light], [2.08, heavy], [2.58, light]]).done(route);
});

test('나머지 약공격과 두 강공격 분기도 각 섹션에서 연결한다', () => {
  const three = [[.8, light], [2.3, light]];
  manual([...three, [4, heavy]]).done(['L_1', 'LL_2', 'LLL_3', 'LLLR_4']);
  manual([...three, [4, light], [5.7, heavy]]).done(['L_1', 'LL_2', 'LLL_3', 'LLLL_4', 'LLLLR_5']);
  manual([[.8, light], [2.3, heavy], [3.5, light]]).done([...route, 'L_1']);
});

test('입력 대기는 첫 두 공격에서만 멈추고 강공격은 스스로 끝난다', () => {
  const c = lab();
  c.assist(true); c.click(light); c.frame(5000);
  assert.equal(c.pending(), 0);
  c.click(light, 9000); c.frame(14000);
  assert.equal(c.read('combo-sections'), 'L_1 → LL_2');
  assert.equal(c.pending(), 0);
  c.click(heavy, 20000); c.frame(26000); c.done(route);
});

test('연결할 수 없는 강공격을 소비한 뒤 이미 지난 입력 구간으로 돌아가지 않는다', () => {
  const c = lab();
  c.assist(true); c.click(light); c.frame(1400); c.click(heavy);
  for (let ms = 1500; ms <= 4000; ms += 100) c.frame(ms);
  c.done(['L_1']);
  assert.equal(c.read('combo-window'), '입력 대기');
});

test('입력 대기 직전의 클릭과 초기화가 중복 프레임을 남기지 않는다', () => {
  const c = lab();
  c.assist(true); c.click(light);
  c.click(light, 1210); // Input arrives between animation frames.
  assert.equal(c.pending(), 1);
  c.click('combo-reset');
  assert.equal(c.pending(), 0);
  assert.equal(c.read('combo-sections'), '—');
  c.assist(false); c.click(demo); c.frame(8000); c.done(route);
});

test('시연 중지 후 처음부터 재생하고 새 세션은 강공격으로 시작하지 않는다', () => {
  const c = lab();
  c.click(demo); c.frame(1900); c.click(demo);
  c.frame(7000);
  assert.deepEqual(c.shown, ['L_1', 'LL_2']);
  c.click(demo); c.frame(14000); c.done(route);
  const next = lab();
  next.click(heavy); next.frame(2000);
  assert.deepEqual(next.shown, []);
});

test('J와 K를 길게 누르면 자동 반복 입력을 무시한다', () => {
  const c = lab();
  const key = (code, repeat = false) => c.document.fire('keydown', { code, repeat });
  key('KeyJ'); c.frame(1100); key('KeyJ'); key('KeyK', true);
  c.frame(3650); key('KeyK'); key('KeyJ', true);
  c.frame(10000); c.done(route);
});

test('세 섹션은 각자 다른 판정 구간과 배트 좌표를 사용한다', () => {
  const data = html.slice(html.indexOf('const batTraceSamples='), html.indexOf('mountCombo(makeMotionRenderer('));
  const traces = runInNewContext(data + '\ncomboTraces;');
  const nodes = runInNewContext(html.slice(start, end) + '\ncomboNodes;');
  assert.deepEqual(route.map(key => traces[key][0].length), [9, 7, 8]);
  assert.deepEqual(route.map(key => traces[key][0][0][0]), [0.717849, 2.315354, 9.278403]);
  assert.equal(Object.keys(nodes).length, 7);
  for (const [key, node] of Object.entries(nodes)) {
    assert.ok(node.open < node.close && node.close < node.check && node.check < node.length);
    let previous = node.start;
    for (const poses of traces[key]) {
      for (const row of poses) {
        assert.ok(row.length === 7 && row.every(Number.isFinite));
        assert.ok(row[0] > previous && row[0] < node.start + node.length, key);
        previous = row[0];
      }
    }
  }
});

test('같은 약약강 입력도 1타 내 교체, 마감 뒤 입력, 2타 예약을 구별한다', () => {
  const replaced = manual([[.7, light],[.9, heavy]]);
  const late = manual([[.7, light],[1.15, heavy]]);
  const linked = manual([[.7, light],[2.35, heavy]]);
  for (const c of [replaced, late, linked]) assert.equal(c.read('combo-inputs'), '약 → 약 → 강');
  replaced.done(route.slice(0, 1));
  late.done(route.slice(0, 2));
  linked.done(route);
  assert.match(replaced.read('combo-note'), /1타.*약공격 예약을 강공격으로/);
  assert.match(late.read('combo-note'), /1타.*강공격을 마감 뒤.*약공격 예약을 유지/);
  assert.equal(linked.read('combo-note'), '');
  late.click('combo-reset');
  assert.equal(late.read('combo-note'), '');
});

test('시연 도중의 수동 입력은 자동 예약에 섞이지 않는다', () => {
  const c = lab();
  c.click(demo); c.click(heavy, 840); c.click(light, 2350);
  c.frame(6000); c.done(route);
  assert.equal(c.read('combo-inputs'), '약 → 약 → 강');
});
